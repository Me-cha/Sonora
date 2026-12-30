"""Application-scoped async MongoDB client, created on the serving event loop."""
import os
from pymongo import AsyncMongoClient

_client: AsyncMongoClient | None = None

async def connect_database():
    global _client
    _client = AsyncMongoClient(
        os.getenv("MONGO_URL", "mongodb://localhost:27017"),
        serverSelectionTimeoutMS=2500, connectTimeoutMS=2500,
        socketTimeoutMS=5000, tz_aware=True,
    )
    try:
        await _client.admin.command("ping")
        await get_database().conversations.create_index([("started_at", -1), ("_id", -1)])
        index_cursor = await get_database().agents.list_indexes()
        indexes = await index_cursor.to_list()
        if any(index["name"] == "agent_id_1" for index in indexes):
            await get_database().agents.drop_index("agent_id_1")
    except Exception:
        await close_database()
        raise

def get_database():
    if _client is None:
        raise RuntimeError("Database has not been initialized")
    return _client[os.getenv("MONGO_DB", "telephony_dashboard")]

async def ping_database():
    await get_database().command("ping")

async def close_database():
    global _client
    if _client is not None:
        await _client.close()
        _client = None

def get_agent_collection():
    return get_database().agents
