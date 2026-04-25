from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer


class DurationScorer(SignalScorer):
    """
    Prefers clips in the 30–60 second sweet spot for short-form content.

    Score curve:
      [0, 20s)        → 0.0  (too short — not enough content)
      [20s, 30s)      → 0.5 → 1.0  (linear ramp up)
      [30s, 60s]      → 1.0  (ideal range — flat peak)
      (60s, 90s]      → 1.0 → 0.4  (linear decay — acceptable but longer)
      (90s, ∞)        → 0.0  (exceeds max short-form length)
    """

    name = "duration"

    _HARD_MIN_SEC = 20.0
    _IDEAL_MIN_SEC = 30.0
    _IDEAL_MAX_SEC = 60.0
    _HARD_MAX_SEC = 90.0

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        duration = segments[-1].end_sec - segments[0].start_sec

        if duration < self._HARD_MIN_SEC or duration > self._HARD_MAX_SEC:
            return 0.0

        if self._IDEAL_MIN_SEC <= duration <= self._IDEAL_MAX_SEC:
            return 1.0

        if duration < self._IDEAL_MIN_SEC:
            # Ramp from 0.5 at HARD_MIN to 1.0 at IDEAL_MIN
            t = (duration - self._HARD_MIN_SEC) / (self._IDEAL_MIN_SEC - self._HARD_MIN_SEC)
            return 0.5 + 0.5 * t

        # duration > IDEAL_MAX — decay from 1.0 at IDEAL_MAX to 0.4 at HARD_MAX
        t = (duration - self._IDEAL_MAX_SEC) / (self._HARD_MAX_SEC - self._IDEAL_MAX_SEC)
        return 1.0 - 0.6 * t
