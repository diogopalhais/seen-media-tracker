import anybodyExtended from '@fontsource-variable/anybody/files/anybody-latin-ext-wdth-normal.woff2?url';
import anybody from '@fontsource-variable/anybody/files/anybody-latin-wdth-normal.woff2?url';
import { formatPlaytime, type WrappedResponse, type WrappedTitle } from '@seen/shared';
import { plural } from './format.js';
import { blocksWidth, drawBlocks, hasBlocks } from './wrappedBlocks.js';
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
import { insteadOf, stampsFor } from './wrappedStory.js';

/**
 * The set of pictures to share: flat colours on black, with the numbers and words of the year in
 * block letters. The words and covers sit in a box of 1080 × 1210, which fits both a post and the
 * part of a story that Instagram leaves uncovered. In a story, the slide's main word also runs off
 * the top and the bottom.
 */

const WIDTH = 1080;
const BOX = 1210;
const BOX_TOP: Record<ShareFormat, number> = { story: 305, post: 70 };
const MARGIN = 72;
const RIGHT = WIDTH - MARGIN;
const INNER = WIDTH - MARGIN * 2;

const CREAM = '#fff6c9';
const SOFT = '#bdb8a2';
const RED = '#ff3b30';
const GREEN = '#0a8a62';
const YELLOW = '#ffc22e';
const BLUE = '#2f62f0';
const LIME = '#b6e005';
const LILAC = '#7f86e0';
const ORANGE = '#ff6a2b';
/** Shapes behind the words. */
const SHADE = '#1d1b15';

interface Theme {
  main: string;
  accent: string;
  /** The word that also fills the edges of a story. */
  word: string;
}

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

/** The top movie, show and game. A year without one of them shows another favourite in its place. */
export function summaryCovers(data: WrappedResponse): WrappedTitle[] {
  const kinds = (['movies', 'shows', 'games'] as const).map((kind) => titlesOf(data, kind));
  const candidates = [...kinds.flatMap((list) => list.slice(0, 1)), ...yearCovers(data)];
  return [...new Map(candidates.map((t) => [t.id, t])).values()].slice(0, 3);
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
  theme: Theme;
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

/** Block letters with their top at `y`. They fill `width`, or keep their proportions. */
function blocks(
  p: Page,
  value: string,
  x: number,
  y: number,
  height: number,
  options: {
    width?: number;
    fill?: string | ((i: number) => string);
    dot?: string;
  } = {},
) {
  const w = options.width ?? blocksWidth(value, height) * 1.2;
  const box = { x, y, w, h: height };
  drawBlocks(p.ctx, value, box, {
    fill: options.fill ?? p.theme.main,
    dot: options.dot ?? p.theme.accent,
  });
}

/** Black, and in a story the main word cropped by the edges above and below the box. */
function backdrop(p: Page) {
  const { ctx, top, height, theme } = p;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, top, WIDTH, height);
  const above = -top - 60;
  const below = top + height - BOX - 60;
  if (above < 100) return;
  const size = 560;
  const style = { fill: SHADE, dot: theme.main };
  const edge = (y: number, clipTop: number, clipHeight: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, clipTop, WIDTH, clipHeight);
    ctx.clip();
    drawBlocks(ctx, theme.word, { x: 0, y, w: WIDTH, h: size }, style);
    ctx.restore();
  };
  edge(top + above - size, top, above);
  edge(BOX + 60, BOX + 60, below);
}

/** The set's signature: the same line at the foot of every slide. */
function footer(p: Page, artwork: WrappedTitle[] = []) {
  const y = BOX - 8;
  p.font(28, 500);
  text(p, 'Tracked with', MARGIN, y, SOFT);
  blocks(p, 'Seen', MARGIN + p.ctx.measureText('Tracked with ').width + 4, y - 25, 26, {
    fill: CREAM,
  });
  p.font(24, 500);
  text(p, creditLine(artwork) || `My ${p.data.year}`, RIGHT, y, SOFT, 'right');
}

