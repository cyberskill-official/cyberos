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
- Only the **LM Studio** route is available. AC-27 (accepted) requires validating the selected **LM Studio and Ollama** workstation routes and two evaluated backends; an Ollama host is needed (P03-1).
- The DC-B VRAM box was ticked on both forms; ignored as not applicable to DC-A.
