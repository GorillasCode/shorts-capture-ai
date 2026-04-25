import type { VideoStatus, JobStatus, ClipStatus } from '@shorts-capture/shared';

type AnyStatus = VideoStatus | JobStatus | ClipStatus;

/** By raw status string — VideoStatus and JobStatus overlap on processing/completed/failed */
const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  queued: 'Queued',
  pending_review: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
};

const STATUS_CLASSES: Record<string, string> = {
  pending: 'badge--pending',
  processing: 'badge--processing',
  completed: 'badge--completed',
  failed: 'badge--failed',
  queued: 'badge--queued',
  pending_review: 'badge--review',
  approved: 'badge--approved',
  rejected: 'badge--rejected',
};

interface StatusBadgeProps {
  status: AnyStatus;
  showDot?: boolean;
}

export function StatusBadge({ status, showDot = false }: StatusBadgeProps) {
  const label = STATUS_LABELS[status] ?? status;
  const cls = STATUS_CLASSES[status] ?? 'badge--pending';

  return (
    <span className={`badge ${cls}`}>
      {showDot && <span style={{ fontSize: 8 }}>●</span>}
      {label}
    </span>
  );
}
