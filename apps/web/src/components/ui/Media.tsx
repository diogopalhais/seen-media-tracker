import { ImageBroken } from '@phosphor-icons/react';
import { type MediaType, RATING_MAX, type TmdbRating as TmdbRatingValue } from '@seen/shared';
import { useState } from 'react';
import { cn } from '../../lib/cn.js';
import { mediaKind } from '../../lib/mediaKinds.js';

/**
 * The owner's own rating (1–10): the same ring as the people's rating. A muted "You" label in front
 * tells the two apart side by side; omit it where the context already says the rating is the owner's.
 */
export function RatingBadge({
  rating,
  className,
  size = 'small',
  showLabel = true,
}: {
  rating: number | null;
  className?: string;
  size?: 'regular' | 'small';
  showLabel?: boolean;
}) {
  if (rating === null) return null;
  return (
    <span
      role="img"
      aria-label={`Your rating ${rating} out of ${RATING_MAX}`}
      className={cn(
        'inline-flex items-center gap-1 tabular-nums',
        size === 'small' ? 'text-caption1' : 'text-footnote',
        className,
      )}
    >
      {showLabel && <span className="text-label-secondary">You</span>}
      <RatingRing value={(rating / RATING_MAX) * 10} size={size === 'small' ? 13 : 15} />
      <span className="font-semibold text-label">{rating}</span>
    </span>
  );
}

/** Inline "Movie" / "TV" / "Game" tag: glyph, word and the kind's accent. */
export function MediaTypeBadge({
  mediaType,
  className,
}: {
  mediaType: MediaType;
  className?: string;
}) {
  const kind = mediaKind(mediaType);
  const Icon = kind.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border border-card-border bg-bg-grouped-secondary px-1.5 py-[2px] text-caption1 font-semibold caps',
        kind.textClass,
        className,
      )}
    >
      <Icon weight="fill" className="size-3" aria-hidden="true" />
      {mediaType === 'tv' ? kind.short : kind.label}
    </span>
  );
}

/**
 * Corner glyph for a poster in a mixed grid: the kind's icon on a dark glass disc, in its accent.
 * Announces the kind to assistive tech; hidden where every poster is the same kind.
 */
export function MediaTypeGlyph({
  mediaType,
  className,
}: {
  mediaType: MediaType;
  className?: string;
}) {
  const kind = mediaKind(mediaType);
  const Icon = kind.icon;
  return (
    <span
      role="img"
      aria-label={kind.label}
      data-kind={mediaType}
      className={cn(
        'on-artwork absolute bottom-2 left-2 flex size-6 items-center justify-center rounded-full border border-white/10 bg-black/55 shadow-sm backdrop-blur-md',
        kind.textClass,
        className,
      )}
    >
      <Icon weight="fill" className="size-3.5" aria-hidden="true" />
    </span>
  );
}

export interface PosterProps {
  src: string | null;
  alt: string;
  className?: string;
  sizes?: string;
  /** Corner radius class. Nested inside a padded card, pass the card radius minus its inset. */
  radius?: string;
  /** Hide from assistive tech where the title is already read next to the poster (cards, hero). */
  decorative?: boolean;
  /** Names the title (`posterKey`), so the poster can travel between a card and its page. */
  shared?: string | undefined;
  /** The poster at the top of a title or season page. */
  hero?: boolean;
}

