from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Clips with less than 65% speech coverage feel slow and dead on short-form
_MIN_ACCEPTABLE_RATIO = 0.65
_IDEAL_RATIO = 0.85


class SilenceRatioScorer(SignalScorer):
    """
    Penalizes windows with significant silence or long pauses.

    Computed as: total speech time / window duration.
    Silence between segments reduces this ratio.

    Short-form viewers have very low tolerance for dead air.
    An 80%+ speech ratio produces high-energy content.
    """

    name = "silence_ratio"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        window_start = segments[0].start_sec
        window_end = segments[-1].end_sec
        window_duration = window_end - window_start

        if window_duration <= 0:
            return 0.0

        speech_time = sum(seg.duration_sec for seg in segments)
        ratio = min(1.0, speech_time / window_duration)

        if ratio < _MIN_ACCEPTABLE_RATIO:
            # Below threshold — scale down harshly
            return ratio / _MIN_ACCEPTABLE_RATIO * 0.4

        if ratio >= _IDEAL_RATIO:
            return 1.0

        # Between acceptable and ideal — linear ramp
        t = (ratio - _MIN_ACCEPTABLE_RATIO) / (_IDEAL_RATIO - _MIN_ACCEPTABLE_RATIO)
        return 0.4 + 0.6 * t
