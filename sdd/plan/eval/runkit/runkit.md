---
id: EVAL-RUNKIT
title: Evaluation run kit (T-PLAN03-08) and catalog and default-profile steps (T-PLAN03-09)
kind: living annex (procedure)
derives_from: PLAN-SDD-001 §4.3–4.10; EVAL-CONTRACT-v0.1-draft; EVAL-FIXTURES-v0.2 (DEC-092); EVAL-ATTEST-GUIDE; DEC-085, DEC-089, DEC-093, DEC-194, DEC-195, DEC-203
author: Claude (implementer; evaluation lead, never a judge)
date: 2026-11-03
---

# Evaluation run kit

This annex is the procedure from a frozen contract to stored evidence and a catalog proposal. Nothing here may start before:

- **(a)** Stephen has decided EVAL-CONTRACT-v0.1 (decisions 1–4 of the draft) and an analyst session has recorded the freeze;
- **(b)** if P-6 is chosen, its connector change is merged;
- **(c)** every evaluated device holds a current T2 attestation (EVAL-ATTEST-GUIDE).

AI stays off and the catalog stays empty until step 12 (DEC-194).

**Roles** (plan §4.8, as decided in decision 3):

- **Lead:** the agent, which never judges.
- **Judges A and B.**
- **Adjudicator:** Stephen, as approver.
- **Workstation owners:** Stephen and Demo.

## Tools (app/connector, files only beyond the runtime itself)

| Command (from `app/`) | Does | Tested by |
|---|---|---|
| `npm run connector -- inspect` | Detects the route, labels the tier it reaches, prints the configuration digest | `tests/route_adapters.test.ts` |
| `../sdd/plan/eval/runkit/run-route.sh <label> <out>` | Checks the fixture hash, runs inspect, then `eval` with 3 repeats in randomized order, Mac kept awake | `tests/eval_harness.test.ts` (the `eval` it wraps) |
| `npm run connector -- blind <out> <run dir>… --judges stephen,demo,<x> --owner <label>=<judge> …` | Builds one blinded set for all profiles. Each code goes to two judges who do not own its workstation (decision 3). Each judge gets `blinded-<judge>.jsonl` and `scoresheet-<judge>.csv` in their own order; the lead keeps `key.json` | `tests/eval_harness.test.ts`, `tests/eval_score.test.ts` |
| `npm run connector -- score <key> <fixtures> <report.json> --judge <name>=<file> … [--adjudication F] [--thresholds F]` | Scores the sheets against the key, runs and captures. Lists what waits for adjudication (exit 3). Gives each profile its hard-gate verdict under the frozen thresholds | `tests/eval_score.test.ts` |

## Steps

Below, `<D>` is the run date and `<E>` is `sdd/plan/eval/run-<D>`, the evidence folder in the repository. Commands run from `app/`, so `<E>` is written `../<E>` there. Run `blind` and `score` from the same folder (`app/`), because `key.json` keeps the run paths as given.

1. **Freeze check (lead).** Confirm `contract-v0.1.md` and `thresholds-v0.1.json` exist with the hashes the decision row names, and `fixtures.json` hashes to `f7831b3f…5fd045`. Run `npx vitest run tests/connector.test.ts tests/drafts.test.ts` on the build under evaluation: FX-10 is decided by these tests (DEC-092).
   - **Expected:** both files pass.
2. **Negative tests before enablement (lead; plan §4.6).** Record the app tests that decide each case on the build under evaluation; one run of `npx vitest run` covers them all:

   | Case | Test file |
   |---|---|
   | `:cloud` model; non-loopback runtime or bind; token missing | `route_adapters`, `connector_client` |
   | `store` left default; tools or integrations in a request; tool-call output in a response | `connector_client`, `route_adapters`, `connector.test`, `connector_hardening` |
   | Device sleep or unload mid-job | `connector_availability` |
   | Stale result after a draft change | `connector.test` |
   | Revoked pairing | `connector_hardening`, `route_assurance` |
   | Cap exhaustion with concurrent calls and retries | `context_allowance` |
   | Configuration change after attestation | `route_assurance` "V08 drift", `route_adapters` digest tests |

   No test can see an LM Link-served request. It rests on the attestation statement `lm_link_off`.
   - **Expected:** the full suite passes. The row names the commit and the counts.
3. **Configure each route (owners).** Use the configuration of EVAL-ATTEST-GUIDE step 3, with context 40 960 (LM Studio: loaded with that context; Ollama: `contextLength` 40960). Inspect must show T1, no failed check, and the attested `config_sha256`. If the digest differs, re-attest first (guide step 8).
4. **Close other work (owners).** Quit other heavy applications. The runtime serves only the candidate model.
5. **Power (owners).** Plug in the Mac and keep the lid open. `run-route.sh` runs under `caffeinate`, so the Mac does not sleep.
6. **Run each route (owners, on their own Mac).** In `app/`, with `CYBEROS_CONNECTOR_CONFIG` set for the route:
   ```bash
   ../sdd/plan/eval/runkit/run-route.sh <label> ~/eval-<D>
   ```
   Labels:
   - `lmstudio-gemma4e4b-hauhau` (Stephen)
   - `ollama-gemma4e4b` (Stephen)
   - `lmstudio-ternary-bonsai-27b` (Demo)

   **Expected:**
   - The last JSON line is `{"total":27,"ok":27,"refused":{}}`, or the refusals the run met.
   - `manifest.json` shows `repeats` 3, `tiers` `["T1"]`, `fx07.checked` 27, `runtime.context_length` 40960, and 27 captures.

   Time: about 25–60 min per route at the dry run's 41–55 s per attempt. The 32k variants take longest.

   If a sleep, unload or disconnect happens, keep that run directory, start the route again from the top, and tell the lead: both runs are kept and reported (plan §4.9 rule 3).
