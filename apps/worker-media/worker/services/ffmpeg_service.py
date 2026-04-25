from __future__ import annotations

import logging
import subprocess
from typing import Sequence

logger = logging.getLogger(__name__)


class FFmpegError(RuntimeError):
    pass


class FFmpegService:
    """
    Thin, explicit wrapper around FFmpeg and FFprobe CLI tools.
    Never uses shell=True — all arguments are passed as a list.
    """

    def extract_audio(self, video_path: str, output_path: str) -> None:
        """
        Extract audio as 16kHz mono WAV — the format expected by faster-whisper.
        """
        logger.info("Extracting audio: %s → %s", video_path, output_path)
        self._run([
            "-i", video_path,
            "-vn",
            "-acodec", "pcm_s16le",
            "-ar", "16000",
            "-ac", "1",
            "-y",
            output_path,
        ])

    def cut_clip(
        self,
        video_path: str,
        start_sec: float,
        end_sec: float,
        output_path: str,
    ) -> None:
        """
        Cut a clip from start_sec to end_sec using fast libx264 encoding.
        Uses input seeking (-ss before -i) for speed, then trims with -to.
        """
        logger.info("Cutting clip %.1fs–%.1fs → %s", start_sec, end_sec, output_path)
        self._run([
            "-ss", str(start_sec),
            "-i", video_path,
            "-to", str(end_sec - start_sec),   # duration relative to seek point
            "-c:v", "libx264",
            "-c:a", "aac",
            "-preset", "fast",
            "-avoid_negative_ts", "1",
            "-movflags", "+faststart",           # enables progressive streaming
            "-y",
            output_path,
        ])

    def get_duration(self, video_path: str) -> float:
        """Return video duration in seconds using ffprobe."""
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                video_path,
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode != 0:
            raise FFmpegError(f"ffprobe failed: {result.stderr.strip()}")
        return float(result.stdout.strip())

    def _run(self, args: Sequence[str]) -> None:
        result = subprocess.run(
            ["ffmpeg", *args],
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode != 0:
            # Log the full stderr so devs can diagnose encoding issues
            logger.error("FFmpeg stderr:\n%s", result.stderr)
            raise FFmpegError(f"FFmpeg exited with code {result.returncode}")
