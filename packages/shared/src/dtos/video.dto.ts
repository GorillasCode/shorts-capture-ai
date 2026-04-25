import { VideoStatus } from '../enums/video-status.enum';

export interface VideoDto {
  id: string;
  userId: string;
  originalFileName: string;
  originalFileUrl: string;
  durationSec: number | null;
  language: string | null;
  status: VideoStatus;
  transcriptUrl: string | null; // set after transcription completes
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export interface CreateVideoDto {
  originalFileName: string;
  originalFileUrl: string;
}

export interface VideoListItemDto {
  id: string;
  originalFileName: string;
  durationSec: number | null;
  status: VideoStatus;
  clipCount: number;
  createdAt: string;
}
