from __future__ import annotations

import logging
import os
import shutil

import httpx

from worker.config import WorkerConfig

logger = logging.getLogger(__name__)


class StorageClient:
    """
    Handles file access for both local (mounted volume) and S3 storage.

    Local storage strategy:
      - The storage volume is mounted at the same path in both the API and
        worker containers. URLs of the form {API_PUBLIC_URL}/storage/{key}
        map directly to {local_base_path}/{key}.
      - This avoids copying multi-GB files across the network.

    S3 storage strategy (future):
      - Download original via presigned URL or boto3 GetObject.
      - Upload clips via boto3 PutObject.
    """

    def __init__(self, config: WorkerConfig) -> None:
        self._driver = config.storage_driver
        self._local_base = config.storage_local_base_path
        self._api_public_url = config.api_public_url.rstrip("/")

    # ── Read ──────────────────────────────────────────────────────────────────

    def resolve_local_path(self, url: str) -> str:
        """
        Convert a storage URL to an absolute local filesystem path.
        Only valid when STORAGE_DRIVER=local.
        """
        prefix = f"{self._api_public_url}/storage/"
        if not url.startswith(prefix):
            raise ValueError(
                f"URL '{url}' is not a local storage URL "
                f"(expected prefix: {prefix!r})"
            )
        key = url[len(prefix):]
        return os.path.join(self._local_base, key)

    async def download(self, url: str, dest_path: str) -> None:
        """
        Download a file from any HTTP URL to a local path.
        Used for remote (S3) originals or when the local volume isn't mounted.
        """
        logger.info("Downloading %s → %s", url, dest_path)
        os.makedirs(os.path.dirname(dest_path), exist_ok=True)

        async with httpx.AsyncClient(timeout=600) as client:
            async with client.stream("GET", url) as response:
                response.raise_for_status()
                with open(dest_path, "wb") as f:
                    async for chunk in response.aiter_bytes(chunk_size=65536):
                        f.write(chunk)

        logger.info("Download complete: %s", dest_path)

    # ── Write ─────────────────────────────────────────────────────────────────

    def upload_file(self, local_path: str, storage_key: str) -> str:
        """
        Upload a local file to storage and return its public URL.
        """
        if self._driver == "local":
            return self._upload_local(local_path, storage_key)

        raise NotImplementedError(
            "S3 upload not yet implemented. "
            "Install boto3 and implement S3StorageClient."
        )

    def get_url(self, storage_key: str) -> str:
        if self._driver == "local":
            return f"{self._api_public_url}/storage/{storage_key}"
        raise NotImplementedError("S3 URL generation not yet implemented")

    # ── Internal ──────────────────────────────────────────────────────────────

    def _upload_local(self, local_path: str, storage_key: str) -> str:
        dest = os.path.join(self._local_base, storage_key)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copy2(local_path, dest)
        url = f"{self._api_public_url}/storage/{storage_key}"
        logger.debug("Stored locally: %s → %s", local_path, url)
        return url
