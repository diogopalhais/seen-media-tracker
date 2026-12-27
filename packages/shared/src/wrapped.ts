import { z } from 'zod';
import { MediaTypeSchema, TmdbRatingSchema } from './media.js';
import { RatingSchema } from './rating.js';

export const WRAPPED_FAVOURITES_LIMIT = 10;
export const WRAPPED_LIST_LIMIT = 5;

export const WrappedParamsSchema = z.object({
  year: z.coerce.number().int().min(1900).max(2999),
});

/** A library title in the yearly summary. `rating` is the last one the owner gave in that year. */
export const WrappedTitleSchema = z.object({
  id: z.string(),
  mediaType: MediaTypeSchema,
  tmdbId: z.number().int(),
  title: z.string(),
  releaseYear: z.number().int().nullable(),
  posterUrl: z.url().nullable(),
  rating: RatingSchema.nullable(),
  tmdbRating: TmdbRatingSchema,
  /** Series: episodes watched in the year. */
  episodes: z.number().int().min(0),
  /** Games: measured minutes played in the year (see `playMinutes`). */
  minutes: z.number().int().min(0),
  /** First day in the year with activity on the title. */
  firstOn: z.string(),
});
export type WrappedTitle = z.infer<typeof WrappedTitleSchema>;

/** The owner's year: totals, favourites and habits, from the logs, episode ticks and play sessions. */
export const WrappedResponseSchema = z.object({
  year: z.number().int(),
  /** Every year with activity, newest first. */
  years: z.array(z.number().int()),
  totals: z.object({
    /** Distinct titles. */
    movies: z.number().int().min(0),
    series: z.number().int().min(0),
    games: z.number().int().min(0),
    episodes: z.number().int().min(0),
    /** Running time of every movie watch, rewatches included. */
    movieMinutes: z.number().int().min(0),
    /** Play time known to fall in the year. Lifetime totals from a first Steam sync are left out. */
    playMinutes: z.number().int().min(0),
    /** Days with any activity. */
    days: z.number().int().min(0),
  }),
  /** Distinct titles with activity in each month, January first. */
  months: z.array(z.number().int().min(0)).length(12),
  favourites: z.array(WrappedTitleSchema),
  topSeries: z.array(WrappedTitleSchema),
  topGames: z.array(WrappedTitleSchema),
  genres: z.array(z.object({ name: z.string(), titles: z.number().int().min(1) })),
  /** First title of the year; null in a year without activity. */
  first: WrappedTitleSchema.nullable(),
  /** Longest run of consecutive days with activity; null when it is a single day. */
  streak: z.object({ days: z.number().int().min(2), from: z.string(), to: z.string() }).nullable(),
  /** The rating furthest from the people's rating, when at least 2 points apart. */
  disagreement: WrappedTitleSchema.nullable(),
});
export type WrappedResponse = z.infer<typeof WrappedResponseSchema>;

/** The year to look back on: the current one, or the previous one during January. */
export function wrappedYear(today: string): number {
  const year = Number(today.slice(0, 4));
  return today.slice(5, 7) === '01' ? year - 1 : year;
}

/** The yearly summary is promoted in the library in December and January. */
export function isWrappedSeason(today: string): boolean {
  return ['12', '01'].includes(today.slice(5, 7));
}
