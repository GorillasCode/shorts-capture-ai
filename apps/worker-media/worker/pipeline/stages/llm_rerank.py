from __future__ import annotations

import json
import logging
from typing import Any, Optional

from worker.pipeline.context import PipelineContext
from worker.pipeline.stages.base import PipelineStage

logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = (
    "You are a video clip relevance evaluator. "
    "Given a user's intent and a list of transcript excerpts, "
    "rate how relevant each clip is to the user's intent. "
    "Respond ONLY with a valid JSON array — no markdown, no explanation."
)

_USER_TEMPLATE = """\
User intent: {intent}

Candidates:
{candidates_block}

Return a JSON array where each element has:
  - "candidateId": string (the id field from above)
  - "relevanceScore": float between 0.0 and 1.0
  - "reason": one short sentence

Example format:
[
  {{"candidateId": "abc", "relevanceScore": 0.9, "reason": "Directly discusses the topic."}}
]
"""


class LlmRerankStage(PipelineStage):
    """
    Re-ranks clip candidates using the Anthropic API based on a user-provided
    scoring prompt. Blends the LLM relevance score with the rule-based score.

    On any error (API failure, parse error, missing fields) the stage logs a
    warning and leaves all candidate scores unchanged — never fails the job.
    """

    stage_name = "llm_rerank"

    def __init__(
        self,
        api_key: str,
        model: str,
        top_k: int,
        alpha: float,
        _client: Any = None,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._top_k = top_k
        self._alpha = alpha
        self._client = _client  # injected in tests; built lazily in production

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        import anthropic  # lazy import — not available during type-checking
        self._client = anthropic.AsyncAnthropic(api_key=self._api_key)
        return self._client

    async def run(self, context: PipelineContext) -> None:
        if not context.scoring_prompt:
            logger.debug("[job:%s] llm_rerank: no scoring prompt — skipping", context.job_id)
            return

        if not context.clip_candidates:
            logger.debug("[job:%s] llm_rerank: no candidates — skipping", context.job_id)
            return

        try:
            await self._rerank(context)
        except Exception as exc:
            logger.warning(
                "[job:%s] llm_rerank: failed (%s: %s) — keeping rule-based scores",
                context.job_id,
                type(exc).__name__,
                exc,
            )

    async def _rerank(self, context: PipelineContext) -> None:
        seg_text: dict[str, str] = {
            seg.segment_id: seg.text for seg in context.transcript_segments
        }

        # Select top-K candidates by rule score for the LLM prompt
        sorted_candidates = sorted(
            context.clip_candidates, key=lambda c: c.score, reverse=True
        )
        top_k = sorted_candidates[: self._top_k]

        candidates_block = "\n\n".join(
            _format_candidate(c, seg_text) for c in top_k
        )

        user_message = _USER_TEMPLATE.format(
            intent=context.scoring_prompt,
            candidates_block=candidates_block,
        )

        client = self._get_client()
        response = await client.messages.create(
            model=self._model,
            max_tokens=1024,
            system=_SYSTEM_PROMPT,
            messages=[{"role": "user", "content": user_message}],
        )

        raw_text = response.content[0].text
        rankings: list[dict] = json.loads(raw_text)

        # Build lookup: candidateId → relevanceScore
        score_map: dict[str, float] = {}
        for item in rankings:
            candidate_id = item["candidateId"]
            relevance = float(item["relevanceScore"])
            score_map[candidate_id] = max(0.0, min(1.0, relevance))

        # Blend scores for top-K candidates
        alpha = self._alpha
        blended_count = 0
        for candidate in top_k:
            if candidate.candidate_id not in score_map:
                continue
            llm_relevance = score_map[candidate.candidate_id]
            original_score = candidate.score
            candidate.score = (1 - alpha) * original_score + alpha * llm_relevance
            candidate.score_breakdown["llm_relevance"] = llm_relevance
            blended_count += 1

        logger.info(
            "[job:%s] llm_rerank: blended scores for %d/%d top-K candidates",
            context.job_id,
            blended_count,
            len(top_k),
        )


def _format_candidate(candidate: Any, seg_text: dict[str, str]) -> str:
    texts = [seg_text.get(sid, "") for sid in candidate.segment_ids if sid in seg_text]
    transcript_excerpt = " ".join(texts).strip()
    return (
        f"id: {candidate.candidate_id}\n"
        f"time: {candidate.start_sec:.1f}s – {candidate.end_sec:.1f}s\n"
        f"transcript: {transcript_excerpt}"
    )
