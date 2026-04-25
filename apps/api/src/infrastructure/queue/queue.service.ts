import { Queue, type ConnectionOptions } from 'bullmq';
import type IORedis from 'ioredis';
import type { MediaJobPayload } from '@shorts-capture/shared';

export const MEDIA_QUEUE_NAME = 'media-processing';

export class QueueService {
  private readonly queue: Queue;

  constructor(redis: IORedis) {
    this.queue = new Queue(MEDIA_QUEUE_NAME, {
      connection: redis as unknown as ConnectionOptions,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 200 },
      },
    });
  }

  async enqueueMediaJob(payload: MediaJobPayload): Promise<string> {
    const job = await this.queue.add(`process-${payload.videoId}`, payload, {
      jobId: payload.jobId, // Use our own jobId for easy correlation
    });

    return job.id ?? payload.jobId;
  }

  async getQueueMetrics() {
    const [waiting, active, completed, failed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
    ]);

    return { waiting, active, completed, failed };
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
