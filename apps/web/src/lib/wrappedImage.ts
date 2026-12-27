import { formatPlaytime, type WrappedResponse, type WrappedTitle } from '@seen/shared';
import { plural } from './format.js';

/**
 * Draws the yearly summary as a picture for social apps, on the device: the page itself is private,
 * so a link to it would be of no use to anyone else.
 */

export type ShareFormat = 'story' | 'post';

/** 4:5 fills the feed on Instagram and on X. */
export const SHARE_LAYOUTS: Record<ShareFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
};

const LISTED = 3;

const listFormat = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** "24 movies, 40 series and 16 games so far". */
export function yearSummary(
  { totals, year }: WrappedResponse,
  today: string,
  noun: 'series' | 'shows' = 'series',
): string {
  const parts = [
    totals.movies > 0 && plural(totals.movies, 'movie'),
    totals.series > 0 && plural(totals.series, noun === 'shows' ? 'show' : 'series', noun),
    totals.games > 0 && plural(totals.games, 'game'),
  ].filter((p): p is string => Boolean(p));
  return listFormat.format(parts) + (today.startsWith(String(year)) ? ' so far' : '');
}

/** The titles whose covers stand for the year: the favourites, or the first title without ratings. */
export function yearCovers(data: WrappedResponse): WrappedTitle[] {
  if (data.favourites.length > 0) return data.favourites.slice(0, LISTED);
  return data.first ? [data.first] : [];
}

/** At most four numbers, in the order of the page. */
export function shareStats({ totals }: WrappedResponse): { value: string; label: string }[] {
  return [
    totals.movieMinutes > 0 && { value: formatPlaytime(totals.movieMinutes), label: 'of movies' },
    totals.episodes > 0 && {
      value: totals.episodes.toLocaleString('en-GB'),
      label: totals.episodes === 1 ? 'episode' : 'episodes',
    },
    totals.playMinutes > 0 && { value: formatPlaytime(totals.playMinutes), label: 'on Steam' },
    { value: String(totals.days), label: totals.days === 1 ? 'active day' : 'active days' },
  ].filter((s): s is { value: string; label: string } => Boolean(s));
}

/**
 * A larger poster than the page uses. The query keeps it apart from the page's own copy, which the
 * service worker may hold as an opaque response that a canvas cannot read.
 */
export function sharePosterUrl(url: string): string {
  return `${url.replace('/t/p/w342/', '/t/p/w780/')}?share`;
}

export type PosterLoader = (url: string | null) => Promise<ImageBitmap | null>;

/** Loads each poster once for a whole set of pictures. */
export function posterLoader(): PosterLoader {
  const loaded = new Map<string, Promise<ImageBitmap | null>>();
  return (url) => {
    if (!url) return Promise.resolve(null);
    const known = loaded.get(url) ?? loadPoster(url);
    loaded.set(url, known);
    return known;
  };
}

async function loadPoster(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(sharePosterUrl(url), { signal: AbortSignal.timeout(10_000) });
    return res.ok ? await createImageBitmap(await res.blob()) : null;
  } catch {
    return null;
  }
}

export function drawCropped(
  ctx: CanvasRenderingContext2D,
  img: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

export function truncate(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > max) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

export interface Surface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** The app's own font. */
  base: string;
  /** Sets the font: size in px, weight, and optionally another family. */
  font: (size: number, weight?: number, family?: string) => void;
}

export function createSurface({ width, height }: { width: number; height: number }): Surface {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.imageSmoothingQuality = 'high';
  const base = getComputedStyle(document.body).fontFamily || 'sans-serif';
  return {
    canvas,
    base,
    ctx,
    font: (size, weight = 400, family = base) => {
      ctx.font = `${weight} ${size}px ${family}`;
    },
  };
}

export function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No image'))),
      'image/jpeg',
      0.92,
    ),
  );
}

/** TMDB asks for credit wherever its images appear. */
export function creditLine(artwork: { mediaType: WrappedTitle['mediaType'] }[]): string {
  const sources = [
    artwork.some((t) => t.mediaType !== 'game') && 'TMDB',
    artwork.some((t) => t.mediaType === 'game') && 'IGDB',
  ].filter((s): s is string => Boolean(s));
  return sources.length > 0 ? `Artwork from ${sources.join(' and ')}` : '';
}
