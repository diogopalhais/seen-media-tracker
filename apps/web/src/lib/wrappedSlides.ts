import anybodyExtended from '@fontsource-variable/anybody/files/anybody-latin-ext-wdth-normal.woff2?url';
import anybody from '@fontsource-variable/anybody/files/anybody-latin-wdth-normal.woff2?url';
import { formatPlaytime, type WrappedResponse, type WrappedTitle } from '@seen/shared';
import { plural } from './format.js';
import {
  createSurface,
  creditLine,
  drawCropped,
  type PosterLoader,
  SHARE_LAYOUTS,
  type ShareFormat,
  type Surface,
  shareStats,
  toJpeg,
  truncate,
  yearCovers,
  yearSummary,
} from './wrappedImage.js';
import {
  boxDistance,
  contours,
  hills,
  type Light,
  type Palette,
  paintLight,
  paletteOf,
  smooth,
} from './wrappedLight.js';
import { stampsFor } from './wrappedStory.js';

/**
 * The set of pictures to share. Each one is a dark room lit by one title of the year: the light has
 * the colours of its poster and a shape that says something about the slide. The words and covers sit
 * in a box of 1080 × 1210, which fits both a post and the part of a story that Instagram leaves
 * uncovered; the light runs past it to the edges.
 */

const WIDTH = 1080;
const BOX = 1210;
const BOX_TOP: Record<ShareFormat, number> = { story: 305, post: 70 };
const CENTER = WIDTH / 2;
const MARGIN = 72;
const RIGHT = WIDTH - MARGIN;
const INNER = WIDTH - MARGIN * 2;
const WHITE = '#fbfbfa';

export type SlideId =
  | 'summary'
  | 'movies'
  | 'shows'
  | 'games'
  | 'favourite'
  | 'genres'
  | 'take'
  | 'habits'
  | 'months'
  | 'total';

export interface Slide {
  id: SlideId;
  label: string;
}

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

type Kind = 'movies' | 'shows' | 'games';

/** The top titles of one kind, or its favourites in a year without such a list. */
function titlesOf(data: WrappedResponse, kind: Kind): WrappedTitle[] {
  const [list, type] = (
    {
      movies: [data.topMovies, 'movie'],
      shows: [data.likedSeries, 'tv'],
      games: [data.topGames, 'game'],
    } as const
  )[kind];
  return list.length > 0 ? list : data.favourites.filter((t) => t.mediaType === type).slice(0, 5);
}

/** The slides this year has the data for, in the order to post them. */
export function slidesFor(data: WrappedResponse): Slide[] {
  const slides: (Slide | false)[] = [
    { id: 'summary', label: 'Summary' },
    titlesOf(data, 'movies').length > 0 && { id: 'movies', label: 'Movies' },
    titlesOf(data, 'shows').length > 0 && { id: 'shows', label: 'Shows' },
    titlesOf(data, 'games').length > 0 && { id: 'games', label: 'Games' },
    data.favourites.length > 0 && { id: 'favourite', label: 'Favourite' },
    data.genres.length >= 3 && { id: 'genres', label: 'Genres' },
    data.disagreement !== null && { id: 'take', label: 'Hot take' },
    stampsFor(data).length >= 2 && { id: 'habits', label: 'Habits' },
    data.months.filter((n) => n > 0).length >= 2 && { id: 'months', label: 'Months' },
    { id: 'total', label: 'Total' },
  ];
  return slides.filter((s): s is Slide => Boolean(s));
}

const DISPLAY = 'Seen Display';
let displayFont: Promise<void> | undefined;

/** Loads the display typeface the first time a picture is drawn. Without it, the app's font stands in. */
function loadDisplayFont(): Promise<void> {
  const range = { weight: '100 900', stretch: '50% 150%' };
  displayFont ??= Promise.all(
    [
      new FontFace(DISPLAY, `url(${anybody})`, range),
      new FontFace(DISPLAY, `url(${anybodyExtended})`, {
        ...range,
        unicodeRange: 'U+0100-02BA, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20C0',
      }),
    ].map(async (face) => {
      document.fonts.add(await face.load());
    }),
  ).then(
    () => undefined,
    () => {
      displayFont = undefined;
    },
  );
  return displayFont;
}

