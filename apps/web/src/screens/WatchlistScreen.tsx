import { BookmarkSimple, Compass } from '@phosphor-icons/react';
import { type MediaTypeFilter, todayLocalDateString, type WatchlistItem } from '@seen/shared';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { MediaTypeChips } from '../components/MediaTypeChips.js';
import { Banner } from '../components/ui/Banner.js';
import { Button } from '../components/ui/Button.js';
import { EmptyState, MediaTypeGlyph, Poster } from '../components/ui/Media.js';
import { MediaCardText } from '../components/ui/MediaCardText.js';
import { Screen } from '../components/ui/NavBar.js';
import { PosterGridSkeleton } from '../components/ui/Skeleton.js';
import { ApiError } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import { MEDIA_KINDS } from '../lib/mediaKinds.js';
import { posterKey } from '../lib/preview.js';
import { useGamesEnabled, useWatchlistQuery } from '../lib/queries.js';

// Persisted while the app stays open, like the library filter.
let savedFilter: MediaTypeFilter = 'all';

/** The year, or the date for a title that is not out yet. */
function releaseText(item: WatchlistItem, today: string): string | number | null {
  return item.releaseDate && item.releaseDate > today
    ? `Out ${formatDate(item.releaseDate)}`
    : item.releaseYear;
}

/** Titles saved to watch or play later, last added first. Logging one moves it to the library. */
export function WatchlistScreen() {
  const query = useWatchlistQuery();
  const games = useGamesEnabled();
  const navigate = useNavigate();
  const [chosen, setFilter] = useState<MediaTypeFilter>(savedFilter);
  useEffect(() => {
    savedFilter = chosen;
  }, [chosen]);
  const filter = chosen === 'game' && !games ? 'all' : chosen;
  const today = todayLocalDateString();
  const all = query.data?.items ?? [];
  const items = filter === 'all' ? all : all.filter((i) => i.mediaType === filter);
  const errorMessage =
    query.error instanceof ApiError
      ? query.error.message
      : query.error
        ? 'Could not load your watchlist.'
        : null;

  return (
    <Screen title="Watchlist" large>
      <MediaTypeChips value={filter} onChange={setFilter} features={{ games }} className="mb-3" />
      {errorMessage && query.data && (
        <Banner tone="error" onRetry={() => void query.refetch()}>
          {errorMessage}
        </Banner>
      )}
      <div className="safe-x pt-1">
        {query.isPending ? (
          <PosterGridSkeleton />
        ) : errorMessage && !query.data ? (
          <EmptyState
            icon={<BookmarkSimple />}
            title="Couldn’t load your watchlist"
            message={errorMessage}
            action={
              <Button variant="tinted" onClick={() => void query.refetch()}>
                Retry
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<BookmarkSimple />}
            title={
              filter === 'all'
                ? 'Nothing saved yet'
                : `No ${MEDIA_KINDS[filter].plural.toLowerCase()} saved`
            }
            message={`Open a title and tap Add to Watchlist to keep it here until you ${
              filter === 'game' ? 'play' : filter === 'all' && games ? 'watch or play' : 'watch'
            } it.`}
            action={
              <Button
                variant="filled"
                onClick={() => navigate('/discover')}
                icon={<Compass weight="bold" className="size-4" aria-hidden="true" />}
              >
                Browse Discover
              </Button>
            }
          />
        ) : (
          <ul className="poster-grid m-0 list-none p-0" aria-label="Watchlist">
            {items.map((item) => (
              <li key={posterKey(item)}>
                <Link
                  to={`/watchlist/${item.mediaType}/${item.tmdbId}`}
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
                    {filter === 'all' && <MediaTypeGlyph mediaType={item.mediaType} />}
                  </div>
                  <MediaCardText
                    title={item.title}
                    meta={releaseText(item, today)}
                    tmdbRating={item.tmdbRating}
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Screen>
  );
}
