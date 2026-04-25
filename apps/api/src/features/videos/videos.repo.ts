import { Db, ObjectId } from 'mongodb';
import type { VideoDto, VideoListItemDto } from '@shorts-capture/shared';
import { VideoStatus } from '@shorts-capture/shared';

interface VideoDocument {
  _id: ObjectId;
  userId: ObjectId;
  originalFileName: string;
  originalFileUrl: string;
  durationSec: number | null;
  language: string | null;
  transcriptUrl: string | null;
  status: VideoStatus;
  createdAt: Date;
  updatedAt: Date;
}

const COLLECTION = 'videos';

export class VideosRepo {
  constructor(private readonly db: Db) {}

  async create(data: {
    userId: string;
    originalFileName: string;
    originalFileUrl: string;
  }): Promise<VideoDto> {
    const now = new Date();
    const doc: VideoDocument = {
      _id: new ObjectId(),
      userId: new ObjectId(data.userId),
      originalFileName: data.originalFileName,
      originalFileUrl: data.originalFileUrl,
      durationSec: null,
      language: null,
      transcriptUrl: null,
      status: VideoStatus.Pending,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.collection<VideoDocument>(COLLECTION).insertOne(doc);
    return this.toDto(doc);
  }

  async findById(videoId: string): Promise<VideoDocument | null> {
    return this.db
      .collection<VideoDocument>(COLLECTION)
      .findOne({ _id: new ObjectId(videoId) });
  }

  async findByIdAsDto(videoId: string): Promise<VideoDto | null> {
    const doc = await this.findById(videoId);
    return doc ? this.toDto(doc) : null;
  }

  async findAllByUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: VideoListItemDto[]; total: number }> {
    const filter = { userId: new ObjectId(userId) };
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      this.db
        .collection<VideoDocument>(COLLECTION)
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.db.collection<VideoDocument>(COLLECTION).countDocuments(filter),
    ]);

    // Fetch clip counts in one query
    const videoIds = docs.map((d) => d._id);
    const clipCounts = await this.db
      .collection('clips')
      .aggregate<{ _id: ObjectId; count: number }>([
        { $match: { videoId: { $in: videoIds } } },
        { $group: { _id: '$videoId', count: { $sum: 1 } } },
      ])
      .toArray();

    const clipCountMap = new Map(clipCounts.map((c) => [c._id.toString(), c.count]));

    const items: VideoListItemDto[] = docs.map((doc) => ({
      id: doc._id.toString(),
      originalFileName: doc.originalFileName,
      durationSec: doc.durationSec,
      status: doc.status,
      clipCount: clipCountMap.get(doc._id.toString()) ?? 0,
      createdAt: doc.createdAt.toISOString(),
    }));

    return { items, total };
  }

  async updateStatus(videoId: string, status: VideoStatus): Promise<void> {
    await this.db.collection<VideoDocument>(COLLECTION).updateOne(
      { _id: new ObjectId(videoId) },
      { $set: { status, updatedAt: new Date() } },
    );
  }

  private toDto(doc: VideoDocument): VideoDto {
    return {
      id: doc._id.toString(),
      userId: doc.userId.toString(),
      originalFileName: doc.originalFileName,
      originalFileUrl: doc.originalFileUrl,
      durationSec: doc.durationSec,
      language: doc.language,
      transcriptUrl: doc.transcriptUrl ?? null,
      status: doc.status,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }
}
