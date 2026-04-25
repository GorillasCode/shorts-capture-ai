import type { FastifyInstance } from 'fastify';

import { jobByVideoParamsSchema, jobIdParamsSchema } from './jobs.schema';
import { JobsService } from './jobs.service';

export async function jobsRoutes(
  fastify: FastifyInstance,
  opts: { jobsService: JobsService },
): Promise<void> {
  const { jobsService } = opts;

  /**
   * GET /jobs/by-video/:videoId
   * Returns the latest job for a video — must be registered before /:id.
   */
  fastify.get(
    '/by-video/:videoId',
    {
      preHandler: [fastify.authenticate],
      schema: { params: jobByVideoParamsSchema },
    },
    async (request) => {
      const { videoId } = request.params as { videoId: string };
      const job = await jobsService.getJobForVideo(videoId, request.user.id);
      return { success: true, data: job };
    },
  );

  /**
   * GET /jobs/:id
   * Returns current status of a processing job.
   * Used by the frontend for polling.
   */
  fastify.get(
    '/:id',
    {
      preHandler: [fastify.authenticate],
      schema: { params: jobIdParamsSchema },
    },
    async (request) => {
      const { id } = request.params as { id: string };
      const job = await jobsService.getJob(id, request.user.id);
      return { success: true, data: job };
    },
  );

  /**
   * POST /jobs/:id/retry
   * Re-queues a failed job. Increments retryCount.
   */
  fastify.post(
    '/:id/retry',
    {
      preHandler: [fastify.authenticate],
      schema: { params: jobIdParamsSchema },
    },
    async (request) => {
      const { id } = request.params as { id: string };
      const job = await jobsService.retryJob(id, request.user.id);
      return { success: true, data: job };
    },
  );
}
