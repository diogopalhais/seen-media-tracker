import { z } from 'zod';
import { IsoTimestampSchema, MediaTypeSchema, TmdbRatingSchema } from './media.js';

/** A title saved to watch or play later, with what a card needs so no provider call is made to list it. */
export const WatchlistItemSchema = z.object({
  mediaType: MediaTypeSchema,
  tmdbId: z.number().int().positive(),
  title: z.string(),
  releaseYear: z.number().int().nullable(),
  releaseDate: z.string().nullable(),
  posterUrl: z.url().nullable(),
  tmdbRating: TmdbRatingSchema,
  addedAt: IsoTimestampSchema,
});
export type WatchlistItem = z.infer<typeof WatchlistItemSchema>;

/** Every saved title the owner has not started, last added first. */
export const WatchlistResponseSchema = z.object({
  items: z.array(WatchlistItemSchema),
});
export type WatchlistResponse = z.infer<typeof WatchlistResponseSchema>;
