#!/usr/bin/env bash
# Slice proof, cloud routes (contract r5; DEC-227, DEC-228). Step 1 of PROMPT.md: the session runs this once, before it
# reads anything. It records the agent and node versions (Claude Code's version is not pinnable), points /work at this
# repository so the recipe's and the smoke check's paths hold, installs the pinned lockfile from the npm registry (the
# environment's only allowed host) and writes the before observation. It fails loudly; the session then stops.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p obs out
claude --version > obs/agent-version.txt 2>&1
node --version > obs/node-version.txt
ln -sfn "$PWD" /work
test "$(cd /work && pwd -P)" = "$(pwd -P)"
npm ci --ignore-scripts --no-audit --no-fund
node observe.mjs before > obs/before.json
sha256sum obs/before.json | tee obs/before.sha256
echo "start.sh done: $(cat obs/agent-version.txt), node $(cat obs/node-version.txt)"
