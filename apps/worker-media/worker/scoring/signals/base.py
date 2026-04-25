from __future__ import annotations

from abc import ABC, abstractmethod

from worker.models.segment import TranscriptSegment


class SignalScorer(ABC):
    """
    Base class for all scoring signals.

    Each subclass evaluates one specific quality dimension of a clip window
    and returns a normalized score in [0.0, 1.0].

    Extension point: audio/visual/LLM scorers implement this same interface.
    The CompositeScorer treats them all identically.
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Unique identifier for this signal — used in score breakdowns."""
        ...

    @abstractmethod
    def score(self, segments: list[TranscriptSegment]) -> float:
        """
        Evaluate the segments and return a score in [0.0, 1.0].
        Must be deterministic — same input always produces same output.
        Must never raise — return 0.0 on any unexpected input.
        """
        ...

    def _window_text(self, segments: list[TranscriptSegment]) -> str:
        """Full lowercased text of all segments joined."""
        return " ".join(seg.text.lower() for seg in segments)

    def _first_segment_text(self, segments: list[TranscriptSegment]) -> str:
        """Lowercased text of the first segment — used for hook detection."""
        if not segments:
            return ""
        return segments[0].text.lower()

    def _count_pattern_hits(self, text: str, patterns: frozenset[str]) -> int:
        """Count how many distinct patterns from the set appear in text."""
        return sum(1 for p in patterns if p in text)
