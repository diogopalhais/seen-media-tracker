import { FilmStrip, MagnifyingGlass, SlidersHorizontal } from '@phosphor-icons/react';
import {
  formatPlaytime,
  isWrappedSeason,
  type LibraryItemSummary,
  todayLocalDateString,
  wrappedYear,
} from '@seen/shared';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ContinueShelf } from '../components/ContinueShelf.js';
import {
  DEFAULT_FILTERS,
  FilterSheet,
  isDefaultFilters,
  type LibraryFilters,
} from '../components/FilterSheet.js';
import { MediaTypeChips } from '../components/MediaTypeChips.js';
import { NewSeasonsShelf } from '../components/NewSeasonsShelf.js';
import { RecentGamesTile } from '../components/RecentGamesTile.js';
import { Banner } from '../components/ui/Banner.js';
import { Button, Spinner } from '../components/ui/Button.js';
import { EmptyState, MediaTypeGlyph, Poster } from '../components/ui/Media.js';
import { MediaCardText } from '../components/ui/MediaCardText.js';
import { IconCircleButton, Screen } from '../components/ui/NavBar.js';
import { ShelfHeader } from '../components/ui/PosterRow.js';
import { LibraryShelvesSkeleton, PosterGridSkeleton } from '../components/ui/Skeleton.js';
import { WrappedCard } from '../components/WrappedCard.js';
import { ApiError } from '../lib/api.js';
import { type GridEntry, groupGames } from '../lib/groupGames.js';
import { homeShelves } from '../lib/homeShelves.js';
import { libraryTitle, MEDIA_KINDS } from '../lib/mediaKinds.js';
import { posterKey } from '../lib/preview.js';
import {
  useGamesEnabled,
  useLibraryFollowingQuery,
  useLibraryQuery,
  useLibraryReleasesQuery,
  useWrappedQuery,
} from '../lib/queries.js';

/**
 * Grid meta for a series: "3 left" (aired, unwatched), "Up to date", "Watched", or the ticked
 * episode count when the standing is unknown. Muted series say so instead of a count.
 */
export function seriesStanding(item: LibraryItemSummary): string | null {
  if (item.mediaType === 'game')
    return item.minutesPlayed > 0 ? `${formatPlaytime(item.minutesPlayed)} played` : null;
  if (item.mediaType !== 'tv') return null;
  if (item.muted) return 'Not following';
  const p = item.progress;
  if (!p) return item.episodesWatched > 0 ? `${item.episodesWatched} eps` : null;
  if (p.status === 'behind') return p.exact ? `${p.behind} left` : 'New episodes';
  if (p.status === 'up_to_date') return 'Up to date';
  if (p.status === 'watched') return 'Watched';
  return null;
}

const GRID_SUBTITLE: Record<LibraryFilters['sort'], string> = {
  recent: 'Most recent first',
  title: 'A to Z',
  rating: 'Your highest rated first',
};

// Persisted for as long as the app stays open, across navigation into and out of items.
let savedFilters: LibraryFilters = DEFAULT_FILTERS;

