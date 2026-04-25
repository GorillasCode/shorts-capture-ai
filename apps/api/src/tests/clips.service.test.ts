/**
 * Unit tests for ClipsService business logic.
 *
 * Validates authorization, status-transition enforcement, and error cases.
 */
import { ObjectId } from 'mongodb';
import { ClipStatus } from '@shorts-capture/shared';

import { ClipsService } from '../features/clips/clips.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

const USER_ID = 'aabbcc000000000000000001';
const OTHER_USER_ID = 'aabbcc000000000000000002';

function makeClipDoc(overrides = {}) {
  return {
    _id: new ObjectId(),
    videoId: new ObjectId(),
    startSec: 10,
    endSec: 50,
    durationSec: 40,
    score: 0.75,
    title: null,
    clipUrl: 'http://localhost:3001/storage/clips/test.mp4',
    subtitlesUrl: 'http://localhost:3001/storage/clips/test.srt',
    status: ClipStatus.PendingReview,
    tags: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as any;
}

function makeVideoDoc(userId: string) {
  return {
    _id: new ObjectId(),
    userId: new ObjectId(userId.padStart(24, '0').slice(-24)),
    originalFileName: 'test.mp4',
    originalFileUrl: 'http://localhost:3001/storage/videos/test.mp4',
    durationSec: null,
    language: null,
    status: 'pending',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as any;
}

function makeClipDto(clipDoc: any) {
  return {
    id: clipDoc._id.toString(),
    videoId: clipDoc.videoId.toString(),
    startSec: clipDoc.startSec,
    endSec: clipDoc.endSec,
    durationSec: clipDoc.durationSec,
    score: clipDoc.score,
    title: clipDoc.title,
    clipUrl: clipDoc.clipUrl,
    subtitlesUrl: clipDoc.subtitlesUrl,
    status: clipDoc.status,
    tags: clipDoc.tags,
    createdAt: clipDoc.createdAt.toISOString(),
    updatedAt: clipDoc.updatedAt.toISOString(),
  };
}

function makeMockClipsRepo(clip: any, updatedClip: any = null) {
  return {
    findById: jest.fn().mockResolvedValue(clip),
    findByVideoId: jest.fn().mockResolvedValue([]),
    updateStatus: jest.fn().mockResolvedValue(updatedClip ?? makeClipDto(clip)),
  } as any;
}

function makeMockVideosRepo(videoDoc: any) {
  return {
    findById: jest.fn().mockResolvedValue(videoDoc),
    findByIdAsDto: jest.fn().mockResolvedValue(null),
    findAllByUser: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    create: jest.fn(),
    updateStatus: jest.fn(),
  } as any;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('ClipsService.updateClipStatus', () => {
  it('throws 404 when clip does not exist', async () => {
    const clipsRepo = { findById: jest.fn().mockResolvedValue(null), updateStatus: jest.fn() } as any;
    const videosRepo = makeMockVideosRepo(makeVideoDoc(USER_ID));
    const service = new ClipsService(clipsRepo, videosRepo);

    await expect(
      service.updateClipStatus('nonexistent', USER_ID, { status: ClipStatus.Approved }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 403 when clip belongs to another user', async () => {
    const clip = makeClipDoc();
    const videoDoc = makeVideoDoc(OTHER_USER_ID);

    const clipsRepo = makeMockClipsRepo(clip);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new ClipsService(clipsRepo, videosRepo);

    await expect(
      service.updateClipStatus(clip._id.toString(), USER_ID, { status: ClipStatus.Approved }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('throws 403 when the video no longer exists', async () => {
    const clip = makeClipDoc();
    const clipsRepo = makeMockClipsRepo(clip);
    const videosRepo = makeMockVideosRepo(null); // video not found
    const service = new ClipsService(clipsRepo, videosRepo);

    await expect(
      service.updateClipStatus(clip._id.toString(), USER_ID, { status: ClipStatus.Approved }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('throws 409 when clip status is already approved', async () => {
    const clip = makeClipDoc({ status: ClipStatus.Approved });
    const videoDoc = makeVideoDoc(USER_ID);
    // Make videoDoc.userId match USER_ID
    videoDoc.userId = { toString: () => USER_ID };

    const clipsRepo = makeMockClipsRepo(clip);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new ClipsService(clipsRepo, videosRepo);

    await expect(
      service.updateClipStatus(clip._id.toString(), USER_ID, { status: ClipStatus.Rejected }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('throws 409 when clip status is already rejected', async () => {
    const clip = makeClipDoc({ status: ClipStatus.Rejected });
    const videoDoc = makeVideoDoc(USER_ID);
    videoDoc.userId = { toString: () => USER_ID };

    const clipsRepo = makeMockClipsRepo(clip);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new ClipsService(clipsRepo, videosRepo);

    await expect(
      service.updateClipStatus(clip._id.toString(), USER_ID, { status: ClipStatus.Approved }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('approves a pending clip and returns the updated dto', async () => {
    const clip = makeClipDoc({ status: ClipStatus.PendingReview });
    const videoDoc = makeVideoDoc(USER_ID);
    videoDoc.userId = { toString: () => USER_ID };

    const approvedClipDto = makeClipDto({ ...clip, status: ClipStatus.Approved });
    const clipsRepo = makeMockClipsRepo(clip, approvedClipDto);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new ClipsService(clipsRepo, videosRepo);

    const result = await service.updateClipStatus(clip._id.toString(), USER_ID, {
      status: ClipStatus.Approved,
    });

    expect(result.status).toBe(ClipStatus.Approved);
    expect(clipsRepo.updateStatus).toHaveBeenCalledWith(clip._id.toString(), ClipStatus.Approved);
  });

  it('rejects a pending clip', async () => {
    const clip = makeClipDoc({ status: ClipStatus.PendingReview });
    const videoDoc = makeVideoDoc(USER_ID);
    videoDoc.userId = { toString: () => USER_ID };

    const rejectedClipDto = makeClipDto({ ...clip, status: ClipStatus.Rejected });
    const clipsRepo = makeMockClipsRepo(clip, rejectedClipDto);
    const videosRepo = makeMockVideosRepo(videoDoc);
    const service = new ClipsService(clipsRepo, videosRepo);

    const result = await service.updateClipStatus(clip._id.toString(), USER_ID, {
      status: ClipStatus.Rejected,
    });

    expect(result.status).toBe(ClipStatus.Rejected);
  });
});
