#!/usr/bin/env bash
# T-VER01-04 (spec section 22 REQ-VER-01, REQ-VER-04; plan section 20; AC-79): the shells' version from the apps-v* tag on the
# commit checked out. Prints the two build settings xcodebuild takes, so a build of a candidate carries them without an edit to the
# project file (check_build.sh --release refuses a tree that differs from the tagged commit):
#   MARKETING_VERSION=YEAR.MONTH.BUILD        the shown version, without the candidate suffix the platform's field does not accept
#   CURRENT_PROJECT_VERSION=BUILD.N           the platform's build field, N the candidate number, so each upload is distinct
# Before printing it runs release_names.py's check for the module apps: the form, the month 1 to 12, BUILD one above the newest
# apps release in this form, YEAR.MONTH the build's month in UTC for a build's first candidate and the first candidate's otherwise.
# The shells have no release workflow, so the apps-v* tags in git stand for the published releases.
#
#   xcodebuild ... $(app/apple/scripts/set_version.sh)
#   app/apple/scripts/set_version.sh --tag apps-v2027.1.1-candidate.2 [--tags FILE] [--at ISO]   (the tests: no git read)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tools="$(cd "$here/../../../sdd/tools" && pwd)"
tag="" tags="" at=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --tag) tag="$2"; shift 2 ;;
    --tags) tags="$2"; shift 2 ;;
    --at) at="$2"; shift 2 ;;
    *) sed -n '2,13p' "$0" >&2; exit 2 ;;
  esac
done
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
if [[ -z "$tag" ]]; then
  tag="$(git -C "$here" tag --points-at HEAD | grep -E '^apps-v' || true)"
  [[ -n "$tag" && "$(printf '%s\n' "$tag" | wc -l | tr -d ' ')" == 1 ]] || { echo "set_version: the commit checked out needs exactly one apps-v* tag (it has: ${tag:-none})" >&2; exit 1; }
fi
if [[ -z "$tags" ]]; then git -C "$here" tag -l 'apps-v*' > "$tmp/tags"; tags="$tmp/tags"; fi
name="${tag#apps-v}"
[[ "$name" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)(-candidate\.([0-9]+))?$ ]] || { echo "set_version: $tag is not apps-vYEAR.MONTH.BUILD-candidate.N" >&2; exit 1; }
y="${BASH_REMATCH[1]}" m="${BASH_REMATCH[2]}" b="${BASH_REMATCH[3]}" n="${BASH_REMATCH[5]}"
# a shell release is an upload of a candidate build (BUILD.N): a tag without -candidate.N names no N for the build field
[[ -n "$n" ]] || { echo "set_version: $tag names no candidate number; the build field BUILD.N needs one (REQ-VER-04)" >&2; exit 1; }
# the name check of release_names.py (the tag's message is release_notes.sh's to check)
python3 - "$tools" "$name" "$tags" "$at" <<'PY'
import sys
from datetime import datetime, timezone
sys.path.insert(0, sys.argv[1])
import release_names
at = datetime.fromisoformat(sys.argv[4]) if sys.argv[4] else datetime.now(timezone.utc)
problems = release_names.name_problems("apps", sys.argv[2], release_names.read_lines(sys.argv[3]), at)
for p in problems: print(f"set_version: {p}", file=sys.stderr)
sys.exit(1 if problems else 0)
PY
echo "MARKETING_VERSION=$y.$m.$b CURRENT_PROJECT_VERSION=$b.$n"
