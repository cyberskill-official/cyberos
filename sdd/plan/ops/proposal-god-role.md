---
id: OPS-PROP-001
title: GOD role — recorded override of process rules (proposal)
status: PROPOSAL, ADOPTED THROUGH §0 STEPS 1–5 — step 1 baseline v0.2 accepted (DEC-046); step 2 constitution v0.2 adopted (DEC-047); steps 3–5 revision package a04a9795 reviewed by Demo and approved at Gate 1 (DEC-048, DEC-050, DEC-051); step 6 in progress — T-GOD-01 done (PRG-084/085), T-GOD-02 Gate 1 half done (PRG-089/090), Gate 2 half waits for SDD-GUI-04 (open item T-GOD-02-gate2); step 7 (GOD grant) only after Gate 2. The governing texts are now the approved files themselves; this annex is history and design rationale. Note: AC ids renumbered to AC-34/AC-35 because baseline §9 already defines AC-32/33.
derives_from: DEC-044 (design option A), baseline v0.1 §3–§4, CONST-SDD-001 v0.1, spec v0.1 §2/§6/§15
owner: Stephen Cheng (decision); Claude (draft, 2026-10-02)
---

# GOD role — proposal

**Intent (Stephen, DEC-044):** an additive organization-level role **GOD** with one or more holders — Stephen is the initial holder and may assign more people later — that can bypass *process* rules without deleting them. Every bypass is a recorded, visible, immutable **override**. Integrity rules are never overridable.

## 0. Adoption sequence (why a proposal and not an edit)

1. Stephen accepts **Baseline v0.2** (§1 below) — new frozen copy beside v0.1, new SHA-256, new custody tag `baseline-v0.2-accepted`. v0.1 stays byte-exact.
2. Stephen adopts **Constitution v0.2** (§2) under C-31.
3. Spec, plan and tasks get a new revision (§3–§4) → package Draft → Ready.
4. **Another member reviews that exact revision (C-11 as in force today)** — Stephen authored it, so he cannot self-review *this* one. After adoption, GOD may override C-11 on later subjects.
5. Stephen records Gate 1 on the exact commit.
6. Implementation (§5) by the implementer under DEC-041; Gate 2 on the exact delivery.
7. Stephen grants himself GOD in the GUI (the grant is itself a recorded decision); further holders are granted the same way, by S only.

## 1. Baseline v0.2 — deltas (old → new)

**§3, new paragraph after "AI has no admission, permission, approval or acceptance authority."**
> **GOD** is an organization-level role with one or more human holders; Stephen is the initial holder. Grants and revocations are recorded decisions made only by Stephen as organization owner (S); a holder cannot grant the role to others. A holder cannot delegate the role; it is never held by an AI, agent or service identity. GOD may bypass a *process rule* (listed in D-026) only by recording an **override**: actor, time, rule bypassed, exact subject digest, rationale. The override is an immutable decision shown wherever the bypassed evidence would have appeared. GOD cannot bypass an integrity rule: AI has no authority (D-004); decisions keep actor, time, verdict and immutable subject with coherent ordering (§4, AC-18); a missing approval is never reconstructed as fact (§4); accepted records stay in byte-exact custody (D-018). Membership stays necessary for content access, including for GOD.

**§2 decision record, new row**
> | D-026 | GOD role with recorded override of process rules: Gate 1 approval conditions, Gate 2 evidence sufficiency, own-contribution review (D-006), per-action authorization of agents, admission/membership prerequisites | Overrides are visible decisions, never silent; integrity rules excluded; one or more holders, Stephen first; granted and revoked only by S; revocable without rewriting history |

**D-009 remark** — old: `No waivers; human judgment required; …` → new: `No waivers except a recorded GOD override (D-026); human judgment required; …`

**§3 U-04 paragraph, last sentence** — old: `Both human gates and own-contribution review remain unchanged.` → new: `Both human gates and own-contribution review remain unchanged except by a recorded GOD override (D-026).`

**§4 Gate 1 paragraph** — after `Missing or unresolved contribution attribution blocks approval.` add: `A recorded GOD override (D-026) may stand in for the other-member review or a readiness condition; the verdict still names the override.`

**§4 Gate 2 paragraph** — old: `There is no waiver route.` → new: `There is no waiver route other than a recorded GOD override (D-026), which is shown with the acceptance.`

**§9 AC-16** — old: `No exception action bypasses them.` → new: `No exception action bypasses them except a recorded GOD override (D-026), which is displayed with the acceptance.`

**§10 U-06 A** — after `approver contribution requires another member's review of the exact subject.` add: `or a recorded GOD override (D-026).`

## 2. Constitution v0.2 — deltas

