import { useQuery } from '@tanstack/react-query';

import { getVideos, getVideo } from '@/services/api.client';

export function useVideoList(page = 1, limit = 20) {
  return useQuery({
    queryKey: ['videos', page, limit],
    queryFn: () => getVideos(page, limit),
    staleTime: 30_000,
  });
}

export function useVideo(videoId: string | undefined) {
  return useQuery({
    queryKey: ['videos', videoId],
    queryFn: () => getVideo(videoId!),
    enabled: !!videoId,
    staleTime: 15_000,
  });
}
