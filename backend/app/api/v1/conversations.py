"""Read-only local history of completed voice sessions."""
import re
from typing import Literal

from bson import ObjectId
from fastapi import APIRouter, HTTPException, Query

from database.connection import get_database

router = APIRouter(prefix="/api/v1/conversations", tags=["analytics"])

SORT_FIELDS = {
    "newest": [("started_at", -1), ("_id", -1)],
    "oldest": [("started_at", 1), ("_id", 1)],
    "agent_asc": [("agent_name", 1), ("started_at", -1), ("_id", -1)],
    "agent_desc": [("agent_name", -1), ("started_at", -1), ("_id", -1)],
}


def public_record(doc):
    return {"id": str(doc.pop("_id")), **doc}


@router.get("")
async def list_conversations(
    agent_id: str | None = None,
    search: str = Query("", max_length=150),
    sort: Literal["newest", "oldest", "agent_asc", "agent_desc"] = "newest",
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    filters = {"agent_id": agent_id} if agent_id else {}
    if search := search.strip():
        match = {"$regex": re.escape(search), "$options": "i"}
        filters["$or"] = [
            {field: match}
            for field in ("agent_name", "agent_id", "channel", "status", "transcript.text")
        ]
    collection = get_database().conversations
    cursor = collection.find(filters, {
        "transcript": 0, "config": 0, "effective_services": 0, "metrics": 0, "response_times_ms": 0, "first_text_times_ms": 0, "first_answer_token_times_ms": 0,
    }).sort(SORT_FIELDS[sort]).skip(offset).limit(limit + 1)
    if sort.startswith("agent_"):
        cursor = cursor.collation({"locale": "en", "strength": 2})
    rows = await cursor.to_list()
    return {"items": [public_record(row) for row in rows[:limit]], "has_more": len(rows) > limit}


@router.get("/agents")
async def list_conversation_agents():
    cursor = await get_database().conversations.aggregate([
        {"$sort": {"started_at": -1, "_id": -1}},
        {"$group": {"_id": "$agent_id", "name": {"$first": "$agent_name"}}},
        {"$project": {"_id": 0, "id": "$_id", "name": 1}},
    ])
    return {"items": await cursor.to_list()}


@router.get("/{session_id}")
async def get_conversation(session_id: str):
    if not ObjectId.is_valid(session_id):
        raise HTTPException(404, "Conversation not found")
    doc = await get_database().conversations.find_one({"_id": ObjectId(session_id)})
    if doc is None:
        raise HTTPException(404, "Conversation not found")
    return public_record(doc)
