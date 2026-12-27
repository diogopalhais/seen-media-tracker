import { formatPlaytime, type WrappedResponse, type WrappedTitle } from '@seen/shared';
import { plural } from './format.js';
import {
  BACKGROUND,
  createSurface,
  creditLine,
  drawCropped,
  drawWrapped,
  LABEL,
  type PosterLoader,
  SECONDARY,
  SHARE_LAYOUTS,
  type ShareFormat,
  type Surface,
  toJpeg,
  truncate,
} from './wrappedImage.js';
import { type Constellation, SIGNS, signReason, stampsFor } from './wrappedStory.js';

/**
 * The set of pictures to share. Every slide except the summary is drawn in a box of 1080 × 1210,
 * which fits both a post and the part of a story that Instagram leaves uncovered.
 */

const WIDTH = 1080;
const BOX_TOP: Record<ShareFormat, number> = { story: 305, post: 70 };
const CENTER = WIDTH / 2;
const MARGIN = 90;
const INNER = WIDTH - MARGIN * 2;
const FOOTER = 1192;
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const ACCENT = '#1a8cff';
const PAPER = '#f4ecdd';
const INK = '#2a2320';

export type SlideId =
  | 'summary'
  | 'sign'
  | 'favourites'
  | 'habits'
  | 'series'
  | 'games'
  | 'months'
  | 'ticket'
  | 'receipt'
  | 'marquee';

export interface Slide {
  id: SlideId;
  label: string;
}

const ROWS = 5;

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The slides this year has the data for, in the order to post them. */
export function slidesFor(data: WrappedResponse): Slide[] {
  const slides: (Slide | false)[] = [
    { id: 'summary', label: 'Summary' },
    data.sign !== null && { id: 'sign', label: 'Sign' },
    data.favourites.length >= 3 && { id: 'favourites', label: 'Favourites' },
    stampsFor(data).length >= 2 && { id: 'habits', label: 'Habits' },
    data.topSeries.length >= 3 && { id: 'series', label: 'Series' },
    data.topGames.length >= 3 && { id: 'games', label: 'Games' },
    data.months.filter((n) => n > 0).length >= 2 && { id: 'months', label: 'Months' },
    { id: 'ticket', label: 'Ticket' },
    { id: 'receipt', label: 'Receipt' },
    data.favourites.length >= 3 && { id: 'marquee', label: 'Marquee' },
  ];
  return slides.filter((s): s is Slide => Boolean(s));
}

interface Page extends Surface {
  data: WrappedResponse;
  load: PosterLoader;
  /** Fills the whole picture, behind the box. */
  background: (fill: string | CanvasGradient) => void;
  height: number;
  top: number;
}

/** Repeatable scatter, so the same slide looks the same every time. */
function random(seed: number): () => number {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

function text(
  { ctx }: Page,
  value: string,
  x: number,
  y: number,
  fill: string,
  align: CanvasTextAlign = 'center',
  max?: number,
) {
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(max ? truncate(ctx, value, max) : value, x, y);
}

/** Breaks text into at most `limit` lines; the last one is cut short when it does not fit. */
function wrap({ ctx }: Page, value: string, max: number, limit: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max && lines.length < limit - 1) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(truncate(ctx, line, max));
  return lines;
}

/** The largest size up to `size` at which the text fits. */
function fitText(p: Page, value: string, size: number, weight: number, max: number, min = 32) {
  let n = size;
  do p.font(n, weight);
  while (p.ctx.measureText(value).width > max && --n > min);
  return n;
}

function footer(p: Page, artwork: WrappedTitle[] = [], fill = SECONDARY) {
  p.font(24);
  text(p, creditLine(artwork), CENTER, FOOTER, fill);
}

function heading(p: Page, value: string) {
  fitText(p, value, 68, 700, INNER);
  text(p, value, CENTER, 66, LABEL);
}

