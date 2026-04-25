"""
Media worker entry point.

Starts a BullMQ worker that consumes jobs from the 'media-processing' queue
and runs the full pipeline for each job.
"""
from __future__ import annotations

import asyncio
import logging
import os
import signal
from typing import Any

from dotenv import load_dotenv

# Load .env before importing config (supports local dev without Docker)
load_dotenv()

from worker.config import get_config
from worker.pipeline.orchestrator import PipelineOrchestrator

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

QUEUE_NAME = "media-processing"


async def main() -> None:
    config = get_config()
    logger.info(
        "Worker starting (model=%s, device=%s, max_clips=%d)",
        config.whisper_model,
        config.whisper_device,
        config.max_clips_per_video,
    )

    orchestrator = PipelineOrchestrator(config)

    async def process_job(job: Any, token: str) -> dict:
        """BullMQ job processor — called once per dequeued job."""
        logger.info("Dequeued job: id=%s", job.id)
        await orchestrator.run(job.data)
        return {"status": "completed"}

    # Import here so the package is optional at module level
    from bullmq import Worker as BullMQWorker

    worker = BullMQWorker(
        QUEUE_NAME,
        process_job,
        {
            "connection": {
                "host": config.redis_host,
                "port": config.redis_port,
            }
        },
    )

    logger.info("Worker listening on queue '%s' (redis=%s:%d)", QUEUE_NAME, config.redis_host, config.redis_port)

    # Keep alive until SIGTERM/SIGINT
    stop_event = asyncio.Event()

    def _handle_signal(sig: int) -> None:
        logger.info("Received signal %s — shutting down", signal.Signals(sig).name)
        stop_event.set()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, _handle_signal, sig)

    await stop_event.wait()

    logger.info("Closing worker...")
    await worker.close()
    logger.info("Worker stopped")


if __name__ == "__main__":
    asyncio.run(main())
