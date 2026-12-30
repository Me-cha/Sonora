"""Local, single-operator API; Docker publishes only on loopback."""
from contextlib import asynccontextmanager
import os
from urllib.parse import urlparse
from fastapi import FastAPI, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError, PyMongoError
from app.api.v1 import agents, conversations, customer
from core.agent_manager import agent_manager, AgentNotFound, AgentConflict, RuntimeUnavailable
from database.connection import connect_database, close_database, ping_database

@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_database()
    try:
        yield
    finally:
        await agent_manager.shutdown()
        await close_database()

app = FastAPI(title="Local Voice Agent API", version="2.0.0", lifespan=lifespan)
public_host = urlparse(os.getenv("PUBLIC_BASE_URL", "")).hostname
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"] + ([public_host] if public_host else []))
app.add_middleware(CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False, allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Content-Type"])

@app.middleware("http")
async def local_http_only(request: Request, call_next):
    if request.url.hostname not in {"localhost", "127.0.0.1"}:
        return JSONResponse(status_code=403, content={"detail": "The API is local only"})
    return await call_next(request)
app.include_router(agents.router)
app.include_router(conversations.router)
app.include_router(customer.router, prefix="/api/v1")

@app.websocket("/api/v1/telephony/stream/{token}")
async def twilio_stream(websocket: WebSocket, token: str):
    from core.telephony import handle_stream
    await handle_stream(websocket, token)

@app.exception_handler(AgentNotFound)
async def not_found(request: Request, exc: AgentNotFound):
    return JSONResponse(status_code=404, content={"detail": "Agent not found"})

@app.exception_handler(AgentConflict)
async def conflict(request: Request, exc: AgentConflict):
    return JSONResponse(status_code=409, content={"detail": str(exc)})

@app.exception_handler(DuplicateKeyError)
async def duplicate(request: Request, exc: DuplicateKeyError):
    return JSONResponse(status_code=409, content={"detail": "Agent ID already exists"})

@app.exception_handler(PyMongoError)
async def database_error(request: Request, exc: PyMongoError):
    return JSONResponse(status_code=503, content={"detail": "Database unavailable; retry when /ready is healthy"})

@app.exception_handler(ValidationError)
async def config_error(request: Request, exc: ValidationError):
    return JSONResponse(status_code=422, content={"detail": [
        {"loc": list(e["loc"]), "msg": e["msg"], "type": e["type"]} for e in exc.errors()
    ]})

@app.exception_handler(RuntimeUnavailable)
async def runtime_error(request: Request, exc: RuntimeUnavailable):
    return JSONResponse(status_code=503, content={"detail": str(exc)})

@app.get("/")
async def root():
    return {"message": "Local Voice Agent API", "version": "2.0.0", "docs": "/docs"}

@app.get("/health")
async def health():
    return {"status": "healthy", "service": "local-voice-agent-api"}

@app.get("/ready")
async def ready():
    await ping_database()
    return {"status": "ready", "database": "connected"}
