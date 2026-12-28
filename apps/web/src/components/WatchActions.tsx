import { CheckCircle, Clock, PlayCircle, Plus, Star } from '@phosphor-icons/react';
import {
  formatEpisode,
  formatPlaytime,
  type LibraryItemDetail,
  RATING_MAX,
  todayLocalDateString,
  type WatchMutationResponse,
  watchVerb,
} from '@seen/shared';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { formatDate } from '../lib/format.js';
import {
  useDeleteWatchMutation,
  useLogWatchMutation,
  useUpdateWatchMutation,
} from '../lib/queries.js';
import type { SeriesStanding } from '../lib/seriesProgress.js';
import { toast } from '../lib/toast.js';
import { episodePath } from '../lib/trackEpisodes.js';
import { LogWatchSheet, type WatchTarget } from '../screens/LogWatchSheet.js';
import { standingText } from './Progress.js';
import { Button } from './ui/Button.js';
import { RatingRing } from './ui/Media.js';
import { RatingPicker } from './ui/RatingPicker.js';

export interface WatchActionsProps {
  target: WatchTarget;
  /** Library item detail when the title is in the library; undefined otherwise. */
  detail: LibraryItemDetail | undefined;
  /** True while the detail is still loading for a title known to be in the library. */
  loading?: boolean;
  onCreated?: (res: WatchMutationResponse) => void;
  /**
   * Series only: the owner's standing from ticks and logs, and the route prefix of the season
   * screens. When given, the primary button says where they are instead of whether a log exists.
   */
  series?: { standing: SeriesStanding; basePath: string } | null;
  /** Saves the title for later. Shown below the main actions until the title is started. */
  watchlist?: ReactNode;
}

/**
 * The primary interaction with a title. Not watched → one-tap "Mark as Watched" (today, unrated).
 * Watched → status with date, optional Rate action or the owner's badge, and quiet secondary actions.
 * For a series the button reflects the episodes: "Continue S2 E5" when behind, "Up to date" while
 * waiting for the next episode to air, "Watched" once every episode is seen.
 */
