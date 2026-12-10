---
id: OPS-BOOTSTRAP-LOADER
title: Bootstrap loader — design note (T-READY01-02, AC-19; DEC-208)
date: 2026-11-03
status: working note of the implementer session; not an approved subject
owner: Claude (implementer, DEC-041); Stephen Cheng (S, runs the load)
---

# Bootstrap loader

AC-19 (spec §15): "Loader and provenance rules demonstrated with isolated records before release acceptance; actual seed loaded once and verified in GUI before handover; drafts and unevidenced verdicts cannot become approved" — REQ-SRC-07 (4) load this product's seed, decisions, tasks and evidenced approvals once, preserving original actors and times; (5) verify content, relationships, attachments and provenance in the GUI, with safe idempotent retry. DEC-208 chose a dedicated loader; DEC-219 keeps it out of the release archive (CyberOS-only).

T-READY01-02 is the **demonstration with isolated records** (synthetic bundle, PGlite and staging). The **actual** load is T-SETUP01-02 (AC-19 actual), after SETUP-01, verified by Demo and Stephen (DEC-217).

## 1. Why a new transition

Every existing transition stamps `now()` and the caller as actor, and the gate functions re-check readiness, reviews and the current approver at call time. The seed's facts happened weeks ago, outside SDD, under rules recorded in the logs (REQ-SRC-07 (1)). Replaying them through the transitions would re-date them and could refuse them for rules that did not exist then. Importing them as claims (0093) would leave them non-authoritative. So: one S-only transition that writes the rows directly, keeps the recorded actors and times, and writes a provenance row for every row it creates.

## 2. Seed bundle (`sdd-seed/1`, JSON)

Built by `sdd/tools/seed_bundle.py` from `sdd/records` and git at one commit (with T-SETUP01-02); deterministic. The bundle digest is `canonical_sha256` as the database computes it over the bundle (shown on the admin panel). Times are ISO 8601 with Z or an offset; the records' own form `2026-10-01 03:18 +07` is read as written.

```
{ "schema": "sdd-seed/1", "source_commit": "<40-hex>",
  "project": { "name": "...", "created_at": "<time>", "created_by": "<email>",
               "approver": "<email>" | { "email": "<email>", "from": "<time>", "source": "DEC-…" },
               "members": [ "<email>" | { "email": "<email>", "from": "<time>", "source": "DEC-…|PRG-…" }, … ],
               "evidence_reviewer": { "email": "<email>", "at": "<time>", "by": "<S email>", "source": "DEC-…" } },
  "packages": [ { "key": "SDD-GUI-01", "title": "...",
      "revisions": [ { "rev": 1, "predecessor": null | <rev>, "created_at": "<time>", "created_by": "<email>", "content": { ...package_revisions.content shape... },
          "approved_subject": { "commit": "<40-hex>", "files": { "<path>": "<sha256>" } },
          "contributions": [ { "human": "<email>", "kind": "authored|applied|directed", "agent_label": null, "source": "DEC-…|PRG-…" } ],
          "reviews": [ { "reviewer": "<email>", "examined": "...", "blocking": 0, "findings": [ … ], "at": "<time>", "source": "DEC-…|review id",
                         "resolutions": [ { "seq": 1, "by": "<email>", "at": "<time>", "resolution": "...", "source": "DEC-…" } ] } ],
          "gate1": { "verdict": "approve", "actor": "<email>", "at": "<ts>", "rationale": "...", "source": "DEC-…" } | null } ],
      "gate2": [ { "verdict": "accept", "actor": "<email>", "at": "<ts>", "source": "DEC-207",
          "delivery": { "title": "...", "commit": "<40-hex>", "manifest_sha256": "<64-hex>", "submitter": "<email>", "submitted_at": "<time>",
                        "declarations": [ { "human": "<email>", "role": "contributor|operator", "agent_label": "..." } ] },
          "evidence": [ { "criterion_id": "AC-..", "result": "pass", "summary": "...", "check_ref": "...", "report_sha256": "<64-hex>" } ],
          "assessments": [ { "criterion_id": "AC-..", "verdict": "satisfied", "rationale": "...", "at": "<time>", "source": "DEC-204" } ],
          "generated_scope": { "applies": false, "condition": "not_applicable", "coverage_version": "<64-hex>", "changed_units": [ … ] },
          "review": { "reviewer": "<email>", "examined": "...", "at": "<time>", "source": "DEC-204" } } ] } ],
  "tasks": [ { "id": "T-…", "package": "SDD-…", "status": "reported complete|…", "note": "...", "at": "<time>", "by": "<email>", "source": "PRG-…" } ] }
```

Tasks are carried as progress reports with their completion and binding rows (progress is reported, never accepted).

