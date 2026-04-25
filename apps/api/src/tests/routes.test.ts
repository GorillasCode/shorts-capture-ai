/**
 * Route integration tests.
 *
 * Tests the HTTP contract: correct status codes, response shapes,
 * and auth enforcement. Business logic is delegated to services
 * which are mocked here.
 *
 * Uses Fastify's inject() — no real HTTP server or port binding.
 */
import { ObjectId } from 'mongodb';
import { ClipStatus, JobStatus } from '@shorts-capture/shared';

import { authRoutes } from '../features/auth/auth.route';
import { videosRoutes } from '../features/videos/videos.route';
import { clipsRoutes } from '../features/clips/clips.route';
import { jobsRoutes } from '../features/jobs/jobs.route';
import { AppError } from '../shared/errors/app.error';
import { buildTestApp, TEST_USER } from './helpers/build-test-app';

// ── Shared fixtures ───────────────────────────────────────────────────────────

/** A valid 24-char ObjectId-shaped string that doesn't exist in any mock. */
const NONEXISTENT_ID = new ObjectId().toString();

function makeVideoDto(overrides = {}) {
  return {
    id: new ObjectId().toString(),
    userId: TEST_USER.id,
    originalFileName: 'test.mp4',
    originalFileUrl: 'http://localhost:3001/storage/test.mp4',
    durationSec: null,
    language: null,
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeClipDto(overrides = {}) {
  return {
    id: new ObjectId().toString(),
    videoId: new ObjectId().toString(),
    startSec: 0,
    endSec: 45,
    durationSec: 45,
    score: 0.8,
    title: null,
    clipUrl: 'http://localhost:3001/storage/clip.mp4',
    subtitlesUrl: 'http://localhost:3001/storage/clip.srt',
    status: ClipStatus.PendingReview,
    tags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeJobDto(overrides = {}) {
  return {
    id: new ObjectId().toString(),
    videoId: new ObjectId().toString(),
    status: JobStatus.Queued,
    currentStage: null,
    startedAt: null,
    completedAt: null,
    errorMessage: null,
    retryCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

// ── Auth routes ───────────────────────────────────────────────────────────────

describe('GET /auth/me', () => {
  it('returns the authenticated user', async () => {
    const app = await buildTestApp(authRoutes, {}, '/auth');
    const res = await app.inject({ method: 'GET', url: '/auth/me' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.id).toBe(TEST_USER.id);
    await app.close();
  });
});

describe('POST /auth/dev-login', () => {
  it('returns token and user in non-production', async () => {
    const app = await buildTestApp(authRoutes, {}, '/auth');
    const res = await app.inject({ method: 'POST', url: '/auth/dev-login' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveProperty('token');
    expect(body.data).toHaveProperty('user');
    await app.close();
  });
});

// ── Videos routes ─────────────────────────────────────────────────────────────

describe('GET /videos', () => {
  it('returns paginated list', async () => {
    const mockVideosService = {
      listVideos: jest.fn().mockResolvedValue({
        data: [makeVideoDto()],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
      uploadVideo: jest.fn(),
      getVideo: jest.fn(),
    } as any;

    const mockClipsRepo = { findByVideoId: jest.fn().mockResolvedValue([]) } as any;

    const app = await buildTestApp(
      videosRoutes,
      { videosService: mockVideosService, clipsRepo: mockClipsRepo },
      '/videos',
    );

    const res = await app.inject({ method: 'GET', url: '/videos' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.total).toBe(1);
    expect(body.data.data).toHaveLength(1);
    await app.close();
  });

  it('defaults page=1 and limit=20 when not supplied', async () => {
    const mockVideosService = {
      listVideos: jest.fn().mockResolvedValue({ data: [], total: 0, page: 1, limit: 20, totalPages: 0 }),
    } as any;
    const mockClipsRepo = { findByVideoId: jest.fn() } as any;
    const app = await buildTestApp(videosRoutes, { videosService: mockVideosService, clipsRepo: mockClipsRepo }, '/videos');

    await app.inject({ method: 'GET', url: '/videos' });

    expect(mockVideosService.listVideos).toHaveBeenCalledWith(TEST_USER.id, 1, 20);
    await app.close();
  });
});

describe('GET /videos/:id', () => {
  it('returns 200 with video data', async () => {
    const video = makeVideoDto();
    const mockVideosService = {
      getVideo: jest.fn().mockResolvedValue(video),
      listVideos: jest.fn(),
      uploadVideo: jest.fn(),
    } as any;
    const mockClipsRepo = { findByVideoId: jest.fn() } as any;

    const app = await buildTestApp(videosRoutes, { videosService: mockVideosService, clipsRepo: mockClipsRepo }, '/videos');

    const res = await app.inject({ method: 'GET', url: `/videos/${video.id}` });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.id).toBe(video.id);
    await app.close();
  });

  it('returns 404 when service throws not-found', async () => {
    const mockVideosService = {
      getVideo: jest.fn().mockRejectedValue(AppError.notFound('Video', NONEXISTENT_ID)),
    } as any;
    const mockClipsRepo = { findByVideoId: jest.fn() } as any;

    const app = await buildTestApp(videosRoutes, { videosService: mockVideosService, clipsRepo: mockClipsRepo }, '/videos');

    const res = await app.inject({ method: 'GET', url: `/videos/${NONEXISTENT_ID}` });

    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('returns 403 when service throws forbidden', async () => {
    const mockVideosService = {
      getVideo: jest.fn().mockRejectedValue(AppError.forbidden()),
    } as any;
    const mockClipsRepo = { findByVideoId: jest.fn() } as any;

    const app = await buildTestApp(videosRoutes, { videosService: mockVideosService, clipsRepo: mockClipsRepo }, '/videos');

    const res = await app.inject({ method: 'GET', url: `/videos/${NONEXISTENT_ID}` });

    expect(res.statusCode).toBe(403);
    await app.close();
  });
});

// ── Clips routes ──────────────────────────────────────────────────────────────

describe('PATCH /clips/:id', () => {
  it('returns 200 with updated clip', async () => {
    const clip = makeClipDto({ status: ClipStatus.Approved });
    const mockClipsService = {
      updateClipStatus: jest.fn().mockResolvedValue(clip),
    } as any;

    const app = await buildTestApp(clipsRoutes, { clipsService: mockClipsService }, '/clips');

    const res = await app.inject({
      method: 'PATCH',
      url: `/clips/${clip.id}`,
      payload: { status: ClipStatus.Approved },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe(ClipStatus.Approved);
    await app.close();
  });

  it('returns 409 when service throws conflict', async () => {
    const mockClipsService = {
      updateClipStatus: jest.fn().mockRejectedValue(
        new AppError(409, 'INVALID_STATUS_TRANSITION', 'Clip is already approved'),
      ),
    } as any;

    const app = await buildTestApp(clipsRoutes, { clipsService: mockClipsService }, '/clips');

    const res = await app.inject({
      method: 'PATCH',
      url: `/clips/${NONEXISTENT_ID}`,
      payload: { status: ClipStatus.Rejected },
    });

    expect(res.statusCode).toBe(409);
    await app.close();
  });

  it('rejects invalid status values with 400', async () => {
    const mockClipsService = { updateClipStatus: jest.fn() } as any;
    const app = await buildTestApp(clipsRoutes, { clipsService: mockClipsService }, '/clips');

    const res = await app.inject({
      method: 'PATCH',
      url: `/clips/${NONEXISTENT_ID}`, // valid 24-char ID — body validation fires, not params
      payload: { status: 'definitely_not_a_valid_status' },
    });

    expect(res.statusCode).toBe(400);
    expect(mockClipsService.updateClipStatus).not.toHaveBeenCalled();
    await app.close();
  });
});

// ── Jobs routes ───────────────────────────────────────────────────────────────

describe('GET /jobs/:id', () => {
  it('returns 200 with job data', async () => {
    const job = makeJobDto();
    const mockJobsService = {
      getJob: jest.fn().mockResolvedValue(job),
      getJobForVideo: jest.fn(),
      retryJob: jest.fn(),
    } as any;

    const app = await buildTestApp(jobsRoutes, { jobsService: mockJobsService }, '/jobs');

    const res = await app.inject({ method: 'GET', url: `/jobs/${job.id}` });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.id).toBe(job.id);
    await app.close();
  });

  it('returns 404 when job not found', async () => {
    const mockJobsService = {
      getJob: jest.fn().mockRejectedValue(AppError.notFound('Job', NONEXISTENT_ID)),
      getJobForVideo: jest.fn(),
    } as any;

    const app = await buildTestApp(jobsRoutes, { jobsService: mockJobsService }, '/jobs');

    const res = await app.inject({ method: 'GET', url: `/jobs/${NONEXISTENT_ID}` });

    expect(res.statusCode).toBe(404);
    await app.close();
  });
});

describe('GET /jobs/by-video/:videoId', () => {
  it('returns 200 with job data', async () => {
    const job = makeJobDto();
    const mockJobsService = {
      getJob: jest.fn(),
      getJobForVideo: jest.fn().mockResolvedValue(job),
      retryJob: jest.fn(),
    } as any;

    const app = await buildTestApp(jobsRoutes, { jobsService: mockJobsService }, '/jobs');

    const res = await app.inject({ method: 'GET', url: `/jobs/by-video/${job.videoId}` });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.id).toBe(job.id);
    expect(mockJobsService.getJobForVideo).toHaveBeenCalledWith(job.videoId, TEST_USER.id);
    await app.close();
  });
});

describe('POST /jobs/:id/retry', () => {
  it('returns 200 with reset job', async () => {
    const job = makeJobDto({ status: JobStatus.Queued, retryCount: 1 });
    const mockJobsService = {
      retryJob: jest.fn().mockResolvedValue(job),
      getJob: jest.fn(),
      getJobForVideo: jest.fn(),
    } as any;

    const app = await buildTestApp(jobsRoutes, { jobsService: mockJobsService }, '/jobs');

    const res = await app.inject({ method: 'POST', url: `/jobs/${job.id}/retry` });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.retryCount).toBe(1);
    await app.close();
  });

  it('returns 409 when job is not failed', async () => {
    const mockJobsService = {
      retryJob: jest.fn().mockRejectedValue(
        new AppError(409, 'JOB_NOT_RETRYABLE', "Job cannot be retried — current status is 'queued'"),
      ),
      getJob: jest.fn(),
      getJobForVideo: jest.fn(),
    } as any;

    const app = await buildTestApp(jobsRoutes, { jobsService: mockJobsService }, '/jobs');

    const res = await app.inject({ method: 'POST', url: `/jobs/${NONEXISTENT_ID}/retry` });

    expect(res.statusCode).toBe(409);
    await app.close();
  });
});
