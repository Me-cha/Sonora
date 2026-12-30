#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
compose up -d --wait --wait-timeout 120 mongodb
compose build tests
compose run --rm tests "$@"