export function LibraryScreen() {
  const [filters, setFilters] = useState<LibraryFilters>(savedFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const navigate = useNavigate();
  const releases = useLibraryReleasesQuery();
  const following = useLibraryFollowingQuery();
  const games = useGamesEnabled();
  // Only by date: sorted by title or rating, games do not crowd out the rest.
  const grouped = games && filters.type === 'all' && filters.sort === 'recent';
  const query = useLibraryQuery(grouped ? { ...filters, games: 'exclude' } : filters);
  const played = useLibraryQuery({ type: 'game', sort: 'recent' }, grouped);
  const today = todayLocalDateString();
  const showWrapped = filters.type === 'all' && isWrappedSeason(today);
  const wrapped = useWrappedQuery(wrappedYear(today), showWrapped);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    savedFilters = filters;
  }, [filters]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !query.hasNextPage || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !query.isFetchingNextPage)
          void query.fetchNextPage();
      },
      { root: el.closest('[data-pane]'), rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage, query]);

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const errorMessage =
    query.error instanceof ApiError
      ? query.error.message
      : query.error
        ? 'Could not load your library.'
        : null;
  const entries: GridEntry[] = grouped
    ? groupGames(items, played.data?.pages[0]?.items ?? [], query.hasNextPage)
    : items.map((item) => ({ kind: 'item', item }));
  const active = !isDefaultFilters(filters);
  const shelves = homeShelves(following.data?.items ?? [], releases.data?.items ?? [], today);
  const showSeries = filters.type === 'all' || filters.type === 'tv';

  // Wait for the shelves, so they never push the grid down after it has appeared. A failing request
  // is not waited for: its shelf is left out.
  const waiting =
    (showSeries && (following.isPending || (releases.isPending && releases.failureCount === 0))) ||
    (showWrapped && wrapped.isPending && wrapped.failureCount === 0) ||
    (grouped && played.isPending && played.failureCount === 0);

  return (
    <Screen
      title="Library"
      large
      trailing={
        <IconCircleButton
          aria-label={filters.sort !== DEFAULT_FILTERS.sort ? 'Sort (active)' : 'Sort'}
          aria-haspopup="dialog"
          onClick={() => setFilterOpen(true)}
          className="relative"
        >
          <SlidersHorizontal weight="bold" className="size-5" aria-hidden="true" />
          {filters.sort !== DEFAULT_FILTERS.sort && (
            <span
              aria-hidden="true"
              className="absolute right-1 top-1 size-2 rounded-full bg-tint-fill ring-2 ring-bg-grouped"
            />
          )}
        </IconCircleButton>
      }
    >
      <MediaTypeChips
        value={filters.type}
        onChange={(type) => setFilters((f) => ({ ...f, type }))}
        features={{ games }}
        className="mb-3"
      />

      {errorMessage && entries.length > 0 && (
        <Banner tone="error" onRetry={() => void query.refetch()}>
          {errorMessage}
        </Banner>
      )}

      {showWrapped && !waiting && wrapped.data && <WrappedCard data={wrapped.data} />}

      {/* Episode shelves belong to series: shown for All and for the TV filter. */}
      {showSeries && waiting && <LibraryShelvesSkeleton />}
      {showSeries && !waiting && (
        <>
          <ContinueShelf items={shelves.continuing} updatedAt={following.dataUpdatedAt} />
          <NewSeasonsShelf items={shelves.newSeasons} />
        </>
      )}

      {(entries.length > 0 || query.isPending || waiting) && (
        <ShelfHeader title={libraryTitle(filters.type)} subtitle={GRID_SUBTITLE[filters.sort]} />
      )}
      <div className="safe-x pt-1">
        {query.isPending || waiting ? (
          <PosterGridSkeleton />
        ) : errorMessage && entries.length === 0 ? (
          <EmptyState
            icon={<FilmStrip />}
            title="Couldn’t load your library"
            message={errorMessage}
            action={
              <Button variant="tinted" onClick={() => void query.refetch()}>
                Retry
              </Button>
            }
          />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<FilmStrip />}
            title={
              filters.type === 'all' ? 'Nothing seen yet' : MEDIA_KINDS[filters.type].emptyTitle
            }
            message={
              filters.type !== 'all'
                ? `Nothing of this kind yet. Pick another chip above, or search for a ${MEDIA_KINDS[filters.type].label.toLowerCase()} to log.`
                : 'Find a movie, series or game and log your first one.'
            }
            action={
              active ? (
                <Button variant="tinted" onClick={() => setFilters(DEFAULT_FILTERS)}>
                  Reset filters
                </Button>
              ) : (
                <Button
                  variant="filled"
                  onClick={() => navigate('/search')}
                  icon={<MagnifyingGlass weight="bold" className="size-4" aria-hidden="true" />}
                >
                  Search
                </Button>
              )
            }
          />
        ) : (
          <ul className="poster-grid m-0 list-none p-0">
            {entries.map((entry) => {
              if (entry.kind === 'games')
                return (
                  <li key="games">
                    <RecentGamesTile
                      games={entry.games}
                      onOpen={() => setFilters((f) => ({ ...f, type: 'game' }))}
                    />
                  </li>
                );
              const { item } = entry;
              return (
                <li key={item.id}>
                  <Link
                    to={`/library/${item.id}`}
                    className="pressable poster-hover flex flex-col gap-2 rounded-card no-underline focus-visible:outline-offset-4"
                  >
                    <div className="relative">
                      <Poster
                        src={item.posterUrl}
                        shared={posterKey(item)}
                        alt={item.title}
                        decorative
                        className="shadow-[var(--shadow-poster)]"
                      />
                      {filters.type === 'all' && <MediaTypeGlyph mediaType={item.mediaType} />}
                    </div>
                    <MediaCardText
                      title={item.title}
                      meta={[
                        item.releaseYear ?? null,
                        item.watchCount > 1 ? `${item.watchCount}×` : null,
                        seriesStanding(item),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      tmdbRating={item.tmdbRating}
                      ownerRating={item.rating}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <div ref={sentinelRef} className="flex h-12 items-center justify-center">
          {query.isFetchingNextPage && <Spinner className="text-label-secondary" />}
        </div>
      </div>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        filters={filters}
        onChange={setFilters}
      />
    </Screen>
  );
}
