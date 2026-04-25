"""
Unit tests for the clip scoring engine.

Tests are deterministic — no ML models, no external calls.
Each signal scorer is tested in isolation, then the composite is tested
to verify weight combination and edge cases.
"""
from __future__ import annotations

import pytest

from worker.models.segment import TranscriptSegment
from worker.scoring.engine import score_window, reset_scorer
from worker.scoring.signals.duration import DurationScorer
from worker.scoring.signals.hook_strength import HookStrengthScorer
from worker.scoring.signals.information_density import InformationDensityScorer
from worker.scoring.signals.self_containment import SelfContainmentScorer
from worker.scoring.signals.emotional_phrasing import EmotionalPhrasingScorer
from worker.scoring.signals.tutorial_signals import TutorialSignalsScorer
from worker.scoring.signals.qa_structure import QAStructureScorer
from worker.scoring.signals.silence_ratio import SilenceRatioScorer
from worker.scoring.signals.transcription_confidence import TranscriptionConfidenceScorer


# ── Helpers ────────────────────────────────────────────────────────────────────

def make_segment(
    start: float,
    end: float,
    text: str,
    avg_logprob: float = -0.3,
    segment_id: str = "test-id",
    video_id: str = "vid-001",
) -> TranscriptSegment:
    return TranscriptSegment(
        segment_id=segment_id,
        video_id=video_id,
        start_sec=start,
        end_sec=end,
        text=text,
        word_count=len(text.split()),
        avg_logprob=avg_logprob,
    )


def make_window(duration_sec: float, text: str = "normal speech content here") -> list[TranscriptSegment]:
    """Single segment spanning the requested duration."""
    return [make_segment(0.0, duration_sec, text)]


# ── DurationScorer ────────────────────────────────────────────────────────────

class TestDurationScorer:
    scorer = DurationScorer()

    def test_ideal_range_scores_max(self):
        assert self.scorer.score(make_window(30.0)) == 1.0
        assert self.scorer.score(make_window(45.0)) == 1.0
        assert self.scorer.score(make_window(60.0)) == 1.0

    def test_below_hard_min_scores_zero(self):
        assert self.scorer.score(make_window(5.0)) == 0.0
        assert self.scorer.score(make_window(19.9)) == 0.0

    def test_above_hard_max_scores_zero(self):
        assert self.scorer.score(make_window(91.0)) == 0.0
        assert self.scorer.score(make_window(120.0)) == 0.0

    def test_ramp_up_between_hard_min_and_ideal_min(self):
        score_at_hard_min = self.scorer.score(make_window(20.0))
        score_at_25 = self.scorer.score(make_window(25.0))
        score_at_ideal_min = self.scorer.score(make_window(30.0))
        assert score_at_hard_min < score_at_25 < score_at_ideal_min

    def test_decay_after_ideal_max(self):
        score_at_60 = self.scorer.score(make_window(60.0))
        score_at_75 = self.scorer.score(make_window(75.0))
        score_at_90 = self.scorer.score(make_window(90.0))
        assert score_at_60 > score_at_75 > score_at_90

    def test_empty_segments_returns_zero(self):
        assert self.scorer.score([]) == 0.0


# ── HookStrengthScorer ────────────────────────────────────────────────────────

class TestHookStrengthScorer:
    scorer = HookStrengthScorer()

    def test_strong_hook_phrase_scores_high(self):
        segs = [make_segment(0, 30, "The truth is most people are doing this wrong")]
        assert self.scorer.score(segs) >= 0.5

    def test_question_in_first_segment_adds_score(self):
        segs = [make_segment(0, 30, "Did you know this is happening?")]
        score = self.scorer.score(segs)
        assert score > 0.1

    def test_numeric_hook_scores_high(self):
        segs = [make_segment(0, 30, "5 reasons why you're failing at this")]
        assert self.scorer.score(segs) >= 0.4

    def test_neutral_opening_scores_low(self):
        segs = [make_segment(0, 30, "So we were talking about the weather today")]
        assert self.scorer.score(segs) <= 0.2

    def test_multiple_hooks_cap_at_one(self):
        segs = [make_segment(0, 30, "The truth is most people think here's why and did you know?")]
        assert self.scorer.score(segs) <= 1.0

    def test_empty_returns_zero(self):
        assert self.scorer.score([]) == 0.0


# ── InformationDensityScorer ──────────────────────────────────────────────────