interface Page extends Surface {
  data: WrappedResponse;
  load: PosterLoader;
  today: string;
  height: number;
  /** The top edge of the whole picture, measured from the top of the box. */
  top: number;
  palette: Palette;
}

function text(
  { ctx }: Page,
  value: string,
  x: number,
  y: number,
  fill: string,
  align: CanvasTextAlign = 'left',
  max?: number,
) {
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(max ? truncate(ctx, value, max) : value, x, y);
}

/** Breaks text into at most `limit` lines. A line that does not fit is cut short. */
function wrap({ ctx }: Page, value: string, max: number, limit: number): string[] {
  const lines: string[] = [];
  let line = '';
  // A number at the end stays with the word before it: "Horizon 6".
  for (const word of value.replace(/ (\S{1,2})$/, '\u00a0$1').split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max && lines.length < limit - 1) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines.map((l) => truncate(ctx, l, max));
}

interface DisplayOptions {
  /** The room for the capitals. The letters get wider until the words fill it. */
  width: number;
  height: number;
  align?: CanvasTextAlign;
}

/** Widths of the typeface, widest first. A canvas takes them only as these words. */
const STRETCHES = [
  'extra-expanded',
  'expanded',
  'semi-expanded',
  'normal',
  'semi-condensed',
  'condensed',
  'extra-condensed',
];

/** Sets the display typeface so that `value` fits the room, and returns the height of its capitals. */
function sizeDisplay(p: Page, value: string, { width, height }: DisplayOptions): number {
  const { ctx } = p;
  const set = (stretch: string, size: number) => {
    ctx.font = `800 ${stretch} ${size}px "${DISPLAY}", ${p.base}`;
  };
  set('normal', 100);
  const capitals = ctx.measureText('H').actualBoundingBoxAscent / 100;
  const size = height / capitals;
  for (const stretch of STRETCHES) {
    set(stretch, size);
    if (ctx.measureText(value).width <= width) return height;
  }
  const smaller = (size * width) / ctx.measureText(value).width;
  set('extra-condensed', smaller);
  return capitals * smaller;
}

/** Words in the display typeface with the top of the capitals at `y`. Returns where they end. */
function display(
  p: Page,
  value: string,
  x: number,
  y: number,
  fill: string,
  options: DisplayOptions,
): number {
  const height = sizeDisplay(p, value, options);
  text(p, value, x, y + height, fill, options.align);
  return y + height;
}

/** Like `display`, but a long name takes two lines when that makes it larger. */
function displayName(
  p: Page,
  value: string,
  x: number,
  y: number,
  fill: string,
  options: DisplayOptions,
): number {
  const gap = 0.42;
  const parts = value.split(' ');
  let best = { lines: [value], height: sizeDisplay(p, value, options) };
  for (let i = 1; i < parts.length; i++) {
    const lines = [parts.slice(0, i).join(' '), parts.slice(i).join(' ')];
    const room = { ...options, height: options.height / (2 + gap) };
    const height = Math.min(...lines.map((line) => sizeDisplay(p, line, room)));
    if (height > best.height) best = { lines, height };
  }
  let end = y;
  for (const line of best.lines) {
    display(p, line, x, end, fill, { ...options, height: best.height });
    end += best.height * (1 + gap);
  }
  return end - best.height * gap;
}

interface Quiet {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The part of the light that stays: about 0.2 behind small words, 0.35 behind large ones. */
  keep: number;
}

/** Fades the light behind the words, so they keep their contrast. */
function hush(light: Light, areas: Quiet[]): Light {
  return (x, y) => {
    let open = 1;
    for (const area of areas)
      open = Math.min(open, area.keep + (1 - area.keep) * smooth(0, 190, boxDistance(x, y, area)));
    return light(x, y) * open;
  };
}

const FOOT: Quiet = { x: 0, y: BOX - 50, w: WIDTH, h: 50, keep: 0.2 };

/** Film grain, which also keeps the dark gradients free of bands. */
function grain({ ctx, top, height }: Page) {
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const t = tile.getContext('2d');
  if (!t) return;
  const image = t.createImageData(size, size);
  let n = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    n = (n * 16807) % 2147483647;
    const v = n & 255;
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = 22;
  }
  t.putImageData(image, 0, 0);
  for (let y = top; y < top + height; y += size)
    for (let x = 0; x < WIDTH; x += size) ctx.drawImage(tile, x, y);
}

