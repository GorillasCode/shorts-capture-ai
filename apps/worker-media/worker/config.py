from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class WorkerConfig:
    mongo_uri: str
    redis_host: str
    redis_port: int

    storage_driver: str           # "local" | "s3"
    storage_local_base_path: str  # Absolute path to the mounted storage volume
    api_public_url: str           # Used to construct public URLs for local storage

    whisper_model: str            # "tiny" | "base" | "small" | "medium" | "large"
    whisper_device: str           # "cpu" | "cuda"

    max_clips_per_video: int
    min_clip_duration_sec: float
    max_clip_duration_sec: float

    anthropic_api_key: str
    anthropic_model: str
    llm_rerank_top_k: int
    llm_rerank_alpha: float


def get_config() -> WorkerConfig:
    """
    Read and validate configuration from environment variables.
    Raises KeyError immediately if a required variable is missing.
    """
    return WorkerConfig(
        mongo_uri=os.environ["MONGO_URI"],
        redis_host=os.environ.get("REDIS_HOST", "localhost"),
        redis_port=int(os.environ.get("REDIS_PORT", "6379")),

        storage_driver=os.environ.get("STORAGE_DRIVER", "local"),
        storage_local_base_path=os.path.abspath(
            os.environ.get("STORAGE_LOCAL_BASE_PATH", "./storage")
        ),
        api_public_url=os.environ.get("API_PUBLIC_URL", "http://localhost:3001"),

        whisper_model=os.environ.get("WHISPER_MODEL", "base"),
        whisper_device=os.environ.get("WHISPER_DEVICE", "cpu"),

        max_clips_per_video=int(os.environ.get("WORKER_MAX_CLIPS_PER_VIDEO", "5")),
        min_clip_duration_sec=float(os.environ.get("WORKER_MIN_CLIP_DURATION_SEC", "20")),
        max_clip_duration_sec=float(os.environ.get("WORKER_MAX_CLIP_DURATION_SEC", "90")),

        anthropic_api_key=os.environ["ANTHROPIC_API_KEY"],
        anthropic_model=os.environ.get("ANTHROPIC_MODEL", "claude-haiku-4-5-20251001"),
        llm_rerank_top_k=int(os.environ.get("LLM_RERANK_TOP_K", "10")),
        llm_rerank_alpha=float(os.environ.get("LLM_RERANK_ALPHA", "0.4")),
    )
