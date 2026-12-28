import { WrappedResponseSchema } from '@seen/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { episodeWatches, mediaItems, playSessions, watchEntries } from '../src/db/schema.js';
import { createTestContext, GAMES, json, logWatch, type TestContext } from './helpers.js';

let ctx: TestContext;
let token: string;
beforeAll(async () => {
  ctx = await createTestContext();
  token = await ctx.login();
});
afterAll(() => ctx.close());
beforeEach(async () => {
  await ctx.db.db.delete(mediaItems);
});

const DUNE = 438631;
const SEVERANCE = 95396;
const wrapped = async (year: number | string) => {
  const res = await ctx.request(`/api/v1/wrapped/${year}`, { token });
  return { status: res.status, body: await json(res) };
};
const log = async (body: Record<string, unknown>): Promise<string> =>
  (await logWatch(ctx, token, body)).body.item.id;

describe('GET /api/v1/wrapped/:year', () => {
  it('needs a session and a valid year', async () => {
    expect((await ctx.request('/api/v1/wrapped/2026')).status).toBe(401);
    expect((await wrapped('last')).status).toBe(400);
  });

  it('answers an empty year with zeros', async () => {
    const { status, body } = await wrapped(2026);
    expect(status).toBe(200);
    expect(WrappedResponseSchema.parse(body)).toMatchObject({
      years: [],
      totals: { movies: 0, series: 0, games: 0, episodes: 0, days: 0 },
      favourites: [],
      first: null,
      streak: null,
      disagreement: null,
      habits: null,
    });
  });

  it('counts only the asked year, rewatches by time and titles once', async () => {
    await log({ mediaType: 'movie', tmdbId: DUNE, watchedOn: '2025-12-31', rating: 3 });
    await log({ mediaType: 'movie', tmdbId: DUNE, watchedOn: '2026-01-01', rating: 9 });
    await log({ mediaType: 'movie', tmdbId: DUNE, watchedOn: '2026-01-02' });
    const { body } = await wrapped(2026);
    expect(body.years).toEqual([2026, 2025]);
    expect(body.totals).toMatchObject({ movies: 1, movieMinutes: 310, days: 2 });
    expect(body.months).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(body.favourites).toMatchObject([{ title: 'Dune', rating: 9, firstOn: '2026-01-01' }]);
    expect(body.streak).toEqual({ days: 2, from: '2026-01-01', to: '2026-01-02' });
    expect(body.topMovies).toMatchObject([{ title: 'Dune', rating: 9 }]);
    expect((await wrapped(2025)).body.favourites[0].rating).toBe(3);
  });

  it('puts movies without a rating between the liked and the disliked ones', async () => {
    const rows = await ctx.db.db
      .insert(mediaItems)
      .values(
        ['Bad', 'Good', 'Unrated'].map((title, i) => ({
          mediaType: 'movie' as const,
          tmdbId: 9000 + i,
          title,
          originalTitle: title,
        })),
      )
      .returning();
    const ratings: Record<string, number> = { Bad: 3, Good: 8 };
    await ctx.db.db.insert(watchEntries).values(
      rows.map((r) => ({
        mediaItemId: r.id,
        watchedOn: '2026-04-01',
        rating: ratings[r.title] ?? null,
      })),
    );
    const { body } = await wrapped(2026);
    const titles = (list: { title: string }[]) => list.map((t) => t.title);
    expect(titles(body.topMovies)).toEqual(['Good', 'Unrated', 'Bad']);
    expect(titles(body.favourites)).toEqual(['Good', 'Bad']);
  });

  it('counts a logged season by its episodes, and ticked episodes once', async () => {
    const id = await log({
      mediaType: 'tv',
      tmdbId: SEVERANCE,
      watchedOn: '2026-03-01',
      season: 1,
    });
    const [item] = await ctx.db.db.select().from(mediaItems).where(eq(mediaItems.id, id));
    const inSeason = item?.seasons?.find((s) => s.seasonNumber === 1)?.episodeCount ?? 0;
    expect(inSeason).toBeGreaterThan(0);
    expect((await wrapped(2026)).body.totals.episodes).toBe(inSeason);

    await ctx.db.db
      .insert(episodeWatches)
      .values({ mediaItemId: id, seasonNumber: 1, episodeNumber: 1, watchedOn: '2026-02-01' });
    const { body } = await wrapped(2026);
    expect(body.totals.episodes).toBe(inSeason);
    expect(body.topSeries).toMatchObject([{ id, episodes: inSeason }]);

    // Logged while the season was still running: only the ticked episode is certain.
    await ctx.db.db
      .update(mediaItems)
      .set({ lastEpisodeSeason: 1, lastEpisodeAirDate: '2026-03-20' })
      .where(eq(mediaItems.id, id));
    expect((await wrapped(2026)).body.totals.episodes).toBe(1);
  });

  it('counts the finished seasons of a series logged without ticks', async () => {
    const id = await log({ mediaType: 'tv', tmdbId: SEVERANCE, watchedOn: '2026-03-01' });
    const [item] = await ctx.db.db.select().from(mediaItems).where(eq(mediaItems.id, id));
    const [first, second] = item?.seasons?.filter((s) => s.seasonNumber > 0) ?? [];
    if (!first || !second) throw new Error('The fixture needs two seasons');
    await ctx.db.db
      .update(mediaItems)
      .set({
        seasons: [
          { ...first, airDate: '2025-01-01' },
          { ...second, airDate: '2026-06-01' },
        ],
        lastEpisodeSeason: 2,
        lastEpisodeAirDate: '2026-08-01',
      })
      .where(eq(mediaItems.id, id));
    expect((await wrapped(2026)).body.totals.episodes).toBe(first.episodeCount);
  });

  it('ranks series by rating and by how soon each episode was watched', async () => {
    const rows = await ctx.db.db
      .insert(mediaItems)
      .values(
        ['Eager', 'Late', 'Rated', 'Disliked'].map((title, i) => ({
          mediaType: 'tv' as const,
          tmdbId: 9100 + i,
          title,
          originalTitle: title,
          seasons: [
            {
              seasonNumber: 1,
              name: 'Season 1',
              episodeCount: 4,
              airDate: '2026-04-01',
              isSpecials: false,
            },
          ],
        })),
      )
      .returning();
    const id = (title: string) => rows.find((r) => r.title === title)?.id as string;
    const tick = (title: string, watchedOn: string) =>
      ctx.db.db.insert(episodeWatches).values(
        [1, 2, 3, 4].map((episodeNumber) => ({
          mediaItemId: id(title),
          seasonNumber: 1,
          episodeNumber,
          watchedOn,
        })),
      );
    // Every episode airs on 1 April.
    const tvSeason = vi.spyOn(ctx.provider, 'tvSeason').mockImplementation(async (tmdbId) => ({
      tmdbId,
      seasonNumber: 1,
      name: 'Season 1',
      overview: '',
      airDate: '2026-04-01',
      posterPath: null,
      episodes: [1, 2, 3, 4].map((episodeNumber) => ({
        episodeNumber,
        name: '',
        overview: '',
        airDate: '2026-04-01',
        runtimeMinutes: null,
        stillPath: null,
        voteAverage: null,
        voteCount: 0,
      })),
    }));
    await tick('Late', '2026-06-01');
    await tick('Eager', '2026-04-02');
    await tick('Disliked', '2026-04-02');
    await ctx.db.db.insert(watchEntries).values([
      { mediaItemId: id('Rated'), watchedOn: '2026-05-01', season: 1, rating: 10 },
      { mediaItemId: id('Rated'), watchedOn: '2026-05-02', season: 2, rating: 7 },
      { mediaItemId: id('Disliked'), watchedOn: '2026-05-01', rating: 2 },
    ]);
    const liked = async () => (await wrapped(2026)).body.likedSeries;
    expect(await liked()).toMatchObject([
      { title: 'Rated', rating: 8.5, onTime: 0 },
      { title: 'Eager', rating: null, onTime: 4 },
      { title: 'Late', rating: null, onTime: 0 },
      { title: 'Disliked', rating: 2, onTime: 4 },
    ]);

    // Without air dates the ratings still rank the list.
    tvSeason.mockRejectedValue(new Error('TMDB is down'));
    expect((await liked())[0]).toMatchObject({ title: 'Rated' });
    tvSeason.mockRestore();
  });

  it('finds a binge but not an imported day, and a rewatch', async () => {
    const id = await log({ mediaType: 'tv', tmdbId: SEVERANCE, watchedOn: '2026-02-01' });
    const tick = (episodes: number, seasonNumber: number, watchedOn: string) =>
      ctx.db.db.insert(episodeWatches).values(
        Array.from({ length: episodes }, (_, i) => ({
          mediaItemId: id,
          seasonNumber,
          episodeNumber: i + 1,
          watchedOn,
        })),
      );
    await tick(40, 1, '2026-02-01');
    await tick(5, 2, '2026-02-07');
    for (const watchedOn of ['2026-03-01', '2026-03-08'])
      await log({ mediaType: 'movie', tmdbId: DUNE, watchedOn });
    const { body } = await wrapped(2026);
    expect(body.habits).toMatchObject({
      binge: { episodes: 5, on: '2026-02-07', title: { id } },
      rewatch: { times: 2, title: { title: 'Dune' } },
      weekday: null,
      ratingGap: null,
    });
  });

  it('adds up all play time of the year, with the total from a first Steam sync', async () => {
    const [hades, elden] = await Promise.all(
      GAMES.slice(0, 2).map((g) =>
        log({ mediaType: 'game', tmdbId: g.tmdbId, watchedOn: '2026-05-01' }),
      ),
    );
    const play = (mediaItemId: string | undefined, playedOn: string, minutes: number, at: string) =>
      ctx.db.db.insert(playSessions).values({
        mediaItemId: mediaItemId as string,
        source: 'steam',
        playedOn,
        minutes,
        createdAt: new Date(at),
      });
    await play(hades, '2026-09-10', 90, '2026-09-10T20:00:00Z');
    await play(hades, '2026-09-11', 30, '2026-09-12T00:10:00Z');
    await play(elden, '2026-08-01', 300, '2026-09-10T20:00:00Z');
    await play(elden, '2026-09-10', 11_548, '2026-09-10T20:00:00Z');
    const { body } = await wrapped(2026);
    expect(body.totals).toMatchObject({ games: 2, playMinutes: 11_968 });
    expect(body.topGames).toMatchObject([
      { id: elden, minutes: 11_848 },
      { id: hades, minutes: 120 },
    ]);
  });
});
