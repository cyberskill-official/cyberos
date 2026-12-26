#!/usr/bin/env bash
# Local rehearsal of the sdd gate before a push (PLAN-RW-001; Stephen's choice B, 2026-10-04): same checks as
# .github/workflows/sdd-gate.yml, minutes faster, no Docker. Tests always run on in-process PGlite here —
# STAGING_DATABASE_URL is cleared so a local rehearsal never touches the staging branch.
# Usage: sdd/tools/precheck.sh [--skip-app] [--allow-partial]
# Semgrep and gitleaks are checked first (REC-AUDIT-004 F-069): one that is installed but cannot run, or is not the
# version the gate pins, fails; one that is missing stops the rehearsal with exit 2 before anything runs, unless
# --allow-partial, which runs the rest and ends "precheck passed (partial: …)". SEMGREP and GITLEAKS name the commands.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
step() { printf '\n== %s ==\n' "$1"; }
SKIP_APP=no; ALLOW_PARTIAL=no
for a in "$@"; do
  case "$a" in
    --skip-app) SKIP_APP=yes ;;
    --allow-partial) ALLOW_PARTIAL=yes ;;
    *) echo "usage: sdd/tools/precheck.sh [--skip-app] [--allow-partial]"; exit 2 ;;
  esac
done
gate=.github/workflows/sdd-gate.yml   # the versions the gate pins, read from the workflow so the two cannot drift
SEMGREP_VERSION="$(sed -n 's/^ *SEMGREP_VERSION: *\([0-9.]*\).*/\1/p' "$gate" | head -1)"
GITLEAKS_VERSION="$(sed -n 's/^ *GITLEAKS_VERSION: *\([0-9.]*\).*/\1/p' "$gate" | head -1)"
cache="${SDD_TOOLS_CACHE:-$HOME/.cache/sdd}"   # where sdd/tools/setup_scanners.sh installs the pinned versions
cached() { [ -x "$2" ] && echo "$2" || echo "$1"; }   # the cache holds exactly the pinned version, so it comes before PATH
SEMGREP="${SEMGREP:-$(cached semgrep "$cache/semgrep-$SEMGREP_VERSION/bin/semgrep")}"; GITLEAKS="${GITLEAKS:-$(cached gitleaks "$cache/gitleaks-$GITLEAKS_VERSION/gitleaks")}"
skipped=()
scanner() {   # <name> <command> <pinned version> <version arguments…>: 0 = run it, 1 = missing
  local name="$1" cmd="$2" pin="$3" v; shift 3
  if ! command -v "$cmd" >/dev/null 2>&1; then skipped+=("$name"); return 1; fi
  if ! v="$("$cmd" "$@" 2>&1)"; then printf '%s exists but cannot run (%s): %s\n' "$name" "$cmd" "$v"; exit 1; fi
  v="$(printf '%s\n' "$v" | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+' | head -1 || true)"
  if [ "$v" != "$pin" ]; then
    printf "%s %s is not the gate's %s (%s) — run sdd/tools/setup_scanners.sh\n" "$name" "${v:-(no version)}" "$pin" "$gate"
    [ "$ALLOW_PARTIAL" = yes ] || exit 1
    skipped+=("$name $v")
  fi
  return 0
}
step "scanners (the gate's versions)"
if scanner semgrep "$SEMGREP" "$SEMGREP_VERSION" --version; then HAVE_SEMGREP=yes; else HAVE_SEMGREP=no; fi
if scanner gitleaks "$GITLEAKS" "$GITLEAKS_VERSION" version; then HAVE_GITLEAKS=yes; else HAVE_GITLEAKS=no; fi
if [ "${#skipped[@]}" -gt 0 ] && [ "$ALLOW_PARTIAL" != yes ]; then
  printf 'not run: %s (semgrep %s, gitleaks %s) — run sdd/tools/setup_scanners.sh once on this machine, or rerun with --allow-partial for a partial rehearsal\n' \
    "$(IFS=,; echo "${skipped[*]}")" "$SEMGREP_VERSION" "$GITLEAKS_VERSION"
  exit 2
