"""Compatibility import. Lifecycle belongs to AgentRuntime, not Pipeline."""
from pipecat.pipeline.pipeline import Pipeline

__all__ = ["Pipeline"]
