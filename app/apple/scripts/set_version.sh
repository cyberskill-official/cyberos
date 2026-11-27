#!/usr/bin/env bash
# T-VER01-04 (spec section 22 REQ-VER-01, REQ-VER-04; plan section 20; AC-79): the shells' version from the apps-v* candidate tag
# on the commit checked out. Prints the two build settings xcodebuild takes, so a build carries them without an edit to the
# project file (check_build.sh --release refuses a tree that differs from the tagged commit):
#   MARKETING_VERSION=YEAR.MONTH.BUILD        the shown version, without the candidate suffix the platform's field does not accept
#   CURRENT_PROJECT_VERSION=BUILD.N           the platform's build field, N the candidate number, so each upload is distinct
# First it runs release_names.py's name check for the module apps (form, month, BUILD one above the newest apps release in this
# form, YEAR.MONTH the build's UTC month for a build's first candidate and the first candidate's otherwise). Every apps-v* tag in
# git counts as published; a shell release is the tag apps-vYEAR.MONTH.BUILD on the promoted candidate's commit and builds nothing
# (release_names.py says so; open item ver01-shell-release-build). With several apps-v* tags on the commit (a candidate retried
# on the same commit), the newest build's highest candidate number is taken (release_names.py shell-tag).
#
#   xcodebuild ... $(app/apple/scripts/set_version.sh)
#   app/apple/scripts/set_version.sh --tag apps-v2027.1.1-candidate.2 [--tags FILE] [--at ISO]   (the tests: no git read)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
names="$(cd "$here/../../../sdd/tools" && pwd)/release_names.py"
tag="" tags="" at=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --tag) tag="$2"; shift 2 ;;
    --tags) tags="$2"; shift 2 ;;
    --at) at="$2"; shift 2 ;;
    *) sed -n '2,15p' "$0" >&2; exit 2 ;;
  esac
done
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
[[ -n "$tag" ]] || tag="$(git -C "$here" tag --points-at HEAD | python3 "$names" shell-tag)"
if [[ -z "$tags" ]]; then git -C "$here" tag -l 'apps-v*' > "$tmp/tags"; tags="$tmp/tags"; fi
python3 "$names" shell-version --tag "$tag" --published "$tags" ${at:+--at "$at"}
