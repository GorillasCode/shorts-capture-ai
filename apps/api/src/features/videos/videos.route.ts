import type { FastifyInstance } from 'fastify';
import type { Readable } from 'node:stream';

import { AppError, ErrorCodes } from '../../shared/errors/app.error';
import { videosListQuerySchema, videoIdParamsSchema } from './videos.schema';
import { VideosService } from './videos.service';
import { ClipsRepo } from '../clips/clips.repo';

export async function videosRoutes(
  fastify: FastifyInstance,
  opts: { videosService: VideosService; clipsRepo: ClipsRepo },
): Promise<void> {
  const { videosService, clipsRepo } = opts;

  /**
   * POST /videos/upload
   * Accepts a multipart form with:
   *   - video: the video file
   *   - language (optional): hint for transcription, e.g. "en"
   */
  fastify.post(
    '/upload',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      request.log.info('upload: receiving multipart request');
      const parts = request.parts();
      let fileStream: AsyncIterable<Buffer> & NodeJS.ReadableStream | undefined;
      let fileName = 'upload.mp4';
      let mimeType = 'video/mp4';
      let language: string | undefined;
      let scoringPrompt: string | undefined;

      for await (const part of parts) {
        if (part.type === 'field' && part.fieldname === 'language') {
          language = part.value as string;
          request.log.debug({ language }, 'upload: received language field');
        } else if (part.type === 'field' && part.fieldname === 'scoringPrompt') {
          scoringPrompt = (part.value as string).slice(0, 2000);
          request.log.debug({ scoringPromptLength: scoringPrompt.length }, 'upload: received scoringPrompt field');
        } else if (part.type === 'file' && part.fieldname === 'video') {
          fileName = part.filename;
          mimeType = part.mimetype;
          fileStream = part.file;
          request.log.info({ fileName, mimeType }, 'upload: received file part — breaking loop to start stream');
          // Break immediately — holding an unconsumed file stream and calling
          // next() on the iterator deadlocks because @fastify/multipart blocks
          // the iterator until the current file stream is drained.
          break;
        }
      }

      if (!fileStream) {
        throw new AppError(400, ErrorCodes.UPLOAD_FAILED, 'No video file provided in field "video"');
      }

      request.log.info({ fileName, language, userId: request.user.id }, 'upload: starting storage write');
      const result = await videosService.uploadVideo({
        userId: request.user.id,
        fileName,
        mimeType,
        fileStream: fileStream as Readable,
        language,
        scoringPrompt,
      });

      request.log.info({ videoId: result.videoId, jobId: result.jobId }, 'upload: complete');
      return reply.status(201).send({ success: true, data: result });
    },
  );

  /**
   * GET /videos
   * Returns paginated list of videos for the authenticated user.
   */
  fastify.get(
    '/',
    {
      preHandler: [fastify.authenticate],
      schema: { querystring: videosListQuerySchema },
    },
    async (request) => {
      const query = request.query as { page: number; limit: number };
      const result = await videosService.listVideos(request.user.id, query.page, query.limit);
      return { success: true, data: result };
    },
  );

  /**
   * GET /videos/:id
   * Returns full video details.
   */
  fastify.get(
    '/:id',
    {
      preHandler: [fastify.authenticate],
      schema: { params: videoIdParamsSchema },
    },
    async (request) => {
      const { id } = request.params as { id: string };
      const video = await videosService.getVideo(id, request.user.id);
      return { success: true, data: video };
    },
  );

  /**
   * GET /videos/:id/clips
   * Returns all generated clips for a video.
   */
  fastify.get(
    '/:id/clips',
    {
      preHandler: [fastify.authenticate],
      schema: { params: videoIdParamsSchema },
    },
    async (request) => {
      const { id } = request.params as { id: string };

      // Verify ownership via video lookup (throws if not found or forbidden)
      await videosService.getVideo(id, request.user.id);

      const clips = await clipsRepo.findByVideoId(id);
      return { success: true, data: clips };
    },
  );
}
