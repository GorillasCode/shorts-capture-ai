from __future__ import annotations

import logging
import os

from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage
from worker.services.storage_client import StorageClient

logger = logging.getLogger(__name__)

WORK_DIR_BASE = "/tmp/shorts-capture"


class LoadInputStage(PipelineStage):
    """
    Creates a per-job working directory and resolves the local path
    of the original video file.

    For local storage: converts the HTTP URL to a filesystem path on the
    mounted volume — no file copy needed.
    For remote storage (S3): downloads the file to the work directory.
    """

    stage_name = "load_input"

    def __init__(self, storage: StorageClient) -> None:
        self._storage = storage

    async def run(self, context: PipelineContext) -> None:
        work_dir = os.path.join(WORK_DIR_BASE, context.job_id)
        os.makedirs(work_dir, exist_ok=True)
        context.work_dir = work_dir
        logger.info("[job:%s] work_dir=%s", context.job_id, work_dir)

        url = context.original_file_url

        try:
            # Fast path: local volume mount — just map URL to path
            local_path = self._storage.resolve_local_path(url)
            if not os.path.exists(local_path):
                raise FileNotFoundError(f"Local file not found at resolved path: {local_path}")
            context.local_video_path = local_path
            logger.info("[job:%s] video resolved locally: %s", context.job_id, local_path)

        except ValueError:
            # Not a local URL — download it
            ext = os.path.splitext(url.split("?")[0])[-1] or ".mp4"
            dest = os.path.join(work_dir, f"original{ext}")
            await self._storage.download(url, dest)
            context.local_video_path = dest
