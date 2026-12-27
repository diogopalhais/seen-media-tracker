import { WrappedResponseSchema } from '@seen/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { episodeWatches, mediaItems, playSessions } from '../src/db/schema.js';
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
    expect((await wrapped(2025)).body.favourites[0].rating).toBe(3);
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
    expect(body.totals.episodes).toBe(1);
    expect(body.topSeries).toMatchObject([{ id, episodes: 1 }]);
  });

  it('leaves lifetime totals from a first Steam sync out of the play time', async () => {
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
    expect(body.totals).toMatchObject({ games: 2, playMinutes: 120 });
    expect(body.topGames).toMatchObject([{ id: hades, minutes: 120 }]);
  });
});
