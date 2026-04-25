import path from 'path';
import type { Readable } from 'stream';
import { ObjectId } from 'mongodb';
import type { VideoDto, VideoListItemDto, PaginatedResponse, UploadVideoResponse } from '@shorts-capture/shared';

import type { StorageService } from '../../infrastructure/storage/storage.interface';
import { QueueService } from '../../infrastructure/queue/queue.service';
import { AppError, ErrorCodes } from '../../shared/errors/app.error';
import { VideosRepo } from './videos.repo';
import { JobsRepo } from '../jobs/jobs.repo';

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
  'video/webm',
  'video/mpeg',
]);

export class VideosService {
  constructor(
    private readonly videosRepo: VideosRepo,
    private readonly jobsRepo: JobsRepo,
    private readonly storage: StorageService,
    private readonly queue: QueueService,
  ) {}

  async uploadVideo(params: {
    userId: string;
    fileName: string;
    mimeType: string;
    fileStream: Readable;
    language?: string;
    scoringPrompt?: string;
  }): Promise<UploadVideoResponse> {
    if (!ALLOWED_VIDEO_MIME_TYPES.has(params.mimeType)) {
      throw new AppError(
        415,
        ErrorCodes.INVALID_FILE_TYPE,
        `Unsupported file type: ${params.mimeType}. Allowed: mp4, mov, avi, mkv, webm, mpeg`,
      );
    }

    // Generate videoId upfront so we can build the storage key before DB writes
    const videoId = new ObjectId().toString();
    const ext = path.extname(params.fileName) || '.mp4';
    const storageKey = `videos/${params.userId}/${videoId}/original${ext}`;

    await this.storage.upload(storageKey, params.fileStream);
    const originalFileUrl = this.storage.getUrl(storageKey);

    const video = await this.videosRepo.create({
      userId: params.userId,
      originalFileName: params.fileName,
      originalFileUrl,
    });

    // Use the ObjectId we generated — insert uses it as _id
    const job = await this.jobsRepo.create({ videoId: video.id });

    await this.queue.enqueueMediaJob({
      jobId: job.id,
      videoId: video.id,
      userId: params.userId,
      originalFileUrl,
      language: params.language,
      scoringPrompt: params.scoringPrompt,
    });

    return {
      videoId: video.id,
      jobId: job.id,
      uploadedUrl: originalFileUrl,
    };
  }

  async listVideos(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<VideoListItemDto>> {
    const { items, total } = await this.videosRepo.findAllByUser(userId, page, limit);

    return {
      data: items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getVideo(videoId: string, userId: string): Promise<VideoDto> {
    const video = await this.videosRepo.findByIdAsDto(videoId);

    if (!video) {
      throw AppError.notFound('Video', videoId);
    }

    if (video.userId !== userId) {
      throw AppError.forbidden();
    }

    return video;
  }
}
