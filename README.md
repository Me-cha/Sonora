# Sonora

[![MIT license](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![CI](https://github.com/Me-cha/Sonora/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Me-cha/Sonora/actions/workflows/ci.yml)

Sonora is a local, single-user workspace for creating and testing voice agents.
Start with an agent template, choose speech and model providers, then run a
browser voice test or place a phone call through Twilio. Analytics shows saved
transcripts, response times, and the agent settings used for each session.

## Quick start

You need Docker Desktop or Docker Engine with the Compose plugin. The Docker
setup includes the frontend, Python API, and MongoDB.

```bash
git clone https://github.com/Me-cha/Sonora.git
cd Sonora
cp backend/.env.example backend/.env
./scripts/start_all.sh
```

Open [Sonora](http://127.0.0.1:5173). The start command builds the application
images, starts all three services, and waits for them to become healthy. You
can create and review saved agents before adding any provider credentials.

### Configure provider keys

Add credentials to **`backend/.env`**. For a cascaded voice agent, configure a
provider for each stage. For a realtime agent, configure its realtime provider.
The **API keys** page shows which credentials the backend has loaded and lets you filter by provider.

| Stage | Environment variables |
| --- | --- |
| Speech recognition | `DEEPGRAM_API_KEY` or `OPENAI_API_KEY`. Local Whisper downloads its model on first use. |
| Language model | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GOOGLE_API_KEY` |
| Speech synthesis | `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, or `CARTESIA_API_KEY` |
| OpenAI realtime voice | `OPENAI_API_KEY` |

Run `./scripts/start_all.sh` again after editing `backend/.env` to apply the
new values. The API and browser audio ports default to `8000` and `8765`.
If you change `API_PORT` or `VOICE_PORT`, the start script rebuilds the
frontend with the matching ports.

## Using Sonora

**Dashboard** summarizes session activity, latency, and the most used saved agents.
Choose 7 or 30 days to change the reporting window.

1. In **Agents**, click **Create agent** and pick a starting template.

   ![Agent template chooser with four starting templates](docs/screenshots/create-agent.png)

2. Open the agent workspace to edit its system prompt and provider chain.
   Save your changes, then choose **Test agent** to start a browser conversation.
   Allow microphone access to speak, or type a message in the test panel.

   ![Agent workspace with provider configuration and the browser test panel](docs/screenshots/agent-workspace.png)

3. End the session, then open **Analytics**. Search or filter the history and
   select a row to see its transcript, metrics, and configuration.

   ![Conversation transcript drawer in Analytics](docs/screenshots/analytics.png)

### Place a phone call

Add the following entries to `backend/.env` to use the **Call agent** button.

| Variable | Value |
| --- | --- |
| `TWILIO_ACCOUNT_SID` | Twilio project Account SID |
| `TWILIO_AUTH_TOKEN` | Auth token for that project |
| `TWILIO_FROM_NUMBER` | Voice-capable Twilio number in E.164 format, including the country code |
| `PUBLIC_BASE_URL` | Public HTTPS origin of a tunnel that supports WebSockets and forwards to the API port |
| `NGROK_DOMAIN` | Hostname of your ngrok domain, if you use the included script |

After applying the env changes with `./scripts/start_all.sh`, run
`./scripts/ngrok.sh` in a separate terminal if using ngrok. Then open an agent,
select **Call agent**, and enter a destination number with its country code.
Sonora uses custom TwiML to connect the call to its audio pipeline. If your
trial project rejects custom call instructions, browser testing is available
while you set up an eligible Twilio project.

## Local operation

Sonora has no login or user accounts. One operator uses the workspace, and
one voice session can run at a time. The dashboard, API, and browser audio port
bind to localhost. MongoDB is available to the application on the Docker
network. The optional phone tunnel lets Twilio reach the media stream.

| Command | What it does |
| --- | --- |
| `./scripts/start_all.sh` | Build and start the frontend, API, and database |
| `./scripts/status_all.sh` | Show service status |
| `./scripts/logs_all.sh` | Follow logs |
| `./scripts/stop_all.sh` | Stop the Docker services and keep saved data |
| `./scripts/restart_all.sh` | Rebuild and restart all services |

Agents, transcripts, and metrics are stored in the `sonora_mongo_data` Docker
volume. The stop and restart scripts preserve it. See the
[backend guide](backend/README.md) and [frontend guide](frontend/README.md) for
development and API details.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and pull request
guidance. For security issues, follow the [security policy](SECURITY.md).

## License

Sonora is released under the [MIT License](LICENSE). The bundled Figtree font
is covered by its own [SIL Open Font License](frontend/src/assets/fonts/OFL.txt).
