---
id: REV-SDD-028
title: Revision v0.28 - change manifest (the agent merge path, SDD-MERGE-01; constitution v0.12 text)
date: 2026-12-07
status: package candidate 3 (review round 1 fixed: 6 medium, 12 low; review round 2 fixed: 3 medium, 4 low), for review rounds and Gate 1; not approved
derives_from: DEC-424, DEC-425, DEC-428, DEC-429, DEC-430 (the agent merge path), DEC-431 (baseline v0.10 accepted, D-078, D-079, proposals 1 to 11), DEC-362 (Demo leaves), DEC-359 (ordered lists, no dates), sdd/plan/ops/revision-agent-merge-path-draft.md revision 8
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/dec-391-hold-2026-12-06
---

# Revision v0.28 - the agent merge path

Baseline v0.10 (DEC-431) lets the agent account's pull requests merge on the required checks, except a dangerous pull request, which needs Stephen's approval on its head commit and which the agent then merges. It also widens the kit-off guard to every workflow file, makes an exempt author's exemption depend on each commit being that author's signed commit, and lets the runner merge by the same rule (D-078, D-079, D-077 amended). This revision states those decisions in the approved texts and plans their build as package SDD-MERGE-01. It applies section 2 of the merge draft (revision 8) and nothing beyond it, except the two plan verification rows named below.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.12, as text for Gate 1; it replaces the v0.11 text (DEC-360), which was never adopted. C-34: the register no longer names Demo; the evidence reviewer has no holder until Stephen names one; the dangerous pull request exception. C-37: the agent account's pull requests count as Stephen's except a dangerous pull request; auto-merge for a pull request that is not dangerous; the agent merges a dangerous pull request after Stephen's approval covers its head commit; two items added to the "never" list; the withdrawal sentence (DEC-429); Demo removed; the new paragraph "The agent merge path (v0.12)"; the exceptions hold while the kit is off. C-41: Stephen (and the evidence reviewer, when one is named) reviews the process. The adoption condition: the adoption row in pull request 2 | merge draft §2 row 1; DEC-424, DEC-425, DEC-429, DEC-362 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status amended by revision v0.28. Decision 2: the agent account's exemption and the dangerous set, auto-merge, the merge after Stephen's approval, Demo removed. Decision 3: the limits `dangerous_changes` and `foreign_commits`. Decision 4: CODEOWNERS without `@cyberskill-demo`; the code-owner rule is the backstop for `/.github/`. Consequences: the residual risks R-65 to R-68; the head fetch and full history of `review-evidence.yml`; Demo removed from the Write-role residual and from the gate's critical path (DEC-362) | merge draft §2 row 2; DEC-424, DEC-425, DEC-362 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.28 (derives from baseline v0.10, DEC-431). §2 role E: no holder since DEC-362. §2 permissions table: a dangerous merge request is granted or declined by S only. REQ-INB-04: S grants a dangerous merge. §15: AC-MOD-07, AC-INB-01, AC-RUN-01 and AC-91 amended; AC-MERGE-01 and AC-MERGE-02 added (in §32). REQ-KITOFF-03 covers every workflow file; REQ-KITOFF-05 excepts the agent account. REQ-INB-02: the kind `dangerous_merge`. REQ-RUN-01, REQ-RUN-02 and REQ-RUN-08: the runner opens and merges by the agent merge rule; its token rights. §17: one traceability row. New §32 (REQ-MERGE-01 to 03, AC-MERGE-01, AC-MERGE-02) and the "Decided for SPEC v0.28" paragraph | merge draft §2 row 3; DEC-424, DEC-425, DEC-428, DEC-430 |
| `sdd/plan/plan.md` | version 0.33. §1: the v0.28 package. §2: the delivery-controls row names a code owner other than the author and the agent merge rule. §6: row RUN-01 extended (the token of REQ-RUN-02); row MOD-07 extended for SDD-MERGE-01 (T-MERGE01-03); rows MERGE-01 and MERGE-02 added (see the note below). §23: the kit-off sentence. §23 Order: T-KITOFF01-04 needs a code owner other than its author. §24 Order (plan v0.33): v0.12 replaces v0.11; T-MERGE01-07 sets `agent_account`, `approval_optional_authors` and `enforcement.god_risks_from_dec`. New §31 (the agent merge path: what it changes, what exists, the mechanism, the state rule, the migrations, the order, the environments, the residual risks R-65 to R-70) | merge draft §2 row 4 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status amended by revision v0.28. Point 1: the login is the one `[roles] agent_account` names. Point 2: the kind `dangerous_merge`; `who_grants` names S; the subject is the head commit's SHA. Point 3: the grant record of `dangerous_merge`; the runner never grants or declines. Point 5: the runner opens a pull request, uses auto-merge, merges by the agent merge rule, and holds Contents write and Pull requests write only (Workflows write only on CyberSkill's own runner). Consequences: R-65, R-66, R-70 | merge draft §2 row 5; DEC-428, DEC-430 |
| `sdd/tasks/tasks.md` | version 0.33. §0 Judge QA: no holder until Stephen names one (DEC-362). §1 row "v0.28 package". §17: Demo's code-owner approval removed in two places; the agent merge rule added. New §42 SDD-MERGE-01 (T-MERGE01-01 to -11) with its authorization sentence and phase close. T-AGT01-01 and T-AGT01-02: the kind `dangerous_merge`. T-AGT01-02 adds the files of `who_grants` and `grant_request` to the dangerous set in its own pull request, and depends on T-MERGE01-07. T-RUN01-03: the runner's merge steps (plan §31 item 8), its token of REQ-RUN-02, the files of its grant check added to the dangerous set, and a dependency on T-MERGE01-07. T-RUN01-04: Workflows write only on CyberSkill's own runner. T-GOD02-07 (tasks v0.33): T-MERGE01-07 does its setup steps and sets `enforcement.god_risks_from_dec` to the v0.12 adoption row. §30 and §33 intros: Demo replaced by a code owner other than the author (DEC-362) | merge draft §2 row 6; DEC-424, DEC-425, DEC-362, DEC-428 |
| `docs/product/baseline-v0.10-draft.md`, `docs/product/baseline-v0.10.md` | accepted by DEC-431 before this package (subject sha256 6525847d499bcb600117860fc038eec2ed9526e035f351aa953c8489a78eb437, 437610 bytes); custody entry in `sdd/sdd.toml` (commit 73eb4a1ad, `[gate-change]`) | merge draft §2 row 7; DEC-431 |