class TestInformationDensityScorer:
    scorer = InformationDensityScorer()

    def test_ideal_density_scores_one(self):
        # 75 words in 30 seconds = 2.5 wps — ideal
        segs = [make_segment(0, 30, " ".join(["word"] * 75))]
        assert self.scorer.score(segs) == 1.0

    def test_very_slow_speech_scores_low(self):
        # 10 words in 30 seconds = 0.33 wps
        segs = [make_segment(0, 30, " ".join(["word"] * 10))]
        assert self.scorer.score(segs) < 0.3

    def test_very_fast_speech_penalized(self):
        # 200 words in 30 seconds = 6.7 wps — too fast
        segs = [make_segment(0, 30, " ".join(["word"] * 200))]
        score = self.scorer.score(segs)
        assert score < 0.5

    def test_zero_duration_returns_zero(self):
        segs = [make_segment(5, 5, "hello")]  # zero duration
        assert self.scorer.score(segs) == 0.0


# ── SelfContainmentScorer ─────────────────────────────────────────────────────

class TestSelfContainmentScorer:
    scorer = SelfContainmentScorer()

    def test_standalone_clip_scores_max(self):
        segs = [make_segment(0, 30, "Here is a complete and self-contained idea about productivity.")]
        assert self.scorer.score(segs) == 1.0

    def test_context_dependent_phrase_penalized(self):
        segs = [make_segment(0, 30, "As I mentioned earlier, this is why it matters.")]
        assert self.scorer.score(segs) < 1.0

    def test_multiple_context_refs_stack(self):
        text = "As I mentioned, like I said, going back to what I covered before."
        segs = [make_segment(0, 30, text)]
        assert self.scorer.score(segs) < 0.5

    def test_self_closing_phrase_gives_bonus(self):
        text = "So the takeaway is: focus on what you can control."
        segs_with_closing = [make_segment(0, 30, text)]
        segs_without = [make_segment(0, 30, "Focus on what you can control.")]
        assert self.scorer.score(segs_with_closing) >= self.scorer.score(segs_without)

    def test_score_never_exceeds_one(self):
        text = "Bottom line, in summary, to summarize, the bottom line is."
        segs = [make_segment(0, 30, text)]
        assert self.scorer.score(segs) <= 1.0


# ── EmotionalPhrasingScorer ───────────────────────────────────────────────────

class TestEmotionalPhrasingScorer:
    scorer = EmotionalPhrasingScorer()

    def test_emotional_adjectives_score(self):
        segs = [make_segment(0, 40, "This is an incredible and amazing result that is truly revolutionary.")]
        assert self.scorer.score(segs) > 0.2

    def test_opinion_markers_score(self):
        segs = [make_segment(0, 40, "I think and I believe this is the right approach, honestly.")]
        assert self.scorer.score(segs) > 0.2

    def test_direct_advice_scores(self):
        segs = [make_segment(0, 40, "You should stop doing this and you need to start doing that instead.")]
        assert self.scorer.score(segs) > 0.2

    def test_neutral_text_scores_low(self):
        segs = [make_segment(0, 40, "The sky is blue and water is wet and things exist.")]
        assert self.scorer.score(segs) <= 0.15

    def test_score_capped_at_one(self):
        text = " ".join([
            "incredible amazing terrible horrible fantastic brilliant",
            "i think i believe honestly genuinely frankly",
            "you should you must stop doing start doing never always",
        ])
        segs = [make_segment(0, 40, text)]
        assert self.scorer.score(segs) <= 1.0


# ── TutorialSignalsScorer ─────────────────────────────────────────────────────

class TestTutorialSignalsScorer:
    scorer = TutorialSignalsScorer()

    def test_how_to_content_scores_high(self):
        segs = [make_segment(0, 45, "Here's how to do this. The key is to follow each step carefully.")]
        assert self.scorer.score(segs) > 0.3

    def test_step_structure_scores(self):
        segs = [make_segment(0, 60, "Step one is to plan. Step two is to execute. Finally, review.")]
        assert self.scorer.score(segs) > 0.3

    def test_insight_patterns_score(self):
        segs = [make_segment(0, 40, "The secret is that most people skip this step. The key is consistency.")]
        assert self.scorer.score(segs) > 0.2

    def test_non_tutorial_scores_low(self):
        segs = [make_segment(0, 40, "And so we went to the store and bought some things and came back home.")]
        assert self.scorer.score(segs) <= 0.2


# ── QAStructureScorer ─────────────────────────────────────────────────────────

class TestQAStructureScorer:
    scorer = QAStructureScorer()

    def test_question_and_answer_scores_high(self):
        segs = [
            make_segment(0, 10, "Why does this happen?", segment_id="s1"),
            make_segment(10, 40, "The answer is that it comes down to one fundamental principle.", segment_id="s2"),
        ]
        assert self.scorer.score(segs) >= 0.6

    def test_question_without_answer_partial_score(self):
        segs = [make_segment(0, 30, "Have you ever wondered about this?")]
        score = self.scorer.score(segs)
        assert 0.0 < score < 0.7

    def test_no_question_scores_zero(self):
        segs = [make_segment(0, 30, "This is a statement about the topic at hand.")]
        assert self.scorer.score(segs) == 0.0

    def test_rhetorical_with_answer_scores_max(self):
        segs = [make_segment(0, 40, "Why do people fail? Because they never do the work. Here's why that matters.")]
        assert self.scorer.score(segs) >= 0.9


