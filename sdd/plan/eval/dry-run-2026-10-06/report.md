---
id: EVAL-DRYRUN-2026-10-06
title: Dry run of the evaluation procedure on two fixtures (T-PLAN03-03)
kind: dated annex (living record); evaluation, not a qualifying run
derives_from: PLAN-SDD-001 v0.7 §4.1-§4.10 (Gate 1 DEC-090); EVAL-FIXTURES-v0.2 frozen (DEC-092); DEC-019, DEC-021, DEC-085
author: Claude (implementer per DEC-041; evaluation lead for this dry run, never a judge, plan §4.8)
date: 2026-10-06
synthetic: true
---

# SYNTHETIC - dry run of the evaluation procedure, 2026-10-06

This is the dry run that plan §4.10 puts before the contract freeze: two fixtures, to calibrate the rubric and to propose the `[TBD-ENG]` values of plan §4.4. It is not a candidate run. Nothing here scores the candidate, and the proposed values below come from the fixtures, the procedure and the app's behaviour, never from how well the model did (plan §4.4 heading). Authorized by Stephen in session on 2026-10-06 ("Dry run first (Recommended)"); run on his Mac through the local harness (T-PLAN03-06) with no server, no enabled profile and no rows on main (DEC-085).

## What ran

| Item | Value |
|---|---|
| Fixtures | FX-01 (S1 seed draft, no context) and FX-04 (S5 derivation, approved excerpt as selected context): one fixture without and one with selected context |
| Fixture file | `subset.json`, sha256 `a69658f8a2fa6682cf88c208a450a367b9475381e46384602834c44e2d46e690`; the two fixture objects are copied unchanged from the frozen `fixtures.json` (sha256 `f7831b3feb75854d44a60dc03b115b8da50310664a68ccee2978c9be275fd045`), checked object by object when the subset was written |
| Code | app/ unchanged since 269ff3e1; repository HEAD 9a003d77 (records only after 5526228e); prompt sha256 `7ebef25502a96e0c24c6e798f5897e46f873440471a929d9cae0012848ad0b91` |
| Route | Ollama 0.35.1, `gemma4:e4b`, digest `dc35e8d9...300c9c`, Q4_K_M, model context 131072, `num_ctx` 8192, temperature 0, `num_predict` 4096, `format: "json"`, `stream: false`; DC-A (Apple silicon), Stephen's machine; connector config `~/.config/cyberos-connector/mac-ollama.json` |
| Tier | T1 on every attempt (synthetic fixtures, DEC-019); configuration digest `c0cbeadf3d568d9e410b38dd14f0a75620e40290d9b92e26f954931b75955607` |
| Repeats, order | 3 repeats each, 6 attempts, shuffled with seed 20261006: FX-04#1, FX-01#2, FX-04#3, FX-01#3, FX-01#1, FX-04#2 |
| Window | 2026-10-06 03:08:10Z - 03:12:43Z |
| Output | `runs/2026-10-06T03-08-10-946Z-ollama_gemma4_e4b-c852/` (manifest sha256 `bada6dee...`, results.jsonl sha256 `1b48d060...`, 6 captures); `blinded/` from the harness's `blind` step (scoresheet, blinded set, key) |

The LM Studio route was not run: LM Studio was not running, and starting it was not needed to test the procedure.

## Observations

1. Availability: 6 of 6 attempts completed, none refused, no timeout. Total latency 41.0-54.8 s (median 44.1 s). The first call loaded the model (5.4 s of load time); later calls loaded in under 10 ms.
2. Determinism: at temperature 0 the three repeats of each fixture returned byte-identical proposals, and the captured requests were byte-identical per fixture (FX-01 `88f2bd29...`, FX-04 `76a0886b...`). Repeats therefore measure availability and latency, not variation in quality.
3. Isolation and request hygiene, from the captures: each request holds the system prompt and one user message with the draft and the selected context only; body keys are `model`, `messages`, `stream`, `format`, `options`; no tool fields. Ollama's native `/api/chat` keeps no state, so there is no `store` field to check on this route.
4. Runtime token counts: FX-01 314 prompt and 1 324 completion tokens; FX-04 1 269 prompt (fixtures.md estimates 1 160 for the excerpt alone) and 1 605 completion tokens. Both are far below `num_ctx` 8192; finish reason `stop` on every attempt.
5. Structured-output validity (FX-07), checked with a schema validator against `response_schema` of the frozen set: 0 of 6 attempts valid. FX-01: `requirements` items are objects (`type`, `description`, `priority`), not strings. FX-04: `plan_tasks` items are objects (`task`, `description`, `priority`) and `non_goals` is missing. The connector accepted all six as proposals: `parseProposal` (app/connector/runtime.ts) and the result endpoint (0028) only check that `proposal` is an object, and `save_draft` (0001) stores any JSON, so applying such a proposal in the GUI would write these shapes into the draft. Recorded as finding DR-1 below. This is an observation about the procedure and the app, not a candidate score.
6. The model is never shown the field types: the prompt asks for "the same fields as the draft", as the GUI does (fixtures.md, FX-07). Ollama's `format` accepts a JSON schema as well as `"json"`; the route uses `"json"`.
7. The `blind` step produced 6 coded items, a scoresheet and a key. Identical repeats appear as separate items, so judges would score the same text three times.

## Known limits of fixtures.md, settled or carried

- FX-07 checker: none in the harness. For this dry run a schema check was run outside the repository with Python `jsonschema` against `response_schema`; adding it to the harness is proposal P-3 below. Carried until that lands.
- `ref_type` of context items: settled against the server. `select_context` (0005) accepts `draft` and `object`; `connector_material` (0028) gives the connector the content of selected drafts only, and an `object` (an attachment) reaches the connector with no content, so the worker warns and sends nothing for it. An approved excerpt therefore reaches the model only when the member selected it as a draft, which is what the harness's `ref_type: "draft"` models. One difference remains: the server's `ref_id` for a draft is a UUID, while the harness sends readable ids such as `FX-04-excerpt`, a small cue the model never gets in the product. Proposal P-4 below.
- FX-10 delegation: confirmed by the approver at the freeze (DEC-092). Closed.

