from __future__ import annotations

import logging

from worker.models.clip_candidate import ClipCandidate
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage

logger = logging.getLogger(__name__)

# Max overlap allowed between selected clips (as a fraction of the shorter clip)
_MAX_OVERLAP_RATIO = 0.3


class CandidateSelectorStage(PipelineStage):
    """
    Selects the top N non-overlapping clip candidates.

    Algorithm:
    1. Sort all candidates by score descending
    2. Greedily select candidates, skipping those that overlap >30% with
       any already-selected candidate (non-maximum suppression)
    """

    stage_name = "candidate_selection"

    def __init__(self, max_clips: int) -> None:
        self._max_clips = max_clips

    async def run(self, context: PipelineContext) -> None:
        sorted_candidates = sorted(
            context.clip_candidates, key=lambda c: c.score, reverse=True
        )

        selected: list[ClipCandidate] = []
        for candidate in sorted_candidates:
            if len(selected) >= self._max_clips:
                break
            if not self._overlaps_any(candidate, selected):
                selected.append(candidate)

        # Sort selected clips chronologically for logical output ordering
        selected.sort(key=lambda c: c.start_sec)
        context.clip_candidates = selected

        logger.info(
            "[job:%s] selected %d clips from %d candidates",
            context.job_id,
            len(selected),
            len(sorted_candidates),
        )

    def _overlaps_any(self, candidate: ClipCandidate, selected: list[ClipCandidate]) -> bool:
        for existing in selected:
            if self._overlap_ratio(candidate, existing) > _MAX_OVERLAP_RATIO:
                return True
        return False

    @staticmethod
    def _overlap_ratio(a: ClipCandidate, b: ClipCandidate) -> float:
        intersection_start = max(a.start_sec, b.start_sec)
        intersection_end = min(a.end_sec, b.end_sec)
        if intersection_end <= intersection_start:
            return 0.0
        intersection = intersection_end - intersection_start
        shorter_duration = min(a.duration_sec, b.duration_sec)
        return intersection / shorter_duration
