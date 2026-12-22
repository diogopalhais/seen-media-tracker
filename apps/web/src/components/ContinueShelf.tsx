import { BlossomCarousel } from '@blossom-carousel/react';
import { formatEpisode, type LibraryItemSummary, todayLocalDateString } from '@seen/shared';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { cn } from '../lib/cn.js';
import { formatRelativeDate } from '../lib/format.js';
import { posterKey } from '../lib/preview.js';
import { episodePath, useTrackEpisodes } from '../lib/trackEpisodes.js';
import { MarkWatchedButton, useConfirmHold } from './MarkWatchedButton.js';
import { ProgressBar } from './Progress.js';
import { Poster } from './ui/Media.js';
import { ShelfHeader } from './ui/PosterRow.js';

/** "New today", "Airs tomorrow", or null when nothing is recent or scheduled. */
export function airingNote(item: LibraryItemSummary, today: string): string | null {
  const release = item.release;
  if (!release?.episode.airDate) return null;
  const when = formatRelativeDate(release.episode.airDate, today);
  return release.kind === 'new_episode' ? `New ${when}` : `Airs ${when}`;
}

/**
 * Keeps cards where they are while the shelf is on screen. The API sorts by last activity, so
 * without this every tick would move the card away from under the finger.
 */
function useStableOrder(items: LibraryItemSummary[]): LibraryItemSummary[] {
  const order = useRef(new Map<string, number>());
  for (const i of items) if (!order.current.has(i.id)) order.current.set(i.id, order.current.size);
  const rank = (i: LibraryItemSummary) => order.current.get(i.id) ?? 0;
  return [...items].sort((a, b) => rank(a) - rank(b));
}

function ContinueCard({
  latest,
  today,
  updatedAt,
}: {
  latest: LibraryItemSummary;
  today: string;
  updatedAt: number;
}) {
  const [item, hold] = useConfirmHold(latest);
  const { mark } = useTrackEpisodes(item.tmdbId, item.id);
  const [markedAt, setMarkedAt] = useState<number | null>(null);
  const progress = item.progress;
  // Without a next episode the card shows the one from the release: caught up and waiting for it to
  // air, or a new episode of a series whose standing is unknown.
  const next = progress?.nextUp ?? item.release?.episode;
  if (!next) return null;
  const exact = Boolean(progress?.nextUp && progress.exact);
  const waiting = progress?.status === 'up_to_date';
  const code = formatEpisode(next);
  const note = airingNote(item, today);
  const detail = [exact ? `${progress?.behind} left` : null, note].filter(Boolean).join(' · ');
  return (
    <div className="card flex w-[18.5rem] items-center overflow-hidden pr-1.5">
      <Link
        // Without an exact count the next episode is a guess, so open the series instead.
        to={exact ? episodePath(`/library/${item.id}`, next) : `/library/${item.id}`}
        aria-label={`Continue ${item.title}${exact ? `, ${code}` : ''}`}
        className="pressable focus-inset flex min-w-0 flex-1 items-center gap-3 rounded-list py-3 pl-3 pr-1 no-underline hover:bg-fill-secondary"
        data-testid="continue-card"
      >
        <Poster
          src={item.posterUrl}
          shared={posterKey(item)}
          alt=""
          decorative
          className="w-14 shrink-0"
          radius="rounded-[7px]"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-subheadline font-semibold text-label" title={item.title}>
            {item.title}
          </span>
          <span
            // Remounts per episode, so the change after a tick is visible.
            key={code}
            className={cn(
              'fade-enter display text-title3 leading-tight tabular-nums',
              waiting ? 'text-label-secondary' : 'text-label',
            )}
          >
            {exact || !progress?.nextUp ? code : 'New episodes'}
          </span>
          <span className="mt-0.5 truncate text-footnote tabular-nums text-label-secondary">
            {detail || 'Next episode'}
          </span>
          {exact && progress && (
            <ProgressBar
              className="mt-2"
              value={progress.aired - progress.behind}
              max={progress.aired}
            />
          )}
        </span>
      </Link>
      {exact && (
        <MarkWatchedButton
          label={`Mark ${item.title} ${code} watched`}
          // Hold the tick until the list has been fetched again and shows the following episode.
          held={markedAt !== null && updatedAt < markedAt}
          onMark={() => {
            hold();
            setMarkedAt(Date.now());
            void mark([next], `${code} watched · ${item.title}`).then((ok) => {
              if (!ok) setMarkedAt(null);
            });
          }}
        />
      )}
    </div>
  );
}

/**
 * Series being watched: tap to open the next episode, or tick it here. One that is caught up stays,
 * and says when its next episode airs.
 */
export function ContinueShelf({
  items,
  updatedAt,
  today = todayLocalDateString(),
}: {
  items: LibraryItemSummary[];
  /** When the items were fetched (ms). */
  updatedAt: number;
  today?: string;
}) {
  const ordered = useStableOrder(items);
  if (ordered.length === 0) return null;
  return (
    <section className="mb-6" aria-label="Continue watching" data-testid="continue-shelf">
      <ShelfHeader title="Continue watching" />
      <BlossomCarousel
        as="ul"
        className="no-scrollbar -my-2 mx-0 flex snap-x list-none gap-3 overflow-x-auto px-margin py-2 [scroll-padding-inline:var(--spacing-margin)] md:px-[var(--spacing-margin-wide)] md:[scroll-padding-inline:var(--spacing-margin-wide)]"
      >
        {ordered.map((item) => (
          <li key={item.id} className="shrink-0 snap-start">
            <ContinueCard latest={item} today={today} updatedAt={updatedAt} />
          </li>
        ))}
      </BlossomCarousel>
    </section>
  );
}