/** Lights the whole picture. A large `cell` leaves the light in squares. */
function room(p: Page, light: Light, quiet: Quiet[], cell = 4) {
  const { ctx, top, height } = p;
  const canvas = paintLight(p.palette, hush(light, [...quiet, FOOT]), {
    width: WIDTH,
    height,
    top,
    cell,
  });
  ctx.imageSmoothingEnabled = cell <= 8;
  ctx.drawImage(canvas, 0, top, canvas.width * cell, canvas.height * cell);
  ctx.imageSmoothingEnabled = true;
  grain(p);
}

/** The set's signature: the same line at the foot of every slide. */
function footer(p: Page, artwork: WrappedTitle[] = []) {
  const y = BOX - 8;
  p.font(28, 500);
  text(p, 'Tracked with', MARGIN, y, p.palette.soft);
  const name = MARGIN + p.ctx.measureText('Tracked with ').width;
  p.ctx.font = `800 normal 32px "${DISPLAY}", ${p.base}`;
  text(p, 'Seen', name, y, p.palette.tint);
  p.font(24, 500);
  text(p, creditLine(artwork) || `My ${p.data.year}`, RIGHT, y, p.palette.soft, 'right');
}

async function cover(p: Page, title: WrappedTitle, x: number, y: number, w: number) {
  const { ctx } = p;
  const h = w * 1.5;
  const image = await p.load(title.posterUrl);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(8, w / 22));
  ctx.fillStyle = '#26262b';
  ctx.fill();
  ctx.clip();
  if (image) drawCropped(ctx, image, x, y, w, h);
  else {
    p.font(Math.max(18, w / 10), 700);
    const lines = wrap(p, title.title, w - 24, 3);
    lines.forEach((line, i) => {
      const middle = y + h / 2 + (i - (lines.length - 1) / 2) * w * 0.13;
      text(p, line, x + w / 2, middle, WHITE, 'center');
    });
  }
  ctx.restore();
}

/** The hills of a landscape seen from above, one line per height. */
const landscape =
  (seed: number, period = 0.3): Light =>
  (x, y) => {
    const warp = hills(x, y, 420, seed) * 260;
    const height = hills(x + warp, y - warp, 520, seed + 1) + hills(x, y, 190, seed + 2) * 0.14;
    return contours(height, period);
  };

/** The year's best in each group, for the lower half of the summary. */
function highlights(data: WrappedResponse): { label: string; value: string }[] {
  const { genres, months, streak } = data;
  const top = (kind: Kind, label: string) => {
    const [title] = titlesOf(data, kind);
    if (!title) return false;
    const detail = KINDS[kind].value(title);
    return { label: detail ? `${label}, ${detail}` : label, value: title.title };
  };
  const most = Math.max(...months);
  return [
    top('movies', 'Top movie'),
    top('shows', 'Top show'),
    top('games', 'Top game'),
    genres[0] && {
      label: `Top genre, ${plural(genres[0].titles, 'title')}`,
      value: genres[0].name,
    },
    most > 0 && {
      label: `Busiest month, ${plural(most, 'title')}`,
      value: MONTHS[months.indexOf(most)] ?? '',
    },
    streak && { label: 'Longest streak', value: plural(streak.days, 'day') },
  ].filter((h): h is { label: string; value: string } => Boolean(h));
}

