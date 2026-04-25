from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Human speech averages 2.0–3.0 words/second in natural conversation.
# Dense, high-value speech (podcasts, teaching) peaks at 2.5–3.5 wps.
# Below 1.5 wps = slow/hesitant speech.  Above 4.0 wps = very fast.
_IDEAL_WPS_MIN = 2.0
_IDEAL_WPS_MAX = 3.2


class InformationDensityScorer(SignalScorer):
    """
    Scores how densely packed with information a clip window is.

    Uses words-per-second (WPS) as a proxy for information density.
    Penalizes excessively slow speech (lots of filler, pauses) and
    very fast speech (may be difficult to follow as subtitled content).
    """

    name = "information_density"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        duration = segments[-1].end_sec - segments[0].start_sec
        if duration <= 0:
            return 0.0

        total_words = sum(seg.word_count for seg in segments)
        wps = total_words / duration

        if _IDEAL_WPS_MIN <= wps <= _IDEAL_WPS_MAX:
            return 1.0

        if wps < _IDEAL_WPS_MIN:
            # Very slow speech (< 0.5 wps) gets 0; ramps to 1.0 at ideal min
            return max(0.0, wps / _IDEAL_WPS_MIN)

        # Faster than ideal: ramp from 1.0 at IDEAL_MAX down to 0.2 at 5.0 wps
        excess = wps - _IDEAL_WPS_MAX
        return max(0.2, 1.0 - (excess / (5.0 - _IDEAL_WPS_MAX)))
