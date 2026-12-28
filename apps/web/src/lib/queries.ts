import type {
  EpisodeWatch,
  LibraryItemDetail,
  LibrarySort,
  LogWatchRequest,
  MediaType,
  MediaTypeFilter,
  SetEpisodesWatchedRequest,
  TitleDetails,
  UpdateWatchRequest,
} from '@seen/shared';
import { todayLocalDateString } from '@seen/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api.js';

interface LibraryListFilters {
  type: MediaTypeFilter;
  sort: LibrarySort;
  /** `exclude` leaves games out of type `all`. */
  games?: 'exclude';
}

export const queryKeys = {
  session: ['session'] as const,
  library: (filters: LibraryListFilters) => ['library', filters] as const,
  libraryAll: ['library'] as const,
  // Shares the 'library' prefix so watch mutations invalidate it along with the list.
  libraryReleases: ['library', 'releases'] as const,
  libraryFollowing: ['library', 'following'] as const,
  wrapped: (year: number) => ['library', 'wrapped', year] as const,
  libraryItem: (id: string) => ['library-item', id] as const,
  search: (q: string, type: MediaTypeFilter) => ['search', q, type] as const,
  searchAll: ['search'] as const,
  title: (type: MediaType, id: number) => ['title', type, id] as const,
  discover: ['discover'] as const,
  watchlist: ['watchlist'] as const,
  season: (id: number, n: number) => ['season', id, n] as const,
  pushConfig: ['push-config'] as const,
  steamStatus: ['steam-status'] as const,
};

export function useSessionQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: api.session,
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useSteamStatusQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.steamStatus,
    queryFn: api.steamStatus,
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Runs a Steam sync or a full history import; the library and the Steam status refresh afterwards. */
export function useSteamSyncMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (kind: 'sync' | 'import') =>
      kind === 'import' ? api.steamImport() : api.steamSync(),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.libraryAll }),
        qc.invalidateQueries({ queryKey: queryKeys.watchlist }),
        qc.invalidateQueries({ queryKey: queryKeys.steamStatus }),
        qc.invalidateQueries({ queryKey: ['library-item'] }),
      ]);
    },
  });
}

/** Whether this deployment offers games (IGDB configured). Optimistic until the session is known. */
export function useGamesEnabled(): boolean {
  const session = useSessionQuery(true);
  return session.data?.features.games ?? true;
}

/** Whether the owner's Steam account is connected on the server. False until the session is known. */
export function useSteamEnabled(): boolean {
  const session = useSessionQuery(true);
  return session.data?.features.steam ?? false;
}

export function useLibraryQuery(filters: LibraryListFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.library(filters),
    queryFn: ({ pageParam }) =>
      api.library({ ...filters, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    staleTime: 30_000,
  });
}

export function usePushConfigQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.pushConfig,
    queryFn: api.pushConfig,
    enabled,
    staleTime: 60 * 60_000,
  });
}

export function useLibraryReleasesQuery() {
  return useQuery({
    queryKey: queryKeys.libraryReleases,
    queryFn: api.libraryReleases,
    staleTime: 60_000,
  });
}

/** Followed series with a next episode, for the Continue watching shelf. */
export function useLibraryFollowingQuery() {
  return useQuery({
    queryKey: queryKeys.libraryFollowing,
    queryFn: api.libraryFollowing,
    staleTime: 30_000,
    // The library waits for this before it renders; without it the shelf is simply left out.
    retry: false,
  });
}

/** One year in numbers. Without `enabled` nothing is requested. */
export function useWrappedQuery(year: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.wrapped(year),
    queryFn: () => api.wrapped(year),
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
}

export function useLibraryItemQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.libraryItem(id ?? ''),
    queryFn: () => api.libraryItem(id as string),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

export function useSearchQuery(q: string, type: MediaTypeFilter) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: queryKeys.search(trimmed, type),
    queryFn: ({ signal }) => api.search(trimmed, type, 1, signal),
    enabled: trimmed.length > 0,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useTitleQuery(type: MediaType | undefined, id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.title(type ?? 'movie', id ?? 0),
    queryFn: () => api.title(type as MediaType, id as number),
    enabled: Boolean(type && id),
    staleTime: 60 * 60_000,
  });
}

export function useDiscoverQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.discover,
    queryFn: api.discover,
    enabled,
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

export function useWatchlistQuery() {
  return useQuery({
    queryKey: queryKeys.watchlist,
    queryFn: api.watchlist,
    staleTime: 30_000,
  });
}

