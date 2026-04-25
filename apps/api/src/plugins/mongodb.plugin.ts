import fp from 'fastify-plugin';
import { MongoClient, Db } from 'mongodb';
import type { FastifyPluginAsync } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
  }
}

interface MongoPluginOptions {
  uri: string;
}

const mongoPlugin: FastifyPluginAsync<MongoPluginOptions> = async (fastify, opts) => {
  const client = new MongoClient(opts.uri, {
    serverSelectionTimeoutMS: 5000,
  });

  await client.connect();
  fastify.log.info('MongoDB connected');

  const db = client.db();
  fastify.decorate('db', db);

  // Create indexes on startup — idempotent, safe to run every time
  await db.collection('videos').createIndex({ userId: 1, createdAt: -1 });
  await db.collection('jobs').createIndex({ videoId: 1 });
  await db.collection('jobs').createIndex({ status: 1 });
  await db.collection('clips').createIndex({ videoId: 1, score: -1 });
  await db.collection('transcript_segments').createIndex({ videoId: 1, startSec: 1 });

  fastify.addHook('onClose', async () => {
    await client.close();
    fastify.log.info('MongoDB disconnected');
  });
};

export default fp(mongoPlugin, { name: 'mongodb' });