async function drawSummary(p: Page) {
  const { data } = p;
  const { tint, soft } = p.palette;
  const covers = yearCovers(data);
  const land = landscape(data.year);
  room(p, (x, y) => land(x, y) * 0.8, [{ x: 0, y: 0, w: WIDTH, h: BOX, keep: 0.26 }]);
  display(p, String(data.year), CENTER, 0, WHITE, {
    width: INNER + 10,
    height: 196,
    align: 'center',
  });
  const summary = yearSummary(data, p.today, 'shows');
  let size = 42;
  do p.font(size, 600);
  while (p.ctx.measureText(summary).width > INNER && --size > 24);
  text(p, summary, CENTER, 262, tint, 'center');

  const gap = 24;
  const w = 232;
  const left = CENTER - (covers.length * w + (covers.length - 1) * gap) / 2;
  for (const [i, t] of covers.entries()) await cover(p, t, left + i * (w + gap), 304, w);

  const stats = shareStats(data);
  const column = INNER / stats.length;
  const space = { width: column - 30, height: 62 };
  const height = Math.min(...stats.map((s) => sizeDisplay(p, s.value, space)));
  stats.forEach((s, i) => {
    const x = MARGIN + column * (i + 0.5);
    display(p, s.value, x, 700, WHITE, { ...space, height, align: 'center' });
    p.font(28, 500);
    text(p, s.label, x, 700 + height + 44, soft, 'center', column - 12);
  });

  p.ctx.fillStyle = 'rgb(255 255 255 / 0.22)';
  p.ctx.fillRect(MARGIN, 836, INNER, 2);
  const half = (INNER - 40) / 2;
  highlights(data).forEach(({ label, value }, i) => {
    const x = MARGIN + (i % 2) * (half + 40);
    const y = 884 + Math.floor(i / 2) * 104;
    p.font(26, 500);
    text(p, truncate(p.ctx, label, half), x, y, soft);
    let size = 36;
    do p.font(size, 700);
    while (p.ctx.measureText(value).width > half && --size > 29);
    text(p, truncate(p.ctx, value, half), x, y + 44, WHITE);
  });
  footer(p, covers);
}

const HERO = { x: MARGIN, y: 296, w: 416, h: 624 };

const score = (t: WrappedTitle) => (t.rating === null ? '' : `${t.rating}/10`);

/** Says why a series without a rating is on the list, when most of it was watched as it aired. */
const eagerness = (t: WrappedTitle & { onTime?: number }) =>
  t.onTime && t.onTime * 2 >= t.episodes ? `${t.onTime} of ${t.episodes} as they aired` : '';

interface KindStyle {
  headline: (data: WrappedResponse) => string;
  line: (data: WrappedResponse) => string;
  value: (t: WrappedTitle) => string;
  light: Light;
  cell?: number;
}

const KINDS: Record<Kind, KindStyle> = {
  movies: {
    headline: ({ totals }) => plural(totals.movies, 'movie'),
    line: ({ totals }) =>
      totals.movieMinutes > 0
        ? `${formatPlaytime(totals.movieMinutes)} in the dark.`
        : 'All in the dark.',
    value: score,
    // The beam of a projector that stands above the right corner.
    light: (x, y) => {
      const dx = 1240 - x;
      const dy = y + 520;
      const angle = Math.atan2(dy, dx) + hills(x, y, 500, 3) * 0.1;
      const beam = contours(angle, 0.2) * (0.72 + 0.28 * contours(angle, 0.067));
      return beam * (1.08 - Math.hypot(dx, dy) / 4200);
    },
  },
  shows: {
    headline: ({ totals }) => plural(totals.series, 'show'),
    line: ({ totals }) =>
      totals.episodes > 0
        ? `${totals.episodes.toLocaleString('en-GB')} ${totals.episodes === 1 ? 'episode' : 'episodes'}. These I liked most.`
        : 'These I liked most.',
    value: (t) => score(t) || eagerness(t) || (t.episodes > 0 ? plural(t.episodes, 'episode') : ''),
    // Light that leaves the screen in rings.
    light: (x, y) => {
      const d = boxDistance(x, y, HERO, 20) + hills(x, y, 360, 5) * 90;
      return contours(d - 40, 170) * (1.05 - d / 2200);
    },
  },
  games: {
    headline: ({ totals }) => plural(totals.games, 'game'),
    line: ({ totals }) =>
      totals.playMinutes > 0
        ? `${formatPlaytime(totals.playMinutes)} on Steam. Then one last round.`
        : 'Then one last round.',
    value: (t) => (t.minutes > 0 ? formatPlaytime(t.minutes) : score(t)),
    // The same kind of landscape as the summary, at the resolution of an old game.
    light: landscape(11, 0.34),
    cell: 40,
  },
};

