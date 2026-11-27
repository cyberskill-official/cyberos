#!/usr/bin/env bash
# T-VER01-04 (spec section 22 REQ-VER-02; plan section 20; AC-VER-02 shells part): the shells' notes from the annotated apps-v* tag
# on the commit checked out. Its message must begin with the operator-action line ("Operator action: ..."); the notes repeat the
# message, that line first, signature block left out:
#   OUT/release-notes.md     the build's notes file
#   OUT/what-to-test.txt     TestFlight's "What to Test" text: the same, cut to the 4000 characters TestFlight takes
#
#   app/apple/scripts/release_notes.sh OUT                          (the tag on HEAD)
#   app/apple/scripts/release_notes.sh OUT --message FILE           (the tests: the message from a file, no git read)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tools="$(cd "$here/../../../sdd/tools" && pwd)"
out="${1:-}"; [[ -n "$out" && "$out" != -* ]] || { sed -n '2,9p' "$0" >&2; exit 2; }
shift
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
if [[ "${1:-}" == --message ]]; then cp "$2" "$tmp/message"
else
  tag="$(git -C "$here" tag --points-at HEAD | grep -E '^apps-v' || true)"
  [[ -n "$tag" && "$(printf '%s\n' "$tag" | wc -l | tr -d ' ')" == 1 ]] || { echo "release_notes: the commit checked out needs exactly one apps-v* tag (it has: ${tag:-none})" >&2; exit 1; }
  [[ "$(git -C "$here" cat-file -t "refs/tags/$tag")" == tag ]] || { echo "release_notes: $tag is not an annotated tag: its message carries the operator-action line" >&2; exit 1; }
  # the tag object: header lines, a blank line, the message, then any signature block
  git -C "$here" cat-file tag "refs/tags/$tag" | sed '1,/^$/d' | sed '/^-----BEGIN [A-Z ]*SIGNATURE-----$/,$d' > "$tmp/message"
fi
mkdir -p "$out"
python3 - "$tools" "$tmp/message" "$out" <<'PY'
import sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import release_names
text = Path(sys.argv[2]).read_text(encoding="utf-8")
try: line = release_names.operator_line(text)
except ValueError as e: sys.exit(f"release_notes: {e}")
rest = text.lstrip("﻿").split("\n", 1)[1].strip() if "\n" in text else ""
notes = line + ("\n\n" + rest if rest else "") + "\n"
Path(sys.argv[3], "release-notes.md").write_text(notes, encoding="utf-8")
Path(sys.argv[3], "what-to-test.txt").write_text(notes[:4000], encoding="utf-8")
print(f"release_notes: {sys.argv[3]}/release-notes.md and what-to-test.txt begin: {line}")
PY
