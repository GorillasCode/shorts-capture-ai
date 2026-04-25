import { useQuery } from '@tanstack/react-query';
import { JobStatus } from '@shorts-capture/shared';
import type { JobDto } from '@shorts-capture/shared';

import { getJob, getJobByVideoId } from '@/services/api.client';

const TERMINAL_STATES = new Set<JobStatus>([JobStatus.Completed, JobStatus.Failed]);
const POLL_INTERVAL_MS = 3000;

interface UseJobPollingResult {
  job: JobDto | undefined;
  isPolling: boolean;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Polls a job by ID every 3 seconds until it reaches a terminal state.
 * Automatically stops refetching when the job completes or fails.
 */
export function useJobPolling(jobId: string | null | undefined): UseJobPollingResult {
  const query = useQuery({
    queryKey: ['jobs', jobId],
    queryFn: () => getJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return POLL_INTERVAL_MS;
      return TERMINAL_STATES.has(data.status) ? false : POLL_INTERVAL_MS;
    },
    staleTime: 0, // Always consider stale for polling
  });

  const isPolling =
    !!jobId &&
    !!query.data &&
    !TERMINAL_STATES.has(query.data.status);

  return {
    job: query.data,
    isPolling,
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}

/**
 * Polls the latest processing job for a video (same interval rules as useJobPolling).
 * Use this on the video detail page when the client only knows videoId after upload.
 */
export function useJobPollingByVideo(videoId: string | null | undefined): UseJobPollingResult {
  const query = useQuery({
    queryKey: ['jobs', 'by-video', videoId],
    queryFn: () => getJobByVideoId(videoId!),
    enabled: !!videoId,
    refetchInterval: (q) => {
      const data = q.state.data;
      if (!data) return POLL_INTERVAL_MS;
      return TERMINAL_STATES.has(data.status) ? false : POLL_INTERVAL_MS;
    },
    staleTime: 0,
  });

  const isPolling =
    !!videoId &&
    !!query.data &&
    !TERMINAL_STATES.has(query.data.status);

  return {
    job: query.data,
    isPolling,
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
