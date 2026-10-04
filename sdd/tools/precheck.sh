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
step "status, review-evidence, evidence and kit tests"; python3 -m unittest -q sdd/tools/test_status.py sdd/tools/test_review_evidence.py sdd/tools/test_archive_evidence.py sdd/tools/test_kit.py
step "dependency audit";         (cd app && npm audit --package-lock-only --audit-level=high)
if command -v gitleaks >/dev/null; then
  tip="$(python3 sdd/tools/sdd_config.py get repository.legacy_tip)"   # sdd/sdd.toml; CI mirrors it in LEGACY_TIP
  step "secret scan";            gitleaks git . --no-banner --redact --exit-code 1 ${tip:+--log-opts="${tip}..HEAD"}
else
  step "secret scan";            echo "gitleaks not installed (brew install gitleaks) — CI will still scan"
fi
if [ "${1:-}" != "--skip-app" ]; then
  step "app: typecheck + tests (PGlite)"
  (cd app && env -u STAGING_DATABASE_URL npm run typecheck && env -u STAGING_DATABASE_URL npm test)
fi
printf '\nprecheck passed — the sdd gate should pass on GitHub too.\n'
