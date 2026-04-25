import { JobStatus } from '../enums/job-status.enum';
import { JobStage } from '../enums/job-stage.enum';

export interface JobDto {
  id: string;
  videoId: string;
  status: JobStatus;
  currentStage: JobStage | null;
  startedAt: string | null; // ISO 8601
  completedAt: string | null; // ISO 8601
  errorMessage: string | null;
  retryCount: number;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export interface RetryJobDto {
  jobId: string;
}
