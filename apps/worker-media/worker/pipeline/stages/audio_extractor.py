from __future__ import annotations

import logging
import os

from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage
from worker.services.ffmpeg_service import FFmpegService

logger = logging.getLogger(__name__)


class AudioExtractorStage(PipelineStage):
    """
    Extracts audio from the source video as a 16kHz mono WAV file.
    This is the exact format faster-whisper expects for best accuracy.
    """

    stage_name = "audio_extraction"

    def __init__(self, ffmpeg: FFmpegService) -> None:
        self._ffmpeg = ffmpeg

    async def run(self, context: PipelineContext) -> None:
        audio_path = os.path.join(context.work_dir, "audio.wav")
        self._ffmpeg.extract_audio(context.local_video_path, audio_path)
        context.local_audio_path = audio_path
        logger.info("[job:%s] audio extracted: %s", context.job_id, audio_path)
