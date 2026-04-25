from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

from worker.models.segment import TranscriptSegment, RawWhisperSegment
from worker.models.clip_candidate import ClipCandidate, RenderedClip


@dataclass
class PipelineContext:
    """
    Mutable state that flows through every pipeline stage.

    Populated progressively: each stage reads what it needs from previous
    stages and writes its own outputs back onto this object.
    """

    # ── From queue payload ────────────────────────────────────────────────────
    job_id: str
    video_id: str
    user_id: str
    original_file_url: str
    language: Optional[str]       # hint from user; None = auto-detect
    scoring_prompt: Optional[str] = None  # user's intent for LLM re-ranking

    # ── Populated by load_input ───────────────────────────────────────────────
    work_dir: str = ""
    local_video_path: str = ""

    # ── Populated by audio_extractor ─────────────────────────────────────────
    local_audio_path: str = ""

    # ── Populated by transcriber ──────────────────────────────────────────────
    raw_whisper_segments: list[RawWhisperSegment] = field(default_factory=list)
    detected_language: str = ""
    video_duration_sec: float = 0.0

    # ── Populated by segmenter ────────────────────────────────────────────────
    transcript_segments: list[TranscriptSegment] = field(default_factory=list)

    # ── Populated by scorer + candidate_selector ──────────────────────────────
    clip_candidates: list[ClipCandidate] = field(default_factory=list)

    # ── Populated by clip_renderer + subtitle_generator ───────────────────────
    rendered_clips: list[RenderedClip] = field(default_factory=list)

    # ── Populated by output_persister ─────────────────────────────────────────
    transcript_url: str = ""  # public URL to the saved transcript .txt file
