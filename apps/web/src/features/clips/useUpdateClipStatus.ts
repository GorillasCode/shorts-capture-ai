import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdateClipStatusDto } from '@shorts-capture/shared';

import { updateClipStatus } from '@/services/api.client';

type ReviewStatus = UpdateClipStatusDto['status'];

export function useUpdateClipStatus(videoId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ clipId, status }: { clipId: string; status: ReviewStatus }) =>
      updateClipStatus(clipId, { status }),
    onSuccess: () => {
      // Refresh the clips list for this video
      void queryClient.invalidateQueries({ queryKey: ['clips', videoId] });
    },
  });
}