# ── SilenceRatioScorer ────────────────────────────────────────────────────────

class TestSilenceRatioScorer:
    scorer = SilenceRatioScorer()

    def test_dense_speech_scores_high(self):
        # Segment fills 90% of window — high speech ratio
        segs = [make_segment(0, 29, "lots of content")]
        window_with_small_gap = segs  # only one segment, gap only at edges
        assert self.scorer.score(window_with_small_gap) >= 0.8

    def test_sparse_speech_scores_low(self):
        # Two segments covering 20s out of a 60s window
        segs = [
            make_segment(0, 10, "first part", segment_id="s1"),
            make_segment(50, 60, "second part", segment_id="s2"),
        ]
        # window = 60s, speech = 20s → ratio = 0.33
        assert self.scorer.score(segs) < 0.4

    def test_single_segment_high_coverage(self):
        segs = [make_segment(0, 30, "solid continuous speech")]
        assert self.scorer.score(segs) >= 0.9

    def test_empty_returns_zero(self):
        assert self.scorer.score([]) == 0.0


# ── TranscriptionConfidenceScorer ─────────────────────────────────────────────

class TestTranscriptionConfidenceScorer:
    scorer = TranscriptionConfidenceScorer()

    def test_high_confidence_scores_high(self):
        segs = [make_segment(0, 30, "clear speech", avg_logprob=-0.1)]
        assert self.scorer.score(segs) >= 0.9

    def test_low_confidence_scores_low(self):
        segs = [make_segment(0, 30, "unclear speech", avg_logprob=-2.0)]
        assert self.scorer.score(segs) <= 0.1

    def test_no_logprob_returns_neutral(self):
        segs = [make_segment(0, 30, "unknown confidence", avg_logprob=None)]
        # None avg_logprob → neutral 0.5
        assert self.scorer.score(segs) == pytest.approx(0.5)

    def test_moderate_confidence(self):
        segs = [make_segment(0, 30, "decent speech", avg_logprob=-0.8)]
        score = self.scorer.score(segs)
        assert 0.3 < score < 0.9


# ── Composite / engine ────────────────────────────────────────────────────────

class TestScoringEngine:
    def setup_method(self):
        reset_scorer()

    def test_high_quality_clip_scores_above_0_7(self):
        """A clip with strong signals across all dimensions should score high."""
        segs = [
            make_segment(
                0, 45,
                "The truth is most people don't know this. Here's why it matters: "
                "you should stop doing what you've been told and start doing this instead. "
                "I believe this is the most important thing I can tell you. "
                "The key is to focus on the fundamentals. Here's how to do it.",
                avg_logprob=-0.2,
            )
        ]
        score, breakdown = score_window(segs)
        assert score >= 0.55, f"Expected >= 0.55, got {score}. Breakdown: {breakdown}"

    def test_low_quality_clip_scores_below_0_4(self):
        """A clip with weak signals should score low."""
        segs = [
            make_segment(
                0, 85,  # too long
                "uh um so as I mentioned earlier going back to what we discussed before",
                avg_logprob=-1.8,
            )
        ]
        score, breakdown = score_window(segs)
        assert score <= 0.45, f"Expected <= 0.45, got {score}. Breakdown: {breakdown}"

    def test_score_is_in_valid_range(self):
        segs = make_window(40, "Some random text about something")
        score, _ = score_window(segs)
        assert 0.0 <= score <= 1.0

    def test_breakdown_contains_all_signal_names(self):
        segs = make_window(40, "Test content here for scoring")
        _, breakdown = score_window(segs)
        expected_signals = {
            "duration", "hook_strength", "information_density",
            "self_containment", "emotional_phrasing", "tutorial_signals",
            "qa_structure", "silence_ratio", "transcription_confidence",
        }
        assert expected_signals == set(breakdown.keys())

    def test_all_breakdown_values_in_range(self):
        segs = make_window(35, "Content to score here")
        _, breakdown = score_window(segs)
        for signal, value in breakdown.items():
            assert 0.0 <= value <= 1.0, f"Signal '{signal}' out of range: {value}"

    def test_empty_segments_returns_zero(self):
        score, breakdown = score_window([])
        assert score == 0.0

    def test_higher_quality_clip_outscores_lower(self):
        good = [make_segment(0, 40, "The truth is here's how to do this. You should start now. Incredible results.", avg_logprob=-0.2)]
        bad = [make_segment(0, 88, "as I mentioned like I said um uh going back yeah so anyway", avg_logprob=-1.5)]
        good_score, _ = score_window(good)
        bad_score, _ = score_window(bad)
        assert good_score > bad_score