async function poster(p: Page, title: WrappedTitle, x: number, y: number, w: number, h: number) {
  const { ctx } = p;
  const image = await p.load(title.posterUrl);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, w / 10);
  ctx.fillStyle = '#2b2b30';
  ctx.fill();
  ctx.clip();
  if (image) drawCropped(ctx, image, x, y, w, h);
  else {
    p.font(Math.max(18, w / 11), 600);
    text(p, title.title, x + w / 2, y + h / 2, SECONDARY, 'center', w - 16);
  }
  ctx.restore();
}

function nightSky(p: Page, hue: number) {
  const { ctx } = p;
  const sky = ctx.createLinearGradient(0, -p.top, 0, p.height - p.top);
  sky.addColorStop(0, `hsl(${hue} 45% 7%)`);
  sky.addColorStop(1, `hsl(${hue} 48% 19%)`);
  p.background(sky);
  const next = random(hue + 7);
  for (let i = 0; i < 200; i++) {
    const x = next() * WIDTH;
    const y = next() * p.height - p.top;
    // Behind words, a star reads as a stray full stop.
    if ((y > 770 && y < 1210) || (y > 0 && y < 60)) continue;
    ctx.globalAlpha = 0.12 + next() * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 1 + next() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawConstellation({ ctx }: Page, sign: Constellation, x: number, y: number, size: number) {
  const at = (i: number): [number, number] => {
    const [sx, sy] = sign.stars[i] ?? [0, 0];
    return [x + (sx / 100) * size, y + (sy / 100) * size];
  };
  ctx.strokeStyle = 'rgb(255 255 255 / 0.45)';
  ctx.lineWidth = 3;
  for (const [a, b] of sign.lines) {
    ctx.beginPath();
    ctx.moveTo(...at(a));
    ctx.lineTo(...at(b));
    ctx.stroke();
  }
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgb(255 255 255 / 0.9)';
  ctx.shadowBlur = 24;
  sign.stars.forEach((_, i) => {
    ctx.beginPath();
    ctx.arc(...at(i), i % 3 === 0 ? 11 : 7, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** Uneven bars, like the code on a real stub. */
function barcode({ ctx }: Page, x: number, y: number, w: number, h: number, fill: string) {
  const next = random(2026);
  ctx.fillStyle = fill;
  let at = x;
  while (at < x + w) {
    const bar = 3 + Math.floor(next() * 3) * 3;
    ctx.fillRect(at, y, Math.min(bar, x + w - at), h);
    at += bar + 4 + Math.floor(next() * 3) * 3;
  }
}

function drawSign(p: Page) {
  const { data } = p;
  if (!data.sign) return;
  const sign = SIGNS[data.sign.id];
  nightSky(p, sign.hue);
  p.font(34, 600);
  text(p, `My sign for ${data.year}`, CENTER, 44, SECONDARY);
  drawConstellation(p, sign, CENTER - 310, 110, 620);
  fitText(p, sign.name, 92, 700, INNER);
  text(p, sign.name, CENTER, 870, LABEL);
  p.font(44, 600);
  wrap(p, sign.line, INNER, 2).forEach((line, i) => {
    text(p, line, CENTER, 956 + i * 56, LABEL);
  });
  p.font(34);
  text(p, signReason(data), CENTER, 1096, SECONDARY, 'center', INNER);
  footer(p);
}

async function drawFavourites(p: Page) {
  const [first, ...rest] = p.data.favourites.slice(0, 5);
  if (!first) return;
  heading(p, `My favourites of ${p.data.year}`);
  await poster(p, first, CENTER - 180, 116, 360, 540);
  p.font(46, 700);
  text(p, first.title, CENTER, 718, LABEL, 'center', INNER);
  p.font(34);
  text(p, `${first.rating}/10`, CENTER, 766, SECONDARY);
  const w = 190;
  const gap = 46;
  const left = CENTER - (rest.length * w + (rest.length - 1) * gap) / 2;
  for (const [i, t] of rest.entries()) {
    const x = left + i * (w + gap);
    await poster(p, t, x, 812, w, 285);
    p.font(28);
    text(p, `${i + 2}  ·  ${t.rating}/10`, x + w / 2, 1136, SECONDARY);
  }
  footer(p, [first, ...rest]);
}

async function drawRanking(
  p: Page,
  title: string,
  titles: WrappedTitle[],
  amount: (t: WrappedTitle) => number,
  label: (t: WrappedTitle) => string,
) {
  const shown = titles.slice(0, ROWS);
  const max = Math.max(...shown.map(amount));
  heading(p, title);
  for (const [i, t] of shown.entries()) {
    const y = 126 + i * 206;
    p.font(44, 700);
    text(p, String(i + 1), MARGIN + 14, y + 106, SECONDARY);
    await poster(p, t, MARGIN + 60, y, 120, 180);
    const x = MARGIN + 216;
    const room = WIDTH - MARGIN - x;
    p.font(42, 600);
    text(p, t.title, x, y + 62, LABEL, 'left', room);
    p.font(32);
    text(p, label(t), x, y + 108, SECONDARY, 'left');
    p.ctx.fillStyle = i === 0 ? ACCENT : '#6b6b71';
    p.ctx.beginPath();
    p.ctx.roundRect(x, y + 134, Math.max(12, (amount(t) / max) * room), 16, [0, 8, 8, 0]);
    p.ctx.fill();
  }
  footer(p, shown);
}

function drawMonths(p: Page) {
  const { months, year } = p.data;
  const max = Math.max(...months);
  const busiest = months.indexOf(max);
  heading(p, `${MONTHS[busiest]} did the most`);
  p.font(34);
  text(p, `Titles I watched or played each month of ${year}`, CENTER, 120, SECONDARY);
  const slot = INNER / 12;
  const base = 1050;
  months.forEach((n, i) => {
    const x = MARGIN + slot * i;
    const h = (n / max) * 780;
    if (n > 0) {
      p.ctx.fillStyle = i === busiest ? ACCENT : '#6b6b71';
      p.ctx.beginPath();
      p.ctx.roundRect(x + 10, base - h, slot - 20, h, [10, 10, 0, 0]);
      p.ctx.fill();
      p.font(32, i === busiest ? 700 : 400);
      text(p, String(n), x + slot / 2, base - h - 18, i === busiest ? LABEL : SECONDARY);
    }
    p.font(30);
    text(p, MONTHS[i]?.[0] ?? '', x + slot / 2, base + 48, SECONDARY);
  });
  footer(p);
}

const STAMP_INKS = ['#a3283a', '#1f5c8c', '#2f6b45', '#7a4a12'];
const STAMP_TURNS = [-3, 2, -1.5, 3];

function drawHabits(p: Page) {
  const { ctx } = p;
  p.background(PAPER);
  p.font(68, 700);
  text(p, `How I watched ${p.data.year}`, CENTER, 66, INK);
  const stamps = stampsFor(p.data).slice(0, 4);
  const step = 262;
  const start = 130 + ((4 - stamps.length) * step) / 2;
  stamps.forEach((stamp, i) => {
    const ink = STAMP_INKS[i % STAMP_INKS.length] ?? INK;
    const w = 820;
    const h = 214;
    ctx.save();
    ctx.translate(CENTER + (i % 2 === 0 ? -24 : 24), start + i * step + h / 2);
    ctx.rotate(((STAMP_TURNS[i] ?? 0) * Math.PI) / 180);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 26);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 13, -h / 2 + 13, w - 26, h - 26, 16);
    ctx.stroke();
    const name = stamp.name.toUpperCase();
    p.font(31, 500);
    const lines = wrap(p, stamp.line, w - 110, 2);
    const shift = lines.length === 1 ? 12 : -8;
    fitText(p, name, 60, 800, w - 90);
    text(p, name, 0, -14 + shift, ink);
    p.font(31, 500);
    lines.forEach((line, n) => {
      text(p, line, 0, 38 + shift + n * 40, ink);
    });
    ctx.restore();
  });
  footer(p, [], '#6d6258');
}

function drawTicket(p: Page) {
  const { ctx, data } = p;
  p.background('#7b1e2c');
  const x = 130;
  const w = WIDTH - x * 2;
  const h = 1110;
  const tear = 800;
  // One shape with the notches cut out, so the background shows through them.
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x + w, 0);
  ctx.lineTo(x + w, tear - 34);
  ctx.arc(x + w, tear, 34, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w, h);
  ctx.lineTo(x, h);
  ctx.lineTo(x, tear + 34);
  ctx.arc(x, tear, 34, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgb(42 35 32 / 0.45)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(x + 48, tear);
  ctx.lineTo(x + w - 48, tear);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#7b1e2c';
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 32, 32, w - 64, tear - 96);

  p.font(34, 600);
  text(p, `Season ticket ${data.year}`, CENTER, 118, INK);
  fitText(p, 'ADMIT ONE', 140, 800, w - 150);
  text(p, 'ADMIT ONE', CENTER, 262, '#7b1e2c');
  const rows: [string, string][] = [
    ['Valid for', plural(data.totals.days, 'day')],
    ['Main feature', (data.favourites[0] ?? data.first)?.title ?? ''],
    ...(data.sign ? [['Sign', SIGNS[data.sign.id].name] as [string, string]] : []),
    ['Seat', 'The usual one'],
  ];
  rows.forEach(([name, value], i) => {
    const y = 350 + i * 92;
    p.font(28);
    text(p, name, x + 78, y, '#6d6258', 'left');
    p.font(42, 700);
    text(p, value, x + 78, y + 46, INK, 'left', w - 156);
  });
  barcode(p, x + 78, tear + 70, w - 156, 150, INK);
  p.font(30, 600);
  text(p, 'Keep this half. You earned it.', CENTER, tear + 276, INK);
  footer(p, [], '#f0d9d4');
}

function drawReceipt(p: Page) {
  const { ctx, data } = p;
  const { totals } = data;
  p.background('#3a3f47');
  const x = 170;
  const w = WIDTH - x * 2;
  const h = 1110;
  const tooth = w / 20;
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / 0.4)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#fbfaf6';
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x + w, 0);
  ctx.lineTo(x + w, h);
  for (let i = 1; i <= 20; i++) ctx.lineTo(x + w - tooth * i, i % 2 === 1 ? h - 22 : h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const left = x + 56;
  const right = x + w - 56;
  p.font(64, 700, MONO);
  text(p, 'SEEN', CENTER, 96, INK);
  p.font(28, 400, MONO);
  text(p, `Customer no. 1 · ${data.year}`, CENTER, 142, INK);
  const rule = (y: number) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 9]);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  rule(182);
  const items = (
    [
      [totals.movies, 'movie', 'movies', totals.movieMinutes],
      [totals.series, 'series', 'series', 0],
      [totals.episodes, 'episode', 'episodes', 0],
      [totals.games, 'game', 'games', totals.playMinutes],
      [totals.days, 'active day', 'active days', 0],
    ] as const
  ).filter(([n]) => n > 0);
  let y = 250;
  for (const [n, one, many, minutes] of items) {
    p.font(36, 400, MONO);
    text(p, `${n} × ${n === 1 ? one : many}`, left, y, INK, 'left');
    if (minutes > 0) text(p, formatPlaytime(minutes), right, y, INK, 'right');
    y += 62;
  }
  const best = data.favourites[0];
  if (best) {
    p.font(36, 400, MONO);
    text(p, 'Best item', left, y, INK, 'left');
    p.font(36, 700, MONO);
    text(p, best.title, right, y, INK, 'right', right - left - 230);
    y += 62;
  }
  rule(y - 14);
  y += 58;
  p.font(50, 700, MONO);
  text(p, 'TOTAL', left, y, INK, 'left');
  text(p, plural(totals.movies + totals.series + totals.games, 'title'), right, y, INK, 'right');
  y += 82;
  p.font(30, 400, MONO);
  text(p, 'No refunds on time spent.', CENTER, y, INK);
  text(p, 'Please come again next year.', CENTER, y + 42, INK);
  barcode(p, left, h - 190, right - left, 120, INK);
  footer(p);
}

