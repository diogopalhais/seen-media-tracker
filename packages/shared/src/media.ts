import { z } from 'zod';

export const MediaTypeSchema = z.enum(['movie', 'tv', 'game']);
export type MediaType = z.infer<typeof MediaTypeSchema>;

/** Media type filter accepted by list and search endpoints. */
export const MediaTypeFilterSchema = z.enum(['all', 'movie', 'tv', 'game']);
export type MediaTypeFilter = z.infer<typeof MediaTypeFilterSchema>;

export const GenreSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});
export type Genre = z.infer<typeof GenreSchema>;

/** TMDB community rating: average out of 10 (null when nobody has voted) and the number of votes. */
export const TmdbRatingSchema = z.object({
  average: z.number().min(0).max(10).nullable(),
  count: z.number().int().min(0),
});
export type TmdbRating = z.infer<typeof TmdbRatingSchema>;

export function toTmdbRating(
  average: number | null | undefined,
  count: number | null | undefined,
): TmdbRating {
  const votes = count ?? 0;
  return {
    average: votes > 0 && average != null ? Math.round(average * 10) / 10 : null,
    count: votes,
  };
}

export const SeasonSchema = z.object({
  seasonNumber: z.number().int().min(0),
  name: z.string(),
  episodeCount: z.number().int().min(0),
  airDate: z.string().nullable(),
  /** TMDB season 0 holds specials; flagged so the UI can label it. */
  isSpecials: z.boolean(),
  /** People's rating of the season, null without votes. Absent on snapshots stored before it was. */
  rating: z.number().min(0).max(10).nullable().optional(),
});
export type Season = z.infer<typeof SeasonSchema>;

/** A person credited on a title. `role` is the character for cast and the job for crew. */
export const PersonCreditSchema = z.object({
  tmdbId: z.number().int(),
  name: z.string(),
  role: z.string(),
  profileUrl: z.url().nullable(),
  tmdbUrl: z.url(),
});
export type PersonCredit = z.infer<typeof PersonCreditSchema>;

/**
 * A network, production company, game studio or platform. `tmdbId` is the provider's id (IGDB for
 * games). Logos are provided but not shown yet (often dark on dark).
 */
export const CompanySchema = z.object({
  tmdbId: z.number().int(),
  name: z.string(),
  logoUrl: z.url().nullable(),
});
export type Company = z.infer<typeof CompanySchema>;

/** One episode as reported by the provider: the last or the next to air. */
export const AiredEpisodeSchema = z.object({
  seasonNumber: z.number().int().min(0),
  episodeNumber: z.number().int().min(0),
  name: z.string(),
  airDate: z.string().nullable(),
});
export type AiredEpisode = z.infer<typeof AiredEpisodeSchema>;

/** Provider status label, kept verbatim: "Returning Series", "Ended", "Canceled", "In Production", "Released", "Early Access", ... */
export const TitleStatusSchema = z.string();
export const ENDED_STATUSES: readonly string[] = ['Ended', 'Canceled'];

/** A series is treated as ongoing (worth refreshing) unless the provider says it ended or was canceled. */
export function isOngoingSeries(status: string | null | undefined): boolean {
  return status == null || !ENDED_STATUSES.includes(status);
}

export const IsoTimestampSchema = z.iso.datetime({ offset: false });

/** Verb the owner uses for a media type: movies and series are watched, games are played. */
export function watchVerb(mediaType: MediaType): {
  past: 'Watched' | 'Played';
  noun: 'watch' | 'play';
} {
  return mediaType === 'game'
    ? { past: 'Played', noun: 'play' }
    : { past: 'Watched', noun: 'watch' };
}

/** Snapshot of a title's metadata as stored in the library. */
export const MediaItemSchema = z.object({
  id: z.string(),
  mediaType: MediaTypeSchema,
  tmdbId: z.number().int().positive(),
  title: z.string(),
  originalTitle: z.string(),
  releaseYear: z.number().int().nullable(),
  releaseDate: z.string().nullable(),
  posterUrl: z.url().nullable(),
  backdropUrl: z.url().nullable(),
  overview: z.string(),
  genres: z.array(GenreSchema),
  runtimeMinutes: z.number().int().nullable(),
  numberOfSeasons: z.number().int().nullable(),
  tmdbRating: TmdbRatingSchema,
  /** Page at the metadata provider: TMDB for movies and series, IGDB for games. */
  tmdbUrl: z.url(),
  status: TitleStatusSchema.nullable(),
  /** Series only; null for movies, games or when unknown. */
  lastEpisodeToAir: AiredEpisodeSchema.nullable(),
  nextEpisodeToAir: AiredEpisodeSchema.nullable(),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type MediaItem = z.infer<typeof MediaItemSchema>;

/** Library membership fields attached to search results and title details. */
export const LibraryMembershipSchema = z.object({
  inLibrary: z.boolean(),
  libraryItemId: z.string().nullable(),
  /** Saved for later and not started. Missing in replies of older API versions. */
  inWatchlist: z.boolean().default(false),
});
export type LibraryMembership = z.infer<typeof LibraryMembershipSchema>;

/** Full details of a title fetched from the metadata provider, for preview before logging. */
export const TitleDetailsSchema = z
  .object({
    mediaType: MediaTypeSchema,
    tmdbId: z.number().int().positive(),
    title: z.string(),
    originalTitle: z.string(),
    releaseYear: z.number().int().nullable(),
    releaseDate: z.string().nullable(),
    overview: z.string(),
    posterUrl: z.url().nullable(),
    backdropUrl: z.url().nullable(),
    genres: z.array(GenreSchema),
    runtimeMinutes: z.number().int().nullable(),
    numberOfSeasons: z.number().int().nullable(),
    /** Present for TV series only, ascending by season number. */
    seasons: z.array(SeasonSchema).nullable(),
    tmdbRating: TmdbRatingSchema,
    tmdbUrl: z.url(),
    status: TitleStatusSchema.nullable(),
    lastEpisodeToAir: AiredEpisodeSchema.nullable(),
    nextEpisodeToAir: AiredEpisodeSchema.nullable(),
    /** Top billed cast in provider order, at most 15. */
    cast: z.array(PersonCreditSchema),
    /** Directors and writers for movies; creators for series. */
    crew: z.array(PersonCreditSchema),
    /** Series only (empty for movies and games). */
    networks: z.array(CompanySchema),
    /** Movies and series; empty for games, which use developers and publishers. */
    productionCompanies: z.array(CompanySchema),
    /** Games only (empty otherwise). */
    platforms: z.array(CompanySchema),
    developers: z.array(CompanySchema),
    publishers: z.array(CompanySchema),
    /** Displayed rating when the title is already in the library. */
    rating: z.number().int().nullable(),
  })
  .extend(LibraryMembershipSchema.shape);
export type TitleDetails = z.infer<typeof TitleDetailsSchema>;