New clauses:
- **C-05a** GOD is an organization-level role with one or more human holders, Stephen being the first; granted and revoked only by S (DEC-045); non-delegable; never an AI or service identity. Each override names the individual holder who recorded it. [D-026]
- **C-32** A GOD override is an explicit, recorded, immutable decision (actor, time, rule, exact subject digest, rationale) displayed wherever the bypassed evidence would appear. It applies only to process rules: C-10 gate conditions, C-11 review, C-12 evidence sufficiency, C-26 per-action authorization, admission/membership prerequisites under C-06. It never applies to C-08, C-14, C-17 or C-30, never grants content access without membership (C-07), never reconstructs a missing approval, and is revocable without rewriting history. [D-026]

Amended clauses (append only):
- **C-11** … `the approver retains the verdict` → add `; a recorded GOD override (C-32) may stand in for that review.`
- **C-12** … `There is no waiver route.` → `There is no waiver route other than a recorded GOD override (C-32).`
- **C-26** … `that needs explicit authorization for the specific action and scope` → add `, or a standing authorization recorded by GOD (C-32) naming the scope.`
- Header `version: 0.2`, status line, traceability row `C-05a, C-32 | D-026`.

## 3. Specification revision — deltas

- §2 actor table, new row: **G — GOD** | Organization-level override role (Stephen); records overrides of process rules; no content access without membership | D-026, C-05a, C-32.
- §2 permission matrix, new rows: `Grant/revoke GOD` S ✔ only (a GOD holder cannot); `Record GOD override` G ✔ only, note "visible decision; integrity rules excluded [C-32]".
- **REQ-ACC-05 (B)** GOD may have several holders; grants and revocations are recorded decisions by S only; revocation governs subsequent actions only and never rewrites overrides already recorded by that holder. [D-026]
- **REQ-J05-04 (B)** A GOD override is recorded with rule identifier, exact subject digest and non-empty rationale, and is displayed on the revision, the package, the delivery and the project home with a running count; it may stand in for the RV review (AC-10), a Gate 1 readiness condition (AC-09) or Gate 2 evidence sufficiency (AC-16); it never substitutes for actor identity, subject digest or ordering checks (AC-18). [D-026, C-32]
- §6 contract, new row: `Record GOD override` | current GOD holder; exact subject digest; rule id from the closed list; rationale | one immutable override record referenced by the later verdict.
- §6 Gate 1 and Gate 2 rows: `RV review present when A contributed` → `… or a GOD override for C-11 recorded on this subject`.
- §13 UI state: "overridden" badge text `approved — <rule> overridden by GOD (<time>)`.
- §15: AC-09, AC-10, AC-16 gain `or a recorded GOD override (REQ-J05-04)`; new **AC-34** "Every override is visible on revision, package, delivery and project home with actor, time, rule, subject and rationale; none is silent" and **AC-35** "An override cannot be recorded by a non-holder, by an AI/service identity, against a mismatched subject digest, or for an integrity rule".

## 4. Tasks revision — deltas

- **T-GOD-01** Role grant/revoke, override record and closed rule list; deciding checks AC-34, AC-35 (incl. RLS and anon/service probes on the staging branch).
- **T-GOD-02** Gate 1 / RV / Gate 2 functions accept an override id in place of the C-11 review or readiness condition; display on all four screens; race test: override + supersession ordering (AC-18).
- §1 readiness checklist: add "override list rendered; integrity-rule exclusion tested".

## 5. Implementation design (after renewed Gate 1; not authorized by this proposal)

- Migration `0013_god_role_overrides.sql`: `god_holders(user_id, granted_by, granted_at, revoked_at)`; `overrides(id, project_id, rule_id, subject_sha256, actor_id, rationale, created_at)` append-only; `is_current_god(uid)`; `record_override(p_actor, p_project, p_rule, p_subject_sha256, p_rationale)` with the closed rule list `{C-10, C-11, C-12, C-26, C-06-membership}`; `review_revision` keeps line 207 (GOD is not a reviewer — an override is a different record); `gate1_approve` line 240 accepts an override on the same digest; Gate 2 acceptance likewise; EXECUTE grants per 0012 (service_role only).
- UI: override panel on the revision view (rule picker, rationale required), badges on package/project home, count on project home.
- `sdd/tools/status.py`: new token `override:<rule>` in records; arrival report lists overrides.
- Tests: AC-34/AC-35 route-level + staging-branch probes.

## 6. AGENTS.md — one added rule

> A GOD override is a human action recorded in the GUI or the decision log. Agents never invoke, assume or anticipate one; the per-action authorization rule stands unless a recorded standing authorization (C-32) names the scope.

## 7. Resolved inputs

- **OI-GOD-1 = (a)** — only S grants and revokes GOD (DEC-045). Holders cannot propagate the role.

## 8. What this proposal does not do

Does not delete any rule; does not change the first Gate 1 (DEC-039); does not touch the frozen v0.1 baseline; does not authorize implementation, migration, spend or deployment; does not let an override reconstruct evidence or rewrite history.

## Change log

| Date | Change | By |
|---|---|---|
| 2026-10-03 | Status line updated to the adoption state reached (DEC-046, DEC-047, DEC-051; PRG-084…090); §6 rule added to AGENTS.md this day | Claude (analyst), SDD process audit |
