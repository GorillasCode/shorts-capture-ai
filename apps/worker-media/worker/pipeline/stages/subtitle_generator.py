from __future__ import annotations

import logging
import os

from worker.models.clip_candidate import RenderedClip
from worker.models.segment import TranscriptSegment
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage

logger = logging.getLogger(__name__)


class SubtitleGeneratorStage(PipelineStage):
    """
    Generates SRT subtitle files for each rendered clip.

    Finds transcript segments that overlap with the clip window,
    adjusts their timestamps to be relative to clip start, and
    writes standard SRT format.
    """

    stage_name = "subtitle_generation"

    async def run(self, context: PipelineContext) -> None:
        for clip in context.rendered_clips:
            srt_path = self._generate_srt(clip, context.transcript_segments)
            clip.local_subtitle_path = srt_path

        logger.info(
            "[job:%s] generated subtitles for %d clips",
            context.job_id,
            len(context.rendered_clips),
        )

    def _generate_srt(
        self,
        clip: RenderedClip,
        all_segments: list[TranscriptSegment],
    ) -> str:
        clip_dir = os.path.dirname(clip.local_clip_path)
        srt_path = os.path.join(clip_dir, "subtitles.srt")

        # Only segments that overlap with this clip's window
        overlapping = [
            seg for seg in all_segments
            if seg.end_sec > clip.start_sec and seg.start_sec < clip.end_sec
        ]

        lines: list[str] = []
        for index, seg in enumerate(overlapping, start=1):
            rel_start = max(0.0, seg.start_sec - clip.start_sec)
            rel_end = min(clip.duration_sec, seg.end_sec - clip.start_sec)

            lines.append(str(index))
            lines.append(f"{_srt_time(rel_start)} --> {_srt_time(rel_end)}")
            lines.append(seg.text.strip())
            lines.append("")

        with open(srt_path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines))

        return srt_path


def _srt_time(seconds: float) -> str:
    """Convert float seconds to SRT timestamp format: HH:MM:SS,mmm"""
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    millis = int((seconds % 1) * 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"
