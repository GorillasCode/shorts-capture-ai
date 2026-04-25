import fp from 'fastify-plugin';
import multipart from '@fastify/multipart';
import type { FastifyPluginAsync } from 'fastify';

const UPLOAD_LIMIT_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB

const multipartPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(multipart, {
    limits: {
      fileSize: UPLOAD_LIMIT_BYTES,
      files: 1,
      fields: 5,
    },
  });
};

export default fp(multipartPlugin, { name: 'multipart' });
