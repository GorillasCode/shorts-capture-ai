from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.signals.base import SignalScorer

# Phrases that resolve a prior question
_ANSWER_MARKERS = frozenset({
    "the answer is", "the answer to that is", "well, the answer",
    "here's why", "because", "it's because", "that's because",
    "the reason is", "the reason why", "here's the reason",
    "it turns out", "what i found is", "what i discovered",
    "the result is", "what happens is", "what actually happens",
    "simply put", "in other words", "to put it simply",
})

# Rhetorical question patterns (speaker answers their own question)
_RHETORICAL_SETUPS = frozenset({
    "why does", "why do", "why would", "why is", "why are",
    "how does", "how do", "how would", "how can",
    "what is", "what are", "what makes", "what causes",
    "when should", "when do", "when is",
    "who should", "who is", "who are",
})


class QAStructureScorer(SignalScorer):
    """
    Detects question-and-answer structure within the clip window.

    Q&A structure is a natural, high-performing clip shape:
    a question draws the viewer in, an answer provides immediate payoff.
    This applies to both explicit questions and rhetorical self-questioning.

    Scoring:
      - Clip contains at least one "?" → partial score
      - Also contains an answer marker → higher score
      - Rhetorical setup + answer → highest score
    """

    name = "qa_structure"

    def score(self, segments: list[TranscriptSegment]) -> float:
        if not segments:
            return 0.0

        full_text = self._window_text(segments)
        raw_texts = [seg.text for seg in segments]

        has_question = "?" in " ".join(raw_texts)
        has_answer_marker = self._count_pattern_hits(full_text, _ANSWER_MARKERS) > 0
        has_rhetorical_setup = self._count_pattern_hits(full_text, _RHETORICAL_SETUPS) > 0

        if not has_question and not has_rhetorical_setup:
            return 0.0

        score = 0.3  # base: has a question

        if has_answer_marker:
            score += 0.4  # question + explicit answer marker

        if has_rhetorical_setup and has_answer_marker:
            score += 0.3  # complete rhetorical Q&A arc

        return min(1.0, score)
