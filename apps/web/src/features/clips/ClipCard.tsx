import type { ClipDto } from '@shorts-capture/shared';
import { ClipStatus } from '@shorts-capture/shared';

import { formatDuration, formatScore, formatTimeRange, scoreLevel } from '@/utils/format';

interface ClipCardProps {
  clip: ClipDto;
  onApprove: () => void;
  onReject: () => void;
  isUpdating: boolean;
}

export function ClipCard({ clip, onApprove, onReject, isUpdating }: ClipCardProps) {
  const level = scoreLevel(clip.score);
  const isPending = clip.status === ClipStatus.PendingReview;

  return (
    <div className="card clip-card">
      {/* Video player */}
      <div className="clip-card__video-wrap">
        {clip.clipUrl ? (
          <video
            className="clip-card__video"
            src={clip.clipUrl}
            controls
            preload="metadata"
          />
        ) : (
          <div className="clip-card__video" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 13 }}>
            No preview
          </div>
        )}

        {/* Status overlay for already-reviewed clips */}
        {!isPending && (
          <div className="clip-card__overlay">
            {clip.status === ClipStatus.Approved ? '✓ Approved' : '✗ Rejected'}
          </div>
        )}
      </div>

      <div className="clip-card__body">
        <div className="clip-card__header">
          <span className={`score-badge score-badge--${level}`}>
            {formatScore(clip.score)}
          </span>
          <span className="clip-card__time">
            {formatTimeRange(clip.startSec, clip.endSec)}
            {' · '}
            {formatDuration(clip.durationSec)}
          </span>
        </div>

        {clip.subtitlesUrl && (
          <div style={{ marginTop: 6 }}>
            <a
              href={clip.subtitlesUrl}
              download
              className="text-muted text-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              ↓ Download SRT
            </a>
          </div>
        )}

        {isPending && (
          <div className="clip-card__actions">
            <button
              className="btn btn--success btn--sm"
              style={{ flex: 1 }}
              onClick={onApprove}
              disabled={isUpdating}
            >
              ✓ Approve
            </button>
            <button
              className="btn btn--danger btn--sm"
              style={{ flex: 1 }}
              onClick={onReject}
              disabled={isUpdating}
            >
              ✗ Reject
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
