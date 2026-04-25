import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { JobStatus, VideoStatus } from '@shorts-capture/shared';

import { useVideo } from '@/features/videos/useVideos';
import { useJobPollingByVideo } from '@/hooks/useJobPolling';
import { ProgressTimeline } from '@/components/ProgressTimeline';
import { StatusBadge } from '@/components/StatusBadge';
import { Spinner } from '@/components/Spinner';
import { ErrorState } from '@/components/ErrorState';
import { retryJob } from '@/services/api.client';
import { formatDate, formatDuration } from '@/utils/format';

export function VideoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const { data: video, isLoading: videoLoading, isError, error, refetch } = useVideo(id);

  const { job, isPolling } = useJobPollingByVideo(id);

  const handleRetry = async () => {
    if (!job || !id) return;
    await retryJob(job.id);
    void queryClient.invalidateQueries({ queryKey: ['jobs', 'by-video', id] });
    void queryClient.invalidateQueries({ queryKey: ['videos', id] });
  };

  if (videoLoading) {
    return (
      <div className="flex-center" style={{ padding: 64 }}>
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;
  }

  if (!video) return null;

  const isCompleted = video.status === VideoStatus.Completed;
  const isFailed = video.status === VideoStatus.Failed;

  return (
    <div style={{ maxWidth: 800 }}>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-header__title" style={{ wordBreak: 'break-all' }}>
            {video.originalFileName}
          </h1>
          <div
            style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 8 }}
          >
            <StatusBadge status={video.status} />
            {video.durationSec && (
              <span className="text-muted text-sm">{formatDuration(video.durationSec)}</span>
            )}
            {video.language && (
              <span className="text-muted text-sm">Language: {video.language.toUpperCase()}</span>
            )}
            <span className="text-muted text-sm">{formatDate(video.createdAt)}</span>
          </div>
        </div>
        {isCompleted && (
          <Link to={`/videos/${id}/clips`} className="btn btn--primary">
            View Clips →
          </Link>
        )}
      </div>

      {/* Processing status card */}
      {!isCompleted && (
        <div className="card card--padded" style={{ marginBottom: 24 }}>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}
          >
            <h2 style={{ fontSize: 16 }}>Processing Status</h2>
            {isPolling && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--color-gray-500)' }}>
                <Spinner size="sm" />
                Updating…
              </div>
            )}
          </div>

          {job ? (
            <>
              <ProgressTimeline job={job} />
              {isFailed && job.errorMessage && (
                <div
                  style={{
                    marginTop: 16,
                    padding: '10px 14px',
                    background: 'var(--color-danger-light)',
                    color: '#991b1b',
                    borderRadius: 'var(--radius)',
                    fontSize: 13,
                  }}
                >
                  <strong>Error:</strong> {job.errorMessage}
                </div>
              )}
              {isFailed && (
                <div style={{ marginTop: 16 }}>
                  <button
                    className="btn btn--secondary"
                    onClick={() => void handleRetry()}
                    disabled={job.retryCount >= 3}
                  >
                    {job.retryCount >= 3 ? 'Max retries reached' : `Retry Processing (attempt ${job.retryCount + 1}/3)`}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--color-gray-500)', fontSize: 14 }}>
              <Spinner size="md" />
              <span>
                {video.status === VideoStatus.Pending
                  ? 'Waiting to start…'
                  : 'Processing in progress…'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Completed state */}
      {isCompleted && (
        <div
          className="card card--padded"
          style={{ background: 'var(--color-success-light)', border: '1px solid #a7f3d0' }}
        >
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ fontSize: 24 }}>✅</span>
            <div>
              <div style={{ fontWeight: 600, color: '#065f46' }}>Processing complete</div>
              <div style={{ fontSize: 13, color: '#047857' }}>
                Your clips are ready for review.
              </div>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <Link to={`/videos/${id}/clips`} className="btn btn--success">
                Review Clips →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
