import type { LibraryItemDetail, MediaType, TitleDetails } from '@seen/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { api } from './api.js';
import { queryKeys } from './queries.js';

/** What a card already shows about a title: enough to open its page before the details arrive. */
export interface TitlePreview {
  /** Library id; absent on search and discover results. */
  id?: string;
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  posterUrl: string | null;
  releaseYear: number | null;
}

export type PreviewRef = { id: string } | { mediaType: MediaType; tmdbId: number };

const isPreview = (v: unknown): v is TitlePreview =>
  typeof v === 'object' && v !== null && 'tmdbId' in v && 'title' in v && 'mediaType' in v;

/** Every title in a cached response: list pages, shelves, search results and discover rows. */
function titlesIn(data: unknown): TitlePreview[] {
  if (typeof data !== 'object' || data === null) return [];
  if ('pages' in data && Array.isArray(data.pages)) return data.pages.flatMap(titlesIn);
  return Object.values(data).flatMap((v) => (Array.isArray(v) ? v.filter(isPreview) : []));
}

export function findPreview(qc: QueryClient, ref: PreviewRef): TitlePreview | undefined {
  const matches = (t: TitlePreview) =>
    'id' in ref ? t.id === ref.id : t.mediaType === ref.mediaType && t.tmdbId === ref.tmdbId;
  if ('id' in ref) {
    const item = qc.getQueryData<LibraryItemDetail>(queryKeys.libraryItem(ref.id))?.item;
    if (item) return item;
  } else {
    const title = qc.getQueryData<TitleDetails>(queryKeys.title(ref.mediaType, ref.tmdbId));
    if (title) return title;
  }
  for (const queryKey of [
    queryKeys.libraryAll,
    queryKeys.searchAll,
    queryKeys.discover,
    queryKeys.watchlist,
  ])
    for (const [, data] of qc.getQueriesData({ queryKey })) {
      const found = titlesIn(data).find(matches);
      if (found) return found;
    }
  return undefined;
}

export function usePreview(ref: PreviewRef | undefined): TitlePreview | undefined {
  const qc = useQueryClient();
  return ref && findPreview(qc, ref);
}

/** Names a poster, so it can travel between a card and the page it opens. */
export const posterKey = (t: { mediaType: MediaType; tmdbId: number }) =>
  `${t.mediaType}-${t.tmdbId}`;

/**
 * Starts loading the page behind a link when the finger or button goes down, about 100ms before the
 * click. Responses that are still fresh are not requested again.
 */
export function prefetchPage(qc: QueryClient, path: string): void {
  const [, root, a, b, c, d] = path.split(/[/?]/);
  const staleTime = 60 * 60_000;
  const season = (tmdbId: number, n: number) =>
    void qc.prefetchQuery({
      queryKey: queryKeys.season(tmdbId, n),
      queryFn: () => api.season(tmdbId, n),
      staleTime,
    });
  if (root === 'library' && a === 'wrapped') {
    const year = Number(b);
    if (year)
      void qc.prefetchQuery({
        queryKey: queryKeys.wrapped(year),
        queryFn: () => api.wrapped(year),
        staleTime: 60_000,
      });
  } else if (root === 'library' && a) {
    void qc.prefetchQuery({
      queryKey: queryKeys.libraryItem(a),
      queryFn: () => api.libraryItem(a),
      staleTime: 30_000,
    });
    const tmdbId = findPreview(qc, { id: a })?.tmdbId;
    if (b === 'season' && c && tmdbId) season(tmdbId, Number(c));
  } else if ((root === 'discover' || root === 'search' || root === 'watchlist') && a && b) {
    const type = a as MediaType;
    void qc.prefetchQuery({
      queryKey: queryKeys.title(type, Number(b)),
      queryFn: () => api.title(type, Number(b)),
      staleTime,
    });
    if (c === 'season' && d) season(Number(b), Number(d));
  }
}
