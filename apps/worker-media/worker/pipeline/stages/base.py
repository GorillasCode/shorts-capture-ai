from __future__ import annotations

from abc import ABC, abstractmethod

from worker.pipeline.context import PipelineContext


class PipelineStage(ABC):
    """
    Base class for all pipeline stages.

    Each stage has a unique name (used for job status updates)
    and a run() method that mutates the shared PipelineContext.
    """

    @property
    @abstractmethod
    def stage_name(self) -> str:
        """Must match a JobStage enum value from packages/shared."""
        ...

    @abstractmethod
    async def run(self, context: PipelineContext) -> None:
        """Execute this stage, reading from and writing to context."""
        ...
