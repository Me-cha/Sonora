#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
compose stop --timeout 30 frontend backend mongodb
compose up -d --build --force-recreate --wait --wait-timeout 180 "$@" backend frontend
compose ps