function drawMarquee(p: Page) {
  const { ctx, data } = p;
  const wall = ctx.createLinearGradient(0, -p.top, 0, p.height - p.top);
  wall.addColorStop(0, '#120b1f');
  wall.addColorStop(1, '#3a1230');
  p.background(wall);

  // The lit sign on top.
  ctx.fillStyle = '#d8283f';
  ctx.beginPath();
  ctx.roundRect(230, 60, WIDTH - 460, 190, 28);
  ctx.fill();
  p.font(84, 800);
  text(p, 'Now showing', CENTER, 184, '#fff4d6', 'center');

  const x = 80;
  const y = 270;
  const w = WIDTH - x * 2;
  const h = 800;
  ctx.fillStyle = '#d8283f';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 28);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgb(255 214 120 / 0.55)';
  ctx.shadowBlur = 70;
  ctx.fillStyle = '#fff6e0';
  ctx.fillRect(x + 54, y + 54, w - 108, h - 108);
  ctx.restore();

  // Bulbs around the frame.
  const bulb = (bx: number, by: number) => {
    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.save();
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = '#ffd25e';
  ctx.shadowBlur = 22;
  const across = 17;
  const down = 14;
  for (let i = 0; i <= across; i++) {
    const bx = x + 27 + ((w - 54) / across) * i;
    bulb(bx, y + 27);
    bulb(bx, y + h - 27);
  }
  for (let i = 1; i < down; i++) {
    const by = y + 27 + ((h - 54) / down) * i;
    bulb(x + 27, by);
    bulb(x + w - 27, by);
  }
  ctx.restore();

  const row = (h - 108) / 3;
  data.favourites.slice(0, 3).forEach((t, i) => {
    const top = y + 54 + row * i;
    ctx.strokeStyle = 'rgb(42 35 32 / 0.25)';
    ctx.lineWidth = 3;
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(x + 54, top);
      ctx.lineTo(x + w - 54, top);
      ctx.stroke();
    }
    const name = t.title.toUpperCase();
    const room = w - 170;
    const size = fitText(p, name, 104, 800, room, 54);
    const lines = wrap(p, name, room, 2);
    lines.forEach((line, n) => {
      const offset = (n - (lines.length - 1) / 2) * size * 1.05;
      text(p, line, CENTER, top + row / 2 + size * 0.36 + offset, '#1d1715');
    });
  });
  p.font(38, 600);
  text(p, `My top three of ${data.year}`, CENTER, 1134, LABEL);
  footer(p);
}

