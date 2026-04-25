from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer


class CompositeScorer:
    """
    Combines multiple SignalScorers into a single weighted score.

    Weights are normalized internally, so they can be provided as
    raw relative values (e.g. 20, 22, 10) or as fractions (0.20, 0.22, 0.10).

    Returns (score, breakdown) where:
      score     — float in [0.0, 1.0]
      breakdown — dict mapping signal name → raw signal score
    """

    def __init__(self, scorers: list[tuple[SignalScorer, float]]) -> None:
        if not scorers:
            raise ValueError("At least one scorer is required")

        total_weight = sum(w for _, w in scorers)
        if total_weight <= 0:
            raise ValueError("Sum of weights must be positive")

        # Store scorers with normalized weights
        self._scorers: list[tuple[SignalScorer, float]] = [
            (scorer, weight / total_weight) for scorer, weight in scorers
        ]

    def score(
        self,
        segments: list[TranscriptSegment],
    ) -> tuple[float, dict[str, float]]:
        """
        Score a window of transcript segments.

        Returns (composite_score, signal_breakdown).
        Each signal score in breakdown is its raw [0..1] value before weighting.
        """
        breakdown: dict[str, float] = {}
        weighted_total = 0.0

        for scorer, weight in self._scorers:
            try:
                signal_score = float(scorer.score(segments))
                signal_score = max(0.0, min(1.0, signal_score))  # enforce [0, 1]
            except Exception:
                # Never let a broken scorer take down the pipeline
                signal_score = 0.0

            breakdown[scorer.name] = round(signal_score, 4)
            weighted_total += signal_score * weight

        return round(weighted_total, 4), breakdown
