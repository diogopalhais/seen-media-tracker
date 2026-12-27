import { WrappedParamsSchema, type WrappedResponse } from '@seen/shared';
import { Hono, type MiddlewareHandler } from 'hono';
import type { WrappedService } from '../services/wrapped.js';
import type { AppEnv } from '../types.js';
import { validate } from '../validate.js';

export interface WrappedDeps {
  wrapped: WrappedService;
  requireAuth: MiddlewareHandler<AppEnv>;
}

export function wrappedRoutes(deps: WrappedDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  /** The owner's year in numbers. A year without activity answers with zeros. */
  router.get(
    '/wrapped/:year',
    deps.requireAuth,
    validate('param', WrappedParamsSchema),
    async (c) => {
      const body: WrappedResponse = await deps.wrapped.forYear(c.req.valid('param').year);
      return c.json(body, 200);
    },
  );

  return router;
}
