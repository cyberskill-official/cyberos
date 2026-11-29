---
id: REV-SDD-026-OUTLINE
title: Revision after baseline v0.6 — scope outline before drafting (not the package)
date: 2026-11-29
status: outline; no approved file is changed; the package is drafted after batch 4 is answered
derives_from: DEC-341 (baseline v0.6 accepted, subject 422033b3…553d); docs/product/baseline-v0.6-draft.md §9 point 4 and §10; sdd/plan/ops/release-1-plan.md §3 step 1; sdd/plan/ops/questions-batch-4-2026-11-29.md
owner: Stephen Cheng (answers, adoption, Gate 1); Claude (analyst)
---

# Revision after baseline v0.6 — outline

This is the analyst's map of what the revision changes, so that batch 4 can be answered against it. It is not a
package and changes no approved file. The cut depends on batch 4 Q1: with its recommendation B, v0.26 carries the
first group below and v0.27 the second; with A, one revision v0.26 carries both.

## 1. Group 1 — the module core, the kit's off setting, the name

| File | Change | Baseline source |
|---|---|---|
| `sdd/constitution.md` (v0.11) | C-02: "Spec-Driven Delivery"; EVOLVE is the second module. C-06: the approver's export is refused while SDD is off. C-18: the module declaration and the publication stream for later modules. Header `derives_from` names v0.6. A sentence (C-37 or the standing register §7) that CyberOS does not use the kit's off setting (proposal 33) | DEC-331, D-046, D-047, D-048, U-50 A, D-064 |
| spec (new section) | The module core: declaration, the switch per installation and what off does (screens, jobs, reads and exports), publication of events and records; AC-MOD-01 to -07 restated as the spec's own; the sentences that call SDD the only module | D-046 to D-048 |
| spec (new section) | The kit's off setting: its key in `[kit]`, `gate` and `review-evidence` passing with the notice, the update job idle, the review rule kept for `sdd/sdd.toml` (except the setting alone), `sdd/kit.py` and the kit's workflows | D-064, proposals 33, 35 |
| ADRs (two new) | The module declaration and switch; the publication stream | draft §10 item 12 |
| plan | Sections for both; the state rule (DEC-248) for module on and off | draft §10 item 13 |
| tasks | Packages for the module core and the kit's off setting (ids by batch 4 Q2) | release plan §3 step 2 |
| `sdd/sdd.toml` and tools | `[kit]` off key; a CyberOS gate check that fails a configuration carrying it; the release tools only as the module core needs | D-064, draft §10 items 13b, 16 |

## 2. Group 2 — EVOLVE and the first release

| File | Change | Baseline source |
|---|---|---|
| `sdd/constitution.md` (v0.12, or v0.11 under Q1 A) | A session kind for the loop (what it writes, how it ends, the one merge slot); C-39 and C-26: the standing authorization (Q8); C-37 and C-36: the loop's bot account and whose approval merges a batch (Q4), the state branch, `evolve/` among the paths needing the agent review; C-33 and C-09: how a batch of fixes is accepted and who is named (Q5), C-16 (Q6); spending ceilings for CyberOS and the kill switch as Stephen's acts, the form that counts as his (Q3, Q7); C-08: a loop merge is no approval; C-21: D-022 for the loop; C-41: who gives a loop lesson its control; C-38: the loop's secrets; C-32, C-34: no GOD override of EVOLVE's guardrails, the loop's identity in the role register | draft §10 items 0 to 10 |
| spec (new section) | EVOLVE and the first release; AC-EVO-01 to -24 restated | D-049 to D-063 |
| ADRs (two new) | The EVOLVE package and its channel; the record schema and the delivery from CI to the installation | draft §10 item 12 |
| plan | The loop's states (running, paused, stopped), a connection and a copy's age under DEC-248; the plan choices of draft §9 point 4 (target branch in vietlott, step boundary, the key proxy, workflow files following a newer package, record schema and layout, pin file, kill switch's place, proof of origin, jobs per module, the release line) | D-049 to D-063 |
| tasks | Packages for the package and installer, the runner and records, the EVOLVE screens (ids by Q2) | release plan §3 step 2 |
| tools | The records tool accepts the loop's session kind and rows in every project with both modules; `repository.governed` gains `evolve`; `release_names.py` a fourth module `evolve`; a release workflow for the package | draft §10 items 13a, 14 to 16 |

Adoption in CyberOS and vietlott (rules files, state branch, ceilings, model versions, the D-022 statement) is records
and setup inputs, not approved text (draft §10 item 19; §9 point 5).

## 3. Choices that are the analyst's (stated in the package, open to review)

- The loop's session kind writes EVOLVE's records and, in SDD's records, open items, lessons and its session row; never
  a decision row or approved text; it ends with a session row like the other kinds.
- The plan choices of draft §9 point 4 are made in the plan, each with its reason, not asked.

## 4. Path

1. Batch 4 answered; its decision row recorded in an analyst session.
2. The package drafted on its own branch, as revision v0.25 was (`sdd/plan/ops/revision-v0.25.md`), with its change
   manifest `revision-v0.26.md` (and `revision-v0.27.md` under Q1 B).
3. Independent review rounds until none finds anything of medium or higher; reports stored with SHA256SUMS.
4. Stephen adopts the constitution text (C-31) and gives Gate 1 naming the package commit; only then does the branch
   merge and the packages get built.
5. `evolve-first-round` runs by hand before the EVOLVE revision is approved, after the D-022 statement (Q10).