/** One kind of title: how many, the first of the list on a large cover, and the next four. */
async function drawKind(p: Page, kind: Kind) {
  const { tint, soft } = p.palette;
  const style = KINDS[kind];
  const [first, ...rest] = titlesOf(p.data, kind);
  if (!first) return;
  const x = HERO.x + HERO.w + 56;
  room(
    p,
    style.light,
    [
      { x: 0, y: 0, w: WIDTH, h: 120, keep: 0.42 },
      { x: 0, y: 190, w: 800, h: 40, keep: 0.24 },
      { x: x + 30, y: HERO.y + 30, w: WIDTH, h: 760, keep: 0.2 },
      { x: 0, y: HERO.y + HERO.h + 50, w: 520, h: 150, keep: 0.24 },
    ],
    style.cell,
  );
  display(p, style.headline(p.data), MARGIN, 0, WHITE, { width: INNER, height: 134 });
  p.font(44, 600);
  text(p, style.line(p.data), MARGIN, 232, tint);
  await cover(p, first, HERO.x, HERO.y, HERO.w);
  const end = displayName(p, first.title, MARGIN, HERO.y + HERO.h + 40, WHITE, {
    width: HERO.w,
    height: 96,
  });
  p.font(34, 600);
  text(p, style.value(first), MARGIN, end + 66, tint);

  const step = 206;
  const w = 124;
  for (const [i, t] of rest.entries()) {
    const y = HERO.y + i * step;
    await cover(p, t, x, y, w);
    const left = x + w + 26;
    p.font(32, 700);
    const lines = wrap(p, t.title, RIGHT - left, 3);
    const value = style.value(t);
    const start = y + 93 - ((lines.length - 1) * 40 + (value ? 42 : 0)) / 2 + 11;
    lines.forEach((line, n) => {
      text(p, line, left, start + n * 40, WHITE);
    });
    p.font(30, 500);
    text(p, value, left, start + lines.length * 40 + 2, soft);
  }
  footer(p, [first, ...rest]);
}

/** The favourite alone, with its own colours around it. */
async function drawFavourite(p: Page) {
  const [first] = p.data.favourites;
  if (!first) return;
  const box = { x: CENTER - 280, y: 0, w: 560, h: 840 };
  room(
    p,
    (x, y) => {
      const d = boxDistance(x, y, box, 26) + hills(x, y, 300, 21) * 150 - 60;
      return contours(d, 210) * (1.1 - Math.max(0, d) / 1500);
    },
    [{ x: 0, y: 900, w: WIDTH, h: 260, keep: 0.22 }],
  );
  await cover(p, first, box.x, box.y, box.w);
  const end = displayName(p, first.title, CENTER, 906, WHITE, {
    width: INNER,
    height: 122,
    align: 'center',
  });
  p.font(38, 600);
  const line = `My favourite of ${p.data.year}. ${first.rating} out of 10.`;
  text(p, line, CENTER, end + 92, p.palette.tint, 'center');
  footer(p, [first]);
}

/** The genres as a stack of words. The more titles, the taller the word. */
function drawGenres(p: Page) {
  const genres = p.data.genres.slice(0, 5);
  const most = genres[0]?.titles ?? 1;
  const flow: Light = (x, y) => contours(y + x * 0.35 + hills(x, y, 520, 31) * 460, 520);
  room(p, flow, [{ x: 0, y: 0, w: WIDTH, h: BOX, keep: 0.3 }]);
  p.font(44, 600);
  text(p, `What ${p.data.year} was made of`, MARGIN, 36, p.palette.tint);
  const gap = 62;
  const shares = genres.map((g) => 0.32 + 0.68 * (g.titles / most));
  const space = 1130 - 100 - gap * genres.length;
  const unit = Math.min(270, space / shares.reduce((a, b) => a + b, 0));
  let y = 100;
  const places = genres.map((g, i) => {
    const height = sizeDisplay(p, g.name, { width: 780, height: unit * (shares[i] ?? 1) });
    const place = { ...g, y, height };
    y += height + gap;
    return place;
  });
  for (const g of places)
    display(p, g.name, MARGIN - 4, g.y, WHITE, { width: 780, height: g.height });
  for (const g of places)
    display(p, String(g.titles), RIGHT, g.y + g.height - 44, p.palette.soft, {
      width: 130,
      height: 44,
      align: 'right',
    });
  footer(p);
}

