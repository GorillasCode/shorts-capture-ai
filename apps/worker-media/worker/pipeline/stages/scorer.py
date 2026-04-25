from __future__ import annotations

import logging
import uuid

from worker.models.clip_candidate import ClipCandidate
from worker.models.segment import TranscriptSegment
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage

logger = logging.getLogger(__name__)


class ScorerStage(PipelineStage):
    """
    Generates scored clip candidate windows from transcript segments.

    This stage uses the rule-based scoring engine from worker/pipeline/stages/scorer.py.
    Phase 5 implements the full scoring logic — this stage is the orchestration layer
    that calls it and assembles ClipCandidate objects.

    Extension point: swap _score_window() for an LLM-based scorer without
    changing this stage's interface.
    """

    stage_name = "scoring"

    def __init__(
        self,
        min_duration_sec: float = 20.0,
        max_duration_sec: float = 90.0,
    ) -> None:
        self._min_dur = min_duration_sec
        self._max_dur = max_duration_sec

    async def run(self, context: PipelineContext) -> None:
        segments = context.transcript_segments
        candidates: list[ClipCandidate] = []

        # Generate all segment-aligned windows within duration bounds
        for start_idx in range(len(segments)):
            for end_idx in range(start_idx + 1, len(segments) + 1):
                window = segments[start_idx:end_idx]
                duration = window[-1].end_sec - window[0].start_sec

                if duration < self._min_dur:
                    continue
                if duration > self._max_dur:
                    break  # extending further only makes it longer

                score, breakdown = self._score_window(window)

                candidates.append(
                    ClipCandidate(
                        candidate_id=str(uuid.uuid4()),
                        video_id=context.video_id,
                        start_sec=window[0].start_sec,
                        end_sec=window[-1].end_sec,
                        score=score,
                        segment_ids=[seg.segment_id for seg in window],
                        score_breakdown=breakdown,
                    )
                )

        context.clip_candidates = candidates

        if not candidates:
            total_segs = len(segments)
            if total_segs == 0:
                logger.warning(
                    "[job:%s] scored 0 candidates — transcript_segments is empty"
                    " (segmenter filtered everything?)",
                    context.job_id,
                )
            else:
                span = segments[-1].end_sec - segments[0].start_sec
                logger.warning(
                    "[job:%s] scored 0 candidates — %d segments span %.1fs"
                    " but no window falls in [%.0f, %.0f]s range",
                    context.job_id,
                    total_segs,
                    span,
                    self._min_dur,
                    self._max_dur,
                )
        else:
            scores = [c.score for c in candidates]
            durations = [c.duration_sec for c in candidates]
            logger.info(
                "[job:%s] scored %d candidates | score %.3f–%.3f (avg %.3f)"
                " | duration %.0f–%.0fs",
                context.job_id,
                len(candidates),
                min(scores),
                max(scores),
                sum(scores) / len(scores),
                min(durations),
                max(durations),
            )

    def _score_window(
        self,
        segments: list[TranscriptSegment],
    ) -> tuple[float, dict[str, float]]:
        """
        Score a window of segments. Delegates to the scoring engine.
        Phase 5 replaces this with the full rule-based engine.

        Returns (score, breakdown) where score is 0.0–1.0.
        """
        # Import here so Phase 5 can replace the scoring module without
        # touching this orchestration code
        from worker.scoring.engine import score_window

        return score_window(segments)
