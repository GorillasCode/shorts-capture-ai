/**
 * Standard envelope for all API responses.
 * Success: { success: true, data: T }
 * Error:   { success: false, error: ApiError }
 */
export type ApiResponse<T> = ApiSuccess<T> | ApiErrorResponse;

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiError;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

/**
 * Payload enqueued to the media processing queue.
 * The worker receives this and begins its pipeline.
 */
export interface MediaJobPayload {
  jobId: string;
  videoId: string;
  userId: string;
  originalFileUrl: string;
  language?: string;
  scoringPrompt?: string;
}

/**
 * Upload response returned after a successful video upload.
 */
export interface UploadVideoResponse {
  videoId: string;
  jobId: string;
  uploadedUrl: string;
}
