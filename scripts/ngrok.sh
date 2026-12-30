#!/usr/bin/env bash
set -Eeuo pipefail

BACKEND_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../backend" && pwd)"
ENV_FILE="$BACKEND_DIR/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  printf 'Missing %s. Copy .env.example to .env and configure Sonora first.\n' "$ENV_FILE" >&2
  exit 1
fi

read_env() {
  local key="$1" value
  value="$(awk -v key="$key" 'index($0, key "=") == 1 { print substr($0, length(key) + 2); exit }' "$ENV_FILE")"
  value="${value%$'\r'}"
  if [[ "$value" == \"*\" ]]; then value="${value:1:${#value}-2}"; fi
  if [[ "$value" == \'*\' ]]; then value="${value:1:${#value}-2}"; fi
  printf '%s' "$value"
}

DOMAIN="${NGROK_DOMAIN:-$(read_env NGROK_DOMAIN)}"
PORT_VALUE="${API_PORT:-$(read_env API_PORT)}"
PUBLIC_ORIGIN="${PUBLIC_BASE_URL:-$(read_env PUBLIC_BASE_URL)}"
PORT_VALUE="${PORT_VALUE:-8000}"

if [[ -z "$DOMAIN" ]]; then
  printf 'Set NGROK_DOMAIN in .env to the stable domain assigned to your ngrok account.\n' >&2
  printf 'Find it in the ngrok dashboard under Gateway > Domains.\n' >&2
  exit 1
fi

if [[ ! "$DOMAIN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ || "$DOMAIN" == *..* ]]; then
  printf 'NGROK_DOMAIN must be a hostname only (no scheme, path, or trailing dot).\n' >&2
  exit 1
fi

if [[ ! "$PORT_VALUE" =~ ^[0-9]+$ ]] || (( PORT_VALUE < 1 || PORT_VALUE > 65535 )); then
  printf 'API_PORT must be an integer between 1 and 65535.\n' >&2
  exit 1
fi

EXPECTED_ORIGIN="https://$DOMAIN"
if [[ "$PUBLIC_ORIGIN" != "$EXPECTED_ORIGIN" ]]; then
  printf 'Set PUBLIC_BASE_URL=%s in .env, then restart Sonora before starting the tunnel.\n' "$EXPECTED_ORIGIN" >&2
  exit 1
fi

if ! command -v ngrok >/dev/null 2>&1; then
  printf 'ngrok is not installed. Install the official ngrok agent first.\n' >&2
  exit 1
fi

if ! ngrok config check >/dev/null 2>&1; then
  printf 'ngrok is not authenticated. Run: ngrok config add-authtoken <your-token>\n' >&2
  printf 'Keep the token in ngrok config; do not put it in Sonora .env.\n' >&2
  exit 1
fi

if ! command -v curl >/dev/null 2>&1 || ! curl --silent --show-error --fail --max-time 3 "http://127.0.0.1:$PORT_VALUE/ready" >/dev/null; then
  printf 'Sonora API is not ready on port %s. Start the backend with scripts/start_all.sh first.\n' "$PORT_VALUE" >&2
  exit 1
fi

# ngrok keeps this local API available while a tunnel is already running.
# Treat a matching tunnel as success so rerunning this script is harmless.
if command -v python3 >/dev/null 2>&1 && curl --silent --fail --max-time 2 http://127.0.0.1:4040/api/tunnels | python3 -c '
import json, sys
expected, address = sys.argv[1:]
try:
    tunnels = json.load(sys.stdin).get("tunnels", [])
except (json.JSONDecodeError, OSError):
    raise SystemExit(1)
raise SystemExit(0 if any(t.get("public_url") == expected and t.get("config", {}).get("addr") == address for t in tunnels) else 1)
' "$EXPECTED_ORIGIN" "http://127.0.0.1:$PORT_VALUE"; then
  printf 'Sonora tunnel is already running at %s\n' "$EXPECTED_ORIGIN"
  exit 0
fi

exec ngrok http "http://127.0.0.1:$PORT_VALUE" --url "$EXPECTED_ORIGIN" --inspect=false