fi
echo "semgrep: $HAVE_SEMGREP, gitleaks: $HAVE_GITLEAKS"
if [ "${SDD_PRECHECK_PREFLIGHT_ONLY:-}" = 1 ]; then exit 0; fi   # fixture tests stop here, so a rehearsal never runs itself
step "no backup files";          # T-QUAL01-03: backups are never ignored, so a stray one shows here and in git status
backups="$(find . -path ./.git -prune -o -name node_modules -prune -o -type f \( -name '*.bak' -o -name '*.bak[0-9]*' \) -print)"
if [ -n "$backups" ]; then printf '%s\n' "$backups"; echo "backup files in the tree — delete them (REC-AUDIT-002 F-12)"; exit 1; fi
echo "none"
step "no ignored source file";   # LSN-002: an unanchored ignore rule once hid a page, its actions and its API route from git
roots=(app/src app/supabase app/tests app/connector app/e2e app/generation app/scripts sdd docs .github)
# tool output that is meant to be ignored: Finder files, Python caches, the Supabase CLI's temp dir, Vitest's reports
ignored="$(git ls-files --others --ignored --exclude-standard --directory -- "${roots[@]}" \
  | grep -Ev '(^|/)\.DS_Store$|(^|/)__pycache__/$|^app/supabase/\.temp/$|^app/tests/reports/[^/]+\.json$' || true)"
if [ -n "$ignored" ]; then printf '%s\n' "$ignored"; echo "an ignore rule hides these source paths from git: anchor the rule to the output it is meant for (LSN-002)"; exit 1; fi
echo "none"
if [ -d _incoming ]; then        # LSN-016, LSN-020: a hand-over is checked by its bytes and against the current branch
  step "_incoming hand-over: SHA-256 and diff against the branch"
  find _incoming -type f -print0 | sort -z | while IFS= read -r -d '' f; do
    shasum -a 256 "$f"; target="${f#_incoming/}"
    if [ -e "$target" ]; then git diff --no-index --stat -- "$target" "$f" || true; else echo "  new file: $target"; fi
  done
  echo "compare each SHA-256 with the one the sending session recorded, and review each diff before moving a file (LSN-016, LSN-020)"
fi
step "governed paths";           # DEC-116: against the working branch, as the gate compares a pull request with its base
# The working branch has the names implementation.branch and implementation.branch_aliases. This step uses the first
# name whose origin/<name> resolves, else the first name. More than one resolved ref can be a stale ref of the old name
# after the rename on GitHub, so the step warns (review 6074616562, M2)
names="$(python3 sdd/tools/sdd_config.py branches)"
working="$(printf '%s\n' "$names" | head -n 1)"; found=""; held=0
while IFS= read -r name; do
  if [ -n "$name" ] && git rev-parse -q --verify "refs/remotes/origin/$name^{commit}" >/dev/null; then
    held=$((held + 1)); if [ -z "$found" ]; then found="$name"; fi
  fi
done <<< "$names"
if [ -n "$found" ]; then working="$found"; fi
if [ "$held" -gt 1 ]; then echo "warning: origin/<name> resolves for more than one name of the working branch. This step uses origin/$working. If GitHub has renamed the branch, run git fetch --prune origin to remove the stale ref"; fi
base="$(git merge-base HEAD "refs/remotes/origin/$working" 2>/dev/null || true)"
# no base (no origin/<branch> here): governed_paths checks every file of HEAD against HEAD's list (REC-AUDIT-005 class 5)
if [ -z "$base" ]; then echo "notice: no merge base with origin/$working: checking every file of HEAD (run git fetch origin $working to compare as the gate does)"; fi
python3 sdd/tools/governed_paths.py --base "$base"
step "records check";            python3 sdd/tools/status.py --check | tail -2
step "generated status blocks";  python3 sdd/tools/sdd_docs.py --check
step "stored test reports";      python3 sdd/tools/archive_evidence.py verify   # ADR-007 §8, T-EVID01-02
step "status, review-evidence, evidence, kit, release-note, kit-install, kit-release, sdd-release, org-alert, update-workflow, ste-check and governed-path tests (four groups at once)"
SDD_TEST_SHARD=0/2 python3 -m unittest -q sdd/tools/test_status.py & t1=$!   # test_status.py in two slices (test_status.shard)
python3 -m unittest -q sdd/tools/test_kit.py & t2=$!
python3 -m unittest -q sdd/tools/test_governed_paths.py & t3=$!
SDD_TEST_SHARD=1/2 python3 -m unittest -q sdd/tools/test_status.py sdd/tools/test_review_evidence.py sdd/tools/test_archive_evidence.py sdd/tools/test_audit_exception.py sdd/tools/test_release_notes.py sdd/tools/test_release_names.py sdd/tools/test_kit_install.py sdd/tools/test_kit_release.py sdd/tools/test_sdd_release.py sdd/tools/test_org_alert.py || bad=1
for t in "$t1" "$t2" "$t3"; do wait "$t" || bad=1; done
if [ -n "${bad:-}" ]; then echo "a tool-test group failed (output above)"; exit 1; fi
step "dependency audit";         python3 -I sdd/tools/audit_exception.py   # PRG-2094: one named, expiring exception
step "ESLint (warnings fail)";   (cd app && npm run lint)
step "schema snapshot current";  (cd app && npm run --silent schema:check)   # stale → npm run schema:snapshot
if [ "$HAVE_SEMGREP" = yes ]; then   # same rules and command as the gate; its version was checked above
  step "Semgrep";                "$SEMGREP" scan --metrics=off --error --disable-version-check --disable-nosem --quiet \
    --config .github/semgrep.yml --config p/typescript --config p/react --config p/nextjs --config p/secrets \
    --config p/python app sdd/tools
