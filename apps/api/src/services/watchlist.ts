import { type MediaType, mediaPosterUrl, toTmdbRating, type WatchlistItem } from '@seen/shared';
import { and, desc, eq, inArray, not, type SQL, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { mediaItems, type WatchlistRow, watchlist } from '../db/schema.js';
import { hasActivity, membershipKey } from './library.js';
import { type ProviderTitleDetails, releaseYear } from './metadata/provider.js';

function toWatchlistItem(row: WatchlistRow): WatchlistItem {
  return {
    mediaType: row.mediaType,
    tmdbId: row.tmdbId,
    title: row.title,
    releaseYear: releaseYear(row.releaseDate),
    releaseDate: row.releaseDate,
    posterUrl: mediaPosterUrl(row.mediaType, row.posterPath),
    tmdbRating: toTmdbRating(row.tmdbVoteAverage, row.tmdbVoteCount),
    addedAt: row.addedAt.toISOString(),
  };
}

/** The owner has a log, an episode tick or play time for the saved title. */
const started = () => sql`exists (
  select 1 from ${mediaItems}
  where ${mediaItems}."media_type" = ${watchlist}."media_type"
    and ${mediaItems}."tmdb_id" = ${watchlist}."tmdb_id"
    and ${hasActivity()})`;

/**
 * Titles saved for later. They are kept apart from the library, where a row means "seen". A title
 * leaves the list once it has activity, from any source (a log, an import, a Steam sync), because
 * reads leave it out. The row stays, so undoing that log puts the title back.
 */
export class WatchlistRepository {
  constructor(private readonly db: Db) {}

  private rows(...conditions: SQL[]): Promise<WatchlistRow[]> {
    return this.db
      .select()
      .from(watchlist)
      .where(and(not(started()), ...conditions))
      .orderBy(desc(watchlist.addedAt), desc(watchlist.tmdbId));
  }

  async list(): Promise<WatchlistItem[]> {
    return (await this.rows()).map(toWatchlistItem);
  }

  /** Which of the given titles are on the list, as `membershipKey`s. */
  async membership(pairs: { mediaType: MediaType; tmdbId: number }[]): Promise<Set<string>> {
    if (pairs.length === 0) return new Set();
    const ids = [...new Set(pairs.map((p) => p.tmdbId))];
    const rows = await this.rows(inArray(watchlist.tmdbId, ids));
    return new Set(rows.map((r) => membershipKey(r.mediaType, r.tmdbId)));
  }

  /** Saves a title, or refreshes its details when it is already saved, keeping the date it was added. */
  async add(details: ProviderTitleDetails, now: Date): Promise<WatchlistItem> {
    const snapshot = {
      title: details.title,
      releaseDate: details.releaseDate,
      posterPath: details.posterPath,
      tmdbVoteAverage: details.voteAverage,
      tmdbVoteCount: details.voteCount,
    };
    const [row] = await this.db
      .insert(watchlist)
      .values({
        mediaType: details.mediaType,
        tmdbId: details.tmdbId,
        ...snapshot,
        addedAt: now,
      })
      .onConflictDoUpdate({ target: [watchlist.mediaType, watchlist.tmdbId], set: snapshot })
      .returning();
    if (!row) throw new Error('watchlist upsert returned no row');
    return toWatchlistItem(row);
  }

  async remove(mediaType: MediaType, tmdbId: number): Promise<void> {
    await this.db
      .delete(watchlist)
      .where(and(eq(watchlist.mediaType, mediaType), eq(watchlist.tmdbId, tmdbId)));
  }
}
