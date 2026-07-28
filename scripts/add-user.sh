#!/bin/bash
# Convenience wrapper for add-user.mjs.
#
# Pins the Homebrew node the huischeck service is built against —
# better-sqlite3 is a native module, and a different node ABI fails to
# load it — and defaults to the deployed data dir. So from anywhere:
#
#   bash scripts/add-user.sh <username>             # prompts for the password (hidden)
#   bash scripts/add-user.sh <username> <password>  # inline (avoid — shell history)
#
# Override the data dir:
#   HUISCHECK_DATA_DIR=./data bash scripts/add-user.sh <username>
#
# Running it for a username that already exists RESETS that account's password.

set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export HUISCHECK_DATA_DIR="${HUISCHECK_DATA_DIR:-$HOME/.huischeck}"
exec /opt/homebrew/bin/node "$DIR/scripts/add-user.mjs" "$@"
