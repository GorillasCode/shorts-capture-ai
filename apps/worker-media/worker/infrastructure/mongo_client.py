from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import pymongo
from bson import ObjectId

from worker.models.segment import TranscriptSegment
from worker.models.clip_candidate import RenderedClip

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


class WorkerMongoClient:
    """
    All MongoDB writes performed by the worker.
    Reads are not needed — the worker operates from queue payload data only.
    """

    def __init__(self, uri: str) -> None:
        self._client = pymongo.MongoClient(uri, serverSelectionTimeoutMS=5000)
        self._db = self._client.get_default_database()
        logger.info("MongoDB client initialized")

    # ── Job lifecycle ─────────────────────────────────────────────────────────

    def start_job(self, job_id: str) -> None:
        self._db.jobs.update_one(
            {"_id": ObjectId(job_id)},
            {"$set": {"status": "processing", "startedAt": _now(), "updatedAt": _now()}},
        )

    def set_job_stage(self, job_id: str, stage: str) -> None:
        logger.info("[job:%s] stage → %s", job_id, stage)
        self._db.jobs.update_one(
            {"_id": ObjectId(job_id)},
            {"$set": {"currentStage": stage, "updatedAt": _now()}},
        )

    def complete_job(self, job_id: str) -> None:
        self._db.jobs.update_one(
            {"_id": ObjectId(job_id)},
            {
                "$set": {
                    "status": "completed",
                    "currentStage": None,
                    "completedAt": _now(),
                    "updatedAt": _now(),
                    "errorMessage": None,
                }
            },
        )

    def fail_job(self, job_id: str, error_message: str) -> None:
        logger.error("[job:%s] failed: %s", job_id, error_message)
        self._db.jobs.update_one(
            {"_id": ObjectId(job_id)},
            {
                "$set": {
                    "status": "failed",
                    "errorMessage": error_message[:2000],  # cap length
                    "updatedAt": _now(),
                }
            },
        )

    # ── Video metadata ────────────────────────────────────────────────────────

    def update_video_metadata(
        self,
        video_id: str,
        duration_sec: float,
        language: str,
    ) -> None:
        self._db.videos.update_one(
            {"_id": ObjectId(video_id)},
            {
                "$set": {
                    "durationSec": round(duration_sec, 2),
                    "language": language,
                    "status": "processing",
                    "updatedAt": _now(),
                }
            },
        )

    def update_video_transcript_url(self, video_id: str, transcript_url: str) -> None:
        self._db.videos.update_one(
            {"_id": ObjectId(video_id)},
            {"$set": {"transcriptUrl": transcript_url, "updatedAt": _now()}},
        )

    def complete_video(self, video_id: str) -> None:
        self._db.videos.update_one(
            {"_id": ObjectId(video_id)},
            {"$set": {"status": "completed", "updatedAt": _now()}},
        )

    def fail_video(self, video_id: str) -> None:
        self._db.videos.update_one(
            {"_id": ObjectId(video_id)},
            {"$set": {"status": "failed", "updatedAt": _now()}},
        )

    # ── Transcript segments ───────────────────────────────────────────────────

    def insert_transcript_segments(self, segments: list[TranscriptSegment]) -> None:
        if not segments:
            return
        docs = [seg.to_mongo_doc() for seg in segments]
        self._db.transcript_segments.insert_many(docs, ordered=False)
        logger.info("Inserted %d transcript segments", len(docs))

    # ── Clips ─────────────────────────────────────────────────────────────────

    def insert_clips(self, clips: list[RenderedClip]) -> list[str]:
        """Insert clip documents and return their generated IDs."""
        if not clips:
            return []

        now = _now()
        docs: list[dict[str, Any]] = []
        ids: list[ObjectId] = []

        for clip in clips:
            oid = ObjectId()
            ids.append(oid)
            doc = clip.to_mongo_doc()
            doc["_id"] = oid
            doc["createdAt"] = now
            doc["updatedAt"] = now
            docs.append(doc)

        self._db.clips.insert_many(docs, ordered=False)
        logger.info("Inserted %d clip documents", len(docs))
        return [str(oid) for oid in ids]

    def close(self) -> None:
        self._client.close()