/** The rating furthest from everyone else's: two lights that do not agree. */
async function drawTake(p: Page) {
  const { disagreement: t } = p.data;
  if (!t || t.rating === null || t.tmdbRating.average === null) return;
  const { tint, soft } = p.palette;
  room(
    p,
    (x, y) => {
      const warp = hills(x, y, 340, 41) * 70;
      const mine = Math.hypot(x - 1000, y + 60) + warp;
      const theirs = Math.hypot(x - 80, y - 1290) + warp;
      return Math.max(
        contours(mine, 150) * (1.1 - mine / 900),
        contours(theirs, 150) * (1.1 - theirs / 900),
      );
    },
    [
      { x: 0, y: -10, w: 900, h: 150, keep: 0.3 },
      { x: 560, y: 280, w: WIDTH, h: 640, keep: 0.18 },
      { x: 0, y: 970, w: WIDTH, h: 170, keep: 0.24 },
    ],
  );
  display(p, 'Hot take', MARGIN, 0, WHITE, { width: INNER, height: 142 });
  await cover(p, t, HERO.x, 240, HERO.w + 24);
  const x = HERO.x + HERO.w + 84;
  const space = { width: RIGHT - x, height: 200 };
  const number = (label: string, value: string, y: number, colour: string) => {
    p.font(38, 600);
    text(p, label, x, y, soft);
    display(p, value, x - 4, y + 34, colour, space);
  };
  number('Me', String(t.rating), 290, tint);
  number('Everyone else', t.tmdbRating.average.toFixed(1), 640, WHITE);
  const end = displayName(p, t.title, MARGIN, 964, WHITE, { width: INNER, height: 84 });
  p.font(36, 600);
  text(p, 'I stand by it.', MARGIN, end + 72, tint);
  footer(p, [t]);
}

function drawHabits(p: Page) {
  const { tint, soft } = p.palette;
  room(p, (x, y) => contours(x + hills(x, y, 380, 51) * 520 + hills(x, y, 150, 52) * 40, 330), [
    { x: 0, y: 0, w: WIDTH, h: BOX, keep: 0.32 },
  ]);
  p.font(44, 600);
  text(p, `How I spent ${p.data.year}`, MARGIN, 36, tint);
  const stamps = stampsFor(p.data).slice(0, 4);
  const step = 1050 / stamps.length;
  stamps.forEach((stamp, i) => {
    const y = 110 + i * step;
    const end = display(p, stamp.name, MARGIN - 4, y, WHITE, {
      width: INNER,
      height: Math.min(108, step * 0.38),
    });
    p.font(34, 500);
    wrap(p, stamp.line, INNER, 2).forEach((line, n) => {
      text(p, line, MARGIN, end + 74 + n * 42, soft);
    });
  });
  footer(p);
}

/** The year as a mountain range: the height is the number of titles of the month. */
function drawMonths(p: Page) {
  const { months } = p.data;
  const max = Math.max(...months);
  const busiest = months.indexOf(max);
  const ground = 1060;
  const slot = WIDTH / 12;
  const heights = months.map((n) => 16 + (n / max) * 620);
  const ridge = (x: number) => {
    const at = x / slot - 0.5;
    const i = Math.floor(at);
    const from = heights[Math.max(0, i)] ?? 0;
    const to = heights[Math.min(11, i + 1)] ?? 0;
    return from + (to - from) * smooth(0, 1, at - i);
  };
  room(
    p,
    (x, y) => {
      const top = ridge(x);
      const above = ground - y;
      const rough = (hills(x, y, 90, 61) - 0.5) * 26;
      if (above < 0) return 0.32 * Math.exp(above / 70);
      if (above > top) return 0.62 * Math.exp((top - above) / 16);
      const depth = top - above + rough;
      return 0.2 + 0.8 * contours(depth, 96) * (1 - (0.55 * depth) / (top + 60));
    },
    [
      { x: 0, y: p.top, w: 700, h: 230 - p.top, keep: 0.1 },
      { x: 0, y: ground + 10, w: WIDTH, h: 60, keep: 0.2 },
    ],
  );
  const end = display(p, MONTHS[busiest] ?? '', MARGIN - 4, 0, WHITE, { width: 640, height: 142 });
  p.font(44, 600);
  text(p, `did the most: ${plural(max, 'title')}.`, MARGIN, end + 100, p.palette.tint);
  months.forEach((n, i) => {
    const x = slot * (i + 0.5);
    const colour = i === busiest ? WHITE : p.palette.soft;
    if (n > 0)
      // Above the slope as well as the peak, so the light does not cross the number.
      display(
        p,
        String(n),
        x,
        ground - Math.max(...[-26, 0, 26].map((d) => ridge(x + d))) - 54,
        colour,
        {
          width: slot - 18,
          height: 28,
          align: 'center',
        },
      );
    p.font(30, i === busiest ? 800 : 500);
    text(p, MONTHS[i]?.[0] ?? '', x, ground + 52, colour, 'center');
  });
  footer(p);
}

