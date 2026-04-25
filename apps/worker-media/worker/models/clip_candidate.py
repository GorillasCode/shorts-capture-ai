from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

from bson import ObjectId


@dataclass
class ClipCandidate:
    """
    A scored candidate clip window derived from transcript segments.
    Not yet rendered — just a time window with a quality score.
    """

    candidate_id: str
    video_id: str
    start_sec: float
    end_sec: float
    score: float
    segment_ids: list[str] = field(default_factory=list)
    # Per-signal breakdown — useful for debugging and future LLM ranking
    score_breakdown: dict[str, float] = field(default_factory=dict)

    @property
    def duration_sec(self) -> float:
        return self.end_sec - self.start_sec


@dataclass
class RenderedClip:
    """
    A clip candidate that has been cut from the source video.
    Holds filesystem paths until the output persister uploads them.
    """

    clip_id: str
    video_id: str
    start_sec: float
    end_sec: float
    score: float
    local_clip_path: str
    local_subtitle_path: str
    clip_url: str = ""
    subtitle_url: str = ""

    @property
    def duration_sec(self) -> float:
        return self.end_sec - self.start_sec

    def to_mongo_doc(self) -> dict:
        return {
            "videoId": ObjectId(self.video_id),
            "startSec": self.start_sec,
            "endSec": self.end_sec,
            "durationSec": self.duration_sec,
            "score": round(self.score, 4),
            "title": None,
            "clipUrl": self.clip_url,
            "subtitlesUrl": self.subtitle_url,
            "status": "pending_review",
            "tags": [],
        }
