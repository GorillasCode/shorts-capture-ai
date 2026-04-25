import type { FastifyInstance } from 'fastify';
import type { UpdateClipStatusDto } from '@shorts-capture/shared';

import { clipIdParamsSchema, updateClipStatusBodySchema } from './clips.schema';
import { ClipsService } from './clips.service';

export async function clipsRoutes(
  fastify: FastifyInstance,
  opts: { clipsService: ClipsService },
): Promise<void> {
  const { clipsService } = opts;

  /**
   * PATCH /clips/:id
   * Approve or reject a generated clip.
   * Body: { status: "approved" | "rejected" }
   */
  fastify.patch(
    '/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        params: clipIdParamsSchema,
        body: updateClipStatusBodySchema,
      },
    },
    async (request) => {
      const { id } = request.params as { id: string };
      const body = request.body as UpdateClipStatusDto;

      const clip = await clipsService.updateClipStatus(id, request.user.id, body);
      return { success: true, data: clip };
    },
  );
}
