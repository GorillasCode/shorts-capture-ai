from __future__ import annotations

import re

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Instructional lead-ins
_HOW_TO_PATTERNS = frozenset({
    "how to", "here's how", "let me show you how", "i'll show you how",
    "the way to", "the best way to", "the right way to", "the easiest way to",
    "a simple way to", "an easy way to", "a quick way to",
    "what you need to do", "what you should do", "what i do",
    "what works for me", "what worked for me",
})

# Key insight markers
_INSIGHT_PATTERNS = frozenset({
    "the key is", "the secret is", "the trick is", "the reason is",
    "the problem is", "the issue is", "the solution is", "the answer is",
    "the most important", "what matters most", "what really matters",
    "what actually matters", "the real reason", "the real problem",
    "the root cause", "the fundamental",
})

# Step-by-step structure markers
_STEP_PATTERNS = frozenset({
    "step one", "step two", "step three", "step 1", "step 2", "step 3",
    "first thing", "second thing", "third thing",
    "number one", "number two", "number three",
    "the first step", "the second step", "the third step",
    "finally", "lastly", "and then", "after that", "next step",
})

# Ordinal words that indicate structure
_ORDINAL_RE = re.compile(
    r"\b(?:first(?:ly)?|second(?:ly)?|third(?:ly)?|fourth(?:ly)?|"
    r"finally|lastly|additionally|furthermore|moreover|also)\b",
    re.IGNORECASE,
)

_PER_HIT_VALUE = 0.15
_MAX_FROM_HOW_TO = 0.40
_MAX_FROM_INSIGHT = 0.35
_MAX_FROM_STEPS = 0.35
_ORDINAL_BONUS = 0.10  # per unique ordinal word, capped


class TutorialSignalsScorer(SignalScorer):
    """
    Detects instructional, how-to, and structured teaching content.

    Tutorial and educational content is among the highest-performing categories
    on short-form platforms. This scorer rewards:
      - How-to framing ("here's how to", "the best way to")
      - Key insight extraction ("the secret is", "the reason is")
      - Step-by-step structure ("first", "second", "step 1")
    """

    name = "tutorial_signals"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        full_text = self._window_text(segments)

        how_to_score = min(
            _MAX_FROM_HOW_TO,
            self._count_pattern_hits(full_text, _HOW_TO_PATTERNS) * _PER_HIT_VALUE,
        )
        insight_score = min(
            _MAX_FROM_INSIGHT,
            self._count_pattern_hits(full_text, _INSIGHT_PATTERNS) * _PER_HIT_VALUE,
        )
        step_score = min(
            _MAX_FROM_STEPS,
            self._count_pattern_hits(full_text, _STEP_PATTERNS) * _PER_HIT_VALUE,
        )

        # Unique ordinal words indicate structured, list-like content
        ordinals_found = len(set(_ORDINAL_RE.findall(full_text)))
        ordinal_bonus = min(0.20, ordinals_found * _ORDINAL_BONUS)

        return min(1.0, how_to_score + insight_score + step_score + ordinal_bonus)
