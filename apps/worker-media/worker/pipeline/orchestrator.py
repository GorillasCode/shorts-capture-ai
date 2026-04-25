from __future__ import annotations

import logging
import shutil
from typing import Any

from worker.config import WorkerConfig
from worker.infrastructure.mongo_client import WorkerMongoClient
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage
from worker.pipeline.stages.load_input import LoadInputStage
from worker.pipeline.stages.audio_extractor import AudioExtractorStage
from worker.pipeline.stages.transcriber import TranscriberStage
from worker.pipeline.stages.segmenter import SegmenterStage
from worker.pipeline.stages.scorer import ScorerStage
from worker.pipeline.stages.llm_rerank import LlmRerankStage
from worker.pipeline.stages.candidate_selector import CandidateSelectorStage
from worker.pipeline.stages.clip_renderer import ClipRendererStage
from worker.pipeline.stages.subtitle_generator import SubtitleGeneratorStage
from worker.pipeline.stages.output_persister import OutputPersisterStage
from worker.services.ffmpeg_service import FFmpegService
from worker.services.storage_client import StorageClient
from worker.services.transcription_service import TranscriptionService

logger = logging.getLogger(__name__)


class PipelineOrchestrator:
    """
    Builds the stage list and drives the pipeline for a single job.

    All shared services are constructed once and reused across jobs.
    This keeps the expensive Whisper model in memory between jobs.
    """

    def __init__(self, config: WorkerConfig) -> None:
        self._config = config
        self._mongo = WorkerMongoClient(config.mongo_uri)

        # Shared services — constructed once
        storage = StorageClient(config)
        ffmpeg = FFmpegService()
        transcription = TranscriptionService(config.whisper_model, config.whisper_device)

        self._stages: list[PipelineStage] = [
            LoadInputStage(storage),
            AudioExtractorStage(ffmpeg),
            TranscriberStage(transcription, self._mongo),
            SegmenterStage(),
            ScorerStage(
                min_duration_sec=config.min_clip_duration_sec,
                max_duration_sec=config.max_clip_duration_sec,
            ),
            LlmRerankStage(
                api_key=config.anthropic_api_key,
                model=config.anthropic_model,
                top_k=config.llm_rerank_top_k,
                alpha=config.llm_rerank_alpha,
            ),
            CandidateSelectorStage(config.max_clips_per_video),
            ClipRendererStage(ffmpeg),
            SubtitleGeneratorStage(),
            OutputPersisterStage(storage, self._mongo),
        ]

    async def run(self, payload: dict[str, Any]) -> None:
        """
        Execute all pipeline stages for a single job.
        Guarantees job status is updated in MongoDB regardless of outcome.
        Work directory is always cleaned up.
        """
        context = PipelineContext(
            job_id=payload["jobId"],
            video_id=payload["videoId"],
            user_id=payload["userId"],
            original_file_url=payload["originalFileUrl"],
            language=payload.get("language"),
            scoring_prompt=payload.get("scoringPrompt"),
        )

        logger.info("[job:%s] pipeline started (video=%s)", context.job_id, context.video_id)
        self._mongo.start_job(context.job_id)

        try:
            for stage in self._stages:
                self._mongo.set_job_stage(context.job_id, stage.stage_name)
                await stage.run(context)

            self._mongo.complete_job(context.job_id)
            self._mongo.complete_video(context.video_id)
            logger.info("[job:%s] pipeline completed successfully", context.job_id)

        except Exception as exc:
            error_message = f"{type(exc).__name__}: {exc}"
            logger.exception("[job:%s] pipeline failed", context.job_id)
            self._mongo.fail_job(context.job_id, error_message)
            self._mongo.fail_video(context.video_id)
            raise  # Re-raise so BullMQ marks the job as failed

        finally:
            self._cleanup(context)

    def _cleanup(self, context: PipelineContext) -> None:
        if context.work_dir:
            shutil.rmtree(context.work_dir, ignore_errors=True)
            logger.debug("[job:%s] work_dir cleaned up", context.job_id)
