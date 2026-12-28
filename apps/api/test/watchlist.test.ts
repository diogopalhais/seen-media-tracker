import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mediaItems, watchlist } from '../src/db/schema.js';
import { createTestContext, json, logWatch, type TestContext } from './helpers.js';

let ctx: TestContext;
let token: string;
beforeAll(async () => {
  ctx = await createTestContext();
  token = await ctx.login();
});
afterAll(() => ctx.close());
beforeEach(async () => {
  await ctx.db.db.delete(watchlist);
  await ctx.db.db.delete(mediaItems);
  ctx.provider.unavailable = false;
});

const add = (path: string) => ctx.request(`/api/v1/watchlist/${path}`, { method: 'PUT', token });
const remove = (path: string) =>
  ctx.request(`/api/v1/watchlist/${path}`, { method: 'DELETE', token });
const titles = async () =>
  (await json(await ctx.request('/api/v1/watchlist', { token }))).items.map((i: any) => i.title);
const title = async (path: string) => json(await ctx.request(`/api/v1/titles/${path}`, { token }));

describe('watchlist', () => {
  it('requires authentication', async () => {
    expect((await ctx.request('/api/v1/watchlist')).status).toBe(401);
    for (const method of ['PUT', 'DELETE'])
      expect((await ctx.request('/api/v1/watchlist/movie/550', { method })).status).toBe(401);
  });

  it('saves movies, series and games, last added first', async () => {
    const res = await add('movie/438631');
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      mediaType: 'movie',
      tmdbId: 438631,
      title: 'Dune',
      releaseYear: 2021,
      releaseDate: '2021-09-15',
      posterUrl: 'https://image.tmdb.org/t/p/w342/dune2021.jpg',
      tmdbRating: { average: 7.8, count: 12345 },
      addedAt: ctx.clock.current.toISOString(),
    });
    ctx.clock.advance(1000);
    await add('tv/95396');
    ctx.clock.advance(1000);
    await add('game/113112');
    expect(await titles()).toEqual(['Hades', 'Severance', 'Dune']);
  });

  it('keeps the place of a title that is saved twice', async () => {
    await add('movie/438631');
    ctx.clock.advance(1000);
    await add('tv/95396');
    ctx.clock.advance(1000);
    expect((await add('movie/438631')).status).toBe(200);
    expect(await titles()).toEqual(['Severance', 'Dune']);
  });

  it('removes a title, and accepts removing it again', async () => {
    await add('movie/550');
    expect((await remove('movie/550')).status).toBe(204);
    expect(await titles()).toEqual([]);
    expect((await remove('movie/550')).status).toBe(204);
  });

  it('reports unknown titles, bad kinds and provider outages', async () => {
    expect((await add('movie/999')).status).toBe(404);
    expect((await add('book/1')).status).toBe(400);
    ctx.provider.unavailable = true;
    expect((await json(await add('movie/550'))).error.code).toBe('upstream_unavailable');
  });

  it('marks saved titles in search, discover and title details, by kind', async () => {
    await add('movie/438631');
    const search = await json(await ctx.request('/api/v1/search?q=dune', { token }));
    expect(Object.fromEntries(search.results.map((r: any) => [r.tmdbId, r.inWatchlist]))).toEqual({
      438631: true,
      841: false,
      90228: false,
    });
    const discover = await json(await ctx.request('/api/v1/discover', { token }));
    expect(discover.trending.map((r: any) => r.inWatchlist)).toEqual([false, true, false]);
    expect(await title('movie/438631')).toMatchObject({ inWatchlist: true, inLibrary: false });
    expect((await title('movie/841')).inWatchlist).toBe(false);
  });

  it('stays out of the library and the public feed', async () => {
    await add('movie/550');
    expect((await json(await ctx.request('/api/v1/library', { token }))).items).toEqual([]);
    expect((await json(await ctx.request('/api/v1/public/recent'))).items).toEqual([]);
  });

  it('leaves out a logged title, and brings it back when the log is undone', async () => {
    await add('movie/550');
    const { body } = await logWatch(ctx, token, {
      mediaType: 'movie',
      tmdbId: 550,
      watchedOn: '2026-09-01',
    });
    expect(await titles()).toEqual([]);
    expect(await title('movie/550')).toMatchObject({ inWatchlist: false, inLibrary: true });
    await ctx.request(`/api/v1/watches/${body.entry.id}`, { method: 'DELETE', token });
    expect(await titles()).toEqual(['Fight Club']);
    expect((await title('movie/550')).inWatchlist).toBe(true);
  });

  it('leaves out a series once an episode is ticked', async () => {
    await add('tv/95396');
    const res = await ctx.request('/api/v1/watches/episodes', {
      method: 'PUT',
      token,
      json: {
        tmdbId: 95396,
        episodes: [{ seasonNumber: 1, episodeNumber: 1 }],
        watched: true,
        watchedOn: '2026-09-01',
      },
    });
    expect(res.status).toBe(200);
    expect(await titles()).toEqual([]);
  });

  it('refuses a title that is already in the library', async () => {
    await logWatch(ctx, token, { mediaType: 'movie', tmdbId: 550, watchedOn: '2026-09-01' });
    const res = await add('movie/550');
    expect(res.status).toBe(400);
    expect((await json(res)).error.message).toBe('This title is already in your library');
  });

  it('leaves out a game once Steam reports play time', async () => {
    await add('game/113112');
    ctx.steam.games = [
      {
        appId: 1145360,
        name: 'Hades',
        iconHash: null,
        minutesTotal: 90,
        minutesRecent: 0,
        lastPlayedAt: new Date('2026-09-01T00:00:00.000Z'),
      },
    ];
    expect((await ctx.request('/api/v1/steam/sync', { method: 'POST', token })).status).toBe(200);
    expect(await titles()).toEqual([]);
  });
});
