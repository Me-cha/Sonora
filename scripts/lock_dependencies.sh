#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../backend"
uv pip compile requirements.in --python-version 3.12 --universal --upgrade -o requirements.txt
uv pip compile requirements-dev.in --python-version 3.12 --universal --upgrade -o requirements-dev.txt
