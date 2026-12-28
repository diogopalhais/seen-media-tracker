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
  /** Games: minutes on record for the year (see `playMinutes`). */
  minutes: z.number().int().min(0),
  /** First day in the year with activity on the title. */
  firstOn: z.string(),
});
export type WrappedTitle = z.infer<typeof WrappedTitleSchema>;

/** A series with the signs of how much the owner liked it. */
export const WrappedLikedSeriesSchema = WrappedTitleSchema.extend({
  /** The rating of the whole series, or else the average of the season ratings, given in the year. */
  rating: z.number().min(1).max(10).nullable(),
  /** Episodes of the year watched by the day after they aired. */
  onTime: z.number().int().min(0),
});
export type WrappedLikedSeries = z.infer<typeof WrappedLikedSeriesSchema>;

/** Facts about how the owner watches. Each is null when the year has too little to say so. */
export const WrappedHabitsSchema = z.object({
  /** Average distance from the people's rating: negative for a strict year. */
  ratingGap: z.number().nullable(),
  /** Most episodes of one series in one day. Imported bulk days do not count. */
  binge: z
    .object({ title: WrappedTitleSchema, episodes: z.number().int(), on: z.string() })
    .nullable(),
  /** ISO weekday (1 is Monday) with the most active days. */
  weekday: z.number().int().min(1).max(7).nullable(),
  /** Titles released in the year itself. */
  fresh: z.number().int().min(0),
  oldest: WrappedTitleSchema.nullable(),
  /** The movie logged most often, when more than once. */
  rewatch: z.object({ title: WrappedTitleSchema, times: z.number().int().min(2) }).nullable(),
  genres: z.number().int().min(0),
});
export type WrappedHabits = z.infer<typeof WrappedHabitsSchema>;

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
    /**
     * Play time filed under the year. Steam gives one total for the time before the first sync; it
     * counts in the year the game was last played, so it can include earlier years.
     */
    playMinutes: z.number().int().min(0),
    /** Days with any activity. */
    days: z.number().int().min(0),
  }),
  /** Distinct titles with activity in each month, January first. */
  months: z.array(z.number().int().min(0)).length(12),
  favourites: z.array(WrappedTitleSchema),
  /** Those the owner liked most, then those without a rating, then the rest. */
  topMovies: z.array(WrappedTitleSchema).default([]),
  /** Ranked by rating and by how soon the owner watched each episode after it aired. */
  likedSeries: z.array(WrappedLikedSeriesSchema).default([]),
  topSeries: z.array(WrappedTitleSchema),
  topGames: z.array(WrappedTitleSchema),
  genres: z.array(z.object({ name: z.string(), titles: z.number().int().min(1) })),
  /** First title of the year; null in a year without activity. */
  first: WrappedTitleSchema.nullable(),
  /** Longest run of consecutive days with activity; null when it is a single day. */
  streak: z.object({ days: z.number().int().min(2), from: z.string(), to: z.string() }).nullable(),
  /** The rating furthest from the people's rating, when at least 2 points apart. */
  disagreement: WrappedTitleSchema.nullable(),
  /** Defaulted, like `topMovies`, so a response an older version stored can still be read. */
  habits: WrappedHabitsSchema.nullable().default(null),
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