/** Saves a title for later (true) or takes it off the watchlist (false). Shown at once, undone on failure. */
export function useSetWatchlistMutation({
  mediaType,
  tmdbId,
}: {
  mediaType: MediaType;
  tmdbId: number;
}) {
  const qc = useQueryClient();
  const key = queryKeys.title(mediaType, tmdbId);
  const show = (inWatchlist: boolean) =>
    qc.setQueryData<TitleDetails>(key, (t) => t && { ...t, inWatchlist });
  return useMutation({
    // Quick taps are sent one after another, so the last one decides.
    scope: { id: `watchlist-${mediaType}-${tmdbId}` },
    mutationFn: async (saved: boolean) => {
      if (saved) await api.addToWatchlist(mediaType, tmdbId);
      else await api.removeFromWatchlist(mediaType, tmdbId);
    },
    onMutate: async (saved) => {
      await qc.cancelQueries({ queryKey: key });
      show(saved);
    },
    onError: (_err, saved) => {
      show(!saved);
      // Other taps may have been queued on top of this one: let the server settle what is true.
      void qc.invalidateQueries({ queryKey: key });
    },
    onSuccess: () =>
      Promise.all(
        [queryKeys.watchlist, queryKeys.searchAll, queryKeys.discover].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export function useSeasonQuery(tmdbId: number | undefined, seasonNumber: number | undefined) {
  return useQuery({
    queryKey: queryKeys.season(tmdbId ?? 0, seasonNumber ?? -1),
    queryFn: () => api.season(tmdbId as number, seasonNumber as number),
    enabled: tmdbId !== undefined && seasonNumber !== undefined,
    staleTime: 60 * 60_000,
  });
}

/** Everything that displays library state, so a single mutation refreshes grid, detail, search badges and title previews. */
function useInvalidateLibrary() {
  const qc = useQueryClient();
  return async (item: { id: string; mediaType: MediaType; tmdbId: number } | undefined) => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.libraryAll }),
      qc.invalidateQueries({ queryKey: queryKeys.searchAll }),
      qc.invalidateQueries({ queryKey: queryKeys.discover }),
      qc.invalidateQueries({ queryKey: queryKeys.watchlist }),
      item ? qc.invalidateQueries({ queryKey: queryKeys.libraryItem(item.id) }) : Promise.resolve(),
      item
        ? qc.invalidateQueries({ queryKey: queryKeys.title(item.mediaType, item.tmdbId) })
        : Promise.resolve(),
    ]);
  };
}

export function useLogWatchMutation() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (body: LogWatchRequest) => api.logWatch(body),
    onSuccess: (res) => invalidate(res.item),
  });
}

export function useUpdateWatchMutation() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateWatchRequest }) =>
      api.updateWatch(id, body),
    onSuccess: (res) => invalidate(res.item),
  });
}

/** Stop or resume following a series (release alerts and notifications). */
export function useSetMutedMutation() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, muted }: { id: string; muted: boolean }) =>
      api.updateLibraryItem(id, { muted }),
    onSuccess: (res) => invalidate(res.item),
  });
}

export function useDeleteWatchMutation() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({
      id,
    }: {
      id: string;
      item: { id: string; mediaType: MediaType; tmdbId: number };
    }) => api.deleteWatch(id),
    onSuccess: (_res, vars) => invalidate(vars.item),
  });
}

export function useLogoutMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => qc.clear(),
  });
}

/**
 * Marks/unmarks episodes with an optimistic update of the cached item detail (when the series is
 * already in the library) and a rollback on failure. Afterwards the item, library, search badges and
 * title details are refreshed so every screen agrees.
 */
export function useSetEpisodesWatchedMutation(tmdbId: number, itemId: string | undefined) {
  const qc = useQueryClient();
  const invalidate = useInvalidateLibrary();
  const mutationKey = ['episodes', tmdbId];
  return useMutation({
    mutationKey,
    // Quick ticks are sent one after another, so the server's replies arrive in order.
    scope: { id: `episodes-${tmdbId}` },
    mutationFn: (body: Omit<SetEpisodesWatchedRequest, 'tmdbId'>) =>
      api.setEpisodesWatched({ tmdbId, ...body }),
    onMutate: async (body) => {
      if (!itemId) return { previous: undefined };
      const key = queryKeys.libraryItem(itemId);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<LibraryItemDetail>(key);
      if (previous) {
        const today = todayLocalDateString();
        const keyOf = (w: { seasonNumber: number; episodeNumber: number }) =>
          `${w.seasonNumber}:${w.episodeNumber}`;
        const wanted = new Set(body.episodes.map(keyOf));
        let next: EpisodeWatch[];
        if (body.watched) {
          const existing = new Set(previous.episodeWatches.map(keyOf));
          const added = body.episodes
            .filter((e) => !existing.has(keyOf(e)))
            .map((e) => ({ ...e, watchedOn: body.watchedOn ?? today }));
          next = [...previous.episodeWatches, ...added].sort(
            (a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
          );
        } else {
          next = previous.episodeWatches.filter((w) => !wanted.has(keyOf(w)));
        }
        qc.setQueryData<LibraryItemDetail>(key, { ...previous, episodeWatches: next });
      }
      return { previous };
    },
    onError: (_err, _body, context) => {
      if (itemId && context?.previous)
        qc.setQueryData(queryKeys.libraryItem(itemId), context.previous);
      // Other ticks may have been queued on top of this one: let the server settle what is true.
      if (itemId) void qc.invalidateQueries({ queryKey: queryKeys.libraryItem(itemId) });
    },
    onSuccess: (res) => {
      // With more ticks queued, this reply is already out of date: applying it would untick them.
      if (qc.isMutating({ mutationKey }) > 1) return;
      const key = queryKeys.libraryItem(res.item.id);
      const current = qc.getQueryData<LibraryItemDetail>(key);
      if (current)
        qc.setQueryData<LibraryItemDetail>(key, {
          ...current,
          item: res.item,
          episodeWatches: res.episodeWatches,
        });
      void invalidate({ id: res.item.id, mediaType: 'tv', tmdbId });
    },
  });
}
