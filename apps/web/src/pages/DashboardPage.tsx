import { Link } from 'react-router-dom';

import { useVideoList } from '@/features/videos/useVideos';
import { VideoCard } from '@/features/videos/VideoCard';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useVideoList();

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-header__title">My Videos</h1>
          <p className="page-header__subtitle">
            {data ? `${data.total} video${data.total !== 1 ? 's' : ''}` : ''}
          </p>
        </div>
        <Link to="/upload" className="btn btn--primary">
          + Upload Video
        </Link>
      </div>

      {isLoading && (
        <div className="flex-center" style={{ padding: 64 }}>
          <Spinner size="lg" />
        </div>
      )}

      {isError && (
        <ErrorState
          message={(error as Error).message}
          onRetry={() => void refetch()}
        />
      )}

      {!isLoading && !isError && data?.data.length === 0 && (
        <EmptyState
          icon="🎬"
          title="No videos yet"
          message="Upload your first long-form video to get started."
          action={
            <Link to="/upload" className="btn btn--primary">
              Upload Video
            </Link>
          }
        />
      )}

      {data && data.data.length > 0 && (
        <div className="video-list">
          {data.data.map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
      )}
    </div>
  );
}
