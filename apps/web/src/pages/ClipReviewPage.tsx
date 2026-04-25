import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClipStatus } from '@shorts-capture/shared';
import type { ClipDto } from '@shorts-capture/shared';

import { useClips } from '@/features/clips/useClips';
import { useUpdateClipStatus } from '@/features/clips/useUpdateClipStatus';
import { ClipCard } from '@/features/clips/ClipCard';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';

type Filter = 'all' | ClipStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: ClipStatus.PendingReview, label: 'Pending Review' },
  { value: ClipStatus.Approved, label: 'Approved' },
  { value: ClipStatus.Rejected, label: 'Rejected' },
];

function filterClips(clips: ClipDto[], filter: Filter): ClipDto[] {
  if (filter === 'all') return clips;
  return clips.filter((c) => c.status === filter);
}

function TabBar({ active, onChange, clips }: {
  active: Filter;
  onChange: (f: Filter) => void;
  clips: ClipDto[];
}) {
  const counts: Record<string, number> = {
    all: clips.length,
    [ClipStatus.PendingReview]: clips.filter((c) => c.status === ClipStatus.PendingReview).length,
    [ClipStatus.Approved]: clips.filter((c) => c.status === ClipStatus.Approved).length,
    [ClipStatus.Rejected]: clips.filter((c) => c.status === ClipStatus.Rejected).length,
  };

  return (
    <div style={{ display: 'flex', gap: 4, marginBottom: 24 }}>
      {FILTERS.map((f) => (
        <button
          key={f.value}
          className={`btn btn--ghost btn--sm ${active === f.value ? 'app-nav__link--active' : ''}`}
          onClick={() => onChange(f.value)}
          style={active === f.value ? { background: 'var(--color-primary-light)', color: 'var(--color-primary-dark)' } : {}}
        >
          {f.label}
          {counts[f.value] !== undefined && counts[f.value]! > 0 && (
            <span
              style={{
                marginLeft: 4,
                background: active === f.value ? 'var(--color-primary)' : 'var(--color-gray-200)',
                color: active === f.value ? 'white' : 'var(--color-gray-600)',
                borderRadius: 9999,
                padding: '1px 6px',
                fontSize: 11,
              }}
            >
              {counts[f.value]}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function ClipReviewPage() {
  const { id: videoId } = useParams<{ id: string }>();
  const [filter, setFilter] = useState<Filter>('all');

  const { data: clips, isLoading, isError, error, refetch } = useClips(videoId);
  const { mutate: updateStatus, isPending: isUpdating } = useUpdateClipStatus(videoId ?? '');

  if (isLoading) {
    return (
      <div className="flex-center" style={{ padding: 64 }}>
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;
  }

  const allClips = clips ?? [];
  const visible = filterClips(allClips, filter);
  const pendingCount = allClips.filter((c) => c.status === ClipStatus.PendingReview).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-header__title">Clip Review</h1>
          <p className="page-header__subtitle">
            {allClips.length} clip{allClips.length !== 1 ? 's' : ''} generated
            {pendingCount > 0 && ` · ${pendingCount} pending review`}
          </p>
        </div>
        <Link to={`/videos/${videoId}`} className="btn btn--secondary btn--sm">
          ← Back to Video
        </Link>
      </div>

      {allClips.length === 0 ? (
        <EmptyState
          icon="🎞️"
          title="No clips yet"
          message="Processing may still be running. Check back in a few minutes."
        />
      ) : (
        <>
          <TabBar active={filter} onChange={setFilter} clips={allClips} />

          {visible.length === 0 ? (
            <EmptyState
              icon="🔍"
              title={`No ${filter === 'all' ? '' : filter} clips`}
              message="Try a different filter."
            />
          ) : (
            <div className="clip-grid">
              {visible.map((clip) => (
                <ClipCard
                  key={clip.id}
                  clip={clip}
                  isUpdating={isUpdating}
                  onApprove={() =>
                    updateStatus({ clipId: clip.id, status: ClipStatus.Approved })
                  }
                  onReject={() =>
                    updateStatus({ clipId: clip.id, status: ClipStatus.Rejected })
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
