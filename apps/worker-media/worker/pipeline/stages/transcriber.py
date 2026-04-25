from __future__ import annotations

import logging

from worker.infrastructure.mongo_client import WorkerMongoClient
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage
from worker.services.transcription_service import TranscriptionService

logger = logging.getLogger(__name__)


class TranscriberStage(PipelineStage):
    """
    Runs faster-whisper on the extracted audio.
    Populates raw segments, detected language, and video duration on context.
    Also persists video metadata (duration, language) to MongoDB early —
    useful for the frontend even before clips are ready.
    """

    stage_name = "transcription"

    def __init__(self, transcription: TranscriptionService, mongo: WorkerMongoClient) -> None:
        self._transcription = transcription
        self._mongo = mongo

    async def run(self, context: PipelineContext) -> None:
        raw_segments, language, duration = self._transcription.transcribe(
            context.local_audio_path,
            language=context.language,
        )

        context.raw_whisper_segments = raw_segments
        context.detected_language = language
        context.video_duration_sec = duration

        # Persist metadata so the frontend can show duration/language immediately
        self._mongo.update_video_metadata(
            video_id=context.video_id,
            duration_sec=duration,
            language=language,
        )

        logger.info(
            "[job:%s] transcription done: %d segments, lang=%s, duration=%.1fs",
            context.job_id,
            len(raw_segments),
            language,
            duration,
        )
