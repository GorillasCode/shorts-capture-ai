import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UploadVideoResponse } from '@shorts-capture/shared';

import { uploadVideo, ApiError } from '@/services/api.client';

interface UploadState {
  isUploading: boolean;
  progress: number;       // 0–100
  error: string | null;
  result: UploadVideoResponse | null;
}

interface UseUploadVideoResult extends UploadState {
  upload: (file: File, language?: string, scoringPrompt?: string) => Promise<UploadVideoResponse | null>;
  reset: () => void;
}

const INITIAL_STATE: UploadState = {
  isUploading: false,
  progress: 0,
  error: null,
  result: null,
};

export function useUploadVideo(): UseUploadVideoResult {
  const queryClient = useQueryClient();
  const [state, setState] = useState<UploadState>(INITIAL_STATE);

  const upload = async (file: File, language?: string, scoringPrompt?: string): Promise<UploadVideoResponse | null> => {
    setState({ isUploading: true, progress: 0, error: null, result: null });

    try {
      const result = await uploadVideo(file, language, scoringPrompt, (percent) => {
        setState((prev) => ({ ...prev, progress: percent }));
      });

      setState({ isUploading: false, progress: 100, error: null, result });
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
      return result;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Upload failed. Please try again.';
      setState({ isUploading: false, progress: 0, error: message, result: null });
      return null;
    }
  };

  const reset = () => setState(INITIAL_STATE);

  return { ...state, upload, reset };
}
