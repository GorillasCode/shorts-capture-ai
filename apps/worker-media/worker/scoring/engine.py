"""
Clip scoring engine.

The public interface is `score_window(segments)` — called by ScorerStage.
The engine is a lazy singleton: the CompositeScorer is built once on first
call and reused across all jobs in the worker process.

To add a new signal:
  1. Create a SignalScorer subclass in worker/scoring/signals/
  2. Add it to _build_scorer() with a weight
  3. Write unit tests in tests/test_scorer.py

To replace all scoring with LLM-based ranking:
  - Swap _build_scorer() or replace this module entirely
  - ScorerStage calls score_window() — no other code changes needed
"""
from __future__ import annotations

from worker.models.segment import TranscriptSegment
from worker.scoring.composite_scorer import CompositeScorer
from worker.scoring.signals.duration import DurationScorer
from worker.scoring.signals.hook_strength import HookStrengthScorer
from worker.scoring.signals.information_density import InformationDensityScorer
from worker.scoring.signals.self_containment import SelfContainmentScorer
from worker.scoring.signals.emotional_phrasing import EmotionalPhrasingScorer
from worker.scoring.signals.tutorial_signals import TutorialSignalsScorer
from worker.scoring.signals.qa_structure import QAStructureScorer
from worker.scoring.signals.silence_ratio import SilenceRatioScorer
from worker.scoring.signals.transcription_confidence import TranscriptionConfidenceScorer

# Module-level singleton — built on first score_window() call
_scorer: CompositeScorer | None = None


def _build_scorer() -> CompositeScorer:
    """
    Construct the default CompositeScorer with calibrated weights.

    Weight rationale:
      hook_strength (0.22)     — Opening is the single biggest retention driver
      duration (0.20)          — Duration determines platform fit
      self_containment (0.16)  — Clip must stand alone for cold viewers
      information_density (0.12) — Dense content maximizes value per second
      emotional_phrasing (0.10) — Emotion and opinion drive engagement
      tutorial_signals (0.10)  — How-to is highest-performing short-form genre
      qa_structure (0.05)      — Q&A is a natural, satisfying clip structure
      silence_ratio (0.03)     — Dead air is unacceptable in short-form
      confidence (0.02)        — Low transcription confidence = unclear speech
    """
    return CompositeScorer([
        (HookStrengthScorer(),            0.22),
        (DurationScorer(),                0.20),
        (SelfContainmentScorer(),         0.16),
        (InformationDensityScorer(),      0.12),
        (EmotionalPhrasingScorer(),       0.10),
        (TutorialSignalsScorer(),         0.10),
        (QAStructureScorer(),             0.05),
        (SilenceRatioScorer(),            0.03),
        (TranscriptionConfidenceScorer(), 0.02),
    ])


def score_window(
    segments: list[TranscriptSegment],
) -> tuple[float, dict[str, float]]:
    """
    Score a clip window. Returns (composite_score, signal_breakdown).

    composite_score — float in [0.0, 1.0], higher is better
    signal_breakdown — per-signal raw scores, useful for debugging and
                       future LLM re-ranking calibration
    """
    global _scorer
    if _scorer is None:
        _scorer = _build_scorer()
    return _scorer.score(segments)


def reset_scorer() -> None:
    """
    Reset the singleton — allows test isolation and weight reconfiguration.
    Not called in normal operation.
    """
    global _scorer
    _scorer = None
