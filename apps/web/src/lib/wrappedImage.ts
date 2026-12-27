import { formatPlaytime, type WrappedResponse, type WrappedTitle } from '@seen/shared';
import { plural } from './format.js';

/**
 * Draws the yearly summary as a picture for social apps, on the device: the page itself is private,
 * so a link to it would be of no use to anyone else.
 */

export type ShareFormat = 'story' | 'post';

interface Layout {
  width: number;
  height: number;
  /** Where the covers start. In a story, Instagram covers about 250px at the top and 340px below. */
  top: number;
  cover: number;
  year: number;
  /** Space between the blocks. */
  gap: number;
  row: number;
}

export const SHARE_LAYOUTS: Record<ShareFormat, Layout> = {
  story: { width: 1080, height: 1920, top: 256, cover: 340, year: 260, gap: 60, row: 66 },
  // 4:5 fills the feed on Instagram and on X.
  post: { width: 1080, height: 1350, top: 88, cover: 316, year: 220, gap: 58, row: 62 },
};

const LABEL = '#f5f5f7';
const SECONDARY = '#c4c4ca';
const BACKGROUND = '#0d0d0f';
const MARGIN = 96;
const LISTED = 3;

const listFormat = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** "24 movies, 40 series and 16 games so far". */
export function yearSummary({ totals, year }: WrappedResponse, today: string): string {
  const parts = [
    totals.movies > 0 && plural(totals.movies, 'movie'),
    totals.series > 0 && plural(totals.series, 'series', 'series'),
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
      value: String(totals.episodes),
      label: totals.episodes === 1 ? 'episode' : 'episodes',
    },
    totals.playMinutes > 0 && { value: formatPlaytime(totals.playMinutes), label: 'of games' },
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

async function loadPoster(url: string | null): Promise<ImageBitmap | null> {
  if (!url) return null;
  try {
    const res = await fetch(sharePosterUrl(url), { signal: AbortSignal.timeout(10_000) });
    return res.ok ? await createImageBitmap(await res.blob()) : null;
  } catch {
    return null;
  }
}

function drawCropped(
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

/** Blurs by scaling a tiny copy up in steps: canvas filters do not work in every Safari. */
function drawAmbient(ctx: CanvasRenderingContext2D, img: ImageBitmap, { width, height }: Layout) {
  let source: CanvasImageSource = img;
  for (const size of [8, 32, 128]) {
    const step = document.createElement('canvas');
    step.width = size;
    step.height = size;
    const s = step.getContext('2d');
    if (!s) return;
    s.imageSmoothingQuality = 'high';
    s.drawImage(source, 0, 0, size, size);
    source = step;
  }
  ctx.globalAlpha = 0.6;
  ctx.drawImage(source, 0, 0, width, height);
  ctx.globalAlpha = 1;
  const fade = ctx.createLinearGradient(0, 0, 0, height);
  fade.addColorStop(0, 'rgb(13 13 15 / 0.15)');
  fade.addColorStop(0.55, 'rgb(13 13 15 / 0.8)');
  fade.addColorStop(1, BACKGROUND);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);
}

function truncate(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > max) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

export async function drawWrapped(
  data: WrappedResponse,
  format: ShareFormat,
  today: string,
): Promise<Blob> {
  const layout = SHARE_LAYOUTS[format];
  const { width, height, gap } = layout;
  const center = width / 2;
  const inner = width - MARGIN * 2;
  const titles = yearCovers(data);
  const posters = await Promise.all(titles.map((t) => loadPoster(t.posterUrl)));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.imageSmoothingQuality = 'high';
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const font = (size: number, weight = 400) => {
    ctx.font = `${weight} ${size}px ${family}`;
  };

  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  const ambient = posters.find((p) => p !== null);
  if (ambient) drawAmbient(ctx, ambient, layout);

  // Covers, the favourite last so that it lies on top.
  const w = layout.cover;
  const h = w * 1.5;
  const places = [
    { x: 0, turn: 0, scale: 1 },
    { x: -0.6, turn: -8, scale: 0.85 },
    { x: 0.6, turn: 8, scale: 0.85 },
  ];
  for (let i = titles.length - 1; i >= 0; i--) {
    const place = places[i];
    if (!place) continue;
    const poster = posters[i];
    ctx.save();
    ctx.translate(center + place.x * w, layout.top + h / 2);
    ctx.rotate((place.turn * Math.PI) / 180);
    ctx.scale(place.scale, place.scale);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, w / 9);
    ctx.shadowColor = 'rgb(0 0 0 / 0.5)';
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = 24;
    ctx.fillStyle = '#232327';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    if (poster) drawCropped(ctx, poster, -w / 2, -h / 2, w, h);
    else {
      ctx.fillStyle = SECONDARY;
      ctx.textAlign = 'center';
      font(34, 600);
      ctx.fillText(truncate(ctx, titles[i]?.title ?? '', w - 48), 0, 0);
    }
    ctx.restore();
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = LABEL;
  font(layout.year, 700);
  // Digits stand about 0.72 of the font size above their baseline.
  let y = layout.top + h + gap + layout.year * 0.72;
  ctx.fillText(String(data.year), center, y);

  const summary = yearSummary(data, today);
  let size = 46;
  do font(size, 600);
  while (ctx.measureText(summary).width > inner && --size > 24);
  y += gap + 14;
  ctx.fillText(summary, center, y);

  y += gap + 52;
  const stats = shareStats(data);
  const column = inner / stats.length;
  stats.forEach((s, i) => {
    const x = MARGIN + column * (i + 0.5);
    ctx.fillStyle = LABEL;
    font(64, 700);
    ctx.fillText(s.value, x, y, column - 16);
    ctx.fillStyle = SECONDARY;
    font(30);
    ctx.fillText(s.label, x, y + 44, column - 16);
  });

  if (data.favourites.length > 0) {
    y += 44 + gap + 34;
    data.favourites.slice(0, LISTED).forEach((t, i) => {
      const line = y + i * layout.row;
      font(38);
      ctx.fillStyle = SECONDARY;
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), MARGIN, line);
      ctx.textAlign = 'right';
      ctx.fillText(`${t.rating}/10`, width - MARGIN, line);
      ctx.textAlign = 'left';
      ctx.fillStyle = LABEL;
      font(38, 600);
      ctx.fillText(truncate(ctx, t.title, inner - 200), MARGIN + 56, line);
    });
    y += (LISTED - 1) * layout.row;
  }

  // TMDB asks for credit wherever its images appear.
  ctx.textAlign = 'center';
  ctx.fillStyle = SECONDARY;
  font(24);
  const sources = [
    titles.some((t) => t.mediaType !== 'game') && 'TMDB',
    titles.some((t) => t.mediaType === 'game') && 'IGDB',
  ].filter((s): s is string => Boolean(s));
  ctx.fillText(`Tracked with Seen · Artwork from ${sources.join(' and ')}`, center, y + gap + 8);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No image'))),
      'image/jpeg',
      0.92,
    ),
  );
}
