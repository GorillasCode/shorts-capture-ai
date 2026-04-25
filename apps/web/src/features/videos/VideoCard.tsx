import { Link } from 'react-router-dom';
import type { VideoListItemDto } from '@shorts-capture/shared';

import { StatusBadge } from '@/components/StatusBadge';
import { formatDate, formatDuration } from '@/utils/format';

interface VideoCardProps {
  video: VideoListItemDto;
}

export function VideoCard({ video }: VideoCardProps) {
  return (
    <div className="card card--interactive video-card">
      <div>
        <div className="video-card__name">{video.originalFileName}</div>
        <div className="video-card__meta">
          <StatusBadge status={video.status} />
          {video.durationSec !== null && (
            <span>{formatDuration(video.durationSec)}</span>
          )}
          {video.clipCount > 0 && (
            <span>{video.clipCount} clip{video.clipCount !== 1 ? 's' : ''}</span>
          )}
          <span>{formatDate(video.createdAt)}</span>
        </div>
      </div>
      <div className="video-card__actions">
        <Link to={`/videos/${video.id}`} className="btn btn--secondary btn--sm">
          View
        </Link>
      </div>
    </div>
  );
}
