import { BlossomCarousel } from '@blossom-carousel/react';
import { type LibraryItemSummary, todayLocalDateString } from '@seen/shared';
import { Link } from 'react-router';
import { seasonsToWatch } from '../lib/homeShelves.js';
import { posterKey } from '../lib/preview.js';
import { episodePath } from '../lib/trackEpisodes.js';
import { AudienceRating, Poster } from './ui/Media.js';
import { ShelfHeader } from './ui/PosterRow.js';

/**
 * Seasons that came out, or are about to, for series the owner finished and left. Small posters
 * without actions: an invitation, quieter than the Continue watching cards above it.
 */
export function NewSeasonsShelf({
  items,
  today = todayLocalDateString(),
}: {
  items: LibraryItemSummary[];
  today?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section className="mb-6" aria-label="New seasons" data-testid="new-seasons">
      <ShelfHeader title="New seasons" />
      <BlossomCarousel
        as="ul"
        className="no-scrollbar -my-2 mx-0 flex snap-x list-none gap-3 overflow-x-auto px-margin py-2 [scroll-padding-inline:var(--spacing-margin)] md:px-[var(--spacing-margin-wide)] md:[scroll-padding-inline:var(--spacing-margin-wide)]"
      >
        {items.map((item) => {
          const { label, rating, detail, next } = seasonsToWatch(item, today);
          const base = `/library/${item.id}`;
          return (
            <li key={item.id} className="w-36 shrink-0 snap-start">
              <Link
                to={next ? episodePath(base, next) : base}
                className="pressable poster-hover flex flex-col gap-1.5 rounded-card no-underline"
              >
                <Poster src={item.posterUrl} shared={posterKey(item)} alt={item.title} decorative />
                <span className="flex flex-col">
                  <span
                    className="truncate text-footnote font-semibold text-label"
                    title={item.title}
                  >
                    {item.title}
                  </span>
                  <span className="flex items-center justify-between gap-2 text-footnote tabular-nums text-label-secondary">
                    {label}
                    <AudienceRating
                      rating={{ average: rating, count: 0 }}
                      size="small"
                      showCount={false}
                    />
                  </span>
                  <span className="truncate text-caption1 tabular-nums text-label-secondary">
                    {detail}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </BlossomCarousel>
    </section>
  );
}
