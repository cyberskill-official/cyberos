---
id: REC-SDD-001
kind: decision-log
append_only: true
derives_from: BASELINE-SDD-001 v0.1 (accepted subject sha256 7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e)
custody: commit e741369daa96e698db706ac29ae3113d29b4b94b, tag baseline-v0.1-accepted
owner: Stephen Cheng
---

# CyberOS decision log

Rules
- Append only. Never edit or delete an earlier entry; correct by appending a new entry that cites the one it corrects.
- Every entry names the human actor, the time as entered, the exact subject (hash or commit where one exists) and the evidence it rests on.
- Historical choices D-001–D-025 and U-01–U-06 are recorded inside the accepted baseline (§2) and are not duplicated here.
- Entries here are records of decisions already taken. They are not Gate 1, delivery acceptance, or authorization to implement, provision, spend or deploy unless the entry says so explicitly.
- This file is the source loaded once into SDD under D-018 / AC-19, with each entry's provenance preserved.

| ID | Time (Asia/Saigon; UTC where known) | Decision or event | Actor | Exact subject / evidence |
|---|---|---|---|---|
| DEC-001 | 2026-09-30 15:00:17 +07 (08:00:17Z) | Product Baseline v0.1 accepted for detailed engineering planning only ("A — Accept"). Not Gate 1; no implementation, provisioning, spending, commit, push, merge or deployment authorized by it. | Stephen Cheng | `docs/product/baseline.md` acceptance record; frozen subject 99,880 B sha256 `7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e`; whole file 102,259 B sha256 `9f2060930d2a419dd0647e859bc45d756b380f875c462d2c024801e4efbdca89` |
| DEC-002 | 2026-10-01 00:51 +07 | P02-2 recovery design selected: **A + B-lite with the Vercel Blob mirror** — PITR (7-day) on Small compute for the production database, content-addressed write-once attachments copied on bind to a private Vercel Blob store, daily logical export as off-Supabase insurance. Resolves the mirror-provider part of P02-3. P02-1 (treatment of late-detected logical corruption against the 1-hour target) remains open; costing uses interpretation (a) as a working assumption only. Selection is not spend authorization (P02-4 pending). | Stephen Cheng | Costed comparison in the planning conversation (prices captured 2026-09-30); recorded in `sdd/plan/plan.md` §PLAN-02 and ADR-004 |
| DEC-003 | 2026-10-01 00:56 +07 | P02-0 custody approach selected: **A — Git custody plus an organization-controlled second copy**, custodian Stephen Cheng unless delegated. | Stephen Cheng | Options and trade-offs in the planning conversation |
| DEC-004 | 2026-10-01 01:02 +07 (verified 18:03Z) | Repository `cyberskill-official/cyberos` changed from public to private by the owner before any custody push; verified via GitHub API (`isPrivate: true`, `disabled: false`). Side effect noted: public forks are split off by GitHub; two forks existed. | Stephen Cheng | GitHub API read 2026-09-30T18:03Z |
| DEC-005 | 2026-10-01 01:08 +07 | P02-0.2 sequencing selected: **A — custody now, SDD structure next**; toolkit-neutral layout approved: `docs/product/` (accepted record, frozen), `sdd/constitution.md`, `sdd/specs/sdd-first-gui/spec.md`, `sdd/plan/plan.md` + `sdd/plan/adr/`, `sdd/tasks/tasks.md`, `sdd/records/decisions.md`. Authorized execution of custody scope S1 (record + both external reviews), push, annotated tag and branch protection; second copy to be placed by Stephen. | Stephen Cheng | Planning conversation; layout table |
| DEC-006 | 2026-10-01 01:10–01:12 +07 (verified 18:13Z) | Custody executed. Commit `e741369daa96e698db706ac29ae3113d29b4b94b` (`record: custody of accepted Product Baseline v0.1`, author Stephen Cheng) containing exactly `docs/product/baseline.md`, `docs/product/baseline-review-claude.md`, `docs/product/baseline-review-cursor.md`; annotated tag `baseline-v0.1-accepted` (object `e8f5df8b57980ed3136b6cbcfb6f5922d68db300`); both pushed by Stephen; branch protection on `codex/sdd-product-discovery` set by Stephen (enforce_admins, force-push and deletion blocked). Remote blobs re-hashed after fetch and match; frozen subject extracted from the remote blob = 99,880 B `7f0bba0f…`. Housekeeping: one stale 0-byte `.git/index.lock` removed before staging. **Second copy (CyberSkill Workspace Drive) still pending.** | Stephen Cheng (push, protection); Claude (local staging, commit, verification) | `git ls-remote`, fetch + sha256, GitHub API reads at 18:13Z |
| DEC-007 | 2026-10-01 01:15 +07 | Stephen instructed: "continue until you need my manual work/decision" — authorization to author the SDD artifacts of the approved layout and commit them locally; pushes and any spend, provisioning, deployment or gate verdict remain Stephen's. Constitution v0.1 draft published for review at 01:13; **adoption pending**. | Stephen Cheng | Planning conversation |
