import type { WrappedResponse, WrappedSign, WrappedTitle } from '@seen/shared';
import { formatDayMonth, plural } from './format.js';

/** The personality of a year: its sign, and the stamps for the owner's habits. */

export interface Constellation {
  /** Star positions on a 100 × 100 sky. */
  stars: readonly (readonly [number, number])[];
  /** Pairs of star indexes to join. */
  lines: readonly (readonly [number, number])[];
}

export interface Sign extends Constellation {
  name: string;
  subject: string;
  line: string;
  /** Hue of the sky behind it, in hsl degrees. */
  hue: number;
}

/** Joins the stars from `from` to `to` in order, and back to the start when `closed`. */
function path(from: number, to: number, closed = false): [number, number][] {
  const out: [number, number][] = [];
  for (let i = from; i < to; i++) out.push([i, i + 1]);
  if (closed) out.push([to, from]);
  return out;
}

export const SIGNS: Record<WrappedSign, Sign> = {
  // A stopwatch.
  sport: {
    name: 'The Extra Time',
    subject: 'Sport and racing',
    line: 'The final whistle is only a suggestion.',
    hue: 150,
    stars: [
      [50, 24],
      [73, 34],
      [82, 57],
      [73, 80],
      [50, 90],
      [27, 80],
      [18, 57],
      [27, 34],
      [50, 12],
      [39, 9],
      [61, 9],
      [50, 57],
      [50, 40],
      [63, 64],
    ],
    lines: [...path(0, 7, true), [0, 8], [9, 8], [8, 10], [11, 12], [11, 13]],
  },
  crime: {
    name: 'The Magnifying Glass',
    subject: 'Crime and mystery',
    line: 'You knew who did it by the second scene. Mostly.',
    hue: 42,
    stars: [
      [40, 10],
      [59, 18],
      [68, 38],
      [60, 58],
      [40, 66],
      [20, 58],
      [12, 38],
      [21, 18],
      [75, 74],
      [90, 90],
      [28, 34],
      [36, 25],
    ],
    lines: [...path(0, 7, true), [3, 8], [8, 9], [10, 11]],
  },
  space: {
    name: 'The Comet',
    subject: 'Sci-fi and fantasy',
    line: 'You visit this planet between seasons.',
    hue: 262,
    stars: [
      [74, 10],
      [90, 22],
      [84, 41],
      [64, 41],
      [58, 22],
      [40, 34],
      [10, 52],
      [46, 54],
      [18, 80],
      [66, 60],
      [46, 92],
    ],
    lines: [...path(0, 4, true), [4, 5], [5, 6], [3, 7], [7, 8], [3, 9], [9, 10]],
  },
  heart: {
    name: 'The Open Umbrella',
    subject: 'Drama and romance',
    line: 'You watch the rain scenes twice.',
    hue: 215,
    stars: [
      [8, 50],
      [22, 26],
      [50, 14],
      [78, 26],
      [92, 50],
      [71, 43],
      [50, 50],
      [29, 43],
      [50, 5],
      [50, 82],
      [42, 92],
      [32, 85],
    ],
    lines: [...path(0, 7, true), [2, 8], [2, 6], [6, 9], [9, 10], [10, 11]],
  },
  laughs: {
    name: 'The Banana Peel',
    subject: 'Comedy and animation',
    line: 'You see the fall coming and laugh anyway.',
    hue: 52,
    stars: [
      [54, 8],
      [50, 26],
      [26, 40],
      [6, 74],
      [36, 60],
      [40, 90],
      [52, 58],
      [68, 88],
      [66, 56],
      [94, 72],
      [76, 38],
    ],
    lines: [[0, 1], ...path(1, 10, true)],
  },
  action: {
    name: 'The Getaway Car',
    subject: 'Action and adventure',
    line: 'You leave the engine running during the credits.',
    hue: 12,
    stars: [
      [6, 64],
      [9, 47],
      [28, 43],
      [40, 26],
      [66, 26],
      [79, 43],
      [94, 49],
      [94, 64],
      [28, 56],
      [37, 66],
      [28, 76],
      [19, 66],
      [73, 56],
      [82, 66],
      [73, 76],
      [64, 66],
      [54, 26],
      [54, 43],
    ],
    lines: [
      ...path(0, 7),
      ...path(8, 11, true),
      ...path(12, 15, true),
      [0, 11],
      [9, 15],
      [13, 7],
      [16, 17],
      [2, 17],
      [17, 5],
    ],
  },
  dark: {
    name: 'The Creaky Door',
    subject: 'Horror',
    line: 'You always check what the noise was.',
    hue: 295,
    stars: [
      [24, 8],
      [78, 8],
      [78, 88],
      [24, 88],
      [56, 18],
      [56, 97],
      [48, 57],
    ],
    lines: [...path(0, 3, true), [0, 4], [4, 5], [5, 3]],
  },
  real: {
    name: 'The Field Notebook',
    subject: 'Documentaries and history',
    line: 'You say “actually”, and then you are right.',
    hue: 185,
    stars: [
      [26, 10],
      [80, 10],
      [80, 90],
      [26, 90],
      [18, 28],
      [32, 28],
      [18, 50],
      [32, 50],
      [18, 72],
      [32, 72],
      [44, 34],
      [68, 34],
      [44, 50],
      [68, 50],
      [44, 66],
      [58, 66],
    ],
    lines: [...path(0, 3, true), [4, 5], [6, 7], [8, 9], [10, 11], [12, 13], [14, 15]],
  },
};