fi
if [ "$HAVE_GITLEAKS" = yes ]; then
  tip="$(python3 sdd/tools/sdd_config.py get repository.legacy_tip)"   # sdd/sdd.toml; CI reads it the same way
  # as in CI (nit d, review 6059142156): a bare clone, .github/gitleaks.toml, no gitleaks:allow, merges' own diffs
  scan="$(mktemp -d)"; trap 'rm -rf "$scan"' EXIT   # nit e, review 6063180672: the temporary clone goes on exit
  git clone -q --bare --no-local . "$scan/r.git"; mkdir -p "$scan/r.git/info"; printf '* diff\n' > "$scan/r.git/info/attributes"
  step "secret scan";            "$GITLEAKS" git "$scan/r.git" --no-banner --redact --exit-code 1 --config .github/gitleaks.toml \
                                   --gitleaks-ignore-path "$scan" --ignore-gitleaks-allow --log-opts="--diff-merges=first-parent ${tip:+${tip}..}HEAD"
  # raw commit objects (every header and the message) and file names, after 101,000 bytes of fixed text so no
  # file-type sniff skips the stream (V-L1, V-L4; L2, review 6066329394)
  step "secret scan (commit objects, file names)"
  { printf '%0999d\n' $(seq 101)
    git -C "$scan/r.git" rev-list ${tip:+"${tip}.."}HEAD | git -C "$scan/r.git" cat-file --batch
    git -C "$scan/r.git" log --diff-merges=first-parent --name-only --format='%H%n%an <%ae>%n%cn <%ce>%n%B' ${tip:+"${tip}..HEAD"}; } \
    | "$GITLEAKS" stdin --no-banner --redact --exit-code 1 --config .github/gitleaks.toml --gitleaks-ignore-path "$scan" --ignore-gitleaks-allow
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
fi
if [ "$SKIP_APP" != yes ]; then
  step "app: typecheck + tests (PGlite)"
  (cd app && env -u STAGING_DATABASE_URL npm run typecheck && env -u STAGING_DATABASE_URL npm test)
else
  skipped+=("app typecheck and tests (--skip-app)")   # REC-AUDIT-005 tools-ci-2#0: a skipped step is no full pass
fi
if [ "${#skipped[@]}" -gt 0 ]; then
  # the gate runs the app checks only when the change touches the app, so this line does not promise that it runs them
  printf '\nprecheck passed (partial: %s not run here) - this is not a full rehearsal of the gate.\n' "$(IFS=,; echo "${skipped[*]}")"
else
  # sm-audit-lows (precheck wording): a pass here is no promise for the gate. CI has no session lock, and it reads the base
  # branch, which a clone without origin/<branch> cannot do (audit-2026-11-10 state machines, local precheck run)
  printf '\n%s\n' 'precheck passed - every step of the gate that runs here passed. The gate on GitHub can still fail on what it alone reads (no local session lock, the base branch).'
fi
