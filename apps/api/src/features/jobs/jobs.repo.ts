import { Db, ObjectId } from 'mongodb';
import type { JobDto } from '@shorts-capture/shared';
import { JobStatus, JobStage } from '@shorts-capture/shared';

export interface JobDocument {
  _id: ObjectId;
  videoId: ObjectId;
  status: JobStatus;
  currentStage: JobStage | null;
  startedAt: Date | null;
  completedAt: Date | null;
  errorMessage: string | null;
  retryCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const COLLECTION = 'jobs';

export class JobsRepo {
  constructor(private readonly db: Db) {}

  async create(data: { videoId: string }): Promise<JobDto> {
    const now = new Date();
    const doc: JobDocument = {
      _id: new ObjectId(),
      videoId: new ObjectId(data.videoId),
      status: JobStatus.Queued,
      currentStage: null,
      startedAt: null,
      completedAt: null,
      errorMessage: null,
      retryCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.collection<JobDocument>(COLLECTION).insertOne(doc);
    return this.toDto(doc);
  }

  async findById(jobId: string): Promise<JobDocument | null> {
    return this.db
      .collection<JobDocument>(COLLECTION)
      .findOne({ _id: new ObjectId(jobId) });
  }

  async findByIdAsDto(jobId: string): Promise<JobDto | null> {
    const doc = await this.findById(jobId);
    return doc ? this.toDto(doc) : null;
  }

  async findByVideoId(videoId: string): Promise<JobDocument | null> {
    return this.db
      .collection<JobDocument>(COLLECTION)
      .findOne({ videoId: new ObjectId(videoId) }, { sort: { createdAt: -1 } });
  }

  async findLatestByVideoIdAsDto(videoId: string): Promise<JobDto | null> {
    const doc = await this.findByVideoId(videoId);
    return doc ? this.toDto(doc) : null;
  }

  async resetForRetry(jobId: string): Promise<JobDto | null> {
    const result = await this.db
      .collection<JobDocument>(COLLECTION)
      .findOneAndUpdate(
        { _id: new ObjectId(jobId) },
        {
          $set: {
            status: JobStatus.Queued,
            currentStage: null,
            startedAt: null,
            completedAt: null,
            errorMessage: null,
            updatedAt: new Date(),
          },
          $inc: { retryCount: 1 },
        },
        { returnDocument: 'after' },
      );

    return result ? this.toDto(result) : null;
  }

  toDto(doc: JobDocument): JobDto {
    return {
      id: doc._id.toString(),
      videoId: doc.videoId.toString(),
      status: doc.status,
      currentStage: doc.currentStage,
      startedAt: doc.startedAt?.toISOString() ?? null,
      completedAt: doc.completedAt?.toISOString() ?? null,
      errorMessage: doc.errorMessage,
      retryCount: doc.retryCount,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }
}
