---
id: REC-SEC-001
kind: security-triage-record
title: Legacy history secret-scan findings — triage
date: 2026-10-04
status: dated record; closes open item legacy-secret-triage (PRG-179)
scope: gitleaks 8.30.1 over the full history of impl/first-wave (1,182 commits), findings below the legacy tip 8ea47c62 (CyberOS v1, 2026-04 … 2026-07); the SDD-era range 8ea47c62..HEAD is clean and is scanned on every pull request by the sdd gate
method: each finding's line was read at its commit with every token of 16+ characters masked (length, first 4 characters, placeholder hint) — no secret value was printed, stored or transmitted
author: Claude (analyst); decision on the result: none needed unless Stephen disagrees with a classification
---

# Legacy secret-scan findings — triage (2026-10-04)

44 findings in 31 locations; **none is a live credential**. Every one is a documented example, a placeholder, a test fixture or a scanner false positive.

| Rule | Where (legacy paths) | Count | What it is | Live? |
|---|---|---|---|---|
| generic-api-key | `docs/status/data/**/*.js` (FR-/TASK- AI-001, AUTH-001, AUTH-006, OBS-004) | 17 | the JavaScript identifier `window.CS_SPEC` at the start of generated status pages — not a value | no — false positive |
| generic-api-key | `tools/install/check-secrets.sh`, `tools/install/tests/test_secret_scan.sh` | 3 | AWS's published documentation example secret key (`wJalrXUtnFEMI/K7MDENG/bPxRfiCY…`) with its last four characters altered — 36 of 40 characters identical — used as a fixture to test the legacy secret scanner | no — public example |
| generic-api-key | `docs/feature-requests/**` (AUTH-001, AUTH-006, AI-001, OBS-004, CHAT-005, CHAT-011, AI-003) | 13 | example idempotency keys, ULIDs (`01HZ…`), patterned dedup keys (`f1a2…`, `a2b3…`, `b3c4…`), `abc123def456...`, actor names in sample JSON | no — documentation examples |
| generic-api-key | `docs/feature-requests/auth/FR-AUTH-108-…md` | 1 | a 62-character truncated sample token in a response example | no — documentation example |
| generic-api-key | `runtime/tests/denylist/test_denylist.py` | 1 | a placeholder `API_…` string in a denylist test | no — test fixture |
| generic-api-key | `.env.example` (legacy) | 1 | a variable name with an empty value | no — no value |
| jwt | `docs/status/data/**/FR-AUTH-004.js`, `TASK-AUTH-004.js` | 3 | a sample token response whose header names `kid: "01HZK..."` (elided) | no — documentation example |
| curl-auth-header | `tools/install/mcp/README.md`, `tools/install/tests/test_install_portability.sh` | 2 | `curl -s localhost:8799/healthz` and a local test call | no — false positive |
| private-key | `services/email/src/dkim/keystore.rs` | 1 | a deterministic placeholder PEM built from `"B".repeat(1600)` in a "slice 1" unit-test helper | no — placeholder |

Result: nothing to rotate. The legacy history stays as it is (rewriting it would be destructive and is not needed). Future scans: the sdd gate scans 8ea47c62..HEAD on every pull request; a full-history scan would show these same 44 known false positives.
