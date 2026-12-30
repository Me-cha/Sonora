# Sonora · Voice workspace

A local React dashboard for creating, configuring, and voice-testing Pipecat agents. Prompts and configurations are stored by the local FastAPI backend; provider credentials stay in `backend/.env`.

## Frontend layout

```text
src/
├── api/                 API client
├── app/                 Routes and query client
├── assets/fonts/        Figtree font and license
├── components/
│   ├── agents/          Voice test and provider configuration
│   ├── layout/          App shell and navigation
│   ├── shared/          Reusable status and page headings
│   └── ui/              shadcn/ui components
├── hooks/               Query keys and voice session hook
└── pages/
    ├── agents/          Agent list and combined configuration/live workspace
    ├── analytics/       Session history and detail drawer
    ├── dashboard/       Workspace metrics and most used agents
    └── api-keys/        Provider credential readiness
```

## Pages

| Route | Purpose |
|---|---|
| `/` | View workspace analytics and most used agents |
| `/agents` | Search, browse, and create agents |
| Create agent dialog | Pick one of four templates to create and open its workspace |
| `/agents/:id` | Manually save prompt and provider-chain changes; edit agent metadata in a dialog and open the live-test dialog |
| `/analytics` | Browse session transcripts, settings, and metrics |
| `/api-keys` | Filter provider credentials and check configuration status |

## Run locally

From the repository root, run `./scripts/start_all.sh` and open
[Sonora](http://127.0.0.1:5173).

For frontend development, stop the Docker frontend before letting Vite use
port 5173. Leave the API and MongoDB running.

```sh
docker compose --env-file backend/.env stop frontend
cd frontend
npm ci
npm run dev
```

The development frontend defaults to API port 8000 and browser voice port
8765. Override them with `VITE_API_URL` and `VITE_VOICE_WS_URL` when needed.

## Stack and design

React, React Router, TanStack Query, Pipecat’s JavaScript client, Vite, Tailwind CSS v4, shadcn/ui, and Lucide icons. The dashboard uses shadcn’s [dashboard blocks](https://ui.shadcn.com/blocks/dashboard) for its sidebar and data-table structure. The agent configuration and live-test flow take cues from the [ElevenLabs Agents quickstart](https://elevenlabs.io/docs/eleven-agents/quickstart/) and [analytics workspace](https://elevenlabs.io/docs/eleven-agents/dashboard), without adding analytics that the local API does not provide.
