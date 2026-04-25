import type { ClipDto, UpdateClipStatusDto } from '@shorts-capture/shared';
import { ClipStatus } from '@shorts-capture/shared';

import { AppError } from '../../shared/errors/app.error';
import { ClipsRepo } from './clips.repo';
import { VideosRepo } from '../videos/videos.repo';

export class ClipsService {
  constructor(
    private readonly clipsRepo: ClipsRepo,
    private readonly videosRepo: VideosRepo,
  ) {}

  async updateClipStatus(
    clipId: string,
    userId: string,
    dto: UpdateClipStatusDto,
  ): Promise<ClipDto> {
    const clip = await this.clipsRepo.findById(clipId);
    if (!clip) {
      throw AppError.notFound('Clip', clipId);
    }

    // Authorization: verify the clip's video belongs to the requesting user
    const video = await this.videosRepo.findById(clip.videoId.toString());
    if (!video || video.userId.toString() !== userId) {
      throw AppError.forbidden();
    }

    if (clip.status !== ClipStatus.PendingReview) {
      throw new AppError(409, 'INVALID_STATUS_TRANSITION', `Clip is already ${clip.status}`);
    }

    const updated = await this.clipsRepo.updateStatus(clipId, dto.status);
    if (!updated) {
      throw AppError.notFound('Clip', clipId);
    }

    return updated;
  }
}
