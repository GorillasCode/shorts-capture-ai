from __future__ import annotations

import logging
import os
import uuid

from worker.models.clip_candidate import ClipCandidate, RenderedClip
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage
from worker.services.ffmpeg_service import FFmpegService

logger = logging.getLogger(__name__)


class ClipRendererStage(PipelineStage):
    """
    Renders each selected clip candidate into an MP4 file using FFmpeg.
    Subtitle generation runs in a later stage so this remains focused.
    """

    stage_name = "clip_rendering"

    def __init__(self, ffmpeg: FFmpegService) -> None:
        self._ffmpeg = ffmpeg

    async def run(self, context: PipelineContext) -> None:
        rendered: list[RenderedClip] = []

        for candidate in context.clip_candidates:
            rendered_clip = self._render_single(candidate, context)
            rendered.append(rendered_clip)

        context.rendered_clips = rendered
        logger.info("[job:%s] rendered %d clips", context.job_id, len(rendered))

    def _render_single(self, candidate: ClipCandidate, context: PipelineContext) -> RenderedClip:
        clip_id = str(uuid.uuid4())
        clip_dir = os.path.join(context.work_dir, "clips", clip_id)
        os.makedirs(clip_dir, exist_ok=True)

        clip_path = os.path.join(clip_dir, "clip.mp4")

        self._ffmpeg.cut_clip(
            video_path=context.local_video_path,
            start_sec=candidate.start_sec,
            end_sec=candidate.end_sec,
            output_path=clip_path,
        )

        logger.debug(
            "[job:%s] rendered clip %s (%.1fs–%.1fs, score=%.3f)",
            context.job_id,
            clip_id,
            candidate.start_sec,
            candidate.end_sec,
            candidate.score,
        )

        return RenderedClip(
            clip_id=clip_id,
            video_id=context.video_id,
            start_sec=candidate.start_sec,
            end_sec=candidate.end_sec,
            score=candidate.score,
            local_clip_path=clip_path,
            local_subtitle_path="",  # filled by SubtitleGeneratorStage
        )
