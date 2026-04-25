"""Unit tests for LlmRerankStage."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Optional
from unittest.mock import AsyncMock, MagicMock

import pytest

from worker.models.clip_candidate import ClipCandidate
from worker.models.segment import TranscriptSegment
from worker.pipeline.stages.llm_rerank import LlmRerankStage


# ── Helpers ───────────────────────────────────────────────────────────────────

def make_context(scoring_prompt: Optional[str] = "funny moments", candidates=None, segments=None):
    ctx = MagicMock()
    ctx.job_id = "job-test-001"
    ctx.scoring_prompt = scoring_prompt
    ctx.clip_candidates = candidates if candidates is not None else []
    ctx.transcript_segments = segments if segments is not None else []
    return ctx


def make_candidate(candidate_id: str, score: float, segment_ids: list[str] = None) -> ClipCandidate:
    return ClipCandidate(
        candidate_id=candidate_id,
        video_id="video-001",
        start_sec=0.0,
        end_sec=30.0,
        score=score,
        segment_ids=segment_ids or [],
        score_breakdown={},
    )


def make_segment(segment_id: str, text: str) -> TranscriptSegment:
    return TranscriptSegment(
        segment_id=segment_id,
        video_id="video-001",
        start_sec=0.0,
        end_sec=10.0,
        text=text,
        word_count=len(text.split()),
    )


def make_mock_client(response_json: list[dict]) -> MagicMock:
    mock_message = MagicMock()
    mock_message.content = [MagicMock(text=json.dumps(response_json))]

    mock_client = MagicMock()
    mock_client.messages = MagicMock()
    mock_client.messages.create = AsyncMock(return_value=mock_message)
    return mock_client


def make_stage(client=None, top_k=10, alpha=0.4) -> LlmRerankStage:
    return LlmRerankStage(
        api_key="test-key",
        model="claude-haiku-4-5-20251001",
        top_k=top_k,
        alpha=alpha,
        _client=client,
    )


# ── Tests ─────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_skip_when_no_prompt():
    """Stage exits early when scoring_prompt is None or empty."""
    mock_client = make_mock_client([])
    stage = make_stage(client=mock_client)

    ctx = make_context(scoring_prompt=None, candidates=[make_candidate("c1", 0.7)])
    await stage.run(ctx)

    mock_client.messages.create.assert_not_called()
    assert ctx.clip_candidates[0].score == 0.7  # unchanged


@pytest.mark.asyncio
async def test_skip_when_empty_prompt():
    mock_client = make_mock_client([])
    stage = make_stage(client=mock_client)

    ctx = make_context(scoring_prompt="", candidates=[make_candidate("c1", 0.7)])
    await stage.run(ctx)

    mock_client.messages.create.assert_not_called()


@pytest.mark.asyncio
async def test_skip_when_no_candidates():
    """Stage exits early when there are no clip candidates."""
    mock_client = make_mock_client([])
    stage = make_stage(client=mock_client)

    ctx = make_context(candidates=[])
    await stage.run(ctx)

    mock_client.messages.create.assert_not_called()


@pytest.mark.asyncio
async def test_score_blend_correctness():
    """Final score = (1 - alpha) * rule_score + alpha * llm_relevance."""
    alpha = 0.4
    rule_score = 0.5
    llm_relevance = 1.0
    expected = (1 - alpha) * rule_score + alpha * llm_relevance  # 0.7

    candidates = [make_candidate("c1", rule_score, segment_ids=["s1"])]
    segments = [make_segment("s1", "This is hilarious")]

    mock_client = make_mock_client([{"candidateId": "c1", "relevanceScore": llm_relevance, "reason": "Funny"}])
    stage = make_stage(client=mock_client, alpha=alpha)
    ctx = make_context(candidates=candidates, segments=segments)

    await stage.run(ctx)

    assert abs(candidates[0].score - expected) < 1e-9
    assert candidates[0].score_breakdown["llm_relevance"] == llm_relevance


@pytest.mark.asyncio
async def test_fallback_on_api_error():
    """Scores remain unchanged when Anthropic API raises an exception."""
    mock_client = MagicMock()
    mock_client.messages = MagicMock()
    mock_client.messages.create = AsyncMock(side_effect=RuntimeError("API down"))

    candidates = [make_candidate("c1", 0.8)]
    stage = make_stage(client=mock_client)
    ctx = make_context(candidates=candidates)

    await stage.run(ctx)  # must not raise

    assert candidates[0].score == 0.8  # unchanged


@pytest.mark.asyncio
async def test_fallback_on_invalid_json():
    """Scores remain unchanged when the LLM returns non-JSON output."""
    mock_message = MagicMock()
    mock_message.content = [MagicMock(text="Sorry, I cannot help with that.")]

    mock_client = MagicMock()
    mock_client.messages = MagicMock()
    mock_client.messages.create = AsyncMock(return_value=mock_message)

    candidates = [make_candidate("c1", 0.6)]
    stage = make_stage(client=mock_client)
    ctx = make_context(candidates=candidates)

    await stage.run(ctx)  # must not raise

    assert candidates[0].score == 0.6  # unchanged


@pytest.mark.asyncio
async def test_fallback_on_missing_candidate_id():
    """Candidates not in the LLM response are left with their original score."""
    candidates = [
        make_candidate("c1", 0.7),
        make_candidate("c2", 0.5),
    ]
    # LLM only returns a result for c1
    mock_client = make_mock_client([{"candidateId": "c1", "relevanceScore": 0.9, "reason": "Good"}])
    stage = make_stage(client=mock_client, alpha=0.4)
    ctx = make_context(candidates=candidates)

    await stage.run(ctx)

    # c1 blended
    assert candidates[0].score != 0.7
    # c2 unchanged
    assert candidates[1].score == 0.5


@pytest.mark.asyncio
async def test_only_top_k_modified():
    """Candidates ranked outside top-K by rule score are not blended."""
    top_k = 2
    # 3 candidates; c3 has lowest rule score — should NOT be blended
    candidates = [
        make_candidate("c1", 0.9),
        make_candidate("c2", 0.7),
        make_candidate("c3", 0.1),  # outside top-2
    ]
    mock_client = make_mock_client([
        {"candidateId": "c1", "relevanceScore": 0.8, "reason": "Great"},
        {"candidateId": "c2", "relevanceScore": 0.6, "reason": "OK"},
        {"candidateId": "c3", "relevanceScore": 0.5, "reason": "Meh"},
    ])
    stage = make_stage(client=mock_client, top_k=top_k, alpha=0.4)
    ctx = make_context(candidates=candidates)

    await stage.run(ctx)

    # c3 must NOT be modified — it was outside the top-K window
    assert candidates[2].score == 0.1


@pytest.mark.asyncio
async def test_stage_name_matches_enum():
    """stage_name must align with JobStage.LlmRerank."""
    from worker.pipeline.stages.llm_rerank import LlmRerankStage
    # Import shared enum — works because the shared package is on sys.path in tests
    try:
        import sys
        import os
        # Make sure shared package is importable
        shared_path = os.path.join(
            os.path.dirname(__file__), "..", "..", "..", "packages", "shared", "src"
        )
        # We just verify the string value since importing TS enums isn't possible
        assert LlmRerankStage.stage_name == "llm_rerank"
    except Exception:
        assert LlmRerankStage.stage_name == "llm_rerank"