/** Everything the year adds up to, like the end of a bill. */
function drawTotal(p: Page) {
  const { ctx, data } = p;
  const { tint, soft } = p.palette;
  const { totals } = data;
  const dawn: Light = (x, y) => {
    const d = Math.hypot((x - CENTER) * 0.62, y - BOX - 420) + hills(x, y, 360, 71) * 60;
    return contours(d - 330, 210) * smooth(1250, 420, d) * 1.1;
  };
  room(p, dawn, [{ x: 0, y: 0, w: WIDTH, h: 1090, keep: 0.24 }]);
  const time = totals.movieMinutes + totals.playMinutes;
  const rows = (
    [
      ['Movies', totals.movies],
      ['Shows', totals.series],
      ['Episodes', totals.episodes],
      ['Games', totals.games],
      ['Active days', totals.days],
    ] as const
  )
    .filter(([, n]) => n > 0)
    .map(([name, n]): [string, string] => [name, n.toLocaleString('en-GB')]);
  if (time > 0) rows.push(['Movie and Steam time', formatPlaytime(time)]);
  p.font(44, 600);
  text(p, `The bill for ${data.year}`, MARGIN, 36, tint);
  const step = 116;
  let y = 96;
  for (const [name, value] of rows) {
    ctx.fillStyle = 'rgb(255 255 255 / 0.22)';
    ctx.fillRect(MARGIN, y, INNER, 2);
    p.font(42, 500);
    text(p, name, MARGIN, y + 74, WHITE);
    display(p, value, RIGHT, y + 30, WHITE, { width: 420, height: 58, align: 'right' });
    y += step;
  }
  ctx.fillStyle = 'rgb(255 255 255 / 0.22)';
  ctx.fillRect(MARGIN, y, INNER, 2);
  const titles = plural(totals.movies + totals.series + totals.games, 'title');
  const end = display(p, titles, MARGIN - 4, y + 56, tint, { width: INNER, height: 142 });
  p.font(38, 500);
  text(p, 'No refunds on time spent.', MARGIN, end + 76, soft);
  footer(p);
}

/** The title whose poster lights a slide, and the hue for one without a usable poster. */
function sourceOf(id: SlideId, data: WrappedResponse): [WrappedTitle | null | undefined, number] {
  const { favourites, habits, likedSeries, topGames, first } = data;
  switch (id) {
    case 'movies':
    case 'shows':
    case 'games':
      return [titlesOf(data, id)[0], { movies: 30, shows: 265, games: 140 }[id]];
    case 'take':
      return [data.disagreement, 200];
    case 'habits':
      return [habits?.binge?.title ?? favourites[4], 330];
    case 'genres':
      return [favourites[3] ?? likedSeries[1], 300];
    case 'months':
      return [favourites[2] ?? likedSeries[2], 230];
    case 'total':
      return [first ?? topGames[0], 60];
    case 'favourite':
      return [favourites[0], 285];
    default:
      return [favourites[1] ?? first, 200];
  }
}

export async function drawSlide(
  id: SlideId,
  data: WrappedResponse,
  format: ShareFormat,
  today: string,
  load: PosterLoader,
): Promise<Blob> {
  const [source, hue] = sourceOf(id, data);
  const [poster] = await Promise.all([load(source?.posterUrl ?? null), loadDisplayFont()]);
  const layout = SHARE_LAYOUTS[format];
  const surface = createSurface(layout);
  const top = BOX_TOP[format];
  surface.ctx.translate(0, top);
  const page: Page = {
    ...surface,
    data,
    load,
    today,
    height: layout.height,
    top: -top,
    palette: paletteOf(poster, hue),
  };
  switch (id) {
    case 'summary':
      await drawSummary(page);
      break;
    case 'movies':
    case 'shows':
    case 'games':
      await drawKind(page, id);
      break;
    case 'favourite':
      await drawFavourite(page);
      break;
    case 'genres':
      drawGenres(page);
      break;
    case 'take':
      await drawTake(page);
      break;
    case 'habits':
      drawHabits(page);
      break;
    case 'months':
      drawMonths(page);
      break;
    case 'total':
      drawTotal(page);
      break;
  }
  return toJpeg(surface.canvas);
}
