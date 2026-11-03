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

Built by `sdd/tools/seed_bundle.py` from `sdd/records` and git at one commit; deterministic; its SHA-256 (canonical JSON) is the bundle digest.

```
{ "schema": "sdd-seed/1", "source_commit": "<40-hex>", "project": { "name": "..." },
  "people": [ { "email": "...", "display_name": "..." } ],
  "packages": [ { "key": "SDD-GUI-01", "title": "...",
      "revisions": [ { "rev": 1, "content": { ...package_revisions.content shape... },
          "approved_subject": { "commit": "<40-hex>", "files": { "<path>": "<sha256>" } },
          "contributions": [ { "human": "<email>", "kind": "authored|applied|directed", "agent_label": null, "source": "DEC-…|PRG-…" } ],
          "reviews": [ { "reviewer": "<email>", "examined": "...", "blocking": 0, "at": "<ts>", "source": "DEC-…|review id" } ],
          "gate1": { "verdict": "approve", "actor": "<email>", "at": "<ts>", "rationale": "...", "source": "DEC-…" } | null } ],
      "gate2": [ { "verdict": "accept", "actor": "<email>", "at": "<ts>", "source": "DEC-207",
          "delivery": { "title": "...", "commit": "<40-hex>", "manifest_sha256": "<64-hex>" },
          "evidence": [ { "criterion_id": "AC-..", "result": "pass", "summary": "...", "check_ref": "...", "report_sha256": "<64-hex>" } ],
          "review": { "reviewer": "<email>", "source": "DEC-204" } } ] } ],
  "tasks": [ { "id": "T-…", "package": "SDD-…", "status": "reported complete|…", "completion": "PRG-…", "binding": "PRG-…", "commit": "<40-hex>" } ] }
```

Tasks are carried as progress reports with their completion and binding rows (progress is reported, never accepted).

## 3. Rules the transition enforces (`bootstrap_load(p_bundle, p_actor, p_request_id)`)

1. **S only, service role only**: the actor is a current org admin (S); executable by `service_role`, no client grant (as every transition since 0013).
2. **Once**: the first successful load closes the step. The same bundle digest again returns the recorded result and writes nothing (safe retry); a different digest after a load is refused (`ERR_CONFLICT: seed already loaded`). One transaction: a refusal anywhere writes nothing.
3. **Original actors and times**: every row takes the actor and time from the bundle; each actor email must be an existing admitted user, else refused naming the email (no user is created by the loader).
4. **Drafts never approved**: a revision without `gate1` is loaded as `draft`; `current_approved_revision` is set only from a revision whose `gate1.verdict = approve`.
5. **No unevidenced verdict**: a Gate 1 approve needs at least one review by someone other than the approver, or a contribution showing the approver did not contribute (C-11 as recorded then); a Gate 2 accept needs a delivery manifest digest, one evidence item per criterion of its revision with a `report_sha256` or object, and a review source. Otherwise the whole load is refused naming the verdict's source, so a bad seed is fixed in the records, not half-loaded.
6. **Provenance for every row**: `bootstrap_provenance (row_table, row_id, source_ref, original_actor, original_at, bundle_sha256, loaded_by, loaded_at)`, append-only (immutability trigger as 0064), readable by members of the project for its rows and by S.
7. **Content digests**: each revision's `content_sha256` is `canonical_sha256(content)` as `create_revision` computes it; the approved subject's git commit and file hashes stay in the content (`approved_subject`), so the GUI shows both.

## 4. GUI

- Revision, decision and delivery pages: a line "Loaded from the records: <source> by <original actor> at <original time>; loaded <load time> by <S>" from `bootstrap_provenance`.
- Organization administration: "Seed load" panel: loaded or not, bundle digest, counts per table, load time and S; no load control in the GUI (the load runs as a script by S, T-SETUP01-02).

## 5. Files

- `app/supabase/migrations/0098_bootstrap_loader.sql`: tables, guards, `bootstrap_load`, `bootstrap_provenance_of` (the GUI line) and `bootstrap_load_view` (the admin panel).
- `app/scripts/bootstrap-load.mjs`: reads a bundle and calls the transition as S over the database connection named by an environment variable (never printed or stored).
- `sdd/tools/seed_bundle.py` (+ test): builds the bundle from the records — **with T-SETUP01-02**, the actual load; T-READY01-02 demonstrates the loader on synthetic bundles only.
- `app/tests/bootstrap_loader.test.ts`: the AC-19 test with isolated records (synthetic bundle): once, retry, conflict, actors and times kept, drafts never approved, unevidenced verdicts refused, provenance per row, non-S refused, immutability.
- GUI: the provenance line and the admin panel (+ UI test).

## 6. Not in scope here

The actual load (T-SETUP01-02); the stable/preview demonstration (AC-20, DEC-211, after the drill environment exists); attachments beyond digests (the seed's evidence is reports already stored with their SHA-256; objects can be added by the installer's object path later).
