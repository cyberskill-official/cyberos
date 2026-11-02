---
id: REV-SDD-009
title: Revision v0.9 — change manifest and review guide (package candidate 1)
date: 2026-10-18
status: draft package for readiness, RV9 and Gate 1; not adopted, reviewed or approved
derives_from: DEC-153, DEC-154, DEC-155; SDD evaluation (PRG-1031); baseline v0.2 D-004, D-011
owner: Stephen Cheng (Gate 1); Claude (analyst, draft); Demo (RV9)
---

# Revision v0.9 — the SDD pilot release

Revision v0.9 adds one work package, SDD-PILOT-01, so a real change can go from need to Gate 2 in the GUI with no SQL, console or hand-written JSON step (DEC-153), and states the result-file import DEC-154 decided. The constitution and the baseline are unchanged.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.6; REQ-SCOPE-04 names the own-format import as in scope; new REQ-J01-05, REQ-J02-06, REQ-J03-05 to -07, REQ-J05-06, REQ-J05-07, REQ-HND-04, REQ-TRC-01, REQ-UI-02, REQ-OPS-04; AC-47 to AC-56; one traceability row | DEC-153, DEC-154; evaluation A1 to A10 |
| `sdd/plan/plan.md` | version 0.9; §11 the pilot release, the `sdd-result/1` schema, the order of work | DEC-154; evaluation |
| `sdd/tasks/tasks.md` | version 0.9; §21 SDD-PILOT-01, tasks T-PILOT01-01 to -10 | DEC-153 |

Not changed: `sdd/constitution.md` (v0.7), `sdd/plan/architecture.md`, `sdd/plan/adr/**`, the baselines. AC-43 stays unallocated.

## 2. Spec debt paid

- spec-debt-DEC-154: REQ-SCOPE-04 and REQ-J05-06 state the narrow import of SDD's own result file into the human-operated form (D-011 kept; no agent credential).

## 3. What the reviewer should examine (RV9, Demo)

1. Each new requirement and criterion against DEC-153, DEC-154 and the evaluation's A1 to A10: nothing more and nothing less is decided. In particular, that REQ-J05-06 keeps D-011 (a person submits) and does not reopen general result import.
2. That AC-47 to AC-56 are testable as written, and that each task in §21 names the criterion that decides it.
3. That REQ-J03-06 (resolvable findings) does not weaken C-11: an unresolved blocking finding still blocks Gate 1, and only its raiser or the approver resolves it.
4. That REQ-OPS-04 does not authorize a deployment by itself (DEC-118: the preview needs its own authorization).
5. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (demo-own-hash-run, DEC-147).

## 4. Path to governing

1. Readiness: Stephen reads this annex and the diff against `impl/first-wave`.
2. C-11 review RV9 by Demo at C-36 depth, with the hashes run by the reviewer.
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-PILOT-01.
4. Merge; then SDD-PILOT-01 is implemented in batches (plan §11).

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate and clears with the verdict.

## 5. Package candidate 1 (2026-10-18)

Commit `7d66c364247ff4053a421781496c4e75ecc20f21` on `rev/v0.9-2026-10-18`, from `impl/first-wave` f0d3a3ea. Subject SHA-256 at that commit (RV9 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.7) | `6f5709f55d8cd31b4441babdd2c2371e9b7cb11c34cd8651ebd5c6dd6aa6075c` |
| `sdd/specs/sdd-first-gui/spec.md` | `e507cac3e9443f4fa9b425bdfe01fbc6f29ec891f38492ca29585cf0fa9bfc33` |
| `sdd/plan/plan.md` | `37c6479713d583c31803fed498f732ab66395541e785fdde05af5abcea6561b1` |
| `sdd/plan/architecture.md` (unchanged) | `2f52906bed901e9896d4b91fcba46f60359d544b719516f0ce3396c57c1e5029` |
| `sdd/tasks/tasks.md` | `c26cb46bf311cefc158a776977deb21b8ecbc5467b2ddc179b54ee7cd84fbe51` |
