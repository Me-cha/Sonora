from pydantic import BaseModel, Field

class CustomerModel(BaseModel):
    id: str | None = Field(default=None, alias="_id")
    name: str
    phone: str
    email: str | None = None
    assigned_agent_id: str | None = None
    status: str = "active"
    notes: str | None = None
