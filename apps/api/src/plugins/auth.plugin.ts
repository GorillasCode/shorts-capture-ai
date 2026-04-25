import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';

import { AppError } from '../shared/errors/app.error';
import { DEV_AUTH_USER_ID } from '../shared/dev-auth';
import { config } from '../config/env';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

// Augment Fastify request with typed user
declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

/**
 * Resolves the current user from the Authorization header.
 *
 * Dev mode (or DEV_LOGIN_ENABLED): accepts static Bearer DEV_AUTH_TOKEN, returns a fixed dev user.
 * Otherwise production: this is the slot where JWT verification lives.
 */
function devTokenAccepted(): boolean {
  return config.NODE_ENV !== 'production' || config.DEV_LOGIN_ENABLED;
}

async function resolveUser(token: string): Promise<AuthUser> {
  if (devTokenAccepted() && token === config.DEV_AUTH_TOKEN) {
    return {
      id: DEV_AUTH_USER_ID,
      email: 'dev@example.com',
      name: 'Dev User',
    };
  }

  // Future: decode and verify JWT, look up user in DB
  // const payload = verifyJwt(token)
  // return await userRepo.findById(payload.sub)

  throw AppError.unauthorized('Invalid or expired token');
}

const authPlugin: FastifyPluginAsync = async (fastify) => {
  const authenticate = async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    const authHeader = request.headers['authorization'];

    if (!authHeader?.startsWith('Bearer ')) {
      throw AppError.unauthorized('Missing or malformed Authorization header');
    }

    const token = authHeader.slice(7);
    request.user = await resolveUser(token);
  };

  fastify.decorate('authenticate', authenticate);
};

export default fp(authPlugin, { name: 'auth' });
