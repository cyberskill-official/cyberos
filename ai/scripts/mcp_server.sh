#!/bin/bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR/backend"

# Ensure all logging goes to stderr, preserving stdout for pure JSON-RPC
export PYTHONUNBUFFERED=1

CONTAINER=$(docker ps --filter "label=com.docker.compose.service=ai-backend" --format '{{.Names}}' 2>/dev/null | head -n 1 || true)
if [ -z "$CONTAINER" ]; then
  CONTAINER=$(docker ps --format '{{.Names}}' 2>/dev/null | grep -E "^(cyberos-ai-ai-backend|kb-backend|cyberos-ai-personal-backend)" | head -n 1 || true)
fi

if [ -n "$CONTAINER" ]; then
  exec docker exec -i "$CONTAINER" python -m cyberos_ai.mcp.cli
else
  if [ -f "$DIR/.env" ]; then
    exec uv run --env-file "$DIR/.env" python -m cyberos_ai.mcp.cli
  else
    exec uv run python -m cyberos_ai.mcp.cli
  fi
fi