/** Why the year has its sign: "Sport and racing: 7 times the usual share." */
export function signReason(data: WrappedResponse): string {
  if (!data.sign) return '';
  const { id, ratio, titles } = data.sign;
  const { subject } = SIGNS[id];
  if (ratio < 1.1) return `${subject}: ${plural(titles, 'title')} this year.`;
  return `${subject}: ${ratio >= 3 ? Math.round(ratio) : ratio} times the usual share.`;
}

export interface Stamp {
  id: string;
  name: string;
  line: string;
  /** The title it is about, to link to. */
  title?: WrappedTitle;
}

const WEEKDAYS = [
  ['Monday', 'Somebody has to be.'],
  ['Tuesday', 'An underrated choice.'],
  ['Wednesday', 'Halfway is far enough.'],
  ['Thursday', 'Friday was too far away.'],
  ['Friday', 'Right on time.'],
  ['Saturday', 'No alarm was set.'],
  ['Sunday', 'Monday can wait.'],
] as const;

const GAP_MIN = 0.5;
const FRESH_SHARE = 0.4;
const OLD_YEARS = 25;
const MANY_GENRES = 20;

/** The stamps a year earned, the most personal first. */
export function stampsFor(data: WrappedResponse): Stamp[] {
  const { habits: h, totals, year, streak, disagreement, first } = data;
  const stamps: Stamp[] = [];
  const gap = h?.ratingGap ?? 0;
  if (gap <= -GAP_MIN)
    stamps.push({
      id: 'tough',
      name: 'Tough crowd',
      line: `Ratings ${Math.abs(gap)} below everyone else’s.`,
    });
  if (gap >= GAP_MIN)
    stamps.push({
      id: 'soft',
      name: 'Soft spot',
      line: `Ratings ${gap} above everyone else’s.`,
    });
  if (h?.binge)
    stamps.push({
      id: 'binge',
      name: 'One more episode',
      line: `${h.binge.episodes} of ${h.binge.title.title} on ${formatDayMonth(h.binge.on)}.`,
      title: h.binge.title,
    });
  const weekday = h?.weekday ? WEEKDAYS[h.weekday - 1] : undefined;
  if (weekday)
    stamps.push({
      id: 'weekday',
      name: `${weekday[0]} person`,
      line: `The most active day. ${weekday[1]}`,
    });
  if (streak)
    stamps.push({
      id: 'streak',
      name: 'On a roll',
      line: `${streak.days} days in a row, ${formatDayMonth(streak.from)} to ${formatDayMonth(streak.to)}.`,
    });
  if (disagreement)
    stamps.push({
      id: 'disagreement',
      name: 'Against the crowd',
      line: `${disagreement.title}: a ${disagreement.rating}, against ${disagreement.tmdbRating.average?.toFixed(1)} from everyone else.`,
      title: disagreement,
    });
  if (h?.rewatch)
    stamps.push({
      id: 'rewatch',
      name: 'Again, again',
      line: `${h.rewatch.title.title}, ${h.rewatch.times} times.`,
      title: h.rewatch.title,
    });
  if (h?.oldest?.releaseYear && year - h.oldest.releaseYear >= OLD_YEARS)
    stamps.push({
      id: 'oldest',
      name: 'Time traveller',
      line: `Back to ${h.oldest.releaseYear} for ${h.oldest.title}.`,
      title: h.oldest,
    });
  const titles = totals.movies + totals.series + totals.games;
  if (h && h.fresh >= 5 && h.fresh / titles >= FRESH_SHARE)
    stamps.push({
      id: 'fresh',
      name: 'Fresh out',
      line: `${h.fresh} of ${titles} titles came out in ${year}.`,
    });
  if (h && h.genres >= MANY_GENRES)
    stamps.push({
      id: 'genres',
      name: 'Bit of everything',
      line: `${h.genres} genres in one year.`,
    });
  if (first)
    stamps.push({
      id: 'first',
      name: 'Opening act',
      line: `${first.title}, on ${formatDayMonth(first.firstOn)}.`,
      title: first,
    });
  return stamps;
}
