import { TitleParamsSchema, type WatchlistResponse } from '@seen/shared';
import { Hono, type MiddlewareHandler } from 'hono';
import { ApiError } from '../errors.js';
import type { LibraryRepository } from '../services/library.js';
import { detailsFor, type MetadataProvider } from '../services/metadata/provider.js';
import type { WatchlistRepository } from '../services/watchlist.js';
import type { AppEnv } from '../types.js';
import { validate } from '../validate.js';
import { mapProviderError } from './search.js';

export interface WatchlistDeps {
  provider: MetadataProvider;
  library: LibraryRepository;
  watchlist: WatchlistRepository;
  requireAuth: MiddlewareHandler<AppEnv>;
  now: () => Date;
}

export function watchlistRoutes(deps: WatchlistDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/watchlist', deps.requireAuth, async (c) => {
    const body: WatchlistResponse = { items: await deps.watchlist.list() };
    return c.json(body, 200);
  });

  /** Idempotent, so a repeated tap or retry is harmless. */
  router.put(
    '/watchlist/:mediaType/:tmdbId',
    deps.requireAuth,
    validate('param', TitleParamsSchema),
    async (c) => {
      const { mediaType, tmdbId } = c.req.valid('param');
      if (await deps.library.isStarted(mediaType, tmdbId))
        throw ApiError.validation(
          [{ path: 'tmdbId', message: 'This title is already in your library' }],
          'This title is already in your library',
        );
      let details: Awaited<ReturnType<typeof detailsFor>>;
      try {
        details = await detailsFor(deps.provider, mediaType, tmdbId);
      } catch (err) {
        mapProviderError(err);
      }
      return c.json(await deps.watchlist.add(details, deps.now()), 200);
    },
  );

  router.delete(
    '/watchlist/:mediaType/:tmdbId',
    deps.requireAuth,
    validate('param', TitleParamsSchema),
    async (c) => {
      const { mediaType, tmdbId } = c.req.valid('param');
      await deps.watchlist.remove(mediaType, tmdbId);
      return c.body(null, 204);
    },
  );

  return router;
}
