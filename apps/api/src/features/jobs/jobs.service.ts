import type { JobDto } from '@shorts-capture/shared';
import { JobStatus } from '@shorts-capture/shared';

import { AppError, ErrorCodes } from '../../shared/errors/app.error';
import { QueueService } from '../../infrastructure/queue/queue.service';
import { StorageService } from '../../infrastructure/storage/storage.interface';
import { JobsRepo } from './jobs.repo';
import { VideosRepo } from '../videos/videos.repo';

export class JobsService {
  constructor(
    private readonly jobsRepo: JobsRepo,
    private readonly videosRepo: VideosRepo,
    private readonly queue: QueueService,
    private readonly storage: StorageService,
  ) {}

  async getJob(jobId: string, userId: string): Promise<JobDto> {
    const job = await this.jobsRepo.findByIdAsDto(jobId);
    if (!job) {
      throw AppError.notFound('Job', jobId);
    }

    // Verify ownership through the linked video
    const video = await this.videosRepo.findById(job.videoId);
    if (!video || video.userId.toString() !== userId) {
      throw AppError.forbidden();
    }

    return job;
  }

  /** Latest processing job for a video (for polling when the client only knows videoId). */
  async getJobForVideo(videoId: string, userId: string): Promise<JobDto> {
    const video = await this.videosRepo.findByIdAsDto(videoId);
    if (!video) {
      throw AppError.notFound('Video', videoId);
    }
    if (video.userId !== userId) {
      throw AppError.forbidden();
    }

    const job = await this.jobsRepo.findLatestByVideoIdAsDto(videoId);
    if (!job) {
      throw AppError.notFound('Job', videoId);
    }

    return job;
  }

  async retryJob(jobId: string, userId: string): Promise<JobDto> {
    const job = await this.jobsRepo.findById(jobId);
    if (!job) {
      throw AppError.notFound('Job', jobId);
    }

    const video = await this.videosRepo.findById(job.videoId.toString());
    if (!video || video.userId.toString() !== userId) {
      throw AppError.forbidden();
    }

    if (job.status !== JobStatus.Failed) {
      throw new AppError(
        409,
        ErrorCodes.JOB_NOT_RETRYABLE,
        `Job cannot be retried — current status is '${job.status}'`,
      );
    }

    const updated = await this.jobsRepo.resetForRetry(jobId);
    if (!updated) {
      throw AppError.notFound('Job', jobId);
    }

    await this.queue.enqueueMediaJob({
      jobId: updated.id,
      videoId: updated.videoId,
      userId,
      originalFileUrl: video.originalFileUrl.toString(),
    });

    return updated;
  }
}
