import { BookmarkSimple, CheckCircle, MagnifyingGlass, SmileyMeh } from '@phosphor-icons/react';
import type { MediaTypeFilter, SearchResult } from '@seen/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { MediaTypeChips } from '../components/MediaTypeChips.js';
import { Banner } from '../components/ui/Banner.js';
import { Button } from '../components/ui/Button.js';
import { EmptyState, Poster } from '../components/ui/Media.js';
import { MediaCardText } from '../components/ui/MediaCardText.js';
import { Screen } from '../components/ui/NavBar.js';
import { SearchField } from '../components/ui/SearchField.js';
import { ListSkeleton } from '../components/ui/Skeleton.js';
import { ApiError } from '../lib/api.js';
import { plural } from '../lib/format.js';
import { MEDIA_KINDS } from '../lib/mediaKinds.js';
import { posterKey } from '../lib/preview.js';
import { useGamesEnabled, useSearchQuery } from '../lib/queries.js';

const DEBOUNCE_MS = 400;
/** Results per kind while movies, series and games are shown together. */
const GROUP_SIZE = 5;

// Keep the last query and kind while the app is open so returning to the tab restores the results.
let savedQuery = '';
let savedScope: MediaTypeFilter = 'all';

export function SearchScreen() {
  const [text, setText] = useState(savedQuery);
  const [debounced, setDebounced] = useState(savedQuery);
  const [chosen, setScope] = useState<MediaTypeFilter>(savedScope);
  const games = useGamesEnabled();
  // `all` searches movies and TV together; games rank on their own scale, so they get their own group.
  const scope: MediaTypeFilter = chosen === 'game' && !games ? 'all' : chosen;
  const query = useSearchQuery(debounced, scope);
  const grouped = scope === 'all' && games;
  const gameQuery = useSearchQuery(grouped ? debounced : '', 'game');
  const [showAll, setShowAll] = useState(false);
  const topRef = useRef<HTMLParagraphElement>(null);
  const active = debounced.trim().length > 0;
  const what =
    scope !== 'all'
      ? MEDIA_KINDS[scope].plural.toLowerCase()
      : games
        ? 'movies, series and games'
        : 'movies and TV series';
  const done =
    scope !== 'all'
      ? MEDIA_KINDS[scope].done.toLowerCase()
      : games
        ? 'watched or played'
        : 'watched';

  useEffect(() => {
    savedScope = chosen;
  }, [chosen]);

  useEffect(() => {
    savedQuery = text;
    setShowAll(false);
    if (text.trim() === '') {
      setDebounced('');
      return;
    }
    const t = setTimeout(() => setDebounced(text), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  const results = query.data?.results ?? [];
  const gameResults = grouped ? (gameQuery.data?.results ?? []) : [];
  const found = results.length + gameResults.length;
  const gamesPending = grouped && active && gameQuery.isPending;
  const errorMessage =
    query.error instanceof ApiError ? query.error.message : query.error ? 'Search failed.' : null;
  // Read out by screen readers once each search settles. Errors announce through their own banner.
  const announcement =
    !active || query.isFetching || gamesPending || errorMessage
      ? ''
      : found === 0
        ? `No results for ${debounced.trim()}`
        : `${plural(found, 'result')}`;

  return (
    <Screen
      title="Search"
      large
      accessory={
        <SearchField
          value={text}
          onChange={setText}
          placeholder={
            scope === 'all'
              ? games
                ? 'Movies, series and games'
                : 'Movies and TV series'
              : MEDIA_KINDS[scope].plural
          }
          aria-label={`Search ${what}`}
          autoFocus={false}
        />
      }
    >
      <MediaTypeChips value={scope} onChange={setScope} features={{ games }} className="mb-1" />
      <p ref={topRef} role="status" className="visually-hidden">
        {announcement}
      </p>
      {!active ? (
        <EmptyState
          icon={<MagnifyingGlass />}
          title={`Find something you’ve ${done}`}
          message={`Search ${what} by title, then ${grouped ? 'log, rate or save them for later' : `mark them ${done}, log a rating or save them for later`}.`}
        />
      ) : query.isPending ? (
        <ListSkeleton rows={6} />
      ) : errorMessage ? (
        <EmptyState
          icon={<SmileyMeh />}
          title="Search isn’t available right now"
          message={errorMessage}
          action={
            <Button variant="tinted" onClick={() => void query.refetch()}>
              Retry
            </Button>
          }
        />
      ) : found === 0 && !gamesPending && !(grouped && gameQuery.error) ? (
        <EmptyState
          icon={<SmileyMeh />}
          title="No results"
          message={`Nothing matched “${debounced.trim()}”. Try another title.`}
        />
      ) : (
        <>
          {query.isFetching && query.data && (
            <Banner tone="info" className="my-0.5">
              Updating results…
            </Banner>
          )}
          {grouped ? (
            <>
              {results.length > 0 && (
                <ResultGroup
                  title="Movies and series"
                  results={showAll ? results : results.slice(0, GROUP_SIZE)}
                  action={
                    !showAll && results.length > GROUP_SIZE
                      ? { label: `Show all ${results.length}`, onPress: () => setShowAll(true) }
                      : undefined
                  }
                />
              )}
              {gameQuery.isPending ? (
                <ListSkeleton rows={2} />
              ) : gameQuery.error ? (
                <Banner tone="error" onRetry={() => void gameQuery.refetch()}>
                  Couldn’t search games.
                </Banner>
              ) : (
                gameResults.length > 0 && (
                  <ResultGroup
                    title="Games"
                    results={gameResults.slice(0, GROUP_SIZE)}
                    action={
                      gameResults.length > GROUP_SIZE
                        ? {
                            label: `Show all ${gameResults.length}`,
                            onPress: () => {
                              setScope('game');
                              topRef.current?.closest('[data-pane]')?.scrollTo({ top: 0 });
                            },
                          }
                        : undefined
                    }
                  />
                )
              )}
            </>
          ) : (
            <ResultList results={results} label="Search results" />
          )}
        </>
      )}
    </Screen>
  );
}

function ResultList({ results, label }: { results: SearchResult[]; label: string }) {
  return (
    <ul className="safe-x m-0 mt-1 list-none py-0" aria-label={label}>
      {results.map((r) => (
        <li key={`${r.mediaType}-${r.tmdbId}`}>
          <Link
            to={`/search/${r.mediaType}/${r.tmdbId}`}
            className="pressable hairline-b flex items-start gap-3 py-3 no-underline"
          >
            <Poster
              src={r.posterUrl}
              shared={posterKey(r)}
              alt={r.title}
              decorative
              radius="rounded-xl"
              className="w-16 shrink-0 shadow-[var(--shadow-card)]"
            />
            <MediaCardText
              className="flex-1"
              title={r.title}
              titleLines={2}
              meta={r.releaseYear}
              mediaType={r.mediaType}
              showType
              tmdbRating={r.tmdbRating}
            />
            {r.inLibrary && (
              <span className="mt-0.5 flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-2 py-1 text-footnote font-semibold text-success">
                <CheckCircle weight="fill" className="size-4" aria-hidden="true" />
                Seen
              </span>
            )}
            {r.inWatchlist && (
              <span className="mt-0.5 flex items-center gap-1 rounded-full bg-fill px-2 py-1 text-footnote font-semibold text-label-secondary">
                <BookmarkSimple weight="fill" className="size-4" aria-hidden="true" />
                Saved
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ResultGroup({
  title,
  results,
  action,
}: {
  title: string;
  results: SearchResult[];
  action?: { label: string; onPress: () => void } | undefined;
}) {
  return (
    <section className="mt-4" aria-label={title}>
      <h2 className="safe-x display m-0 text-title3 text-label">{title}</h2>
      <ResultList results={results} label={title} />
      {action && (
        <div className="safe-x mt-1 [&>button]:-ml-4">
          <Button onClick={action.onPress} aria-label={`${action.label} ${title.toLowerCase()}`}>
            {action.label}
          </Button>
        </div>
      )}
    </section>
  );
}
