import { useQuery } from '@tanstack/react-query';

import { getVideoClips } from '@/services/api.client';

export function useClips(videoId: string | undefined) {
  return useQuery({
    queryKey: ['clips', videoId],
    queryFn: () => getVideoClips(videoId!),
    enabled: !!videoId,
    staleTime: 30_000,
  });
}
