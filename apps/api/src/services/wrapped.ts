import {
  mediaPosterUrl,
  toTmdbRating,
  WRAPPED_FAVOURITES_LIMIT,
  WRAPPED_LIST_LIMIT,
  type WrappedResponse,
  type WrappedTitle,
} from '@seen/shared';
import { asc, between, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { episodeWatches, mediaItems, playSessions, watchEntries } from '../db/schema.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_MINUTES = 24 * 60;
const MIN_DISAGREEMENT = 2;

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/**
 * Whether a play session is time spent around its date. The first sync of a game files its lifetime
 * total on its last-played day: such a row is recorded days later, or is longer than a day.
 */
function isMeasured(play: { playedOn: string; minutes: number; createdAt: Date }): boolean {
  const recordedOn = play.createdAt.toISOString().slice(0, 10);
  return play.minutes <= DAY_MINUTES && dayNumber(recordedOn) - dayNumber(play.playedOn) <= 1;
}

function longestStreak(days: string[]): WrappedResponse['streak'] {
  let best: { days: number; from: string; to: string } | null = null;
  let from = days[0];
  let length = 0;
  days.forEach((day, i) => {
    const previous = days[i - 1];
    if (previous !== undefined && dayNumber(day) - dayNumber(previous) === 1) length++;
    else {
      from = day;
      length = 1;
    }
    if (length >= 2 && length > (best?.days ?? 0))
      best = { days: length, from: from as string, to: day };
  });
  return best;
}

/** Summarises one calendar year of the owner's activity. */
export class WrappedService {
  constructor(private readonly db: Db) {}

  async forYear(year: number): Promise<WrappedResponse> {
    const from = `${year}-01-01`;
    const to = `${year}-12-31`;
    const [years, logs, ticks, plays] = await Promise.all([
      this.years(),
      this.db
        .select()
        .from(watchEntries)
        .where(between(watchEntries.watchedOn, from, to))
        .orderBy(asc(watchEntries.watchedOn), asc(watchEntries.createdAt)),
      this.db
        .select()
        .from(episodeWatches)
        .where(between(episodeWatches.watchedOn, from, to)),
      this.db
        .select()
        .from(playSessions)
        .where(between(playSessions.playedOn, from, to)),
    ]);

    const events = [
      ...logs.map((l) => ({ itemId: l.mediaItemId, on: l.watchedOn, at: l.createdAt })),
      ...ticks.map((t) => ({ itemId: t.mediaItemId, on: t.watchedOn, at: t.createdAt })),
      ...plays.map((p) => ({ itemId: p.mediaItemId, on: p.playedOn, at: p.createdAt })),
    ].sort((a, b) => a.on.localeCompare(b.on) || a.at.getTime() - b.at.getTime());
    const ids = [...new Set(events.map((e) => e.itemId))];
    const [items, tickedSeasons] =
      ids.length === 0
        ? [[], []]
        : await Promise.all([
            this.db.select().from(mediaItems).where(inArray(mediaItems.id, ids)),
            this.db
              .selectDistinct({
                itemId: episodeWatches.mediaItemId,
                season: episodeWatches.seasonNumber,
              })
              .from(episodeWatches)
              .where(inArray(episodeWatches.mediaItemId, ids)),
          ]);
    const itemById = new Map(items.map((i) => [i.id, i]));

    const add = (map: Map<string, number>, key: string, n: number) =>
      map.set(key, (map.get(key) ?? 0) + n);
    const episodes = new Map<string, number>();
    for (const t of ticks) add(episodes, t.mediaItemId, 1);
    // A season logged as a whole counts its episodes, unless they are also ticked one by one.
    const ticked = new Set(tickedSeasons.map((s) => `${s.itemId}:${s.season}`));
    for (const l of logs) {
      if (l.season === null || ticked.has(`${l.mediaItemId}:${l.season}`)) continue;
      const season = itemById.get(l.mediaItemId)?.seasons?.find((s) => s.seasonNumber === l.season);
      add(episodes, l.mediaItemId, season?.episodeCount ?? 0);
    }
    const minutes = new Map<string, number>();
    for (const p of plays) if (isMeasured(p)) add(minutes, p.mediaItemId, p.minutes);
    // Logs are in date order, so the last rating of the year wins.
    const ratings = new Map<string, number>();
    for (const l of logs) if (l.rating !== null) ratings.set(l.mediaItemId, l.rating);
    const firstOn = new Map<string, string>();
    for (const e of events) if (!firstOn.has(e.itemId)) firstOn.set(e.itemId, e.on);

    // In order of first activity, which also settles ties below.
    const titles: WrappedTitle[] = ids.flatMap((id) => {
      const item = itemById.get(id);
      if (!item) return [];
      return {
        id,
        mediaType: item.mediaType,
        tmdbId: item.tmdbId,
        title: item.title,
        releaseYear: item.releaseYear,
        posterUrl: mediaPosterUrl(item.mediaType, item.posterPath),
        rating: ratings.get(id) ?? null,
        tmdbRating: toTmdbRating(item.tmdbVoteAverage, item.tmdbVoteCount),
        episodes: episodes.get(id) ?? 0,
        minutes: minutes.get(id) ?? 0,
        firstOn: firstOn.get(id) as string,
      };
    });
    const rated = titles.filter((t) => t.rating !== null);
    const gap = (t: WrappedTitle) =>
      t.rating === null || t.tmdbRating.average === null
        ? 0
        : Math.abs(t.rating - t.tmdbRating.average);

    const genres = new Map<string, number>();
    for (const item of items)
      for (const name of new Set(item.genres.map((g) => g.name))) add(genres, name, 1);

    const months = Array.from({ length: 12 }, () => new Set<string>());
    for (const e of events) months[Number(e.on.slice(5, 7)) - 1]?.add(e.itemId);
    const days = [...new Set(events.map((e) => e.on))];
    const count = (type: WrappedTitle['mediaType']) =>
      titles.filter((t) => t.mediaType === type).length;
    const sum = (map: Map<string, number>) => [...map.values()].reduce((a, b) => a + b, 0);

    return {
      year,
      years,
      totals: {
        movies: count('movie'),
        series: count('tv'),
        games: count('game'),
        episodes: sum(episodes),
        movieMinutes: logs.reduce((n, l) => {
          const item = itemById.get(l.mediaItemId);
          return n + (item?.mediaType === 'movie' ? (item.runtimeMinutes ?? 0) : 0);
        }, 0),
        playMinutes: sum(minutes),
        days: days.length,
      },
      months: months.map((m) => m.size),
      favourites: rated
        .slice()
        .sort(
          (a, b) =>
            (b.rating ?? 0) - (a.rating ?? 0) ||
            (b.tmdbRating.average ?? 0) - (a.tmdbRating.average ?? 0),
        )
        .slice(0, WRAPPED_FAVOURITES_LIMIT),
      topSeries: titles
        .filter((t) => t.episodes > 0)
        .sort((a, b) => b.episodes - a.episodes)
        .slice(0, WRAPPED_LIST_LIMIT),
      topGames: titles
        .filter((t) => t.minutes > 0)
        .sort((a, b) => b.minutes - a.minutes)
        .slice(0, WRAPPED_LIST_LIMIT),
      genres: [...genres]
        .map(([name, n]) => ({ name, titles: n }))
        .sort((a, b) => b.titles - a.titles || a.name.localeCompare(b.name))
        .slice(0, WRAPPED_LIST_LIMIT),
      first: titles[0] ?? null,
      streak: longestStreak(days),
      disagreement:
        rated.filter((t) => gap(t) >= MIN_DISAGREEMENT).sort((a, b) => gap(b) - gap(a))[0] ?? null,
    };
  }

  private async years(): Promise<number[]> {
    const rows = await Promise.all([
      this.db
        .selectDistinct({ year: sql<number>`extract(year from ${watchEntries.watchedOn})::int` })
        .from(watchEntries),
      this.db
        .selectDistinct({ year: sql<number>`extract(year from ${episodeWatches.watchedOn})::int` })
        .from(episodeWatches),
      this.db
        .selectDistinct({ year: sql<number>`extract(year from ${playSessions.playedOn})::int` })
        .from(playSessions),
    ]);
    return [...new Set(rows.flat().map((r) => r.year))].sort((a, b) => b - a);
  }
}
