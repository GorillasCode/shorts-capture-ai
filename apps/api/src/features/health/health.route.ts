import type { FastifyInstance } from 'fastify';

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/health', async (_request, _reply) => {
    const mongoStatus = await fastify.db
      .command({ ping: 1 })
      .then(() => 'ok')
      .catch(() => 'error');

    const redisStatus = await fastify.redis
      .ping()
      .then(() => 'ok')
      .catch(() => 'error');

    const healthy = mongoStatus === 'ok' && redisStatus === 'ok';

    return {
      status: healthy ? 'ok' : 'degraded',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      dependencies: {
        mongodb: mongoStatus,
        redis: redisStatus,
      },
    };
  });
}
