/**
 * Builds a minimal Fastify instance for route integration tests.
 *
 * No MongoDB or Redis — services are injected as mocks.
 * The authenticate preHandler always resolves to a fixed test user,
 * so tests do not need to set Authorization headers unless they are
 * specifically testing the auth logic.
 */
import Fastify, { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';

import type { AuthUser } from '../../plugins/auth.plugin';
import { registerErrorHandler } from '../../shared/middleware/error-handler';

export const TEST_USER: AuthUser = {
  id: 'test-user-000000000001',
  email: 'test@example.com',
  name: 'Test User',
};

/**
 * Build a test Fastify app with a given route plugin and its options.
 * The authenticate decorator always succeeds with TEST_USER.
 */
export async function buildTestApp<TOpts>(
  routePlugin: (fastify: FastifyInstance, opts: TOpts) => Promise<void>,
  routeOpts: TOpts,
  prefix = '/',
): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  // Register mock authenticate decorator
  await app.register(
    fp(async (fastify) => {
      fastify.decorate('authenticate', async (request: any) => {
        request.user = TEST_USER;
      });
    }),
  );

  registerErrorHandler(app);

  await app.register(routePlugin as Parameters<FastifyInstance['register']>[0], {
    prefix,
    ...routeOpts,
  } as Parameters<FastifyInstance['register']>[1]);

  await app.ready();
  return app;
}