Note on plan §6 rows MERGE-01 and MERGE-02: the merge draft's section 2 does not name them. The new criteria AC-MERGE-01 and AC-MERGE-02 need deciding checks, and tasks T-MERGE01-01, -02 and -11 name these rows as their deciding checks. They add no rule. Gate 1 confirms them (section 3, item 8).

Not changed: `sdd/plan/architecture.md`, every ADR other than ADR-007 and ADR-019, the baselines up to v0.9, `app/**`, `sdd/tools/**`, and every requirement, criterion, plan row and task not named above. Not changed in this package (track B of the merge draft; built in the pull request of T-MERGE01-08, with no Gate 1): `AGENTS.md`, `.github/CODEOWNERS`, `.claude/agents/*.md`, `docs/guide/*.md`, and the standing lines in `sdd/records/standing.md`. Each changed passage carries the mark "SPEC v0.28", "plan v0.33", "tasks v0.33", "v0.12" or "revision v0.28".

## 2. Order of steps (no dates; DEC-359)

1. An independent agent review of this package, then fixes until zero findings.
2. Gate 1 (one-person mode). Stephen confirms the items of section 3. Gate 1 approves the v0.12 text; v0.10 governs until the adoption row of step 4.
3. Pull request 1: T-MERGE01-01 to -06 and -11. T-MERGE01-10 part 1 (c) and (d) run before T-MERGE01-11 applies, and parts (a) and (b) after the merge. Then the ruleset read-back.
4. Pull request 2: T-MERGE01-07 and -08 and the adoption row of constitution v0.12, with Stephen's approval. An analyst session writes the adoption row from Stephen's words (C-35). T-MERGE01-07 sets `enforcement.god_risks_from_dec` to that row. v0.11 is never adopted. DEC-423 ends with this merge. The rule is in force from it.
5. T-MERGE01-09, then T-MERGE01-10 part 2.
6. SDD-AGT-01 and SDD-RUN-01 build to their changed rows. The runner merges nothing before the rule is in force.
7. The tag `baseline-v0.10-accepted` is Stephen's to create at the commit that records DEC-431 (open item baseline-v010-tag).

## 3. Gate 1 confirmations, each with the recommendation the text already carries

1. Where the departure from U-57 B lands: done. Baseline v0.10 was accepted by DEC-431 before this Gate 1.
2. The package key and scope: SDD-MERGE-01 with T-MERGE01-01 to -11, the kit-off guard (T-MERGE01-03) included.
3. Workflows write stays only on the token of CyberSkill's own runner under `cyberskill-agent`. A runner in another installation gets Contents write and Pull requests write, with no Workflows write (REQ-RUN-02, ADR-019 point 5).
4. The version numbers: constitution v0.12 and baseline v0.10 for this revision (named `yyyy.m.12` and `yyyy.m.10` only when the calver revision passes Gate 1 first). The GOD revision takes v0.13 and v0.11 and adopts its constitution only after v0.12.
5. A reading of DEC-429: "what the gate job runs from a pull request" means the files that decide what the gate runs, not every test and source file that it runs. Tests and source stay ordinary changes; the independent review is their control.
6. The files of the runner's grant check (T-RUN01-03) and of `who_grants` and `grant_request` (T-AGT01-02) are dangerous changes. Until those files exist, an added migration line that names `who_grants`, `grant_request`, `decline_request`, `request_grants`, `approval_requests`, `is_org_admin` or `org_admins` is dangerous; each task adds its own paths to `governed_paths.py` in its own pull request.
7. The exceptions of the agent account also hold while the kit is off. A dangerous pull request by the agent account needs Stephen's approval also while the kit is off.
8. Plan §6 rows MERGE-01 and MERGE-02 are added as the deciding checks of AC-MERGE-01 and AC-MERGE-02, beyond the merge draft's section 2 table.
9. AGENTS.md and the other track B files are not in this package; they change in the pull request of T-MERGE01-08.
10. Constitution v0.12 replaces v0.11 also for the GOD setup steps: T-MERGE01-07, in the pull request of the v0.12 adoption row, sets `[roles] agent_account`, `[review] approval_optional_authors` and `enforcement.god_risks_from_dec` (to that adoption row), so the AC-87 GOD-risks check starts there (plan §24 Order, T-GOD02-07, tasks v0.33).
11. An analyst session writes the v0.12 adoption row from Stephen's words (C-35), and it goes in pull request 2 together with the implementer tasks T-MERGE01-07 and -08.

## 4. History

- Candidate 1 (cc14779e9): the package (PRG-2905; session end PRG-2906). Candidate 2 (a831340ef): review round 1 fixed (6 medium, 12 low). Candidate 3: review round 2 fixed (3 medium, 4 low). No progress row records candidates 2 and 3 yet: `status.py` reads a row after the session:end row PRG-2906 as an open session, so the next analyst session writes that row.