Optional fields (0101): a member's or the approver's `from` is when they joined or were assigned; without it, the project's `created_at`. The loader dates a contribution by its revision's `created_at`. A member's `from` must be no later than the `created_at` of each revision they contribute to. If it is later, the joining-date check refuses the load (pr438-review-lows L1). A review's `resolutions` are the recorded resolutions of its findings, `seq` numbered as the product numbers them (`review_findings_of`: the listed findings in order, then one per blocking finding stated by count only). Two assessments of one criterion at the same instant are refused however the time is written.

## 3. Rules the transition enforces (`bootstrap_load(p_bundle, p_actor, p_request_id)`)

1. **S only, service role only**: the actor is a current org admin (S); executable by `service_role`, no client grant (as every transition since 0013).
2. **Once**: the first successful load closes the step. The same bundle digest again returns the recorded result and writes nothing (safe retry); a different digest after a load is refused (`ERR_CONFLICT: seed already loaded`). One transaction: a refusal anywhere writes nothing.
3. **Original actors and times**: every row takes the actor and time from the bundle; each actor email must be an existing admitted user, else refused naming the email (no user is created by the loader). Memberships and the approver assignment start at their `from` (not before the project, not in the future); the approver is not assigned, nor the evidence reviewer designated, before that person joined; no loaded row is dated before its actor joined (S's designation of the evidence reviewer aside: S acts there as org admin), and no decision before the approver was assigned.
4. **Drafts never approved**: a revision without `gate1` is loaded as `draft`; `current_approved_revision` is set only from a revision whose `gate1.verdict = approve`.
5. **No unevidenced verdict**, as the gate transitions require it: a Gate 1 approve is by the designated approver, on ready content with a declared contribution, with no unresolved blocking finding (as `gate1_approve` since 0083: a resolution is by the member who raised the finding or the approver, dated after its review, and for a blocking finding not after the approval; a non-blocking one may be resolved later), and with another member's review dated by the approval when the approver contributed, replacing the current approved revision directly; a Gate 2 accept is by the designated approver, on the revision current at its time, with a delivery manifest digest, declarations, passing evidence with a report digest for exactly the revision's criteria, a review by a member who is neither approver, submitter nor declared, the designated evidence reviewer's satisfied assessment of every criterion between delivery and verdict, generated scope not applicable against an inventory version, and the product's own `acceptance_blockers_unscoped` empty. Otherwise the whole load is refused naming the verdict's source, so a bad seed is fixed in the records, not half-loaded.
6. **Provenance for every row**: `bootstrap_provenance (row_table, row_id, source_ref, original_actor, original_at, bundle_sha256, loaded_by, loaded_at)`, append-only (immutability trigger as 0064), readable by members of the project for its rows and by S.
7. **Content digests**: each revision's `content_sha256` is `canonical_sha256(content)` as `create_revision` computes it; the approved subject's git commit and file hashes stay in the content (`approved_subject`), so the GUI shows both.

## 4. GUI

- Revision, decision and delivery pages, and on the delivery page each submission, evidence item and assessment, and each report in a package's progress list (0101): a line "Loaded from the records: <source> by <original actor> at <original time>; loaded <load time> by <S>" from `bootstrap_provenance`.
- Organization administration: "Seed load" panel: loaded or not, bundle digest, counts per table, load time and S; no load control in the GUI (the load runs as a script by S, T-SETUP01-02).

## 5. Files

- `app/supabase/migrations/0098_bootstrap_loader.sql` (as pushed to staging) and `0099_bootstrap_loader_review.sql` (the loader after its independent review), `0101_unit_path_loader_lows.sql` (the PR #427 review lows: assessment times by instant, finding resolutions, joining times, row ids for the provenance lines): tables, guards, `bootstrap_load`, `bootstrap_provenance_of` (the GUI line) and `bootstrap_load_view` (the admin panel).
- `app/scripts/bootstrap-load.mjs`: reads a bundle and calls the transition as S over the database connection named by an environment variable (never printed or stored).
- `sdd/tools/seed_bundle.py` (+ test): builds the bundle from the records — **with T-SETUP01-02**, the actual load; T-READY01-02 demonstrates the loader on synthetic bundles only.
- `app/tests/bootstrap_loader.test.ts`: the AC-19 test with isolated records (synthetic bundle): once, retry, conflict, actors and times kept, drafts never approved, unevidenced verdicts refused, provenance per row, non-S refused, immutability.
- GUI: the provenance line and the admin panel (+ UI test).

## 6. Not in scope here

The actual load (T-SETUP01-02); the stable/preview demonstration (AC-20, DEC-211, after the drill environment exists); attachments beyond digests (the seed's evidence is reports already stored with their SHA-256; objects can be added by the installer's object path later).
