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
step "status, review-evidence, evidence, kit and release-note tests"; python3 -m unittest -q sdd/tools/test_status.py sdd/tools/test_review_evidence.py sdd/tools/test_archive_evidence.py sdd/tools/test_kit.py sdd/tools/test_release_notes.py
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
  step "secret scan (commit messages)"; git -C "$scan/r.git" log --format='%H%n%B' ${tip:+"${tip}..HEAD"} \
                                   | gitleaks stdin --no-banner --redact --exit-code 1 --config .github/gitleaks.toml --gitleaks-ignore-path "$scan" --ignore-gitleaks-allow
else
  step "secret scan";            echo "gitleaks not installed (brew install gitleaks) — CI will still scan"
fi
if [ "${1:-}" != "--skip-app" ]; then
  step "app: typecheck + tests (PGlite)"
  (cd app && env -u STAGING_DATABASE_URL npm run typecheck && env -u STAGING_DATABASE_URL npm test)
fi
printf '\nprecheck passed — the sdd gate should pass on GitHub too.\n'
