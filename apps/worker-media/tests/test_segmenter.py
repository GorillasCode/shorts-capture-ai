"""
Unit tests for SegmenterStage.

Tests _filter() and _merge() as pure functions — no async, no IO, no DB.
All inputs are constructed in-memory from RawWhisperSegment dataclasses.
"""
from __future__ import annotations

import pytest

from worker.models.segment import RawWhisperSegment
from worker.pipeline.stages.segmenter import SegmenterStage

# ── Helpers ────────────────────────────────────────────────────────────────────

def seg(
    start: float,
    end: float,
    text: str = "hello world",
    avg_logprob: float = -0.5,
    no_speech_prob: float = 0.1,
) -> RawWhisperSegment:
    return RawWhisperSegment(
        start=start,
        end=end,
        text=text,
        avg_logprob=avg_logprob,
        no_speech_prob=no_speech_prob,
    )


STAGE = SegmenterStage()

# ── _filter ────────────────────────────────────────────────────────────────────


class TestFilter:
    def test_passes_high_confidence_segment(self):
        segs = [seg(0, 5, avg_logprob=-0.3, no_speech_prob=0.05)]
        result = STAGE._filter(segs)
        assert len(result) == 1

    def test_drops_segment_below_logprob_threshold(self):
        # avg_logprob must be >= -1.0
        segs = [seg(0, 5, avg_logprob=-1.1)]
        result = STAGE._filter(segs)
        assert result == []

    def test_drops_segment_at_exact_logprob_boundary(self):
        # -1.0 is the minimum allowed value (strictly >=)
        at_boundary = [seg(0, 5, avg_logprob=-1.0)]
        below_boundary = [seg(0, 5, avg_logprob=-1.001)]
        assert len(STAGE._filter(at_boundary)) == 1
        assert len(STAGE._filter(below_boundary)) == 0

    def test_drops_segment_with_high_no_speech_prob(self):
        # no_speech_prob must be <= 0.6
        segs = [seg(0, 5, no_speech_prob=0.7)]
        result = STAGE._filter(segs)
        assert result == []

    def test_drops_segment_at_exact_no_speech_boundary(self):
        at_boundary = [seg(0, 5, no_speech_prob=0.6)]
        above_boundary = [seg(0, 5, no_speech_prob=0.601)]
        assert len(STAGE._filter(at_boundary)) == 1
        assert len(STAGE._filter(above_boundary)) == 0

    def test_drops_whitespace_only_text(self):
        segs = [seg(0, 5, text="   \t\n")]
        result = STAGE._filter(segs)
        assert result == []

    def test_drops_empty_text(self):
        segs = [seg(0, 5, text="")]
        result = STAGE._filter(segs)
        assert result == []

    def test_passes_multiple_good_segments(self):
        segs = [
            seg(0, 4, avg_logprob=-0.2, no_speech_prob=0.05),
            seg(4, 8, avg_logprob=-0.8, no_speech_prob=0.3),
            seg(8, 12, avg_logprob=-0.9, no_speech_prob=0.5),
        ]
        result = STAGE._filter(segs)
        assert len(result) == 3

    def test_filters_mixed_good_and_bad(self):
        segs = [
            seg(0, 4, avg_logprob=-0.3, no_speech_prob=0.1),   # pass
            seg(4, 8, avg_logprob=-2.0, no_speech_prob=0.1),   # fail: logprob
            seg(8, 12, avg_logprob=-0.3, no_speech_prob=0.9),  # fail: no_speech
            seg(12, 16, avg_logprob=-0.5, no_speech_prob=0.2), # pass
        ]
        result = STAGE._filter(segs)
        assert len(result) == 2
        assert result[0].start == 0.0
        assert result[1].start == 12.0

    def test_empty_input_returns_empty(self):
        assert STAGE._filter([]) == []


# ── _merge ─────────────────────────────────────────────────────────────────────


class TestMerge:
    def test_single_segment_returned_unchanged(self):
        segs = [seg(0, 5)]
        result = STAGE._merge(segs)
        assert len(result) == 1
        assert result[0].start == 0.0
        assert result[0].end == 5.0

    def test_adjacent_short_segments_merged(self):
        segs = [
            seg(0, 4, text="hello"),
            seg(4, 7, text="world"),  # gap = 0s, will be merged
        ]
        result = STAGE._merge(segs)
        assert len(result) == 1
        assert result[0].start == 0.0
        assert result[0].end == 7.0
        assert "hello" in result[0].text
        assert "world" in result[0].text

    def test_large_silence_gap_splits_segments(self):
        # gap > 1.5s triggers a new segment
        segs = [
            seg(0, 5, text="first"),
            seg(7, 12, text="second"),  # gap = 2.0s → split
        ]
        result = STAGE._merge(segs)
        assert len(result) == 2
        assert result[0].text.strip() == "first"
        assert result[1].text.strip() == "second"

    def test_exact_gap_threshold_splits(self):
        # Gap of 1.5s exactly triggers a split (> not >=, so 1.5 does split)
        segs = [
            seg(0, 5, text="a"),
            seg(6.5, 10, text="b"),  # gap = 1.5 → exactly at threshold → split
        ]
        result = STAGE._merge(segs)
        assert len(result) == 2

    def test_gap_just_under_threshold_merges(self):
        segs = [
            seg(0, 5, text="a"),
            seg(6.4, 10, text="b"),  # gap = 1.4 → under threshold → merge
        ]
        result = STAGE._merge(segs)
        assert len(result) == 1

    def test_merge_stops_when_max_duration_exceeded(self):
        # _MAX_SEGMENT_SEC = 15.0
        # Three 6-second segments: first two merge (12s), third would exceed 15s limit
        segs = [
            seg(0, 6, text="a"),
            seg(6, 12, text="b"),   # merge with prev → 12s total
            seg(12, 18, text="c"),  # adding 6s → 18s > 15s → new segment
        ]
        result = STAGE._merge(segs)
        assert len(result) == 2
        assert result[0].start == 0.0
        assert result[0].end == 12.0
        assert result[1].start == 12.0
        assert result[1].end == 18.0

    def test_avg_logprob_averaged_on_merge(self):
        segs = [
            seg(0, 4, avg_logprob=-0.4),
            seg(4, 8, avg_logprob=-0.8),
        ]
        result = STAGE._merge(segs)
        assert len(result) == 1
        assert result[0].avg_logprob == pytest.approx(-0.6)

    def test_no_speech_prob_takes_max_on_merge(self):
        segs = [
            seg(0, 4, no_speech_prob=0.1),
            seg(4, 8, no_speech_prob=0.4),
        ]
        result = STAGE._merge(segs)
        assert len(result) == 1
        assert result[0].no_speech_prob == pytest.approx(0.4)

    def test_empty_input_returns_empty(self):
        assert STAGE._merge([]) == []

    def test_text_concatenated_with_space(self):
        segs = [
            seg(0, 3, text="hello"),
            seg(3, 6, text="world"),
        ]
        result = STAGE._merge(segs)
        assert result[0].text == "hello world"

    def test_many_segments_only_split_on_silence_or_max_duration(self):
        # 10 segments × 1s each with no gap → should merge into one (10s < 15s max)
        segs = [seg(float(i), float(i + 1), text=f"w{i}") for i in range(10)]
        result = STAGE._merge(segs)
        assert len(result) == 1
        assert result[0].start == 0.0
        assert result[0].end == 10.0
