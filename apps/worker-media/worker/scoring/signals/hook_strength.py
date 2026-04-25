from __future__ import annotations

import re

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Phrases that strongly signal a hook opening.
# Evaluated against the first segment of the window.
_STRONG_HOOKS = frozenset({
    # Direct challenge / reveal
    "the truth is", "the reality is", "here's the thing", "here's why",
    "here's what", "here's how", "let me show you", "let me tell you",
    "i want to show you", "i'm going to show you",
    # Provocative openings
    "most people", "everybody thinks", "everyone thinks", "nobody tells you",
    "they don't tell you", "nobody talks about", "they never tell you",
    # Self-correction / credibility
    "i was wrong", "i made a mistake", "i changed my mind",
    "i used to think", "i used to believe",
    # Engagement hooks
    "did you know", "have you ever", "what if i told you", "believe it or not",
    "you won't believe", "this might surprise you",
    # Contrarian / surprising
    "actually", "surprisingly", "counterintuitively", "the opposite is true",
    "it turns out",
    # Direct address
    "if you want to", "if you're trying to", "stop doing",
    "you need to hear this", "pay attention",
})

_MODERATE_HOOKS = frozenset({
    # Question openers (weaker — questions without immediate payoff)
    "what is", "why does", "how do", "when should", "who should",
    "can you", "should you", "do you know",
    # Setup phrases
    "today i want to", "today i'm going to", "in this video",
    "i want to talk about", "let's talk about",
    # Urgency / importance
    "this is important", "this is critical", "this matters",
    "one of the most", "the most important",
})

# Numeric list hooks like "3 reasons why..." or "5 things you should..."
_NUMERIC_HOOK_RE = re.compile(
    r"^\s*(?:here are\s+)?\d+\s+(?:ways?|reasons?|things?|tips?|steps?|"
    r"mistakes?|secrets?|lessons?|facts?|hacks?)\b",
    re.IGNORECASE,
)

_MAX_SCORE = 1.0
_STRONG_HIT_VALUE = 0.5    # one strong hit is worth 50% of max
_MODERATE_HIT_VALUE = 0.2
_NUMERIC_HIT_VALUE = 0.4


class HookStrengthScorer(SignalScorer):
    """
    Evaluates how strongly the clip's opening grabs attention.

    Research on short-form content consistently shows that the first 1–3
    seconds determine whether a viewer scrolls past. Strong openers use:
      - Provocative or challenging statements
      - Questions that demand an answer
      - Numeric structure ("5 reasons why...")
      - Contrarian or self-correcting framing
    """

    name = "hook_strength"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        first_text = self._first_segment_text(segments)

        score = 0.0

        # Numeric list hook (high signal — listicles perform well)
        if _NUMERIC_HOOK_RE.search(first_text):
            score += _NUMERIC_HIT_VALUE

        # Strong hook patterns
        strong_hits = self._count_pattern_hits(first_text, _STRONG_HOOKS)
        score += min(strong_hits, 2) * _STRONG_HIT_VALUE  # cap at 2 hits

        # Moderate hook patterns (lower weight, can stack)
        moderate_hits = self._count_pattern_hits(first_text, _MODERATE_HOOKS)
        score += min(moderate_hits, 2) * _MODERATE_HIT_VALUE

        # Direct question in first segment — standalone signal
        if "?" in segments[0].text:
            score += 0.15

        return min(_MAX_SCORE, score)
