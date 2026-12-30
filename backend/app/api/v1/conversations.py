"""Read-only local history of completed voice sessions."""
import re
from datetime import datetime, timedelta, timezone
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
    return {
        "items": [public_record(row) for row in rows[:limit]],
        "has_more": len(rows) > limit,
        "total": await collection.count_documents(filters),
    }


@router.get("/agents")
async def list_conversation_agents():
    cursor = await get_database().conversations.aggregate([
        {"$sort": {"started_at": -1, "_id": -1}},
        {"$group": {"_id": "$agent_id", "name": {"$first": "$agent_name"}}},
        {"$project": {"_id": 0, "id": "$_id", "name": 1}},
    ])
    return {"items": await cursor.to_list()}


def window_start(days: int):
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return today - timedelta(days=days - 1)


def average(total, count):
    return round(total / count) if count else None


@router.get("/overview")
async def conversation_overview(days: int = Query(7, ge=1, le=30)):
    start = window_start(days)
    cursor = await get_database().conversations.aggregate([
        {"$match": {"started_at": {"$gte": start, "$lt": start + timedelta(days=days)}}},
        {"$project": {
            "response": {"$ifNull": ["$response_times_ms", []]},
            "first_token": {"$ifNull": ["$first_answer_token_times_ms", []]},
        }},
        {"$group": {
            "_id": None,
            "sessions": {"$sum": 1},
            "response_total": {"$sum": {"$sum": "$response"}},
            "response_count": {"$sum": {"$size": "$response"}},
            "token_total": {"$sum": {"$sum": "$first_token"}},
            "token_count": {"$sum": {"$size": "$first_token"}},
        }},
    ])
    rows = await cursor.to_list()
    stats = rows[0] if rows else {}
    response_count = stats.get("response_count", 0)
    token_count = stats.get("token_count", 0)
    return {
        "sessions": stats.get("sessions", 0),
        "avg_response_ms": average(stats.get("response_total", 0), response_count),
        "response_samples": response_count,
        "avg_first_answer_token_ms": average(stats.get("token_total", 0), token_count),
        "first_answer_token_samples": token_count,
    }


@router.get("/activity")
async def conversation_activity(days: int = Query(7, ge=1, le=30)):
    start = window_start(days)
    cursor = await get_database().conversations.aggregate([
        {"$match": {"started_at": {"$gte": start, "$lt": start + timedelta(days=days)}}},
        {"$group": {
            "_id": {"$dateToString": {"date": "$started_at", "format": "%Y-%m-%d", "timezone": "UTC"}},
            "browser": {"$sum": {"$cond": [{"$eq": ["$channel", "browser"]}, 1, 0]}},
            "phone": {"$sum": {"$cond": [{"$eq": ["$channel", "twilio"]}, 1, 0]}},
        }},
    ])
    counts = {row["_id"]: row for row in await cursor.to_list()}
    items = []
    for offset in range(days):
        date = (start + timedelta(days=offset)).date().isoformat()
        row = counts.get(date, {})
        items.append({"date": date, "browser": row.get("browser", 0), "phone": row.get("phone", 0)})
    return {"items": items}


@router.get("/top-agents")
async def top_agents(days: int = Query(7, ge=1, le=30)):
    start = window_start(days)
    cursor = await get_database().conversations.aggregate([
        {"$match": {"started_at": {"$gte": start, "$lt": start + timedelta(days=days)}}},
        {"$group": {"_id": "$agent_id", "sessions": {"$sum": 1}, "last_used": {"$max": "$started_at"}}},
        {"$set": {"agent_object_id": {"$convert": {"input": "$_id", "to": "objectId", "onError": None}}}},
        {"$lookup": {"from": "agents", "localField": "agent_object_id", "foreignField": "_id", "as": "agent"}},
        {"$unwind": "$agent"},
        {"$sort": {"sessions": -1, "last_used": -1, "_id": 1}},
        {"$limit": 5},
        {"$project": {"_id": 0, "id": "$_id", "name": "$agent.config.name", "sessions": 1, "last_used": 1}},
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
