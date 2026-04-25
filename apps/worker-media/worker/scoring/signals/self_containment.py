from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Phrases that signal the clip depends on content that came before it.
# A viewer watching this clip cold would lack context.
_CONTEXT_DEPENDENT_PHRASES = frozenset({
    "as i mentioned",
    "as i said",
    "like i said",
    "as i was saying",
    "as we discussed",
    "as we covered",
    "going back to",
    "earlier i mentioned",
    "earlier we talked",
    "earlier we discussed",
    "continuing from",
    "continuing where",
    "in the previous",
    "from the last",
    "as you know",
    "as you saw",
    "as you heard",
    "we already covered",
    "we talked about this",
    "that's what i meant",
    "that's what i mean by",
    "what i meant earlier",
    "to recap",
    "going back",
    "as discussed",
    "the first point was",
    "the second point was",
})

# Bonus: phrases that signal the clip closes a complete thought
_SELF_CLOSING_PHRASES = frozenset({
    "so the takeaway is",
    "the key takeaway",
    "in summary",
    "to summarize",
    "so in short",
    "bottom line",
    "the bottom line",
    "so what does this mean",
    "what this means is",
    "so what you should do",
    "the point is",
})

_PENALTY_PER_HIT = 0.25
_BONUS_PER_HIT = 0.15


class SelfContainmentScorer(SignalScorer):
    """
    Scores how well the clip stands alone without requiring prior context.

    Short-form content must be immediately intelligible to cold viewers.
    Clips that reference earlier content ("as I mentioned...") fail this test.
    Clips that close a complete thought get a bonus.
    """

    name = "self_containment"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        full_text = self._window_text(segments)

        penalty = self._count_pattern_hits(full_text, _CONTEXT_DEPENDENT_PHRASES) * _PENALTY_PER_HIT
        bonus = self._count_pattern_hits(full_text, _SELF_CLOSING_PHRASES) * _BONUS_PER_HIT

        return max(0.0, min(1.0, 1.0 - penalty + bonus))
