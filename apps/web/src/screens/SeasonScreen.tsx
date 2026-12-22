import { CheckCircle, Circle, PlayCircle, Plus, SmileyMeh } from '@phosphor-icons/react';
import {
  type Episode,
  type EpisodeWatch,
  episodeKey,
  formatEpisode,
  isAired,
  type SeasonDetails,
  type TitleDetails,
  type TmdbRating,
  todayLocalDateString,
} from '@seen/shared';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { SeasonProgressHeader } from '../components/Progress.js';
import { AlertDialog } from '../components/ui/AlertDialog.js';
import { Button } from '../components/ui/Button.js';
import { AudienceRating, EmptyState, Poster } from '../components/ui/Media.js';
import { Screen } from '../components/ui/NavBar.js';
import { Skeleton } from '../components/ui/Skeleton.js';
import { ApiError } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { formatDate, formatRuntime, plural, seasonAiring } from '../lib/format.js';
import { useBack } from '../lib/nav.js';
import { posterKey, usePreview } from '../lib/preview.js';
import { useLibraryItemQuery, useSeasonQuery, useTitleQuery } from '../lib/queries.js';
import { useSeriesStanding } from '../lib/seriesProgress.js';
import { episodePath, useTrackEpisodes } from '../lib/trackEpisodes.js';
import { LogWatchSheet } from './LogWatchSheet.js';

/**
 * Season detail: episodes of one season. Mounted under both tab trees:
 *   /search/tv/:tmdbId/season/:seasonNumber        (tmdbId in the URL)
 *   /library/:itemId/season/:seasonNumber          (tmdbId resolved from the library item)
 * `?episode=5` opens at that episode: it is scrolled into view, highlighted, and its check is focused.
 */
