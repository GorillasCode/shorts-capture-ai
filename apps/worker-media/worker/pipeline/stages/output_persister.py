from __future__ import annotations

import logging
import os
import tempfile

from worker.infrastructure.mongo_client import WorkerMongoClient
from worker.models.clip_candidate import RenderedClip
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage
from worker.services.storage_client import StorageClient

logger = logging.getLogger(__name__)


class OutputPersisterStage(PipelineStage):
    """
    Uploads rendered clips and subtitles to storage, saves a full transcript
    text file, and persists all metadata to MongoDB.

    The transcript is always saved — even when 0 clips are extracted —
    so the raw transcription is never lost.
    """

    stage_name = "output_persistence"

    def __init__(self, storage: StorageClient, mongo: WorkerMongoClient) -> None:
        self._storage = storage
        self._mongo = mongo

    async def run(self, context: PipelineContext) -> None:
        self._save_transcript(context)
        self._upload_clips(context)
        self._mongo.insert_transcript_segments(context.transcript_segments)
        self._mongo.insert_clips(context.rendered_clips)

        logger.info(
            "[job:%s] persisted %d clips, %d segments, transcript → %s",
            context.job_id,
            len(context.rendered_clips),
            len(context.transcript_segments),
            context.transcript_url or "(none)",
        )

    def _save_transcript(self, context: PipelineContext) -> None:
        """Write the full transcript as a plain-text file and store its URL."""
        if not context.transcript_segments:
            logger.warning("[job:%s] no transcript segments to save", context.job_id)
            return

        lines = [
            f"[{seg.start_sec:.1f}s – {seg.end_sec:.1f}s]  {seg.text.strip()}"
            for seg in context.transcript_segments
        ]
        content = "\n".join(lines)

        tmp = tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", suffix=".txt", delete=False
        )
        try:
            tmp.write(content)
            tmp.flush()
            tmp.close()

            key = f"videos/{context.user_id}/{context.video_id}/transcript.txt"
            url = self._storage.upload_file(tmp.name, key)
            context.transcript_url = url
            self._mongo.update_video_transcript_url(context.video_id, url)
            logger.info("[job:%s] transcript saved → %s", context.job_id, url)
        finally:
            os.unlink(tmp.name)

    def _upload_clips(self, context: PipelineContext) -> None:
        for clip in context.rendered_clips:
            clip_key = f"videos/{context.user_id}/{context.video_id}/clips/{clip.clip_id}/clip.mp4"
            srt_key = f"videos/{context.user_id}/{context.video_id}/clips/{clip.clip_id}/subtitles.srt"

            clip.clip_url = self._storage.upload_file(clip.local_clip_path, clip_key)

            if clip.local_subtitle_path:
                clip.subtitle_url = self._storage.upload_file(clip.local_subtitle_path, srt_key)

            logger.debug(
                "[job:%s] uploaded clip %s → %s",
                context.job_id,
                clip.clip_id,
                clip.clip_url,
            )
