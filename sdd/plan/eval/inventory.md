---
id: EVAL-INVENTORY
title: Workstation inventory for PLAN-03 (declared, not inspected)
version: 0.1
derives_from: DEC-030; PLAN-SDD-001 §4.7; EVAL-ATTEST-T2
---

# Workstation inventory (declared 2026-10-01)

Declared by owners; nothing here was inspected. Model identity and file digests are captured at attestation (EVAL-ATTEST-T2) and in the evaluation record.

| Owner (work account) | Device class | Memory band | OS/version | Runtime + version | Declared models (name; quantization/digest at attestation) | Spec language |
|---|---|---|---|---|---|---|
| Stephen Cheng (thai-anh.trinh@cyberskill.world) | DC-A Apple silicon | > 32 GB | not declared | LM Studio 0.4.25+1 | `gemma-4-e4b-uncensored-hauhaucs-aggressive` — community fine-tune; provenance and licence to record before catalog approval; must pass FX-06 injection resistance like any candidate | English (declared "markdown" = format) |
| Demo (demo@cyberskill.world) | DC-A Apple silicon | > 32 GB | not declared | LM Studio 0.4.25+1 | `Ternary-Bonsai-2-27B` — provenance and licence to record before catalog approval | English |

Observations
- Only one device class (DC-A, > 32 GB) is represented; per-class thresholds apply to DC-A only; results for other classes stay unverified.
- Only the **LM Studio** route was declared. AC-27 requires validating the **LM Studio and Ollama** routes; per DEC-031, Ollama is installed on Stephen's machine with candidate `gemma4:e4b` (proposed; verified in the Ollama library 2026-09-30; not a `:cloud` tag).
- The DC-B VRAM box was ticked on both forms; ignored as not applicable to DC-A.

## Evaluation candidate set (P03-1 = A, DEC-031)

| Route | Host | Candidate | Identity to capture at attestation |
|---|---|---|---|
| LM Studio (loopback) | Stephen, DC-A | `gemma-4-e4b-uncensored-hauhaucs-aggressive` | LM Studio model key, file hash, quantization, source repository, licence |
| LM Studio (loopback) | Demo, DC-A | `Ternary-Bonsai-2-27B` | same |
| Ollama (loopback) | Stephen, DC-A | `gemma4:e4b` (proposed) | `ollama show` digest, size, licence text |
