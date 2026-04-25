import type {
  VideoDto,
  VideoListItemDto,
  ClipDto,
  JobDto,
  PaginatedResponse,
  UploadVideoResponse,
  UpdateClipStatusDto,
} from '@shorts-capture/shared';

const BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? 'http://localhost:3001';
const TOKEN_KEY = 'shorts_capture_token';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ── Token management ─────────────────────────────────────────────────────────

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// ── Base request ─────────────────────────────────────────────────────────────

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const hasJsonBody = options.body != null && options.body !== '';

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(hasJsonBody ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  const body = await response.json().catch(() => ({}));

  if (!response.ok || body.success === false) {
    throw new ApiError(
      body.error?.message ?? 'Request failed',
      body.error?.code ?? 'UNKNOWN',
      response.status,
    );
  }

  return body.data as T;
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export async function devLogin(): Promise<{ token: string; user: { id: string; email: string; name: string } }> {
  return request('/auth/dev-login', { method: 'POST' });
}

export async function getMe(): Promise<{ id: string; email: string; name: string }> {
  return request('/auth/me');
}

// ── Videos ────────────────────────────────────────────────────────────────────

export async function getVideos(
  page = 1,
  limit = 20,
): Promise<PaginatedResponse<VideoListItemDto>> {
  return request(`/videos?page=${page}&limit=${limit}`);
}

export async function getVideo(id: string): Promise<VideoDto> {
  return request(`/videos/${id}`);
}

export async function getVideoClips(videoId: string): Promise<ClipDto[]> {
  return request(`/videos/${videoId}/clips`);
}

/**
 * Upload a video file with real progress events using XHR.
 * `onProgress` receives a value 0–100.
 */
export async function uploadVideo(
  file: File,
  language: string | undefined,
  scoringPrompt: string | undefined,
  onProgress?: (percent: number) => void,
): Promise<UploadVideoResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    // All fields MUST come before the file — multipart parts are streamed in order
    // and the server cannot read fields that appear after an unconsumed file stream.
    if (language) formData.append('language', language);
    if (scoringPrompt) formData.append('scoringPrompt', scoringPrompt);
    formData.append('video', file);

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && body.success) {
          resolve(body.data as UploadVideoResponse);
        } else {
          reject(new ApiError(body.error?.message ?? 'Upload failed', body.error?.code ?? 'UPLOAD_FAILED', xhr.status));
        }
      } catch {
        reject(new ApiError('Invalid response', 'PARSE_ERROR', xhr.status));
      }
    });

    xhr.addEventListener('error', () => reject(new ApiError('Network error', 'NETWORK_ERROR', 0)));
    xhr.addEventListener('abort', () => reject(new ApiError('Upload cancelled', 'CANCELLED', 0)));

    const token = getStoredToken();
    xhr.open('POST', `${BASE_URL}/videos/upload`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.send(formData);
  });
}

// ── Jobs ──────────────────────────────────────────────────────────────────────

export async function getJob(id: string): Promise<JobDto> {
  return request(`/jobs/${id}`);
}

export async function getJobByVideoId(videoId: string): Promise<JobDto> {
  return request(`/jobs/by-video/${videoId}`);
}

export async function retryJob(id: string): Promise<JobDto> {
  return request(`/jobs/${id}/retry`, { method: 'POST' });
}

// ── Clips ──────────────────────────────────────────────────────────────────────

export async function updateClipStatus(
  id: string,
  dto: UpdateClipStatusDto,
): Promise<ClipDto> {
  return request(`/clips/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}
