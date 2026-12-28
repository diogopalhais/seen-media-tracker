import type { WrappedResponse, WrappedTitle } from '@seen/shared';
import { formatDayMonth } from './format.js';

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

/** Other ways to spend the time, in minutes. Apollo 11 took 8 days, 3 hours and 18 minutes. */
const INSTEAD = {
  moon: [11_718, 'trips to the Moon and back'],
  nights: [480, 'full nights of sleep'],
  marathons: [270, 'marathons'],
  eggs: [10, 'boiled eggs, one at a time'],
} as const;

/** "3 trips to the Moon and back": the first of the ways that fits at least twice in the time. */
export function insteadOf(minutes: number, ...ways: (keyof typeof INSTEAD)[]): string | null {
  for (const way of ways) {
    const [each, name] = INSTEAD[way];
    const times = Math.floor(minutes / each);
    if (times >= 2) return `${times.toLocaleString('en-GB')} ${name}`;
  }
  return null;
}
