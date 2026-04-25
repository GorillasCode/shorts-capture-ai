/**
 * Unit tests for JobsService business logic.
 *
 * Tests ownership enforcement and the retryJob status-gate.
 */
import { ObjectId } from 'mongodb';
import { JobStatus, JobStage } from '@shorts-capture/shared';

import { JobsService } from '../features/jobs/jobs.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

const USER_ID = 'aabbcc000000000000000001';
const OTHER_USER_ID = 'aabbcc000000000000000002';

function makeJobDoc(overrides = {}): any {
  const videoId = new ObjectId();
  return {
    _id: new ObjectId(),
    videoId,
    status: JobStatus.Queued,
    currentStage: null,
    startedAt: null,
    completedAt: null,
    errorMessage: null,
    retryCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeJobDto(jobDoc: any) {
  return {
    id: jobDoc._id.toString(),
    videoId: jobDoc.videoId.toString(),
    status: jobDoc.status,
    currentStage: jobDoc.currentStage,
    startedAt: jobDoc.startedAt?.toISOString() ?? null,
    completedAt: jobDoc.completedAt?.toISOString() ?? null,
    errorMessage: jobDoc.errorMessage,
    retryCount: jobDoc.retryCount,
    createdAt: jobDoc.createdAt.toISOString(),
    updatedAt: jobDoc.updatedAt.toISOString(),
  };
}

function makeVideoDoc(userId: string, videoIdObjectId: ObjectId) {
  return {
    _id: videoIdObjectId,
    userId: { toString: () => userId },
    originalFileName: 'test.mp4',
    originalFileUrl: 'http://localhost:3001/storage/videos/test.mp4',
    durationSec: null,
    language: null,
    status: 'completed',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeMockJobsRepo(jobDoc: any) {
  const dto = makeJobDto(jobDoc);
  return {
    findById: jest.fn().mockResolvedValue(jobDoc),
    findByIdAsDto: jest.fn().mockResolvedValue(dto),
    findByVideoId: jest.fn().mockResolvedValue(jobDoc),
    findLatestByVideoIdAsDto: jest.fn().mockResolvedValue(dto),
    create: jest.fn(),
    resetForRetry: jest.fn().mockResolvedValue({ ...dto, status: JobStatus.Queued, retryCount: jobDoc.retryCount + 1 }),
    toDto: jest.fn().mockReturnValue(dto),
  } as any;
}

function makeMockVideosRepo(videoDoc: any) {
  return {
    findById: jest.fn().mockResolvedValue(videoDoc),
    findByIdAsDto: jest.fn(),
    findAllByUser: jest.fn(),
    create: jest.fn(),
    updateStatus: jest.fn(),
  } as any;
}

function makeMockQueue() {
  return {
    enqueueMediaJob: jest.fn().mockResolvedValue(undefined),
    getQueueMetrics: jest.fn(),
    close: jest.fn(),
  } as any;
}

function makeMockStorage() {
  return {
    upload: jest.fn(),
    getUrl: jest.fn(),
    delete: jest.fn(),
  } as any;
}

// ── getJob ────────────────────────────────────────────────────────────────────

describe('JobsService.getJob', () => {
  it('throws 404 when job does not exist', async () => {
    const jobsRepo = { findByIdAsDto: jest.fn().mockResolvedValue(null), findById: jest.fn() } as any;
    const service = new JobsService(jobsRepo, makeMockVideosRepo(null), makeMockQueue(), makeMockStorage());

    await expect(service.getJob('nonexistent', USER_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 403 when job belongs to another user', async () => {
    const jobDoc = makeJobDoc();
    const videoDoc = makeVideoDoc(OTHER_USER_ID, jobDoc.videoId);
    const jobsRepo = makeMockJobsRepo(jobDoc);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new JobsService(jobsRepo, videosRepo, makeMockQueue(), makeMockStorage());

    await expect(service.getJob(jobDoc._id.toString(), USER_ID)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('returns the job when ownership is valid', async () => {
    const jobDoc = makeJobDoc();
    const videoDoc = makeVideoDoc(USER_ID, jobDoc.videoId);
    const jobsRepo = makeMockJobsRepo(jobDoc);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new JobsService(jobsRepo, videosRepo, makeMockQueue(), makeMockStorage());

    const result = await service.getJob(jobDoc._id.toString(), USER_ID);
    expect(result.id).toBe(jobDoc._id.toString());
  });
});

// ── getJobForVideo ─────────────────────────────────────────────────────────────

describe('JobsService.getJobForVideo', () => {
  const videoId = new ObjectId().toString();

  it('throws 404 when video does not exist', async () => {
    const videosRepo = { findByIdAsDto: jest.fn().mockResolvedValue(null) } as any;
    const service = new JobsService(
      { findLatestByVideoIdAsDto: jest.fn() } as any,
      videosRepo,
      makeMockQueue(),
      makeMockStorage(),
    );

    await expect(service.getJobForVideo(videoId, USER_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 403 when video belongs to another user', async () => {
    const videosRepo = {
      findByIdAsDto: jest.fn().mockResolvedValue({ id: videoId, userId: OTHER_USER_ID }),
    } as any;
    const service = new JobsService(
      { findLatestByVideoIdAsDto: jest.fn() } as any,
      videosRepo,
      makeMockQueue(),
      makeMockStorage(),
    );

    await expect(service.getJobForVideo(videoId, USER_ID)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('throws 404 when no job exists for video', async () => {
    const videosRepo = {
      findByIdAsDto: jest.fn().mockResolvedValue({ id: videoId, userId: USER_ID }),
    } as any;
    const jobsRepo = { findLatestByVideoIdAsDto: jest.fn().mockResolvedValue(null) } as any;
    const service = new JobsService(jobsRepo, videosRepo, makeMockQueue(), makeMockStorage());

    await expect(service.getJobForVideo(videoId, USER_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('returns the job when video is owned and job exists', async () => {
    const jobDoc = makeJobDoc({ videoId: new ObjectId(videoId) });
    const jobsRepo = makeMockJobsRepo(jobDoc);
    const videosRepo = {
      findById: jest.fn(),
      findByIdAsDto: jest.fn().mockResolvedValue({ id: videoId, userId: USER_ID }),
      findAllByUser: jest.fn(),
      create: jest.fn(),
      updateStatus: jest.fn(),
    } as any;
    const service = new JobsService(jobsRepo, videosRepo, makeMockQueue(), makeMockStorage());

    const result = await service.getJobForVideo(videoId, USER_ID);
    expect(result.id).toBe(jobDoc._id.toString());
    expect(jobsRepo.findLatestByVideoIdAsDto).toHaveBeenCalledWith(videoId);
  });
});

// ── retryJob ──────────────────────────────────────────────────────────────────

describe('JobsService.retryJob', () => {
  it('throws 404 when job does not exist', async () => {
    const jobsRepo = {
      findById: jest.fn().mockResolvedValue(null),
      findByIdAsDto: jest.fn().mockResolvedValue(null),
    } as any;
    const service = new JobsService(jobsRepo, makeMockVideosRepo(null), makeMockQueue(), makeMockStorage());

    await expect(service.retryJob('nonexistent', USER_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 403 when job belongs to another user', async () => {
    const jobDoc = makeJobDoc({ status: JobStatus.Failed });
    const videoDoc = makeVideoDoc(OTHER_USER_ID, jobDoc.videoId);
    const jobsRepo = makeMockJobsRepo(jobDoc);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new JobsService(jobsRepo, videosRepo, makeMockQueue(), makeMockStorage());

    await expect(service.retryJob(jobDoc._id.toString(), USER_ID)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('throws 409 when job is not in failed status', async () => {
    const nonFailedStatuses = [JobStatus.Queued, JobStatus.Processing, JobStatus.Completed];

    for (const status of nonFailedStatuses) {
      const jobDoc = makeJobDoc({ status });
      const videoDoc = makeVideoDoc(USER_ID, jobDoc.videoId);
      const service = new JobsService(
        makeMockJobsRepo(jobDoc),
        makeMockVideosRepo(videoDoc),
        makeMockQueue(),
        makeMockStorage(),
      );

      await expect(service.retryJob(jobDoc._id.toString(), USER_ID)).rejects.toMatchObject({
        statusCode: 409,
      });
    }
  });

  it('resets the job and re-enqueues when job is failed', async () => {
    const jobDoc = makeJobDoc({ status: JobStatus.Failed, errorMessage: 'FFmpeg crashed' });
    const videoDoc = makeVideoDoc(USER_ID, jobDoc.videoId);
    const queue = makeMockQueue();
    const jobsRepo = makeMockJobsRepo(jobDoc);
    const service = new JobsService(jobsRepo, makeMockVideosRepo(videoDoc), queue, makeMockStorage());

    const result = await service.retryJob(jobDoc._id.toString(), USER_ID);

    expect(jobsRepo.resetForRetry).toHaveBeenCalledWith(jobDoc._id.toString());
    expect(queue.enqueueMediaJob).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: expect.any(String), videoId: expect.any(String) }),
    );
    expect(result.status).toBe(JobStatus.Queued);
    expect(result.retryCount).toBeGreaterThan(jobDoc.retryCount);
  });
});
