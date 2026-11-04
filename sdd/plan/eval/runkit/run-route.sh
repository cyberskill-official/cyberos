#!/usr/bin/env bash
# EVAL-RUNKIT step 6 (T-PLAN03-08): one candidate route, the frozen fixture set, three repeats, randomized order, on the workstation
# under test. Run from app/ with CYBEROS_CONNECTOR_CONFIG pointing at the route's configuration (EVAL-ATTEST-GUIDE step 3).
#   usage: ../sdd/plan/eval/runkit/run-route.sh <label> <out dir>
# Writes <out dir>/inspect-<label>.json and <out dir>/runs/<run id>/ (manifest.json, results.jsonl, captures/); no server, no database.
set -euo pipefail
label=${1:?usage: run-route.sh <label> <out dir>}; out=${2:?usage: run-route.sh <label> <out dir>}
fixtures=../sdd/plan/eval/fixtures.json
frozen=f7831b3feb75854d44a60dc03b115b8da50310664a68ccee2978c9be275fd045   # EVAL-FIXTURES-v0.2 (DEC-092)
[ "$(shasum -a 256 "$fixtures" | cut -d' ' -f1)" = "$frozen" ] || { echo "fixtures.json is not the frozen EVAL-FIXTURES-v0.2" >&2; exit 1; }
[ -n "${CYBEROS_CONNECTOR_CONFIG:-}" ] || { echo "set CYBEROS_CONNECTOR_CONFIG to the route's configuration first" >&2; exit 1; }
mkdir -p "$out"
npm run --silent connector -- inspect > "$out/inspect-$label.json"   # exits non-zero, and stops here, if any connector check fails
# caffeinate keeps the Mac awake for the run (an availability event would mean repeating the whole run, EVAL-CONTRACT §2)
caffeinate -dims npm run --silent connector -- eval "$fixtures" "$out/runs" --label "$label" --repeats 3
