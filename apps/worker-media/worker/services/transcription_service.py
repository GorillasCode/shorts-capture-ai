from __future__ import annotations

import logging
from typing import Optional

from worker.models.segment import RawWhisperSegment

logger = logging.getLogger(__name__)


class TranscriptionService:
    """
    Wraps faster-whisper for audio transcription with word-level timestamps.

    The model is loaded lazily on first use — loading takes several seconds
    and should not block worker startup.
    """

    def __init__(self, model_size: str, device: str) -> None:
        self.model_size = model_size
        self.device = device
        self._model = None

    @property
    def model(self):
        if self._model is None:
            # Import here to avoid mandatory GPU deps at import time
            from faster_whisper import WhisperModel

            compute_type = "int8" if self.device == "cpu" else "float16"
            logger.info(
                "Loading Whisper model '%s' on %s (compute_type=%s)",
                self.model_size,
                self.device,
                compute_type,
            )
            self._model = WhisperModel(
                self.model_size,
                device=self.device,
                compute_type=compute_type,
            )
            logger.info("Whisper model loaded")
        return self._model

    def transcribe(
        self,
        audio_path: str,
        language: Optional[str] = None,
    ) -> tuple[list[RawWhisperSegment], str, float]:
        """
        Transcribe audio and return:
          - list of raw whisper segments
          - detected language code (e.g. "en")
          - audio duration in seconds

        The generator returned by faster-whisper is consumed immediately
        so the model can release its forward-pass state.
        """
        logger.info("Transcribing %s (language hint: %s)", audio_path, language or "auto")

        segments_gen, info = self.model.transcribe(
            audio_path,
            language=language,
            beam_size=5,
            word_timestamps=True,
            vad_filter=True,        # filter non-speech segments
            vad_parameters={"min_silence_duration_ms": 500},
        )

        # Consume the generator — this is where the model actually runs
        raw_segments: list[RawWhisperSegment] = []
        for seg in segments_gen:
            raw_segments.append(
                RawWhisperSegment(
                    start=seg.start,
                    end=seg.end,
                    text=seg.text,
                    avg_logprob=seg.avg_logprob,
                    no_speech_prob=seg.no_speech_prob,
                )
            )

        logger.info(
            "Transcription complete: %d segments, language=%s, duration=%.1fs",
            len(raw_segments),
            info.language,
            info.duration,
        )
        return raw_segments, info.language, info.duration
