from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

from bson import ObjectId


@dataclass
class RawWhisperSegment:
    """Raw output from faster-whisper before any post-processing."""

    start: float
    end: float
    text: str
    avg_logprob: float
    no_speech_prob: float


@dataclass
class TranscriptSegment:
    """
    A post-processed, meaningful unit of speech.
    Stored in MongoDB and used as input to the scoring engine.
    """

    segment_id: str
    video_id: str
    start_sec: float
    end_sec: float
    text: str
    word_count: int
    avg_logprob: Optional[float] = None

    @property
    def duration_sec(self) -> float:
        return self.end_sec - self.start_sec

    def to_mongo_doc(self) -> dict:
        return {
            "_id": self.segment_id,
            "videoId": ObjectId(self.video_id),
            "startSec": self.start_sec,
            "endSec": self.end_sec,
            "text": self.text,
            "wordCount": self.word_count,
            "avgLogprob": self.avg_logprob,
        }