export function WatchActions({
  target,
  detail,
  loading = false,
  onCreated,
  series = null,
  watchlist,
}: WatchActionsProps) {
  const logWatch = useLogWatchMutation();
  const updateWatch = useUpdateWatchMutation();
  const deleteWatch = useDeleteWatchMutation();
  const navigate = useNavigate();
  const [logOpen, setLogOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const entries = detail?.entries ?? [];
  const latest = entries[0];
  const verb = watchVerb(target.mediaType);
  const progress = series?.standing.progress;
  const plays = detail?.plays ?? [];
  const status = progress
    ? progress.status
    : entries.length > 0 || plays.length > 0
      ? 'watched'
      : 'unwatched';
  const watched = status !== 'unwatched';
  const nextUp = progress?.nextUp ?? null;
  /** Season to open when behind: the next episode's, else the first season with something left. */
  const continueSeason =
    nextUp?.seasonNumber ??
    progress?.perSeason.find((s) => s.watchedAired < s.aired)?.seasonNumber ??
    1;

  const markWatched = async () => {
    try {
      const res = await logWatch.mutateAsync({
        mediaType: target.mediaType,
        tmdbId: target.tmdbId,
        watchedOn: todayLocalDateString(),
        rating: null,
        note: null,
        ...(target.mediaType === 'tv' ? { season: null } : {}),
      });
      toast({
        message: `${target.title} marked ${verb.past.toLowerCase()}`,
        action: {
          label: 'Undo',
          onPress: () => deleteWatch.mutate({ id: res.entry.id, item: res.item }, {}),
        },
      });
      onCreated?.(res);
    } catch {
      // Error surfaced below.
    }
  };

  /** Inline rating: saves on tap, then folds the strip away. */
  const rate = async (rating: number | null) => {
    if (!latest) return;
    try {
      await updateWatch.mutateAsync({ id: latest.id, body: { rating } });
      setSavedFlash(true);
      setTimeout(() => {
        setSavedFlash(false);
        setRateOpen(false);
      }, 450);
    } catch {
      // Error surfaced below.
    }
  };

  const error = logWatch.error ?? updateWatch.error ?? deleteWatch.error;
  const errorMessage =
    error instanceof ApiError
      ? error.isOffline
        ? 'You’re offline. Nothing was saved. Try again when you’re back online.'
        : error.message
      : error
        ? 'Couldn’t save. Try again in a moment.'
        : null;
  const ratedLabel = detail?.rating != null ? String(detail.rating) : null;

  return (
    <section className="flex w-full flex-col items-center gap-2" aria-label={`${verb.past} status`}>
      <div className="flex w-full max-w-md items-stretch justify-center gap-2">
        {!watched ? (
          <>
            <Button
              variant="filled"
              size="large"
              shape="pill"
              className="flex-1"
              loading={logWatch.isPending || loading}
              icon={<CheckCircle weight="bold" className="size-5" aria-hidden="true" />}
              onClick={() => void markWatched()}
            >
              Mark {verb.past}
            </Button>
            <Button
              variant="glass"
              size="large"
              shape="pill"
              aria-label="Log with details"
              icon={<Plus weight="bold" className="size-5" aria-hidden="true" />}
              onClick={() => setLogOpen(true)}
            >
              Log
            </Button>
          </>
        ) : (
          <>
            {status === 'behind' && series ? (
              <Button
                variant="filled"
                size="large"
                shape="pill"
                className="flex-1"
                icon={<PlayCircle weight="fill" className="size-5" aria-hidden="true" />}
                onClick={() =>
                  navigate(
                    nextUp
                      ? episodePath(series.basePath, nextUp)
                      : `${series.basePath}/season/${continueSeason}`,
                  )
                }
                aria-label={
                  nextUp
                    ? `Continue ${formatEpisode(nextUp)}, behind`
                    : `Continue season ${continueSeason}, behind`
                }
                data-status="behind"
              >
                Continue{nextUp ? ` ${formatEpisode(nextUp)}` : ''}
              </Button>
            ) : status === 'up_to_date' ? (
              <Button
                variant="filled"
                size="large"
                shape="pill"
                className="flex-1"
                icon={<Clock weight="fill" className="size-5" aria-hidden="true" />}
                onClick={() => setLogOpen(true)}
                aria-label="Up to date. Log a watch"
                data-status="up_to_date"
              >
                Up to date
              </Button>
            ) : (
              <Button
                variant="filled"
                size="large"
                shape="pill"
                className="flex-1"
                icon={<CheckCircle weight="fill" className="size-5" aria-hidden="true" />}
                onClick={() => setLogOpen(true)}
                aria-label={`${verb.past}. Log another ${verb.noun}`}
                data-status="watched"
              >
                {verb.past}
              </Button>
            )}
            {entries.length > 0 ? (
              <Button
                variant="glass"
                size="large"
                shape="pill"
                className={cn(rateOpen && 'ring-2 ring-tint/40')}
                icon={
                  detail?.rating != null ? (
                    <RatingRing value={(detail.rating / RATING_MAX) * 10} size={18} />
                  ) : (
                    <Star weight="bold" className="size-5" aria-hidden="true" />
                  )
                }
                onClick={() => setRateOpen((o) => !o)}
                aria-expanded={rateOpen}
                aria-controls="inline-rating"
                aria-label={
                  ratedLabel
                    ? `Your rating ${detail?.rating} out of ${RATING_MAX}. Change rating`
                    : 'Rate'
                }
              >
                {ratedLabel ?? 'Rate'}
              </Button>
            ) : (
              <Button
                variant="glass"
                size="large"
                shape="pill"
                aria-label="Log with details"
                icon={<Plus weight="bold" className="size-5" aria-hidden="true" />}
                onClick={() => setLogOpen(true)}
              >
                Log
              </Button>
            )}
          </>
        )}
      </div>

      {!watched && watchlist}

      {watched && entries.length > 0 && (
        <div id="inline-rating" className="disclosure w-full max-w-md" data-open={rateOpen}>
          <div inert={!rateOpen}>
            <div className="glass mt-1 flex flex-col items-center gap-1 rounded-[1.25rem] px-3 py-3 shadow-none">
              <RatingPicker
                compact
                label="Your rating"
                value={detail?.rating ?? null}
                onChange={(v) => void rate(v)}
                disabled={updateWatch.isPending}
              />
              <span className="text-caption1 text-label-secondary" aria-live="polite">
                {updateWatch.isPending ? 'Saving…' : savedFlash ? 'Saved' : 'Tap a number to rate'}
              </span>
            </div>
          </div>
        </div>
      )}

      {watched && (
        <p className="m-0 text-footnote text-label-secondary" data-testid="watch-standing">
          {series && progress
            ? status === 'watched' && latest
              ? `Watched ${formatDate(latest.watchedOn)} · ${progress.total} episodes`
              : standingText(series.standing)
            : latest
              ? `${verb.past} ${formatDate(latest.watchedOn)}${entries.length > 1 ? ` · ${entries.length} times` : ''}`
              : plays[0]
                ? `${verb.past} ${formatDate(plays[0].playedOn)} · ${formatPlaytime(plays.reduce((n, p) => n + p.minutes, 0))} on Steam`
                : verb.past}
          {/* Without a saved log the Log button above opens the same form. */}
          {entries.length > 0 && (
            <>
              <span className="text-label-tertiary">{'\u00a0· '}</span>
              <button
                type="button"
                onClick={() => setLogOpen(true)}
                className="pressable relative font-medium text-tint underline-offset-2 before:absolute before:-inset-x-2 before:-inset-y-[13px] before:content-[''] hover:underline"
              >
                Log another
              </button>
            </>
          )}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {errorMessage}
        </p>
      )}

      <LogWatchSheet
        open={logOpen}
        onOpenChange={setLogOpen}
        mode={{ kind: 'create' }}
        target={target}
        onSaved={onCreated}
      />
    </section>
  );
}
