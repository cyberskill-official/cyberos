#!/usr/bin/env bash
# Local rehearsal of the sdd gate before a push (PLAN-RW-001; Stephen's choice B, 2026-10-04): same checks as
# .github/workflows/sdd-gate.yml, minutes faster, no Docker. Tests always run on in-process PGlite here —
# STAGING_DATABASE_URL is cleared so a local rehearsal never touches the staging branch.
# Usage: sdd/tools/precheck.sh [--skip-app]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
step() { printf '\n== %s ==\n' "$1"; }
step "no backup files";          # T-QUAL01-03: backups are never ignored, so a stray one shows here and in git status
backups="$(find . -path ./.git -prune -o -name node_modules -prune -o -type f \( -name '*.bak' -o -name '*.bak[0-9]*' \) -print)"
if [ -n "$backups" ]; then printf '%s\n' "$backups"; echo "backup files in the tree — delete them (REC-AUDIT-002 F-12)"; exit 1; fi
echo "none"
step "records check";            python3 sdd/tools/status.py --check | tail -2
step "generated status blocks";  python3 sdd/tools/sdd_docs.py --check
step "stored test reports";      python3 sdd/tools/archive_evidence.py verify   # ADR-007 §8, T-EVID01-02
step "status, review-evidence, evidence, kit, release-note, kit-install and kit-release tests"; python3 -m unittest -q sdd/tools/test_status.py sdd/tools/test_review_evidence.py sdd/tools/test_archive_evidence.py sdd/tools/test_kit.py sdd/tools/test_release_notes.py sdd/tools/test_kit_install.py sdd/tools/test_kit_release.py
step "dependency audit";         (cd app && npm audit --package-lock-only --audit-level=high)
step "ESLint (warnings fail)";   (cd app && npm run lint)
step "schema snapshot current";  (cd app && npm run --silent schema:check)   # stale → npm run schema:snapshot
SEMGREP="${SEMGREP:-semgrep}"     # CI pins semgrep==1.179.0 (pip); same rules and command as the gate
if command -v "$SEMGREP" >/dev/null; then
  step "Semgrep";                "$SEMGREP" scan --metrics=off --error --disable-version-check --quiet \
    --config .github/semgrep.yml --config p/typescript --config p/react --config p/nextjs --config p/secrets \
    --config p/python app sdd/tools
else
  step "Semgrep";                echo "semgrep not installed (pipx install semgrep==1.179.0) — CI will still scan"
fi
if command -v gitleaks >/dev/null; then
  tip="$(python3 sdd/tools/sdd_config.py get repository.legacy_tip)"   # sdd/sdd.toml; CI reads it the same way
  # as in CI (nit d, review 6059142156): a bare clone, .github/gitleaks.toml, no gitleaks:allow, merges' own diffs
  scan="$(mktemp -d)"; trap 'rm -rf "$scan"' EXIT   # nit e, review 6063180672: the temporary clone goes on exit
  git clone -q --bare --no-local . "$scan/r.git"; mkdir -p "$scan/r.git/info"; printf '* diff\n' > "$scan/r.git/info/attributes"
  step "secret scan";            gitleaks git "$scan/r.git" --no-banner --redact --exit-code 1 --config .github/gitleaks.toml \
                                   --gitleaks-ignore-path "$scan" --ignore-gitleaks-allow --log-opts="--diff-merges=first-parent ${tip:+${tip}..}HEAD"
  # raw commit objects (every header and the message) and file names, after 101,000 bytes of fixed text so no
  # file-type sniff skips the stream (V-L1, V-L4; L2, review 6066329394)
  step "secret scan (commit objects, file names)"
  { printf '%0999d\n' $(seq 101)
    git -C "$scan/r.git" rev-list ${tip:+"${tip}.."}HEAD | git -C "$scan/r.git" cat-file --batch
    git -C "$scan/r.git" log --diff-merges=first-parent --name-only --format='%H%n%an <%ae>%n%cn <%ce>%n%B' ${tip:+"${tip}..HEAD"}; } \
    | gitleaks stdin --no-banner --redact --exit-code 1 --config .github/gitleaks.toml --gitleaks-ignore-path "$scan" --ignore-gitleaks-allow
  step "no UTF-16 files (the secret scan cannot read them)"   # as in CI (V-L4, review 6064260444)
  git -C "$scan/r.git" log --diff-merges=first-parent --no-renames --raw --no-abbrev --format= ${tip:+"${tip}..HEAD"} \
    | python3 -I -c 'import subprocess, sys
blobs = {}   # each added or changed blob once, with a path that holds it; a submodule (160000) is no blob
for ln in sys.stdin:
    meta, _, path = ln.rstrip("\n").partition("\t"); f = meta.split()
    if len(f) == 5 and f[1] != "160000" and f[4] != "D": blobs.setdefault(f[3], path)
cat, bad = subprocess.Popen(["git", "-C", sys.argv[1], "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE), []
for blob, path in blobs.items():
    cat.stdin.write(blob.encode() + b"\n"); cat.stdin.flush()
    if cat.stdout.read(int(cat.stdout.readline().split()[2]) + 1)[:2] in (b"\xff\xfe", b"\xfe\xff"): bad.append(path)
for path in bad: print(f"{path}: UTF-16 (it starts with a byte-order mark); the secret scan cannot read it, save it as UTF-8")
sys.exit(1 if bad else 0)' "$scan/r.git"
  echo "none"
  step "no commit message in another encoding than UTF-8"   # as in CI (L2-R, review 6078274992)
  git -C "$scan/r.git" rev-list ${tip:+"${tip}.."}HEAD | git -C "$scan/r.git" cat-file --batch \
    | python3 -I -c 'import re, sys
data, bad, i = sys.stdin.buffer.read(), [], 0
while i < len(data):   # git cat-file --batch: "<sha> commit <size>", the object, a newline
    nl = data.index(b"\n", i); sha, _, size = data[i:nl].split(); end = nl + 1 + int(size)
    obj = data[nl + 1:end]; enc = re.findall(rb"(?m)^encoding (.*)$", obj.partition(b"\n\n")[0])
    try: obj.decode("utf-8"); text = True
    except UnicodeDecodeError: text = False   # no header, or one git does not honour, over bytes that are not UTF-8
    named = enc[0].decode("latin-1") if enc else ""
    why = ("bytes that are not UTF-8" if not text else "more than one encoding header" if len(enc) > 1
           else f"encoding {named!r}" if enc and enc[0].lower() not in (b"utf-8", b"utf8") else "")
    if why: bad.append((sha.decode(), why))
    i = end + 1
for sha, e in bad: print(f"{sha}: commit object holds {e}; the secret scan reads UTF-8 only, commit it again as UTF-8")
sys.exit(1 if bad else 0)'
  echo "none"
else
  step "secret scan";            echo "gitleaks not installed (brew install gitleaks) — CI will still scan"
fi
if [ "${1:-}" != "--skip-app" ]; then
  step "app: typecheck + tests (PGlite)"
  (cd app && env -u STAGING_DATABASE_URL npm run typecheck && env -u STAGING_DATABASE_URL npm test)
fi
printf '\nprecheck passed — the sdd gate should pass on GitHub too.\n'
