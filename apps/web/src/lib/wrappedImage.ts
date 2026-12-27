import type { WrappedResponse, WrappedTitle } from '@seen/shared';
import { plural } from './format.js';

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