export function SeasonScreen() {
  const params = useParams<{ tmdbId?: string; itemId?: string; seasonNumber: string }>();
  const seasonNumber = Number(params.seasonNumber);
  const paramTmdbId = params.tmdbId ? Number(params.tmdbId) : undefined;
  const titleForId = useTitleQuery(paramTmdbId ? 'tv' : undefined, paramTmdbId);
  // Under the Library tab the item id is in the URL; under Search it comes from the title's membership.
  const itemId = params.itemId ?? titleForId.data?.libraryItemId ?? undefined;
  const item = useLibraryItemQuery(itemId);
  const preview = usePreview(
    itemId ? { id: itemId } : paramTmdbId ? { mediaType: 'tv', tmdbId: paramTmdbId } : undefined,
  );
  // The card that was tapped already knows the id, so the season loads without waiting for the item.
  const tmdbId = paramTmdbId ?? item.data?.item.tmdbId ?? preview?.tmdbId;
  const validSeason = Number.isInteger(seasonNumber) && seasonNumber >= 0;
  const validId = tmdbId !== undefined && Number.isInteger(tmdbId) && tmdbId > 0;
  const tabRoot = useLocation().pathname.startsWith('/discover') ? '/discover' : '/search';
  const parentPath = params.itemId ? `/library/${params.itemId}` : `${tabRoot}/tv/${params.tmdbId}`;
  const back = useBack(parentPath);
  const navigate = useNavigate();
  const title = useTitleQuery(validId ? 'tv' : undefined, validId ? tmdbId : undefined);
  const season = useSeasonQuery(
    validId && validSeason ? tmdbId : undefined,
    validId && validSeason ? seasonNumber : undefined,
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmUnmark, setConfirmUnmark] = useState(false);
  const { mark, unmark, mutation } = useTrackEpisodes(tmdbId, itemId);
  // A series that is not in the library yet has no cached detail to update: use the server's reply.
  const watches: EpisodeWatch[] = item.data?.episodeWatches ?? mutation.data?.episodeWatches ?? [];
  const sending = !item.data && mutation.isPending ? mutation.variables : undefined;
  const watchedSet = new Set(
    watches
      .filter((w) => w.seasonNumber === seasonNumber)
      .map((w) => episodeKey(w.seasonNumber, w.episodeNumber)),
  );
  if (sending?.watched)
    for (const e of sending.episodes) watchedSet.add(episodeKey(e.seasonNumber, e.episodeNumber));
  const standing = useSeriesStanding({
    tmdbId,
    seasons: title.data?.seasons,
    detail: item.data,
    status: title.data?.status,
    lastEpisodeToAir: title.data?.lastEpisodeToAir,
    nextEpisodeToAir: title.data?.nextEpisodeToAir,
  });
  const nextUp =
    standing?.progress.status === 'behind' && standing.progress.exact
      ? standing.progress.nextUp
      : null;

  // Open at the linked episode, once per link. A pane that is already scrolled was restored by Back.
  const [search] = useSearchParams();
  const linked = search.get('episode');
  const linkedEpisode = linked ? Number(linked) : null;
  const listRef = useRef<HTMLUListElement>(null);
  const arrivedAt = useRef('');
  const loaded = Boolean(season.data);
  useEffect(() => {
    const key = `${seasonNumber}:${linkedEpisode}`;
    if (!loaded || linkedEpisode === null || arrivedAt.current === key) return;
    arrivedAt.current = key;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-episode="${linkedEpisode}"]`);
    const pane = row?.closest<HTMLElement>('[data-pane]');
    if (!row || !pane || pane.scrollTop > 0) return;
    const r = row.getBoundingClientRect();
    const p = pane.getBoundingClientRect();
    pane.scrollTop += r.top - p.top - (p.height - r.height) / 2;
    row.querySelector<HTMLElement>('[role="checkbox"]')?.focus({ preventScroll: true });
  }, [loaded, seasonNumber, linkedEpisode]);

  const seriesTitle = title.data?.title ?? preview?.title ?? '';
  const failed = !validSeason || (params.itemId && item.isError) || season.isError;

  if (failed) {
    const err = season.error ?? item.error;
    const notFound = !validSeason || (err instanceof ApiError && err.status === 404);
    return (
      <Screen title="Season" onBack={back} backLabel={seriesTitle || 'Back'}>
        <EmptyState
          icon={<SmileyMeh />}
          title={notFound ? 'This season doesn’t exist' : 'Couldn’t load this season'}
          message={
            notFound
              ? 'Check the link or go back to the series.'
              : ((err as Error | null)?.message ?? 'Please try again.')
          }
          action={
            notFound ? (
              <Button variant="tinted" onClick={() => navigate(parentPath, { replace: true })}>
                Back to series
              </Button>
            ) : (
              <Button variant="tinted" onClick={() => void season.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Screen>
    );
  }

  const s = season.data;
  const today = todayLocalDateString();
  const aired = (s?.episodes ?? []).filter((e) => isAired(e.airDate, today));
  const watchedCount = aired.filter((e) =>
    watchedSet.has(episodeKey(seasonNumber, e.episodeNumber)),
  ).length;
  const allWatched = aired.length > 0 && watchedCount === aired.length;
  const markedCount = (s?.episodes ?? []).filter((e) =>
    watchedSet.has(episodeKey(seasonNumber, e.episodeNumber)),
  ).length;

  const screenTitle = s
    ? s.seasonNumber === 0
      ? 'Specials'
      : s.name || `Season ${s.seasonNumber}`
    : seasonNumber === 0
      ? 'Specials'
      : `Season ${seasonNumber}`;

  const seasonWatches = watches.filter((w) => w.seasonNumber === seasonNumber);
  /** Marks the aired episodes in the list that are not ticked yet. */
  const markAired = (list: Episode[], message: (n: number) => string) => {
    const missing = list
      .filter((e) => !watchedSet.has(episodeKey(seasonNumber, e.episodeNumber)))
      .map((e) => ({ seasonNumber, episodeNumber: e.episodeNumber }));
    const finished =
      watchedCount + missing.length === aired.length && aired.length === s?.episodes.length;
    void mark(missing, finished ? `${screenTitle} finished` : message(missing.length));
  };
  const toggle = (episode: Episode, watched: boolean) => {
    const code = formatEpisode({ seasonNumber, episodeNumber: episode.episodeNumber });
    if (watched) markAired([episode], () => `${code} watched`);
    else
      void unmark(
        seasonWatches.filter((w) => w.episodeNumber === episode.episodeNumber),
        `${code} unmarked`,
      );
  };
  const nextSeason = nextUp && nextUp.seasonNumber > seasonNumber && allWatched ? nextUp : null;

  return (
    <Screen title={screenTitle} onBack={back} backLabel={seriesTitle || 'Back'}>
      {/* One header for both states: the poster stays the same element while the season loads. */}
      <div className="safe-x flex gap-4 pt-4">
        <Poster
          src={s?.posterUrl ?? title.data?.posterUrl ?? preview?.posterUrl ?? null}
          alt={`${seriesTitle} ${screenTitle}`}
          shared={tmdbId ? posterKey({ mediaType: 'tv', tmdbId }) : undefined}
          hero
          className="w-24 shrink-0 shadow-[var(--shadow-poster)]"
        />
        <div className="flex min-w-0 flex-1 flex-col justify-end gap-1 pb-1">
          <p className="m-0 text-footnote font-semibold caps text-label-secondary">
            <Link
              to={parentPath}
              className="relative text-inherit no-underline underline-offset-2 before:absolute before:-inset-x-2 before:-inset-y-[13px] before:content-[''] hover:underline"
            >
              {seriesTitle}
            </Link>
          </p>
          <h2 className="display m-0 text-title2 leading-tight">{screenTitle}</h2>
          {s ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2.5 text-footnote tabular-nums text-label-secondary">
                <span>
                  {[
                    s.airDate ? s.airDate.slice(0, 4) : null,
                    seasonAiring(aired.length, s.episodes.length),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <AudienceRating rating={seasonRating(s)} />
              </div>
              <SeasonProgressHeader
                watched={watchedCount}
                total={aired.length}
                unaired={(s?.episodes.length ?? 0) - aired.length}
              />
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="mt-1 h-3 w-full" />
              <Skeleton className="mt-0.5 h-3 w-2/5" />
            </>
          )}
        </div>
      </div>
      {!s ? (
        <SeasonSkeleton />
      ) : (
        <div className="fade-enter">
          {s.overview && (
            <div className="safe-x mt-4">
              <p className="m-0 max-w-[48ch] text-callout leading-relaxed text-label">
                {s.overview}
              </p>
            </div>
          )}

          <div className="safe-x mt-5 flex items-stretch gap-2">
            {aired.length > 0 && (
              <Button
                variant="tinted"
                size="large"
                block
                icon={
                  <CheckCircle
                    weight={allWatched ? 'fill' : 'regular'}
                    className="size-5"
                    aria-hidden="true"
                  />
                }
                onClick={() =>
                  allWatched
                    ? setConfirmUnmark(true)
                    : markAired(aired, (n) => `${plural(n, 'episode')} watched`)
                }
                aria-label={allWatched ? 'Unmark all episodes' : 'Mark all episodes watched'}
                shape="pill"
                className="flex-1"
              >
                {allWatched ? 'Unmark all' : 'Mark all'}
              </Button>
            )}
            <Button
              variant="filled"
              size="large"
              block
              icon={<Plus weight="bold" className="size-5" aria-hidden="true" />}
              onClick={() => setSheetOpen(true)}
              shape="pill"
              className="flex-1"
            >
              {s.seasonNumber === 0 ? 'Log specials' : `Log season ${s.seasonNumber}`}
            </Button>
          </div>
          <section className="safe-x mt-5" aria-label="Episodes">
            <h3 className="m-0 mb-2 px-2 text-footnote font-semibold caps text-label-secondary">
              Episodes
            </h3>
            <ul
              ref={listRef}
              className="card m-0 list-none overflow-hidden py-0 [&>li]:relative [&>li+li]:before:absolute [&>li+li]:before:left-4 [&>li+li]:before:right-0 [&>li+li]:before:top-0 [&>li+li]:before:h-px [&>li+li]:before:bg-separator [&>li+li]:before:content-['']"
            >
              {s.episodes.map((e) => (
                <EpisodeRow
                  key={e.episodeNumber}
                  episode={e}
                  seasonNumber={seasonNumber}
                  watched={watchedSet.has(episodeKey(seasonNumber, e.episodeNumber))}
                  aired={isAired(e.airDate, today)}
                  next={
                    nextUp?.seasonNumber === seasonNumber &&
                    nextUp.episodeNumber === e.episodeNumber
                  }
                  linked={linkedEpisode === e.episodeNumber}
                  onToggle={(w) => toggle(e, w)}
                  onMarkUpTo={() =>
                    markAired(
                      aired.filter((x) => x.episodeNumber <= e.episodeNumber),
                      (n) => `${plural(n, 'episode')} watched`,
                    )
                  }
                />
              ))}
            </ul>
            {nextSeason && (
              <Button
                variant="tinted"
                size="large"
                shape="pill"
                block
                className="fade-enter mt-4"
                icon={<PlayCircle weight="fill" className="size-5" aria-hidden="true" />}
                onClick={() => navigate(episodePath(parentPath, nextSeason))}
              >
                Continue {formatEpisode(nextSeason)}
              </Button>
            )}
          </section>

          <AlertDialog
            open={confirmUnmark}
            onOpenChange={setConfirmUnmark}
            title={`Unmark ${plural(markedCount, 'episode')}?`}
            description="Their watch dates will be lost. Marking them again records today’s date."
            confirmLabel="Unmark episodes"
            destructive
            onConfirm={() => {
              setConfirmUnmark(false);
              void unmark(seasonWatches, `${plural(seasonWatches.length, 'episode')} unmarked`);
            }}
          />

          {title.data && (
            <LogWatchSheet
              open={sheetOpen}
              onOpenChange={setSheetOpen}
              mode={{ kind: 'create', initialSeason: s.seasonNumber }}
              target={targetFrom(title.data, s)}
              onSaved={(res) => navigate(`/library/${res.item.id}`)}
            />
          )}
        </div>
      )}
    </Screen>
  );
}

/** People's rating of a season, with the votes its episodes received. */
export function seasonRating(season: Pick<SeasonDetails, 'episodes' | 'rating'>): TmdbRating {
  return {
    average: season.rating ?? null,
    count: season.episodes.reduce((sum, e) => sum + e.tmdbRating.count, 0),
  };
}

function targetFrom(t: TitleDetails, _s: SeasonDetails) {
  return {
    mediaType: 'tv' as const,
    tmdbId: t.tmdbId,
    title: t.title,
    releaseYear: t.releaseYear,
    seasons: t.seasons,
    numberOfSeasons: t.numberOfSeasons,
  };
}

/**
 * Episode row: wide still, bold title, muted date, "S1, E1 · 42m", two-line synopsis, and a check
 * circle. Tapping the row expands the synopsis and reveals "Watched up to here".
 */
/** The buttons and episode rows of a season, in the sizes they load in. */
function SeasonSkeleton() {
  return (
    <div className="skeleton-delay safe-x" aria-hidden="true">
      <div className="mt-5 flex gap-2">
        <Skeleton className="h-12 flex-1 rounded-full" />
        <Skeleton className="h-12 flex-1 rounded-full" />
      </div>
      <div className="card mt-12">
        {Array.from({ length: 6 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder list
          <div key={i} className="flex items-start gap-3 py-3 pr-4 pl-4">
            <Skeleton className="aspect-video w-20 shrink-0 rounded-xl sm:w-28" />
            <div className="flex flex-1 flex-col gap-2 pt-1">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="size-7 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EpisodeRow({
  episode,
  seasonNumber,
  watched,
  aired,
  next,
  linked,
  onToggle,
  onMarkUpTo,
}: {
  episode: Episode;
  seasonNumber: number;
  watched: boolean;
  aired: boolean;
  /** The next episode to watch in the series. */
  next: boolean;
  /** The episode a Continue link opened. */
  linked: boolean;
  onToggle: (watched: boolean) => void;
  onMarkUpTo: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Only a tick made here pops; episodes that were already watched render still.
  const [ticked, setTicked] = useState(false);
  const dateLine = episode.airDate
    ? aired
      ? formatDate(episode.airDate)
      : `Airs ${formatDate(episode.airDate)}`
    : 'Air date to be announced';
  const codeLine = [
    `S${seasonNumber}, E${episode.episodeNumber}`,
    formatRuntime(episode.runtimeMinutes),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li
      data-episode={episode.episodeNumber}
      className={cn(
        'transition-colors duration-200',
        watched && 'bg-[color-mix(in_srgb,var(--tint)_5%,transparent)]',
        linked && 'episode-arrival',
      )}
    >
      <div className="flex items-start gap-3 py-3 pr-2 pl-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="pressable flex min-w-0 items-start gap-3 text-left"
          >
            <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-xl bg-fill outline outline-1 -outline-offset-1 outline-(--image-outline) sm:w-28">
              {episode.stillUrl ? (
                <img
                  src={episode.stillUrl}
                  alt=""
                  loading="lazy"
                  className={cn('h-full w-full object-cover', watched && 'opacity-60')}
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-caption1 font-semibold text-label-secondary">
                  E{episode.episodeNumber}
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {next && <span className="text-caption1 font-semibold caps text-tint">Next up</span>}
              <span
                className={cn(
                  'wrap-break-word text-body font-semibold leading-snug',
                  watched || !aired ? 'text-label-secondary' : 'text-label',
                )}
              >
                {episode.name}
              </span>
              <span className="text-footnote text-label-secondary">{dateLine}</span>
              {episode.overview && (
                <span
                  className={cn(
                    'text-caption1 leading-normal text-label-secondary',
                    !open && 'line-clamp-2',
                  )}
                >
                  {episode.overview}
                </span>
              )}
              <span className="mt-0.5 flex items-center gap-2 text-caption1 text-label-secondary">
                <span>{codeLine}</span>
                <AudienceRating rating={episode.tmdbRating} size="small" showCount={false} />
              </span>
            </div>
          </button>
          {open && aired && (
            // Lines up with the episode text: still width (w-20, sm:w-28) plus the row gap (gap-3).
            <div className="mt-2 pl-[5.75rem] sm:pl-[7.75rem]">
              <Button
                variant="glass"
                onClick={onMarkUpTo}
                shape="pill"
                className="h-9 text-subheadline"
              >
                Watched up to here
              </Button>
            </div>
          )}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: a styled toggle button with checkbox semantics keeps the 44pt target and icon */}
        <button
          type="button"
          role="checkbox"
          aria-checked={watched}
          aria-label={
            aired
              ? `Episode ${episode.episodeNumber} watched`
              : `Episode ${episode.episodeNumber} not aired yet`
          }
          disabled={!aired && !watched}
          title={!aired && !watched ? 'Not aired yet' : undefined}
          onClick={() => {
            setTicked(!watched);
            onToggle(!watched);
          }}
          className={cn(
            'hit-target pressable flex shrink-0 items-center justify-center',
            watched ? 'text-tint' : aired ? 'text-label-tertiary' : 'text-label-quaternary',
          )}
        >
          {watched ? (
            <CheckCircle
              weight="fill"
              className={cn('size-7', ticked && 'check-pop')}
              aria-hidden="true"
            />
          ) : (
            <Circle className="size-7" aria-hidden="true" />
          )}
        </button>
      </div>
    </li>
  );
}
