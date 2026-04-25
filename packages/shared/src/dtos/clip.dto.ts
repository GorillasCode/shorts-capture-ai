import { ClipStatus } from '../enums/clip-status.enum';

export interface ClipDto {
  id: string;
  videoId: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  score: number;
  title: string | null;
  clipUrl: string;
  subtitlesUrl: string;
  status: ClipStatus;
  tags: string[];
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export interface UpdateClipStatusDto {
  status: ClipStatus.Approved | ClipStatus.Rejected;
}
