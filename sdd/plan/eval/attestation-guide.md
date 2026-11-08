---
id: EVAL-ATTEST-GUIDE
title: Workstation attestation, step by step (T-PLAN03-07) — Stephen's two routes and Demo's one
kind: living annex (guide)
derives_from: EVAL-ATTEST-T2 (attestation-T2.md, the statements); PLAN-SDD-001 §4.5–4.6; DEC-019, DEC-020, DEC-083 (30-day maximum age); DEC-031 (candidates); migrations 0029 and 0031; EVAL-DRYRUN-2026-10-06 DR-2
author: Claude (implementer; guide only, nothing here was run)
date: 2026-11-03
---

# Workstation attestation, step by step

**Who:** Stephen attests two routes on his Mac: LM Studio with `gemma-4-e4b-uncensored-hauhaucs-aggressive`, and Ollama with `gemma4:e4b`. Demo attests one route on theirs: LM Studio with `Ternary-Bonsai-2-27B`. Each person attests only their own device (the server refuses anyone else, 0029).

**Why again:** Stephen's attestations of PRG-393 lapse on 2026-11-04 10:28 UTC (30 days, DEC-083). The Ollama one had already lapsed when Ollama updated itself (DR-2). Demo's device was never attested (`attest-demo-workstation`). Every evaluated device needs a current T2 attestation on the run date (EVAL-CONTRACT §2, routing assurance).

**Where:** the pilot preview `https://cyberos-preview.vercel.app` for all three routes. Stephen chose it on 2026-11-05 (EVAL-CONTRACT-v0.1 decision 4); it supersedes DEC-084 for devices and attestations once an analyst session records it. Its `pilot` database holds real pilot records (DEC-159). The steps below use `<SERVER>` for it.

Do one route at a time, from step 1 to step 9. Each step says how to tell it worked. If a step does not show that, stop and send the agent the output.

## 0. Once per machine

1. **Clone the repository or bring it up to date, then install.** In Terminal:
   ```bash
   cd ~/Projects/cyberos && git switch impl/first-wave && git pull && cd app && npm ci
   ```
   It worked if `npm ci` ends without `ERR!`. Also run `node --version`: it must print `v22.18` or later.

## Per route

2. **Set the runtime as the statements require.**
   - *LM Studio:* in Developer → Server Settings, turn **Require API token** on, **Serve on local network** off and **LM Link** off, and do not enable MCP or integrations for the API. Load the model with **Context Length 40960** (EVAL-CONTRACT §2, long context). Start the server.
     It worked if Developer shows the server running on `127.0.0.1:1234`.
   - *Ollama (Stephen only):* run each command below.
     ```bash
     launchctl getenv OLLAMA_HOST; echo "OLLAMA_API_KEY=${OLLAMA_API_KEY:-unset}"; ollama list
     ```
     It worked if the first line is empty or `127.0.0.1:11434`, the key prints `unset`, and no listed model ends in `:cloud` or `-cloud`. Then turn off Ollama's automatic updates (menu bar icon → Settings) so a silent update cannot lapse the attestation again (DR-2). A Homebrew service (`brew services list` shows `ollama`) does not update itself: just do not run `brew upgrade` until the runs are done.
3. **Write the connector configuration for this route.** Create the file `~/.config/cyberos-connector/<route>.json`, where `<route>` is `mac-lmstudio`, `mac-ollama` or `demo-lmstudio`:
   ```json
   { "server": "<SERVER>", "deviceName": "<route>",
     "runtime": { "kind": "lmstudio", "model": "<model id exactly as the runtime lists it>", "contextLength": 40960 } }
   ```
   For Ollama, use `"kind": "ollama"` and `"model": "gemma4:e4b"`. Then, in the same Terminal window, run `export CYBEROS_CONNECTOR_CONFIG=~/.config/cyberos-connector/<route>.json`. Every later command uses this file.
   It worked if `cat "$CYBEROS_CONNECTOR_CONFIG"` prints the JSON.
4. **(LM Studio only) Store the runtime's API token.** Copy the token from LM Studio's Server Settings, then run:
   ```bash
   cd ~/Projects/cyberos/app && pbpaste | npm run connector -- runtime-token
   ```
   It worked if it prints `runtime API token for http://127.0.0.1:1234 stored in the protected store`. The token is never printed.
5. **Inspect the route.**
   ```bash
   cd ~/Projects/cyberos/app && npm run connector -- inspect
   ```
   It worked if the command exits without an error, `tier_without_attestation` is `"T1"` and `failed_checks` is `[]`. Note `config_sha256` (64 hex characters) and `detection.context_length`. For Ollama, also run `ollama show gemma4:e4b` and note the license line. For LM Studio, note the model file's quantization and source repository from My Models. These go into the evidence (EVAL-RUNKIT step 10, in the code pull request).
6. **Issue a pairing code.** Sign in at `<SERVER>`, open **Workstation connections** from the home page, and press **Get a pairing code**.
   It worked if the page shows `Code: ` followed by a 20-character code with the command to run. The code is valid for 10 minutes.
7. **Pair the device.**
   ```bash
   cd ~/Projects/cyberos/app && npm run connector -- pair <code>
   ```
   It worked if it prints `paired device <device id> (<route>) with <SERVER>`. Reload the page: the device appears under **Your paired devices** with that id, marked "not attested".
8. **Affirm the statements and record the attestation.** Under the device, open **Attest <route> (tier T2)**, then:
   1. Choose the runtime.
   2. Paste the `config_sha256` from step 5.
   3. Tick each statement only if it is true on this machine now. The page lists the statements the server requires; first read `attestation-T2.md` for the runtime, whose remaining points (stateless requests, auto-unload or keep-alive) are understood, not ticked. Check the runtime's server logs for prompt text before ticking the logs statement.
   4. Press **Record the attestation of <route>**. The button stays disabled until every statement is ticked and the digest has 64 hex characters.

   It worked if the page says the device is attested and shows `attested as <attestation id> (<runtime>, digest …), valid until <date>`. Note the attestation id. It expires 30 days from now (DEC-083). Any change to the runtime, model, quantization or settings lapses it sooner.
9. **Send the agent the record.** Send the route, device id, attestation id, `config_sha256`, runtime version, model id with its digest or quantization, source and licence, and the time of step 8. The next implementer session records it as the T-PLAN03-07 row. When Demo's row is recorded, `attest-demo-workstation` closes, and Stephen's Ollama row closes `ollama-reattest`.

## After the attestation

- Re-attest by running step 5 (for the new `config_sha256`) and then step 8. Steps 6 and 7 are needed only if the device is no longer paired. Do this on any runtime, model or settings change and before 30 days have passed. Delete runtime logs that can hold prompt text at least every 7 days and at each re-attestation (DEC-020).
- If a device is lost or compromised, report it as an incident and revoke the device on the server.
