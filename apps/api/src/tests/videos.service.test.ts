/**
 * Unit tests for VideosService business logic.
 *
 * Repos, storage, and queue are mocked — tests exercise the service rules only.
 */
import { Readable } from 'stream';
import { ObjectId } from 'mongodb';
import { VideoStatus } from '@shorts-capture/shared';

import { VideosService } from '../features/videos/videos.service';
import { AppError } from '../shared/errors/app.error';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeVideoDto(overrides = {}) {
  const id = new ObjectId().toString();
  return {
    id,
    userId: 'test-user-000000000001',
    originalFileName: 'test.mp4',
    originalFileUrl: `http://localhost:3001/storage/videos/uid/${id}/original.mp4`,
    durationSec: null,
    language: null,
    status: VideoStatus.Pending,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeJobDto(videoId: string) {
  return {
    id: new ObjectId().toString(),
    videoId,
    status: 'queued' as const,
    currentStage: null,
    startedAt: null,
    completedAt: null,
    errorMessage: null,
    retryCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function makeReadable(): Readable {
  return Readable.from(['fake video data']);
}

// ── Mock factories ────────────────────────────────────────────────────────────

function makeMockVideosRepo(overrides = {}) {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByIdAsDto: jest.fn(),
    findAllByUser: jest.fn(),
    updateStatus: jest.fn(),
    ...overrides,
  } as any;
}

function makeMockJobsRepo(overrides = {}) {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByIdAsDto: jest.fn(),
    findByVideoId: jest.fn(),
    resetForRetry: jest.fn(),
    toDto: jest.fn(),
    ...overrides,
  } as any;
}

function makeMockStorage(overrides = {}) {
  return {
    upload: jest.fn().mockResolvedValue(undefined),
    getUrl: jest.fn().mockReturnValue('http://localhost:3001/storage/test/key.mp4'),
    delete: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  } as any;
}

function makeMockQueue(overrides = {}) {
  return {
    enqueueMediaJob: jest.fn().mockResolvedValue(undefined),
    getQueueMetrics: jest.fn(),
    close: jest.fn(),
    ...overrides,
  } as any;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('VideosService', () => {
  const userId = 'test-user-000000000001';

  describe('uploadVideo', () => {
    it('rejects unsupported MIME types with 415', async () => {
      const service = new VideosService(
        makeMockVideosRepo(),
        makeMockJobsRepo(),
        makeMockStorage(),
        makeMockQueue(),
      );

      await expect(
        service.uploadVideo({
          userId,
          fileName: 'malware.exe',
          mimeType: 'application/octet-stream',
          fileStream: makeReadable(),
        }),
      ).rejects.toThrow(AppError);

      await expect(
        service.uploadVideo({
          userId,
          fileName: 'malware.exe',
          mimeType: 'application/octet-stream',
          fileStream: makeReadable(),
        }),
      ).rejects.toMatchObject({ statusCode: 415 });
    });

    it('accepts all allowed video MIME types', async () => {
      const allowedTypes = [
        'video/mp4',
        'video/quicktime',
        'video/x-msvideo',
        'video/x-matroska',
        'video/webm',
        'video/mpeg',
      ];

      for (const mimeType of allowedTypes) {
        const videoDto = makeVideoDto();
        const jobDto = makeJobDto(videoDto.id);

        const videosRepo = makeMockVideosRepo({ create: jest.fn().mockResolvedValue(videoDto) });
        const jobsRepo = makeMockJobsRepo({ create: jest.fn().mockResolvedValue(jobDto) });
        const storage = makeMockStorage();
        const queue = makeMockQueue();

        const service = new VideosService(videosRepo, jobsRepo, storage, queue);

        const result = await service.uploadVideo({
          userId,
          fileName: `video.mp4`,
          mimeType,
          fileStream: makeReadable(),
        });

        expect(result).toHaveProperty('videoId');
        expect(result).toHaveProperty('jobId');
        expect(result).toHaveProperty('uploadedUrl');
      }
    });

    it('uploads to storage, creates video + job, enqueues — in that order', async () => {
      const callOrder: string[] = [];
      const videoDto = makeVideoDto();
      const jobDto = makeJobDto(videoDto.id);

      const storage = makeMockStorage({
        upload: jest.fn().mockImplementation(() => { callOrder.push('upload'); return Promise.resolve(); }),
      });
      const videosRepo = makeMockVideosRepo({
        create: jest.fn().mockImplementation(() => { callOrder.push('create_video'); return Promise.resolve(videoDto); }),
      });
      const jobsRepo = makeMockJobsRepo({
        create: jest.fn().mockImplementation(() => { callOrder.push('create_job'); return Promise.resolve(jobDto); }),
      });
      const queue = makeMockQueue({
        enqueueMediaJob: jest.fn().mockImplementation(() => { callOrder.push('enqueue'); return Promise.resolve(); }),
      });

      const service = new VideosService(videosRepo, jobsRepo, storage, queue);
      await service.uploadVideo({
        userId,
        fileName: 'video.mp4',
        mimeType: 'video/mp4',
        fileStream: makeReadable(),
      });

      expect(callOrder).toEqual(['upload', 'create_video', 'create_job', 'enqueue']);
    });

    it('passes scoringPrompt to enqueueMediaJob when provided', async () => {
      const videoDto = makeVideoDto();
      const jobDto = makeJobDto(videoDto.id);
      const queue = makeMockQueue();
      const service = new VideosService(
        makeMockVideosRepo({ create: jest.fn().mockResolvedValue(videoDto) }),
        makeMockJobsRepo({ create: jest.fn().mockResolvedValue(jobDto) }),
        makeMockStorage(),
        queue,
      );

      await service.uploadVideo({
        userId,
        fileName: 'video.mp4',
        mimeType: 'video/mp4',
        fileStream: makeReadable(),
        scoringPrompt: 'highlight the funny moments',
      });

      const payload = queue.enqueueMediaJob.mock.calls[0][0];
      expect(payload.scoringPrompt).toBe('highlight the funny moments');
    });

    it('omits scoringPrompt from enqueueMediaJob when not provided', async () => {
      const videoDto = makeVideoDto();
      const jobDto = makeJobDto(videoDto.id);
      const queue = makeMockQueue();
      const service = new VideosService(
        makeMockVideosRepo({ create: jest.fn().mockResolvedValue(videoDto) }),
        makeMockJobsRepo({ create: jest.fn().mockResolvedValue(jobDto) }),
        makeMockStorage(),
        queue,
      );

      await service.uploadVideo({
        userId,
        fileName: 'video.mp4',
        mimeType: 'video/mp4',
        fileStream: makeReadable(),
      });

      const payload = queue.enqueueMediaJob.mock.calls[0][0];
      expect(payload.scoringPrompt).toBeUndefined();
    });

    it('passes the correct storage key pattern', async () => {
      const videoDto = makeVideoDto();
      const jobDto = makeJobDto(videoDto.id);
      const storage = makeMockStorage();
      const videosRepo = makeMockVideosRepo({ create: jest.fn().mockResolvedValue(videoDto) });
      const jobsRepo = makeMockJobsRepo({ create: jest.fn().mockResolvedValue(jobDto) });
      const queue = makeMockQueue();

      const service = new VideosService(videosRepo, jobsRepo, storage, queue);
      await service.uploadVideo({
        userId,
        fileName: 'my-video.mp4',
        mimeType: 'video/mp4',
        fileStream: makeReadable(),
      });

      const uploadKey: string = storage.upload.mock.calls[0][0];
      expect(uploadKey).toMatch(/^videos\/.+\/.+\/original\.mp4$/);
    });
  });

  describe('getVideo', () => {
    it('throws 404 when video does not exist', async () => {
      const videosRepo = makeMockVideosRepo({ findByIdAsDto: jest.fn().mockResolvedValue(null) });
      const service = new VideosService(videosRepo, makeMockJobsRepo(), makeMockStorage(), makeMockQueue());

      await expect(service.getVideo('nonexistent-id', userId)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it('throws 403 when video belongs to a different user', async () => {
      const video = makeVideoDto({ userId: 'other-user-id' });
      const videosRepo = makeMockVideosRepo({ findByIdAsDto: jest.fn().mockResolvedValue(video) });
      const service = new VideosService(videosRepo, makeMockJobsRepo(), makeMockStorage(), makeMockQueue());

      await expect(service.getVideo(video.id, userId)).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it('returns the video when ownership matches', async () => {
      const video = makeVideoDto({ userId });
      const videosRepo = makeMockVideosRepo({ findByIdAsDto: jest.fn().mockResolvedValue(video) });
      const service = new VideosService(videosRepo, makeMockJobsRepo(), makeMockStorage(), makeMockQueue());

      const result = await service.getVideo(video.id, userId);
      expect(result).toEqual(video);
    });
  });

  describe('listVideos', () => {
    it('returns paginated result with totalPages', async () => {
      const videosRepo = makeMockVideosRepo({
        findAllByUser: jest.fn().mockResolvedValue({ items: [], total: 25 }),
      });
      const service = new VideosService(videosRepo, makeMockJobsRepo(), makeMockStorage(), makeMockQueue());

      const result = await service.listVideos(userId, 1, 10);
      expect(result.total).toBe(25);
      expect(result.totalPages).toBe(3);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
    });
  });
});
