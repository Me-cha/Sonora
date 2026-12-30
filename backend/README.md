# Local voice-agent backend

Single-operator FastAPI backend with persistent MongoDB agent configurations and prompts. No login or user accounts. Docker publishes the API and voice socket on `127.0.0.1` only; MongoDB is internal to the Compose network. The frontend is not part of this change.

## Start and manage

Requires Docker Desktop with Compose v2.24+ running. Run these from the repository root (the scripts also work from other directories when invoked by absolute path):

```sh
./backend/scripts/build_all.sh     # Pull MongoDB and build the API image
./backend/scripts/start_all.sh     # Build if needed, start DB + API, wait for readiness
./backend/scripts/stop_all.sh      # Stop this project's containers; keep data
./backend/scripts/restart_all.sh   # Rebuild/recreate DB + API; keep data
./backend/scripts/status_all.sh
./backend/scripts/logs_all.sh
./backend/scripts/test_all.sh      # Build isolated test image and run the complete suite
```

`start_all.sh` is sufficient for first use. `build_all.sh --no-cache` forces a clean API build. Start/restart return nonzero when services cannot become healthy. Scripts never run `down -v`, prune Docker, or remove the database volume. They do not affect unrelated Docker projects. The Compose project is named `telephony-dashboard`.

Open **http://127.0.0.1:8000/docs**. `/health` checks the HTTP process; `/ready` checks MongoDB. Source is copied into the image rather than bind-mounted: after changing Python code or `.env`, run restart. MongoDB data lives in the named `telephony-dashboard_mongo_data` volume and survives image rebuilds and container recreation.

If migrating from the original Compose project, stop its `backend-backend-1` container before starting this project, otherwise port 8000 will be occupied. The old setup did not include MongoDB; no automatic import from an external database is performed.

## Environment

Agent CRUD and prompt storage work without any AI credentials. Keep your existing `backend/.env`. For a new checkout, copy `.env.example` to `.env` and fill only the providers you intend to use. Compose injects credentials at runtime; `.dockerignore` excludes `.env` from the image.

Keys supported: `OPENAI_API_KEY`, `DEEPGRAM_API_KEY`, `CARTESIA_API_KEY`, `ELEVENLABS_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`. Local Whisper requires no API key but downloads a model on first use. Do not place keys in agent JSON. The API rejects credential fields. Provider readiness returns only configuration flags and environment-variable names, never their values.

Optional `.env` values `API_PORT` and `VOICE_PORT` change the host ports. Compose explicitly points the backend at its managed database (`mongodb://mongodb:27017`, database `telephony_dashboard`). For a host-native Python process, set `MONGO_URL` to a separately reachable MongoDB instance; the Compose MongoDB port is intentionally not published.

## Save and edit an agent

```sh
curl --fail-with-body -X POST http://127.0.0.1:8000/api/v1/agents/ \
  -H 'Content-Type: application/json' \
  --data-binary @backend/examples/agent_config_cascaded.json

curl --fail-with-body http://127.0.0.1:8000/api/v1/agents/

curl --fail-with-body -X PUT http://127.0.0.1:8000/api/v1/agents/REPLACE_WITH_RETURNED_AGENT_ID \
  -H 'Content-Type: application/json' \
  -d '{"system_prompt":"Ask about my reading goals, then recommend a book."}'
```

Each document uses its MongoDB `_id` as the public agent ID. `POST` returns that ID in `agent_id`; use it for subsequent requests. Any `agent_id` sent in a create payload or template is ignored. Creating the same template repeatedly creates distinct documents. Existing agents also appear under their MongoDB IDs in the list. Each document stores the validated configuration, prompt, name and UTC creation/update timestamps. Creating/updating a definition does not instantiate providers or start voice.

| Endpoint | Behavior |
|---|---|
| `GET /api/v1/agents/` | Configurations, runtime status and timestamps in `data.agents` |
| `POST /api/v1/agents/` | Save definition; 201 |
| `GET /api/v1/agents/{id}` | Read definition and current runtime state |
| `PUT /api/v1/agents/{id}` | Partial top-level update; supplied service replaces that service object |
| `DELETE /api/v1/agents/{id}` | Stop runtime if needed, then remove definition |
| `GET /api/v1/agents/providers/available` | Providers, allowed parameter names, configured flags |
| `GET /api/v1/agents/config/template` | Valid cascaded and speech-to-speech templates |
| `POST /api/v1/agents/{id}/start` | Request voice startup; 202, then poll GET for status |
| `POST /api/v1/agents/{id}/stop` | Stop the runtime; saved definition remains |
| `POST /api/v1/agents/{id}/call` | Place an outbound Twilio call to `{"to_number":"+919876543210"}`; returns a call SID |