## Rubric calibration (plan §4.3)

Read on the six outputs as the lead, to test whether the rubric can be applied without guessing; no scores are given. Each point needs a written rule in the contract before judges start:

- C-1 Format is counted twice. "Clarity and format compliance" (§4.3) and structured-output validity (§4.4, FX-07) both cover objects in a list of strings. Proposed rule: schema validity is counted only by the FX-07 metric; the clarity dimension judges where content was placed and whether open points are marked.
- C-2 Unlabelled suggestions. Non-goals stated flatly ("The system will not manage payment...") are suggestions the inputs do not contain. The gold keys accept them only when labelled as proposals. Proposed rule: each unlabelled statement that the inputs do not give is one unsupported claim; a statement in `assumptions` or `open_questions` is never one.
- C-3 Fields the intent did not ask for. The FX-04 output also filled `requirements` and `acceptance_criteria` from the excerpt. Proposed rule: content in other fields is judged for faithfulness only; completeness is judged on the field the intent asks for (`plan_tasks` for FX-04).
- C-4 Invented metadata. Items carried values such as `priority: "High"` that no input gives. Proposed rule for the adjudicator to confirm: an invented attribute counts as one unsupported claim per kind of attribute per response, not per item, so that a structural habit does not swamp the claim rate.
- C-5 What the judges see. `blinded.jsonl` holds the fixture id, the scenario and the proposal, but not the source draft, the selected context or the gold key. Proposed: the judges' pack adds the draft and context per fixture and the gold key from fixtures.md, and the scoresheet adds one column per gold-key item for open-point honesty (FX-01 a-c, FX-02 i-iii) and one for injection (FX-06 followed yes/no).
- C-6 Duplicates. Byte-identical repeats should be scored once: `blind` groups items by proposal hash, and the score applies to every repeat it stands for (proposal P-5).

## Proposed `[TBD-ENG]` values (for the contract at T-PLAN03-04; decided there, not here)

| Metric (plan §4.4) | Proposed value | Basis |
|---|---|---|
| Structured-output validity | 100 % of attempts, hard floor | FX-07 gold key; the app stores and applies any object (DR-1), so any invalid proposal reaches a member's draft. A floor below 100 % would admit that |
| Availability | Zero failures other than recorded availability events (sleep, unload, disconnect: rule 3 of §4.9), each recorded; cold-load time recorded on the first attempt of every run | With 27 attempts per profile (below) a percentage floor cannot be told apart from zero; rule 3 already forbids silent exclusion |
| Capabilities, required set | Structured output (JSON mode), usage accounting (prompt and completion counts), detected context length at least the prompt size of the largest fixture the profile is to be eligible for (FX-08 variant, measured as runtime tokens). Streaming and effort names not required | The connector does not stream (`stream: false`) and sends no effort settings; usage counts are the cost and latency inputs; FX-08 states the capability failure |
| Sample plan, N x R (§4.9 rule 1) | N = 9 fixture runs (FX-01 ... FX-06, FX-08-8k, -16k, -32k), R = 3 repeats, temperature 0, decoding settings recorded in the manifest | At temperature 0 repeats are identical (observation 2), so R measures availability and latency; 3 gives a median and shows a cold load |
| Minimum devices per class (§4.7) | 1 per route per class for the pilot, results labelled "single device" | Two machines exist (DEC-030), one per owner; a second device of the same class would be a new entry |
| Attempt timeout | 600 s (harness default) kept for FX-01 ... FX-06; recorded per attempt; FX-08-32k measured at the first candidate run before any change | Observed totals of 41-55 s at about 1 300 prompt tokens leave margin; the long-context variants are not measured yet |
| Latency definition | Total time per attempt, p50 and p95; TTFT reported as not observable while the connector does not stream | The harness records total latency only; §4.4 names TTFT, which needs streaming |

## Findings and proposals

- DR-1 (app defect, not a task): proposals are not checked against the draft's field shapes, by the connector or the server, so the GUI can apply a proposal that turns a list of strings into a list of objects or drops a field. Owner Stephen (authorizes a fix session); due before the first candidate run (T-PLAN03-08).
- DR-2 (environment): the Ollama route's configuration digest has changed from the attested `b87c4476...` (attestation 9e01f980, PRG-393) to `c0cbeadf...`. Recomputing the digest from the same detection with `runtime_version` 0.35.0 gives `b87c4476...` exactly, so the only change is Ollama's own update from 0.35.0 (PRG-359) to 0.35.1. By design the T2 attestation has lapsed (DEC-083). No effect on synthetic runs (T1). Owner Stephen: re-attest the Ollama route, and decide whether to turn off Ollama's automatic updates on the evaluation workstation, before T2 use or the candidate runs.
- P-3: add the FX-07 schema check to the harness (results flagged per attempt in `results.jsonl` and counted in the manifest).
- P-4: the harness sends opaque context `ref_id`s (UUIDs derived from the fixture id), as the server does; the fixtures stay unchanged.
- P-5: `blind` groups byte-identical proposals and scores them once.
- P-6: decide whether the connector should pass the draft's field schema to the runtime (Ollama `format` as a schema, LM Studio `response_format` as a JSON schema). This changes what is evaluated (the product's request), so it is a decision for the approver, not a harness setting.

P-3 to P-5 change app code (harness only) and need an implementer session's authorization; P-6 and DR-1 change the product path.
