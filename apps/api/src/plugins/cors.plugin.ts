import fp from 'fastify-plugin';
import cors from '@fastify/cors';
import type { FastifyPluginAsync } from 'fastify';

import { config } from '../config/env';

function corsOrigin(): boolean | string | string[] {
  const raw = config.CORS_ORIGIN?.trim();
  if (raw) {
    const origins = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (origins.length === 0) {
      return config.NODE_ENV === 'production' ? false : true;
    }
    return origins.length === 1 ? origins[0]! : origins;
  }
  return config.NODE_ENV === 'production' ? false : true;
}

const corsPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(cors, {
    origin: corsOrigin(),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
};

export default fp(corsPlugin, { name: 'cors' });
