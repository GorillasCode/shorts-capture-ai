from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# faster-whisper avg_logprob ranges roughly:
#   0.0  = perfect confidence
#  -0.5  = very good
#  -1.0  = acceptable
#  -2.0  = poor (likely noise or heavy accent)
#  -5.0+ = near-noise (VAD should have filtered this)
_FLOOR = -1.5     # anything below this is treated as 0
_CEILING = -0.1   # anything above this is treated as 1


class TranscriptionConfidenceScorer(SignalScorer):
    """
    Uses whisper's avg_logprob as a proxy for speech clarity.

    Low-confidence transcription may mean:
      - Background noise
      - Heavy accent or mumbling
      - Technical vocabulary not in whisper's vocabulary
      - Overlapping speakers

    A clip that whisper couldn't transcribe reliably may be a poor
    candidate regardless of other signals.
    """

    name = "transcription_confidence"

    def score(self, segments: list[TranscriptSegment]) -> float:
        probs = [seg.avg_logprob for seg in segments if seg.avg_logprob is not None]

        if not probs:
            # No confidence data — return neutral score, don't penalize
            return 0.5

        avg = sum(probs) / len(probs)

        if avg >= _CEILING:
            return 1.0
        if avg <= _FLOOR:
            return 0.0

        # Linear interpolation between floor and ceiling
        return (avg - _FLOOR) / (_CEILING - _FLOOR)
