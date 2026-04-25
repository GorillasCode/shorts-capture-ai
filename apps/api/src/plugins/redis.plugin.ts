import fp from 'fastify-plugin';
import IORedis from 'ioredis';
import type { FastifyPluginAsync } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    redis: IORedis;
  }
}

interface RedisPluginOptions {
  host: string;
  port: number;
}

const redisPlugin: FastifyPluginAsync<RedisPluginOptions> = async (fastify, opts) => {
  const redis = new IORedis({
    host: opts.host,
    port: opts.port,
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
  });

  redis.on('connect', () => fastify.log.info('Redis connected'));
  redis.on('error', (err) => fastify.log.error({ err }, 'Redis error'));

  fastify.decorate('redis', redis);

  fastify.addHook('onClose', async () => {
    await redis.quit();
    fastify.log.info('Redis disconnected');
  });
};

export default fp(redisPlugin, { name: 'redis' });
