"""Persistent agent definitions, with one explicitly managed local voice runtime."""
import asyncio
from datetime import datetime, timezone
from typing import Any
from bson import ObjectId

from app.schemas.config import AgentConfigRequest
from database.connection import get_database

class AgentNotFound(Exception):
    pass

class AgentConflict(Exception):
    pass

class RuntimeUnavailable(Exception):
    pass

class AgentManager:
    def __init__(self):
        self.active_agents: dict[str, dict[str, Any]] = {}
        self._lock = asyncio.Lock()

    @property
    def collection(self):
        return get_database().agents

    async def create_agent(self, config: dict) -> str:
        agent_id = ObjectId()
        config = {**config, "agent_id": str(agent_id)}
        config = AgentConfigRequest.model_validate(config).model_dump(mode="json")
        now = datetime.now(timezone.utc)
        await self.collection.insert_one({
            "_id": agent_id, "config": config,
            "created_at": now, "updated_at": now,
        })
        return str(agent_id)

    def _public_record(self, doc: dict) -> dict:
        agent_id = str(doc["_id"])
        runtime = self.active_agents.get(agent_id, {})
        return {"config": {**doc["config"], "agent_id": agent_id}, "created_at": doc.get("created_at"),
                "updated_at": doc.get("updated_at"),
                "status": runtime.get("status", "stored"),
                "last_error": runtime.get("last_error")}

    async def get_agent(self, agent_id: str) -> dict:
        doc = await self.collection.find_one({"_id": ObjectId(agent_id)}) if ObjectId.is_valid(agent_id) else None
        if doc is None:
            raise AgentNotFound(agent_id)
        return self._public_record(doc)

    async def get_agent_config(self, agent_id: str) -> dict:
        return (await self.get_agent(agent_id))["config"]

    async def list_agents(self) -> dict:
        return {str(doc["_id"]): self._public_record(doc)
                async for doc in self.collection.find({}).sort("created_at", -1)}

    def _is_active(self, agent_id: str) -> bool:
        entry = self.active_agents.get(agent_id)
        return entry is not None and not entry["task"].done()

    async def update_agent_config(self, agent_id: str, update: dict) -> None:
        async with self._lock:
            if self._is_active(agent_id):
                raise AgentConflict("Stop the agent before editing its configuration")
            current = await self.get_agent_config(agent_id)
            merged = AgentConfigRequest.model_validate(current | update | {"agent_id": agent_id}).model_dump(mode="json")
            await self.collection.update_one({"_id": ObjectId(agent_id)}, {"$set": {
                "config": merged, "updated_at": datetime.now(timezone.utc),
            }})
            self.active_agents.pop(agent_id, None)

    async def delete_agent(self, agent_id: str) -> None:
        async with self._lock:
            await self.get_agent(agent_id)
            await self._stop(agent_id)
            await self.collection.delete_one({"_id": ObjectId(agent_id)})
            self.active_agents.pop(agent_id, None)

    async def start_agent(self, agent_id: str) -> None:
        async with self._lock:
            config = await self.get_agent_config(agent_id)
            from core.telephony import call_in_progress
            if call_in_progress():
                raise AgentConflict("Finish the phone call before starting a browser test")
            if any(not entry["task"].done() for entry in self.active_agents.values()):
                raise AgentConflict("This local backend supports one active voice agent; stop it first")
            from core.pipeline.runtime import AgentRuntime
            try:
                runtime = AgentRuntime(config)
            except ValueError as exc:
                raise RuntimeUnavailable(str(exc)) from exc
            except Exception as exc:
                raise RuntimeUnavailable(f"Could not construct voice pipeline ({type(exc).__name__})") from exc
            entry = {"runtime": runtime, "status": "starting", "last_error": None}
            async def run():
                outcome = "completed"
                try:
                    await runtime.run(lambda: entry.update(status="running"))
                except asyncio.CancelledError:
                    outcome = "cancelled"
                    raise
                except Exception as exc:
                    outcome = "failed"
                    entry.update(status="failed", last_error=f"Voice runtime failed: {exc or type(exc).__name__}")
                finally:
                    await runtime.telemetry.save(outcome, entry["last_error"])
                    if entry["status"] != "failed":
                        entry["status"] = "stopped"
            entry["task"] = asyncio.create_task(run(), name=f"voice:{agent_id}")
            self.active_agents[agent_id] = entry

    async def _stop(self, agent_id: str):
        entry = self.active_agents.get(agent_id)
        if not entry or entry["task"].done():
            return
        try:
            await asyncio.wait_for(entry["runtime"].stop(), timeout=10)
            await asyncio.wait_for(asyncio.shield(entry["task"]), timeout=10)
        except TimeoutError:
            entry["task"].cancel()
            await asyncio.gather(entry["task"], return_exceptions=True)
        entry["status"] = "stopped"

    async def stop_agent(self, agent_id: str):
        async with self._lock:
            await self.get_agent(agent_id)
            await self._stop(agent_id)

    async def shutdown(self):
        async with self._lock:
            for agent_id in list(self.active_agents):
                await self._stop(agent_id)
            self.active_agents.clear()

agent_manager = AgentManager()