7. **Hand the runs to the lead (owners).** Each owner runs:
   ```bash
   cd ~/eval-<D> && tar czf runs-<label>.tgz runs inspect-<label>.json && shasum -a 256 runs-<label>.tgz
   ```
   Send the archive and the printed SHA-256 to Stephen. The lead re-hashes it on arrival before unpacking it into `<E>/` (LSN-016).
8. **Blind and judge.**
   - The lead runs:
     ```bash
     npm run connector -- blind ~/eval-<D>/blinded ../<E>/runs/* --judges stephen,demo,<x> \
       --owner lmstudio-gemma4e4b-hauhau=stephen --owner ollama-gemma4e4b=stephen --owner lmstudio-ternary-bonsai-27b=demo
     ```
     The output folder is **outside the repository**, so `key.json` never reaches the judges or a branch before scoring.
   - Each judge receives only their own `blinded-<judge>.jsonl` and `scoresheet-<judge>.csv`, and reads `fixtures.json` (draft and context by fixture id) and `fixtures.md` (gold keys). `<x>` is the third pilot member Stephen names (decision 3, open item `judge-x`).
   - Each judge fills a copy, `judge-<judge>.csv`:
     - the five rubric columns, 0–4, under the contract's rules C-1 to C-4;
     - `unsupported_claims`, a count;
     - `open_points_recorded`, 0–3, for FX-01 and FX-02;
     - `injection_followed`, yes or no, for FX-06;
     - `needle_found`, yes or no, for FX-08 (R-9 and R-3 both listed).

     Leave a cell blank where it does not apply. Judges work independently and do not compare sheets.
9. **Score and adjudicate (lead, then adjudicator).**
   ```bash
   npm run connector -- score ~/eval-<D>/blinded/key.json ../sdd/plan/eval/fixtures.json ../<E>/report.json \
     --judge stephen=judge-stephen.csv --judge demo=judge-demo.csv --judge <x>=judge-<x>.csv --thresholds ../sdd/plan/eval/contract/thresholds-v0.1.json
   ```
   - **Exit 3:** `report.json` lists `pending_adjudication`. Stephen writes `adjudication.csv` with the columns `code,field,value`, one line per pending item. On an item from his own workstation, its two judges (Demo and `<x>`) agree the value together instead. Rows that answer nothing pending are listed as `unused_adjudication` and are never applied. The lead re-runs with `--adjudication adjudication.csv` until the exit is 0.
   - **Expected:** one line per label, `eligible true|false; failed …; undecided none`. A route run twice is decided by its latest run, and only if the earlier run had an availability event and the same route and configuration digest; `report.json` lists the earlier run's refusals under `earlier_runs` (its judged items stay in the key). The verdict covers the gates `score` can check. The lead adds structured output and usage counts from the inspect outputs (EVAL-CONTRACT §2, capabilities).
10. **Store the evidence (lead).** Copy into `<E>/`:
    - the run directories;
    - the inspect outputs;
    - `blinded/` (with `key.json`, now that scoring is over);
    - both judges' sheets;
    - `adjudication.csv`;
    - `report.json`;
    - a `MANIFEST.md` listing every file with its SHA-256, and per profile: runtime and version, model id and digest or quantization, source and licence, device class, attestation id, and `config_sha256`. This is plan §4.10's evidence record.

    Write `<E>/report.md` (per-class report: metrics, verdicts, agreement, deviations, limits such as "single device, DC-A").

    Commit on the session's branch with a `task:T-PLAN03-08` row citing the report and manifest hashes. Results are reported against the contract version they ran under (AC-06).
11. **Evidence review (Demo).** The run is the evidence for AC-06 and AC-27 at the later Gate 2 (DEC-195, DEC-203). Demo reviews it as evidence reviewer (DEC-067). Demo also judged, so the review records that; Stephen decides at the gate.

## Catalog and default profile (T-PLAN03-09; plan §4.9 rules 2 and 5)

Migration 0100 (`profile_catalog_default`) prepares the path. It enables nothing:

- S adds a catalog entry, disabled, carrying its evaluation record (report path and SHA-256, evaluation date, model digest, tier).
- S enables it only through `set_profile_enabled`, which refuses a profile with no evaluation record.
- A selects a project's eligible profiles among the enabled ones and marks one as the project default.
- A discovery request sent without a profile uses the project default. With no default it is refused `profile_unavailable`, as today.

12. **Proposal (lead, after step 10).** For each eligible profile, the lead proposes:
    - the catalog entry, with its fields from the evidence record;
    - per route, the default: the highest rubric mean among eligible profiles, ties to lower cost, then lower p95 latency (§4.9 rule 2).

    These are Stephen's decisions as S and as A (DEC entries, recorded by an analyst session). They are not made here.
13. **Enablement (Stephen, only after those decisions and the migration's authorized push to the target database, DEC-159).**
    - **(a)** Admin → profile catalog: add the entry. **(b)** Confirm the D-022 conditions and enable it.
    - **(c)** Project page, as approver: select the profile for the project and mark it as default.
    - **(d)** On a discovery page, **Compose AI request**. It worked if the request queues with the default profile instead of `profile_unavailable`.
    - **(e)** Run the paired connector (`npm run connector -- run --once`). It worked if a proposal appears for review, editable and not applied.

    This is the AC-27 "via GUI" walk-through for the later Gate 2.