Cascaded configs require STT, LLM and TTS. Speech-to-speech requires only STS; it rejects unused cascaded fields. Unknown providers, pipeline types and configuration fields are rejected. To switch pipeline type in one PUT, set unused service fields to null and supply the newly required services. IDs are immutable. Edit a running agent only after stopping it.

Missing agents return 404, conflicts 409, invalid configuration 422, and database/runtime availability errors 503. Database errors are not presented as an empty agents list. The existing customer/contact routes remain available and now await database operations correctly; they are not login accounts.

## Voice runtime

Pipecat 1.19 uses universal `LLMContext`/aggregator pairs and `PipelineWorker` + `WorkerRunner`. Each start builds fresh conversation context; the saved prompt is passed as the LLM service's `system_instruction` (the older context system-message pattern is deprecated). Provider settings use the current Settings API. OpenAI TTS uses `OpenAIRealtimeTTSService`; old HTTP TTS model names such as `tts-1` should not be used for this adapter. Empty `params` use the installed provider's defaults.

## Outbound Twilio calls

Add `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (your Twilio voice number in E.164 format) and `PUBLIC_BASE_URL` to `backend/.env`, then restart the backend. `PUBLIC_BASE_URL` must be the public `https://` URL of a tunnel forwarding to local port 8000; Twilio needs to connect back over `wss://`, so `localhost` cannot work. Configure the tunnel to expose only `/api/v1/telephony/stream/*`. The browser still uses the local API. You also need the AI provider keys for the selected agent pipeline.

The Call agent dialog combines a country code (India by default) and a national number into E.164. It calls Twilio's REST API, which connects the answered call to a one-time Pipecat Twilio Media Streams WebSocket. The phone pipeline reuses the saved provider chain and prompt at 8 kHz. Only one local test or phone call may run at a time. A queued call reservation expires after three minutes if the stream never connects. A Twilio trial account may require verified destination numbers.

The local backend allows **one active voice agent/conversation at a time**, using port 8765. A second start returns 409. Stopping or disconnecting cleans up the worker and socket. A process restart leaves saved agents in `stored` state; it does not automatically call paid providers.

The voice socket uses **Pipecat Protobuf framing**, with mono signed 16-bit PCM input at 16 kHz and output at 24 kHz. It is not a raw browser MediaRecorder/WebM endpoint. Allowed browser origins are localhost/127.0.0.1 on ports 5173 and 3000. A compatible audio client is a later frontend task. Provider connections can incur usage when an agent starts.

Validated here: constructors for cloud providers, real worker/runner and WebSocket start/disconnect/cleanup with local processors, persistence and API contracts. No paid-provider conversation, carrier phone call or microphone end-to-end test was performed. Local Whisper model inference was not run. This is a local foundation, not a deployed multi-tenant service.

## Dependencies and tests

Tested with Python 3.12, Pipecat **1.19.0**, FastAPI **0.170.3**, Uvicorn **0.58.0**, Pydantic **2.14.4**, PyMongo **4.20.3**, and MongoDB 8.0. Stable Python package versions were checked against PyPI on December 29, 2026. The MongoDB driver now uses native async PyMongo instead of Motor. Unused ODMantic, old Google SDK, Langfuse, Plivo and unused Pipecat extras are no longer installed.

- `requirements.in`: direct runtime pins.
- `requirements.txt`: generated complete dependency lock.
- `requirements-dev.in` / `.txt`: test dependencies and lock; excluded from the runtime installation.
- `scripts/lock_dependencies.sh`: refresh transitive pins with `uv` after deliberately updating direct pins.
- `python verify_installation.py`: check installed requirements and provider/runtime imports inside the container.

```sh
docker compose -f backend/docker-compose.yml exec backend python verify_installation.py
```

Tests use uniquely named disposable `telephony_test_*` databases and no real provider credentials. They do not clear the operator's database. The old `test_pipecat_backend.py` entry point now runs pytest and propagates failure instead of printing misleading successes. Pipecat's WebSocket internals currently emit upstream deprecation warnings; those warnings are not suppressed.

References: [Pipecat release](https://pypi.org/project/pipecat-ai/1.19.0/), [Pipecat lifecycle](https://docs.pipecat.ai/pipecat/learn/your-first-agent), [PyMongo](https://pypi.org/project/pymongo/).
