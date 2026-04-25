from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Strong emotional adjectives — create visceral response
_EMOTIONAL_ADJECTIVES = frozenset({
    "incredible", "amazing", "unbelievable", "extraordinary", "remarkable",
    "terrible", "horrible", "awful", "disastrous", "devastating",
    "fantastic", "brilliant", "genius", "insane", "crazy",
    "shocking", "stunning", "surprising", "mind-blowing", "mind blowing",
    "stupid", "ridiculous", "absurd", "outrageous",
    "perfect", "flawless", "game-changing", "game changing",
    "life-changing", "life changing", "revolutionary",
    "critical", "crucial", "urgent", "essential", "fundamental",
})

# Opinion markers — signal the speaker is taking a stance
_OPINION_MARKERS = frozenset({
    "i think", "i believe", "i'm convinced", "i'm certain",
    "in my opinion", "in my view", "from my experience",
    "honestly", "genuinely", "frankly", "candidly",
    "the truth is", "i can tell you", "trust me",
    "i know for a fact", "i've seen this", "i've found that",
    "what i've learned", "what i know", "what i've noticed",
})

# Direct action language — drives viewer behavior
_DIRECT_ADVICE = frozenset({
    "you should", "you need to", "you have to", "you must",
    "you can't", "you shouldn't", "you don't want to",
    "stop doing", "stop using", "stop saying",
    "start doing", "start using", "start saying",
    "never do", "never say", "never use",
    "always do", "always remember", "always make sure",
    "do this", "don't do this", "try this",
    "the right way", "the wrong way",
})

# Each category has a different max contribution to prevent any one from dominating
_MAX_FROM_EMOTION = 0.35
_MAX_FROM_OPINION = 0.35
_MAX_FROM_ADVICE = 0.30
_PER_HIT_VALUE = 0.12


class EmotionalPhrasingScorer(SignalScorer):
    """
    Scores the presence of opinionated, emotional, or directive language.

    Emotional and opinionated content outperforms neutral content on short-form
    platforms because it triggers a response. This scorer rewards:
      - Strong emotional adjectives ("incredible", "devastating")
      - Opinion and stance-taking ("I believe", "the truth is")
      - Direct action advice ("you should", "stop doing")
    """

    name = "emotional_phrasing"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        full_text = self._window_text(segments)

        emotion_score = min(
            _MAX_FROM_EMOTION,
            self._count_pattern_hits(full_text, _EMOTIONAL_ADJECTIVES) * _PER_HIT_VALUE,
        )
        opinion_score = min(
            _MAX_FROM_OPINION,
            self._count_pattern_hits(full_text, _OPINION_MARKERS) * _PER_HIT_VALUE,
        )
        advice_score = min(
            _MAX_FROM_ADVICE,
            self._count_pattern_hits(full_text, _DIRECT_ADVICE) * _PER_HIT_VALUE,
        )

        return min(1.0, emotion_score + opinion_score + advice_score)
