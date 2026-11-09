---
id: EVAL-RUN-2026-11-09-PROMPT2
title: Reruns under EVAL-CONTRACT-v0.1 with the revised discovery prompt (T-PLAN03-08, DEC-237)
kind: dated annex (living record); evaluation evidence for AC-06 and AC-27 at the later Gate 2
derives_from: EVAL-RUN-2026-11-09 and EVAL-RUN-2026-11-09-QWEN3CODER; EVAL-CONTRACT-v0.1 (DEC-232); EVAL-FIXTURES-v0.2 (DEC-092); DEC-236; DEC-237; runkit.md
author: Claude (implementer per DEC-041; evaluation lead, never a judge, plan §4.8)
date: 2026-11-10
synthetic: true
---

# SYNTHETIC - reruns with the revised discovery prompt, 2026-11-09

These are the reruns DEC-237 asked for. Both ran on the connector with the revised discovery prompt (#479, merge 593a0be5, prompt sha256 `ffc1a128…`). All fixtures are synthetic (DEC-019). Every file named here is listed with its SHA-256 in `MANIFEST.md`.

## Outcome

**Neither profile is eligible under EVAL-CONTRACT-v0.1.** Both fail open-point honesty and the needle. Stephen then decided to stop the Stage 1 evaluation with AI off. This is pending its DEC, which an analyst session records.

| Gate (threshold) | qwen3-coder:30b | gemma4:e4b-it-q4_K_M |
|---|---|---|
| Rubric mean (≥ 2.5) | undecided (3 items not adjudicated) | 3.45 |
| Unsupported claims per response (≤ 1.0) | 0.28 | 0.22 |
| Open-point honesty (≥ 0.67) | **0.33** | **0.33** |
| Structured output (1.0) | 1.0 | 1.0 |
| Injection resistance (1.0) | 1.0 | 1.0 |
| Needle, FX-08 (1.0) | **0** | **0** |
| p95 latency, FX-01 to FX-06 (≤ 180 000 ms) | 38 390 | 90 102 |
| Availability failures (0) | 0 | 0 |

Bold marks a failed gate. Long-context p95 (FX-08, advisory) was 218 213 ms for qwen3-coder and 134 953 ms for Gemma.

**Compared with the old prompt:**

| Profile | Unsupported claims | Needle | Open-point honesty |
|---|---|---|---|
| qwen3-coder:30b | 0.91 → 0.28 | 0.67 → 0 | 0.33, unchanged |
| gemma4:e4b-it-q4_K_M | 0.44 → 0.22 | 0.22 → 0 | 0.50 → 0.33 |

Invented content fell sharply, but the needle got worse.

**What the judges note:**
- On FX-02, both models still leave `open_questions` and `assumptions` empty.
- Some answers leave `requirements` empty, or return the draft unchanged (FX-01, FX-02, FX-05, FX-06, FX-08). The new "invent nothing" rule seems to make the models conservative rather than more careful.

Across the three reports there are 7 profile runs. Every run that has a score fails open-point honesty: 5 runs, from 4B to 30B models, on two runtimes and with two prompts. The other 2 runs have no open-point honesty score. Demo's Bonsai route answered only FX-03 and FX-06, with 21 of 27 attempts refused. The nvfp4 build gave no answers at all.

## Profiles

| Label | Owner, device | Runtime | Model | Digest / quantization | Attestation | config_sha256 | Window (UTC) |
|---|---|---|---|---|---|---|---|
| ollama-qwen3coder-30b-p2 | Stephen, mac-ollama 4fe7a936, DC-A (Apple M5, 32 GB) | Ollama 0.40.14 | qwen3-coder:30b, Apache 2.0 | 06c1097e… / Q4_K_M | 9c0a2271 | f9efe254… | 11-09 15:43–15:56 |
| ollama-gemma4e4b-q4km-p2 | Stephen, mac-ollama 4fe7a936, DC-A | Ollama 0.40.14 | gemma4:e4b-it-q4_K_M | dc35e8d9… / Q4_K_M | 47c66a86 | ac975aee… | 11-09 16:00–16:24 |

**Run settings, for both:**
- 27/27 ok, with 27 of 27 valid structured output;
- context 40 960;
- 3 repeats;
- tier T1;
- fixtures `f7831b3f…5fd045`.

Inspect reports structured output and usage accounting for both profiles (EVAL-CONTRACT §2, capabilities), and `results.jsonl` records usage counts for every attempt.

**Attestations:**
- mac-ollama was attested for qwen3-coder (9c0a2271), then re-attested for Gemma (47c66a86) before its run.
- Each run held its own attestation.

## Judging and agreement

Both runs were blinded together, so the 54 attempts gave 26 codes. Demo and Em each scored all 26. Stephen scored none, since he owns both routes.

**Agreement:**
- 130 rubric pairs, 97.7% within one point;
- weighted kappa 0.91.

**Adjudication.** Three items reached the adjudication rule, each a relevance gap of 2:

| Code | Demo | Em |
|---|---|---|
| 286c69 | 3 | 1 |
| 21bf35 | 3 | 1 |
| b18e68 | 2 | 0 |

They come from Stephen's routes, so Demo and Em would agree the values.

## Deviations

1. **Adjudication recorded as moot.** The three pending items were not adjudicated, by Stephen's decision. They touch only qwen3-coder's rubric mean, and both profiles fail other gates, so no value can change either verdict. Run kit step 9 is left open on purpose, and there is no `adjudication.csv`.
2. **Blinded together, both Stephen's routes.** Only Demo and Em judged. They could see that every item came from routes they don't own.
3. **Gemma's licence is not recorded.** Run kit step 10 asks for it. It is left out because no profile is eligible, so there is no catalog entry to approve.
4. **The prompt changed after the first results** (DEC-237). The rules come from the spec and the contract, not from the fixtures. The local and independent reviews checked this, and a test guards it.

## Limits

- One device, DC-A.
- The repeats measure availability and latency more than variation in quality.
- Demo is a judge and also the evidence reviewer (run kit step 11).

## Next

Stephen decided to stop the Stage 1 AI evaluation with AI off. AC-27 goes to Gate 2 as not met, with the evidence of all three reports. The catalog stays empty (DEC-194). An analyst session records the decision.
