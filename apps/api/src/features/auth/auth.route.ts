import type { FastifyInstance } from 'fastify';

import { config } from '../../config/env';
import { DEV_AUTH_USER_ID } from '../../shared/dev-auth';

export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /auth/me
   * Returns the authenticated user's profile.
   * Requires a valid Bearer token.
   */
  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (request) => {
    return {
      success: true,
      data: request.user,
    };
  });

  /**
   * POST /auth/dev-login
   * Development-only endpoint. Returns the dev token so the frontend can
   * authenticate without a real OAuth flow.
   *
   * This route is disabled in production.
   */
  fastify.post('/dev-login', async (_request, reply) => {
    if (config.NODE_ENV === 'production' && !config.DEV_LOGIN_ENABLED) {
      return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
    }

    return {
      success: true,
      data: {
        token: config.DEV_AUTH_TOKEN,
        user: {
          id: DEV_AUTH_USER_ID,
          email: 'dev@example.com',
          name: 'Dev User',
        },
      },
    };
  });
}