/** 2:3 poster with a placeholder while loading and when TMDB has no artwork (or offline). */
export function Poster({
  src,
  alt,
  className,
  radius = 'rounded-card',
  decorative = false,
  shared,
  hero = false,
}: PosterProps) {
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed;
  return (
    <div
      data-poster={shared}
      data-hero={hero || undefined}
      aria-hidden={decorative || undefined}
      className={cn(
        'relative aspect-[2/3] overflow-hidden bg-fill outline outline-1 -outline-offset-1 outline-(--image-outline)',
        radius,
        className,
      )}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt}
          loading={hero ? 'eager' : 'lazy'}
          decoding={hero ? 'sync' : 'async'}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-0.5 p-1 text-center text-label-secondary"
          role="img"
          aria-label={alt}
        >
          <ImageBroken className="size-7" aria-hidden="true" />
          <span className="line-clamp-3 text-caption2 leading-[1.4]">{alt}</span>
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="fade-enter mx-auto flex max-w-xs flex-col items-center gap-1 px-margin py-8 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-fill text-label-secondary [&>svg]:size-8">
        {icon}
      </div>
      <h3 className="display m-0 text-title3">{title}</h3>
      <p className="m-0 text-subheadline leading-relaxed text-label-secondary">{message}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/**
 * Wide header image that fades into the grouped background, with the children (poster row) pulled up
 * over its lower edge. If the image is missing or fails to load, children render normally.
 */
export function Backdrop({
  src,
  ambientSrc,
  layout = 'row',
  pending = false,
  children,
}: {
  src: string | null;
  /** Artwork used for the blurred ambient tint when there is no backdrop (usually the poster). */
  ambientSrc?: string | null;
  /** `row`: poster beside text pulled over the backdrop's edge. `hero`: centred content over a taller fade. */
  layout?: 'row' | 'hero';
  /** The backdrop is still loading: keep its place, so the content does not move when it arrives. */
  pending?: boolean | undefined;
  children: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  const ambient = show ? (src as string) : (ambientSrc ?? null);
  return (
    <div className="relative">
      {ambient && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="ambient" style={{ backgroundImage: `url("${ambient}")` }} />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-bg-grouped" />
        </div>
      )}
      {pending && !show && <div className="aspect-[4/3] max-h-80 w-full sm:aspect-[16/9]" />}
      {show && (
        <div
          className={cn(
            'fade-enter relative w-full overflow-hidden',
            layout === 'row' && 'grain',
            layout === 'hero'
              ? 'aspect-[4/3] max-h-80 sm:aspect-[16/9] [mask-image:linear-gradient(to_bottom,black_35%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,black_35%,transparent_100%)]'
              : 'aspect-[16/9] max-h-64',
          )}
        >
          <img
            src={src as string}
            alt=""
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
          <div
            className={cn(
              'absolute inset-0',
              layout === 'hero'
                ? 'bg-black/10'
                : 'bg-gradient-to-b from-black/10 via-transparent to-bg-grouped',
            )}
          />
        </div>
      )}
      <div
        className={cn(
          'relative safe-x',
          layout === 'hero'
            ? show || pending
              ? '-mt-44'
              : 'pt-6'
            : cn('flex gap-4', show ? '-mt-20' : 'pt-6'),
        )}
      >
        {children}
      </div>
    </div>
  );
}

const compactCount = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Score bands on the 0–10 scale, highest first. Same cut-offs Konsensus uses on its 0–100 scale. */
const RATING_TIERS = [
  { tier: 'excellent', min: 8.5 },
  { tier: 'good', min: 7 },
  { tier: 'average', min: 5.5 },
  { tier: 'poor', min: 4 },
  { tier: 'bad', min: 0 },
] as const;

export type RatingTier = (typeof RATING_TIERS)[number]['tier'];

export function ratingTier(average: number): RatingTier {
  return RATING_TIERS.find((t) => average >= t.min)?.tier ?? 'bad';
}

/**
 * Small ring that fills clockwise to the score (0–10) in the score band's colour, over a faint track
 * of the same colour. Decorative: the caller labels the score.
 */
export function RatingRing({
  value,
  size = 16,
  className,
}: {
  value: number;
  /** Diameter in px. */
  size?: number;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, value * 10));
  return (
    <svg
      viewBox="0 0 44 44"
      width={size}
      height={size}
      aria-hidden="true"
      data-tier={ratingTier(value)}
      className={cn('rating-ring shrink-0', className)}
    >
      <circle cx="22" cy="22" r="17" pathLength={100} className="rating-ring-track" />
      <circle
        cx="22"
        cy="22"
        r="17"
        pathLength={100}
        strokeDasharray={`${pct} 100`}
        className="rating-ring-fill"
      />
    </svg>
  );
}

/**
 * People's rating (TMDB community average out of 10, plus votes): a ring in the score band's colour
 * beside the number. Unlabelled: TMDB is the only source, and its attribution lives in Settings.
 */
export function AudienceRating({
  rating,
  className,
  showCount = true,
  size = 'regular',
}: {
  rating: TmdbRatingValue;
  className?: string;
  showCount?: boolean;
  size?: 'regular' | 'small';
}) {
  if (rating.average === null) return null;
  return (
    <span
      role="img"
      aria-label={`People’s rating ${rating.average.toFixed(1)} out of 10${rating.count > 0 ? ` from ${rating.count} votes` : ''}`}
      className={cn(
        'inline-flex items-center gap-1 tabular-nums text-label-secondary',
        size === 'small' ? 'text-caption1' : 'text-footnote',
        className,
      )}
    >
      <RatingRing value={rating.average} size={size === 'small' ? 13 : 15} />
      <span className="font-semibold text-label">{rating.average.toFixed(1)}</span>
      {showCount && rating.count > 0 && <span>· {compactCount.format(rating.count)}</span>}
    </span>
  );
}
