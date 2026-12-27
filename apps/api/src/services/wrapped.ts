import {
  type Genre,
  mediaPosterUrl,
  type Season,
  toTmdbRating,
  WRAPPED_FAVOURITES_LIMIT,
  WRAPPED_LIST_LIMIT,
  type WrappedHabits,
  type WrappedResponse,
  type WrappedSign,
  type WrappedTitle,
} from '@seen/shared';
import { asc, between, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  episodeWatches,
  type MediaItemRow,
  mediaItems,
  playSessions,
  watchEntries,
} from '../db/schema.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_DISAGREEMENT = 2;

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/**
 * Episodes a season held when it was logged as watched. A season still running on that day counts
 * nothing here: how many of its episodes had been seen is only known from the ticked ones.
 */
function finishedEpisodes(item: MediaItemRow, season: Season, on: string): number {
  if (season.airDate && season.airDate > on) return 0;
  const { lastEpisodeSeason: last, lastEpisodeAirDate: lastOn } = item;
  if (last !== null && season.seasonNumber > last) return 0;
  if (season.seasonNumber === last && lastOn !== null && lastOn > on) return 0;
  return season.episodeCount;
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

const SIGN_GENRES: Record<WrappedSign, readonly string[]> = {
  sport: ['Sport', 'Racing'],
  crime: ['Crime', 'Mystery', 'Thriller'],
  space: ['Science Fiction', 'Sci-Fi & Fantasy', 'Fantasy'],
  heart: ['Drama', 'Romance', 'Music'],
  laughs: ['Comedy', 'Family', 'Animation'],
  action: ['Action', 'Adventure', 'Action & Adventure', 'War', 'Western', 'Shooter'],
  dark: ['Horror'],
  real: ['Documentary', 'History', 'Reality'],
};
/** A sign needs this many titles, and this share of the year, so one odd title does not decide it. */
const SIGN_MIN_TITLES = 3;
const SIGN_MIN_SHARE = 0.08;

/**
 * The kind of title that grew most against the whole library. Comparing with the owner's own habits,
 * not counting titles, keeps the sign from being Drama every year.
 */
function signOf(year: Genre[][], library: Genre[][]): WrappedResponse['sign'] {
  const count = (titles: Genre[][], names: readonly string[]) =>
    titles.filter((genres) => genres.some((g) => names.includes(g.name))).length;
  const candidates = (Object.keys(SIGN_GENRES) as WrappedSign[]).flatMap((id) => {
    const titles = count(year, SIGN_GENRES[id]);
    if (titles < SIGN_MIN_TITLES || titles < year.length * SIGN_MIN_SHARE) return [];
    const usual = count(library, SIGN_GENRES[id]) / library.length;
    return { id, titles, ratio: Math.round((titles / year.length / usual) * 10) / 10 };
  });
  return candidates.sort((a, b) => b.ratio - a.ratio || b.titles - a.titles)[0] ?? null;
}

const BINGE_MIN = 4;
/** More episodes of one series on one day than this is an import or a catch-up, not an evening. */
const BINGE_MAX = 16;
const MIN_RATED = 10;
const MIN_ACTIVE_DAYS = 10;

/** 1 is Monday. */
const isoWeekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/** The entry with the highest count; the first one wins a tie. */
function top<K>(counts: Map<K, number>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const entry of counts) if (!best || entry[1] > best[1]) best = entry;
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
    const [items, tickedSeasons, library] =
      ids.length === 0
        ? [[], [], []]
        : await Promise.all([
            this.db.select().from(mediaItems).where(inArray(mediaItems.id, ids)),
            this.db
              .select({
                itemId: episodeWatches.mediaItemId,
                season: episodeWatches.seasonNumber,
                episodes: sql<number>`count(*)::int`,
              })
              .from(episodeWatches)
              .where(inArray(episodeWatches.mediaItemId, ids))
              .groupBy(episodeWatches.mediaItemId, episodeWatches.seasonNumber),
            this.db.select({ genres: mediaItems.genres }).from(mediaItems),
          ]);
    const itemById = new Map(items.map((i) => [i.id, i]));

    const add = (map: Map<string, number>, key: string, n: number) =>
      map.set(key, (map.get(key) ?? 0) + n);
    const episodes = new Map<string, number>();
    for (const t of ticks) add(episodes, t.mediaItemId, 1);
    // Episodes that were logged with their season or series but never ticked one by one.
    const ticked = new Map(tickedSeasons.map((t) => [`${t.itemId}:${t.season}`, t.episodes]));
    const tickedItems = new Set(tickedSeasons.map((t) => t.itemId));
    const counted = new Set<string>();
    for (const l of logs) {
      const item = itemById.get(l.mediaItemId);
      // Next to ticks, a series log says too little about the seasons that have none.
      if (!item || (l.season === null && tickedItems.has(item.id))) continue;
      for (const season of item.seasons ?? []) {
        const key = `${item.id}:${season.seasonNumber}`;
        const covered =
          l.season === null ? season.seasonNumber > 0 : l.season === season.seasonNumber;
        if (!covered || counted.has(key)) continue;
        const missing = finishedEpisodes(item, season, l.watchedOn) - (ticked.get(key) ?? 0);
        if (missing <= 0) continue;
        counted.add(key);
        add(episodes, item.id, missing);
      }
    }
    const minutes = new Map<string, number>();
    for (const p of plays) add(minutes, p.mediaItemId, p.minutes);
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

    const titleById = new Map(titles.map((t) => [t.id, t]));
    const perDay = new Map<string, number>();
    for (const t of ticks) add(perDay, `${t.mediaItemId}:${t.watchedOn}`, 1);
    const binge = top(new Map([...perDay].filter(([, n]) => n >= BINGE_MIN && n <= BINGE_MAX)));
    const [bingeId = '', bingeOn = ''] = binge?.[0].split(':') ?? [];
    const bingeTitle = titleById.get(bingeId);
    const weekdays = new Map<number, number>();
    for (const day of days) weekdays.set(isoWeekday(day), (weekdays.get(isoWeekday(day)) ?? 0) + 1);
    const movieLogs = new Map<string, number>();
    for (const l of logs)
      if (titleById.get(l.mediaItemId)?.mediaType === 'movie') add(movieLogs, l.mediaItemId, 1);
    const again = top(movieLogs);
    const againTitle = again && again[1] > 1 ? titleById.get(again[0]) : undefined;
    const gaps = rated.flatMap((t) =>
      t.rating === null || t.tmdbRating.average === null ? [] : t.rating - t.tmdbRating.average,
    );
    const habits: WrappedHabits = {
      ratingGap:
        gaps.length >= MIN_RATED
          ? Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 10) / 10
          : null,
      binge: binge && bingeTitle ? { title: bingeTitle, episodes: binge[1], on: bingeOn } : null,
      weekday: days.length >= MIN_ACTIVE_DAYS ? (top(weekdays)?.[0] ?? null) : null,
      fresh: titles.filter((t) => t.releaseYear === year).length,
      oldest:
        titles
          .filter((t) => t.releaseYear !== null)
          .sort((a, b) => (a.releaseYear ?? 0) - (b.releaseYear ?? 0))[0] ?? null,
      rewatch: again && againTitle ? { title: againTitle, times: again[1] } : null,
      genres: genres.size,
    };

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
      sign: signOf(
        items.map((i) => i.genres),
        library.map((i) => i.genres),
      ),
      habits: titles.length > 0 ? habits : null,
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