/** A cover cut like the letters: square, with one round corner. */
async function cover(p: Page, title: WrappedTitle, x: number, y: number, w: number, corner = 1) {
  const { ctx } = p;
  const h = w * 1.5;
  const image = await p.load(title.posterUrl);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(
    x,
    y,
    w,
    h,
    [0, 1, 2, 3].map((i) => (i === corner % 4 ? w * 0.3 : 0)),
  );
  ctx.fillStyle = SHADE;
  ctx.fill();
  ctx.clip();
  if (image) drawCropped(ctx, image, x, y, w, h);
  else {
    p.font(Math.max(18, w / 10), 700);
    const lines = wrap(p, title.title, w - 24, 3);
    lines.forEach((line, i) => {
      const middle = y + h / 2 + (i - (lines.length - 1) / 2) * w * 0.13;
      text(p, line, x + w / 2, middle, CREAM, 'center');
    });
  }
  ctx.restore();
}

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
  const covers = summaryCovers(data);
  blocks(p, String(data.year), MARGIN, 0, 224, { width: INNER });
  const summary = yearSummary(data, p.today, 'shows');
  let size = 42;
  do p.font(size, 600);
  while (p.ctx.measureText(summary).width > INNER && --size > 24);
  text(p, summary, MARGIN, 284, CREAM);

  const gap = 12;
  const w = 226;
  for (const [i, t] of covers.entries()) await cover(p, t, MARGIN + i * (w + gap), 318, w, i);
  // The room that the covers leave, in the shapes of the letters.
  const left = MARGIN + covers.length * (w + gap);
  if (left < RIGHT) bars(p, left, 318, RIGHT - left, w * 1.5);

  const stats = shareStats(data);
  const column = INNER / stats.length;
  const height = Math.min(
    ...stats.map((s) => sizeDisplay(p, s.value, { width: column - 28, height: 58 })),
  );
  stats.forEach((s, i) => {
    const x = MARGIN + column * i;
    // Block letters need more height than this to be read, so small numbers use the typeface.
    display(p, s.value, x, 700, [CREAM, YELLOW, LILAC, LIME][i] ?? CREAM, {
      width: column - 28,
      height,
    });
    p.font(28, 500);
    text(p, s.label, x, 802, SOFT, 'left', column - 12);
  });

  p.ctx.fillStyle = p.theme.accent;
  p.ctx.fillRect(MARGIN, 834, INNER, 4);
  const half = (INNER - 40) / 2;
  highlights(data).forEach(({ label, value }, i) => {
    const x = MARGIN + (i % 2) * (half + 40);
    const y = 886 + Math.floor(i / 2) * 104;
    p.font(26, 500);
    text(p, truncate(p.ctx, label, half), x, y, SOFT);
    let size = 36;
    do p.font(size, 700);
    while (p.ctx.measureText(value).width > half && --size > 29);
    text(p, truncate(p.ctx, value, half), x, y + 44, CREAM);
  });
  footer(p, covers);
}

