from app.schemas.config import AgentConfigRequest

def validate_agent_config(config):
    AgentConfigRequest.model_validate(config)
    return True
