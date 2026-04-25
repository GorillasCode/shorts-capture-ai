from __future__ import annotations

import logging
import uuid

from worker.models.segment import RawWhisperSegment, TranscriptSegment
from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage

logger = logging.getLogger(__name__)

# Low-confidence segments (likely noise or hallucination) are dropped.
# -1.5 is intentionally permissive — real-world content (gaming commentary,
# accented speech, background music) regularly scores below -1.0.
# The scoring engine's transcription_confidence signal will down-rank these
# clips naturally without hard-filtering them out entirely.
_MIN_AVG_LOGPROB = -1.5
_MAX_NO_SPEECH_PROB = 0.7

# Target duration for merged segments — keeps scoring windows meaningful
_TARGET_SEGMENT_SEC = 8.0
_MAX_SEGMENT_SEC = 15.0


class SegmenterStage(PipelineStage):
    """
    Converts raw whisper output into clean, scored-friendly transcript segments.

    Strategy:
    1. Filter out noise / low-confidence / non-speech segments
    2. Merge short adjacent segments into natural units (~TARGET_SEGMENT_SEC)
    3. Split on long silences to respect natural speech boundaries
    """

    stage_name = "segmentation"

    async def run(self, context: PipelineContext) -> None:
        filtered = self._filter(context.raw_whisper_segments)
        merged = self._merge(filtered)

        context.transcript_segments = [
            TranscriptSegment(
                segment_id=str(uuid.uuid4()),
                video_id=context.video_id,
                start_sec=seg.start,
                end_sec=seg.end,
                text=seg.text.strip(),
                word_count=len(seg.text.split()),
                avg_logprob=seg.avg_logprob,
            )
            for seg in merged
            if seg.text.strip()
        ]

        logger.info(
            "[job:%s] segmentation: %d raw → %d segments",
            context.job_id,
            len(context.raw_whisper_segments),
            len(context.transcript_segments),
        )

    def _filter(self, segments: list[RawWhisperSegment]) -> list[RawWhisperSegment]:
        kept = []
        dropped_logprob = []
        dropped_no_speech = []
        dropped_empty = 0

        for seg in segments:
            if not seg.text.strip():
                dropped_empty += 1
            elif seg.avg_logprob < _MIN_AVG_LOGPROB:
                dropped_logprob.append(seg.avg_logprob)
            elif seg.no_speech_prob > _MAX_NO_SPEECH_PROB:
                dropped_no_speech.append(seg.no_speech_prob)
            else:
                kept.append(seg)

        logger.info(
            "filter: %d/%d segments kept  |  dropped: %d low-logprob (threshold %.1f, worst %.3f),"
            " %d no-speech (threshold %.1f, worst %.3f), %d empty",
            len(kept),
            len(segments),
            len(dropped_logprob),
            _MIN_AVG_LOGPROB,
            min(dropped_logprob) if dropped_logprob else 0.0,
            len(dropped_no_speech),
            _MAX_NO_SPEECH_PROB,
            max(dropped_no_speech) if dropped_no_speech else 0.0,
            dropped_empty,
        )

        if kept:
            logprobs = [s.avg_logprob for s in kept]
            logger.debug(
                "filter: kept logprob range [%.3f, %.3f], avg %.3f",
                min(logprobs),
                max(logprobs),
                sum(logprobs) / len(logprobs),
            )

        return kept

    def _merge(self, segments: list[RawWhisperSegment]) -> list[RawWhisperSegment]:
        """
        Greedily merge adjacent segments until target duration is reached
        or a long silence (>1s gap) is detected.
        """
        if not segments:
            return []

        merged: list[RawWhisperSegment] = []
        current = segments[0]

        for nxt in segments[1:]:
            gap = nxt.start - current.end
            current_duration = current.end - current.start
            would_exceed_max = (current_duration + (nxt.end - nxt.start)) > _MAX_SEGMENT_SEC

            # Start a new segment on long silence or if we'd exceed max duration
            if gap > 1.5 or would_exceed_max:
                merged.append(current)
                current = nxt
            else:
                # Merge by extending end and concatenating text
                current = RawWhisperSegment(
                    start=current.start,
                    end=nxt.end,
                    text=current.text + " " + nxt.text,
                    avg_logprob=(current.avg_logprob + nxt.avg_logprob) / 2,
                    no_speech_prob=max(current.no_speech_prob, nxt.no_speech_prob),
                )

        merged.append(current)
        return merged
