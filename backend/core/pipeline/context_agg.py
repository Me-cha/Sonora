"""Each conversation owns its own prompt and context."""
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import LLMContextAggregatorPair

def create_context():
    return LLMContext()

def create_aggregators(context):
    return LLMContextAggregatorPair(context)