export async function drawSlide(
  id: SlideId,
  data: WrappedResponse,
  format: ShareFormat,
  today: string,
  load: PosterLoader,
): Promise<Blob> {
  if (id === 'summary') return drawWrapped(data, format, today, load);
  const { height } = SHARE_LAYOUTS[format];
  const surface = createSurface({ width: WIDTH, height });
  const top = BOX_TOP[format];
  surface.ctx.translate(0, top);
  const page: Page = {
    ...surface,
    data,
    load,
    height,
    top,
    background: (fill) => {
      surface.ctx.fillStyle = fill;
      surface.ctx.fillRect(0, -top, WIDTH, height);
    },
  };
  page.background(BACKGROUND);
  switch (id) {
    case 'sign':
      drawSign(page);
      break;
    case 'favourites':
      await drawFavourites(page);
      break;
    case 'habits':
      drawHabits(page);
      break;
    case 'series':
      await drawRanking(
        page,
        `My most watched series of ${data.year}`,
        data.topSeries,
        (t) => t.episodes,
        (t) => plural(t.episodes, 'episode'),
      );
      break;
    case 'games':
      await drawRanking(
        page,
        `My most played games of ${data.year}`,
        data.topGames,
        (t) => t.minutes,
        (t) => formatPlaytime(t.minutes),
      );
      break;
    case 'months':
      drawMonths(page);
      break;
    case 'ticket':
      drawTicket(page);
      break;
    case 'receipt':
      drawReceipt(page);
      break;
    case 'marquee':
      drawMarquee(page);
      break;
  }
  return toJpeg(surface.canvas);
}
