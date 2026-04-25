import { Db, ObjectId } from 'mongodb';
import type { ClipDto } from '@shorts-capture/shared';
import { ClipStatus } from '@shorts-capture/shared';

export interface ClipDocument {
  _id: ObjectId;
  videoId: ObjectId;
  startSec: number;
  endSec: number;
  durationSec: number;
  score: number;
  title: string | null;
  clipUrl: string;
  subtitlesUrl: string;
  status: ClipStatus;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const COLLECTION = 'clips';

export class ClipsRepo {
  constructor(private readonly db: Db) {}

  async findByVideoId(videoId: string): Promise<ClipDto[]> {
    const docs = await this.db
      .collection<ClipDocument>(COLLECTION)
      .find({ videoId: new ObjectId(videoId) })
      .sort({ score: -1 })
      .toArray();

    return docs.map(this.toDto);
  }

  async findById(clipId: string): Promise<ClipDocument | null> {
    return this.db
      .collection<ClipDocument>(COLLECTION)
      .findOne({ _id: new ObjectId(clipId) });
  }

  async updateStatus(clipId: string, status: ClipStatus): Promise<ClipDto | null> {
    const result = await this.db
      .collection<ClipDocument>(COLLECTION)
      .findOneAndUpdate(
        { _id: new ObjectId(clipId) },
        { $set: { status, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );

    return result ? this.toDto(result) : null;
  }

  private toDto(doc: ClipDocument): ClipDto {
    return {
      id: doc._id.toString(),
      videoId: doc.videoId.toString(),
      startSec: doc.startSec,
      endSec: doc.endSec,
      durationSec: doc.durationSec,
      score: doc.score,
      title: doc.title,
      clipUrl: doc.clipUrl,
      subtitlesUrl: doc.subtitlesUrl,
      status: doc.status,
      tags: doc.tags,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }
}