/** A row of dots above upright bars. */
function bars({ ctx, theme }: Page, x: number, y: number, w: number, h: number) {
  const gap = 12;
  const dots = Math.max(1, Math.round((w + gap) / (107 + gap)));
  const size = (w + gap) / dots - gap;
  for (let i = 0; i < dots; i++) {
    ctx.fillStyle = [theme.accent, YELLOW, LILAC][i % 3] ?? CREAM;
    ctx.beginPath();
    ctx.arc(x + size / 2 + i * (size + gap), y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = GREEN;
  const top = y + size + gap;
  const step = (w + gap) / Math.round((dots * 5) / 2);
  for (let left = x; left < x + w - 1; left += step)
    ctx.fillRect(Math.round(left), top, Math.round(step - gap), y + h - top);
}

const HERO = { x: MARGIN, y: 296, w: 416, h: 624 };

const score = (t: WrappedTitle) => (t.rating === null ? '' : `${t.rating}/10`);

/** Says why a series without a rating is on the list, when most of it was watched as it aired. */
const eagerness = (t: WrappedTitle & { onTime?: number }) =>
  t.onTime && t.onTime * 2 >= t.episodes ? `${t.onTime} of ${t.episodes} as they aired` : '';

const or = (instead: string | null) => (instead ? ` Or ${instead}.` : '');

interface KindStyle {
  headline: (data: WrappedResponse) => string;
  line: (data: WrappedResponse) => string;
  value: (t: WrappedTitle) => string;
}

const KINDS: Record<Kind, KindStyle> = {
  movies: {
    headline: ({ totals }) => plural(totals.movies, 'movie'),
    line: ({ totals }) =>
      totals.movieMinutes > 0
        ? `${formatPlaytime(totals.movieMinutes)} in the dark.${or(insteadOf(totals.movieMinutes, 'marathons'))}`
        : 'All in the dark.',
    value: score,
  },
  shows: {
    headline: ({ totals }) => plural(totals.series, 'show'),
    line: ({ totals }) =>
      totals.episodes > 0
        ? `${totals.episodes.toLocaleString('en-GB')} ${totals.episodes === 1 ? 'episode' : 'episodes'}. These I liked most.`
        : 'These I liked most.',
    value: (t) => score(t) || eagerness(t) || (t.episodes > 0 ? plural(t.episodes, 'episode') : ''),
  },
  games: {
    headline: ({ totals }) => plural(totals.games, 'game'),
    line: ({ totals }) =>
      totals.playMinutes > 0
        ? `${formatPlaytime(totals.playMinutes)} on Steam.${or(insteadOf(totals.playMinutes, 'moon', 'nights')) || ' Then one last round.'}`
        : 'Then one last round.',
    value: (t) => (t.minutes > 0 ? formatPlaytime(t.minutes) : score(t)),
  },
};

/** One kind of title: how many, the first of the list on a large cover, and the next four. */
async function drawKind(p: Page, kind: Kind) {
  const { main, accent } = p.theme;
  const style = KINDS[kind];
  const [first, ...rest] = titlesOf(p.data, kind);
  if (!first) return;
  const x = HERO.x + HERO.w + 56;
  const headline = style.headline(p.data);
  const digits = headline.indexOf(' ');
  blocks(p, headline, MARGIN, 0, 160, {
    width: INNER,
    fill: (i) => (i < digits ? CREAM : main),
  });
  const line = style.line(p.data);
  let size = 42;
  do p.font(size, 600);
  while (p.ctx.measureText(line).width > INNER && --size > 28);
  text(p, line, MARGIN, 236, CREAM);
  await cover(p, first, HERO.x, HERO.y, HERO.w);
  const end = displayName(p, first.title, MARGIN, HERO.y + HERO.h + 40, CREAM, {
    width: HERO.w,
    height: 96,
  });
  p.font(34, 600);
  text(p, style.value(first), MARGIN, end + 66, accent);

  const step = 206;
  const w = 124;
  for (const [i, t] of rest.entries()) {
    const y = HERO.y + i * step;
    await cover(p, t, x, y, w, i);
    const left = x + w + 26;
    p.font(32, 700);
    const lines = wrap(p, t.title, RIGHT - left, 3);
    const value = style.value(t);
    const start = y + 93 - ((lines.length - 1) * 40 + (value ? 42 : 0)) / 2 + 11;
    lines.forEach((line, n) => {
      text(p, line, left, start + n * 40, CREAM);
    });
    p.font(30, 500);
    text(p, value, left, start + lines.length * 40 + 2, SOFT);
  }
  footer(p, [first, ...rest]);
}

/** The favourite beside its rating: one large number, and ten dots to count. */
async function drawFavourite(p: Page) {
  const { ctx, theme } = p;
  const [first] = p.data.favourites;
  if (!first || first.rating === null) return;
  const w = 550;
  const h = w * 1.5;
  await cover(p, first, MARGIN, 0, w, 3);
  const x = MARGIN + w + 24;
  const room = RIGHT - x;
  const gap = 12;
  const size = (room - gap * 4) / 5;
  const dots = size * 2 + gap;
  blocks(p, String(first.rating), x, 0, h - dots - 24, { width: room });
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i < first.rating ? theme.accent : '#3a372c';
    ctx.beginPath();
    ctx.arc(
      x + size / 2 + (i % 5) * (size + gap),
      h - dots + size / 2 + Math.floor(i / 5) * (size + gap),
      size / 2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  const end = displayName(p, first.title, MARGIN, h + 60, CREAM, { width: INNER, height: 130 });
  p.font(38, 600);
  text(p, `My favourite of ${p.data.year}.`, MARGIN, end + 84, SOFT);
  footer(p, [first]);
}

/** The genres as a wall of words. The more titles, the taller the word. */
function drawGenres(p: Page) {
  const { ctx } = p;
  const genres = p.data.genres.slice(0, 5);
  const most = genres[0]?.titles ?? 1;
  p.font(44, 600);
  text(p, `What ${p.data.year} was made of`, MARGIN, 36, CREAM);
  const top = 76;
  const gap = 14;
  const shares = genres.map((g) => 0.5 + 0.5 * (g.titles / most));
  const unit = (BOX - 90 - top - gap * (genres.length - 1)) / shares.reduce((a, b) => a + b, 0);
  const colours = [CREAM, RED, YELLOW, GREEN, LILAC];
  const dot = 116;
  let y = top;
  genres.forEach((g, i) => {
    const height = Math.min(300, unit * (shares[i] ?? 1));
    const colour = colours[i] ?? CREAM;
    const width = INNER - dot - 24;
    if (hasBlocks(g.name))
      blocks(p, g.name, MARGIN, y, height, {
        width,
        fill: colour,
        dot: colours[(i + 1) % colours.length] ?? RED,
      });
    else display(p, g.name, MARGIN, y, colour, { width, height });
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(RIGHT - dot / 2, y + height - dot / 2, dot / 2, 0, Math.PI * 2);
    ctx.fill();
    display(p, String(g.titles), RIGHT - dot / 2, y + height - dot / 2 - 19, '#000', {
      width: 76,
      height: 38,
      align: 'center',
    });
    y += height + gap;
  });
  footer(p);
}

/** The rating furthest from everyone else's. */
async function drawTake(p: Page) {
  const { disagreement: t } = p.data;
  if (!t || t.rating === null || t.tmdbRating.average === null) return;
  const { main, accent } = p.theme;
  blocks(p, 'Hot take', MARGIN, 0, 160, { width: INNER });
  const w = HERO.w + 24;
  const y = 200;
  await cover(p, t, MARGIN, y, w, 2);
  const x = MARGIN + w + 40;
  const room = RIGHT - x;
  p.font(36, 600);
  text(p, 'Me', x, y + 28, SOFT);
  blocks(p, String(t.rating), x, y + 50, 250, { width: room, fill: CREAM });
  text(p, 'Everyone else', x, y + 356, SOFT);
  blocks(p, t.tmdbRating.average.toFixed(1), x, y + 378, w * 1.5 - 378, {
    width: room,
    fill: accent,
    dot: main,
  });
  const end = displayName(p, t.title, MARGIN, y + w * 1.5 + 48, CREAM, {
    width: INNER,
    height: 96,
  });
  p.font(36, 600);
  text(p, 'I stand by it.', MARGIN, end + 66, SOFT);
  footer(p, [t]);
}

function drawHabits(p: Page) {
  p.font(44, 600);
  text(p, `How I spent ${p.data.year}`, MARGIN, 36, CREAM);
  const colours = [LILAC, CREAM, RED, LIME];
  const stamps = stampsFor(p.data).slice(0, 4);
  const step = 1060 / stamps.length;
  stamps.forEach((stamp, i) => {
    const y = 88 + i * step;
    const height = Math.min(150, step - 110);
    blocks(p, stamp.name, MARGIN, y, height, {
      width: INNER,
      fill: colours[i] ?? CREAM,
      dot: colours[(i + 2) % colours.length] ?? RED,
    });
    p.font(34, 500);
    wrap(p, stamp.line, INNER, 2).forEach((line, n) => {
      text(p, line, MARGIN, y + height + 52 + n * 42, CREAM);
    });
  });
  footer(p);
}

/** One bar per month, cut like the letters. */
function drawMonths(p: Page) {
  const { ctx } = p;
  const { main, accent } = p.theme;
  const { months } = p.data;
  const max = Math.max(...months);
  const busiest = months.indexOf(max);
  blocks(p, MONTHS[busiest] ?? '', MARGIN, 0, 190, { width: INNER });
  p.font(44, 600);
  text(p, `did the most: ${plural(max, 'title')}.`, MARGIN, 270, CREAM);
  const ground = 1080;
  const gap = 10;
  const w = (INNER - gap * 11) / 12;
  months.forEach((n, i) => {
    const x = MARGIN + i * (w + gap);
    const h = n > 0 ? Math.max(w / 2, (n / max) * 680) : 6;
    const colour = i === busiest ? accent : main;
    const r = Math.min(w, h);
    ctx.fillStyle = n > 0 ? colour : '#3a372c';
    ctx.beginPath();
    ctx.roundRect(x, ground - h, w, h, n > 0 ? (i % 2 ? [0, r, 0, 0] : [r, 0, 0, 0]) : 0);
    ctx.fill();
    if (n > 0)
      display(p, String(n), x + w / 2, ground - h - 40, i === busiest ? CREAM : SOFT, {
        width: w,
        height: 26,
        align: 'center',
      });
    p.font(30, i === busiest ? 800 : 500);
    text(p, MONTHS[i]?.[0] ?? '', x + w / 2, ground + 44, i === busiest ? CREAM : SOFT, 'center');
  });
  footer(p);
}

/** Everything the year adds up to, like the end of a bill. */
function drawTotal(p: Page) {
  const { ctx, data } = p;
  const { totals } = data;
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
  text(p, `The bill for ${data.year}`, MARGIN, 36, CREAM);
  const colours = [RED, YELLOW, LILAC, LIME, ORANGE, CREAM];
  const step = 116;
  let y = 84;
  rows.forEach(([name, value], i) => {
    ctx.fillStyle = '#3a372c';
    ctx.fillRect(MARGIN, y, INNER, 2);
    p.font(42, 500);
    text(p, name, MARGIN, y + 74, CREAM);
    display(p, value, RIGHT, y + 30, colours[i] ?? CREAM, {
      width: 420,
      height: 58,
      align: 'right',
    });
    y += step;
  });
  const titles = plural(totals.movies + totals.series + totals.games, 'title');
  blocks(p, titles, MARGIN, y + 16, 210, { width: INNER });
  p.font(38, 500);
  const eggs = insteadOf(time, 'eggs');
  text(p, eggs ? `Or ${eggs}. No refunds.` : 'No refunds.', MARGIN, y + 290, SOFT);
  footer(p);
}

function themeOf(id: SlideId, data: WrappedResponse): Theme {
  const { totals, months, favourites, disagreement } = data;
  const year = String(data.year);
  switch (id) {
    case 'movies':
      return { main: RED, accent: YELLOW, word: String(totals.movies) };
    case 'shows':
      return { main: LILAC, accent: RED, word: String(totals.series) };
    case 'games':
      return { main: LIME, accent: ORANGE, word: String(totals.games) };
    case 'favourite':
      return { main: YELLOW, accent: RED, word: String(favourites[0]?.rating ?? year) };
    case 'take':
      return { main: ORANGE, accent: BLUE, word: String(disagreement?.rating ?? year) };
    case 'months':
      return {
        main: GREEN,
        accent: RED,
        word: MONTHS[months.indexOf(Math.max(...months))]?.slice(0, 3) ?? year,
      };
    case 'total':
      return {
        main: CREAM,
        accent: RED,
        word: String(totals.movies + totals.series + totals.games),
      };
    default:
      return { main: id === 'summary' ? CREAM : YELLOW, accent: RED, word: year };
  }
}

export async function drawSlide(
  id: SlideId,
  data: WrappedResponse,
  format: ShareFormat,
  today: string,
  load: PosterLoader,
): Promise<Blob> {
  await loadDisplayFont();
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
    theme: themeOf(id, data),
  };
  backdrop(page);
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
