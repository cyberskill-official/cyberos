---
id: OPS-SLICE-PROOF-RUN
title: Slice proof — how Stephen runs each generation and hands it back
status: living annex (T-SOURCE01-03, T-SOURCE01-04); written 2026-11-03 by an implementer session that prepares and never generates (DEC-213)
---

# Slice proof: running a generation

The slice proof (architecture §8, AC-32, AC-33) regenerates the discovery draft slice from its recipe in an isolated
workspace and checks the output with deciding checks approved before generation. The agent has seen the slice, so it
never generates (REQ-SRC-05, DEC-213): you run the generator, the checks run outside the generator's workspace, and you
hand the results back for recording.

| Run | Route | Recipe and contract | Manifest kind | Proves |
|---|---|---|---|---|
| 1 | A | `gen-draft-v1` | clean-regeneration | AC-32 clean isolated regeneration |
| 2 | A | `gen-draft-v2` | repair | AC-33 the repaired conflict message survives regeneration (DEC-214) |
| 3 | B | `gen-draft-v2` | handoff | AC-33 another local route, same contract, same checks |

A route is one coding CLI plus one local model (Ollama or LM Studio) at exact versions. Each route has a 2-day timebox
(DEC-213). A run that fails its checks may be retried inside the timebox, each attempt in a new workspace; every attempt is
handed back, failed ones too (history is never deleted). If both routes fail, the fallback is cloud coding agents through a
revision and Gate 1 (DEC-213), which is a decision, not a step here.

Files (all under `app/generation/`): the recipes `gen-draft-v1.md` and `gen-draft-v2.md`; `slice-proof/contract-gen-draft-v1.json`
and `-v2.json` (the contract inputs, every hash computed by `contract.mjs`); `slice-proof/checks.ts` (the deciding checks),
`slice-proof/fixture/base.sql` (the base schema), `slice-proof/prepare.mjs` (builds a workspace) and `slice-proof/workspace/`
(the container). `app/tests/slice_proof_harness.test.ts` shows the checks pass the product's own slice and its correct
variants, and fail each seeded defect.

## Before the first run (once)

**Step 1 — Choose the two routes.** For each of A and B pick a coding CLI that can run in a Linux container against a local
model, and a local model. The CLI must read files by itself or be given them (the inputs are about 140 KB, about 35,000
tokens, so give the model a context of 32,000 tokens or more, or a CLI that reads files on demand). Write down for each: CLI
name, exact version, its install command, runtime (ollama or lmstudio), model name and tag. Done when you have both lists.

**Step 2 — Install the tools you lack.** Docker (OrbStack is installed), Ollama and/or LM Studio (both installed), and pull
the two models yourself (`ollama pull <model:tag>`, or download in LM Studio). Done when `ollama list` (or LM Studio's model
list) shows both models, and the inference server answers: `curl -s http://localhost:11434/api/tags` (Ollama) or
`curl -s http://localhost:1234/v1/models` (LM Studio) prints JSON.

**Step 3 — Read each model's digest.** Ollama: `ollama show <model:tag> --modelfile | head -5` shows the `FROM` blob
digest, and `ollama list` shows the ID. LM Studio: `shasum -a 256 <the model's .gguf file>`. Done when both digests are
written down.

**Step 4 — Pull the two container images and read their digests.**
```bash
docker pull node:24-bookworm-slim
```
```bash
docker pull alpine/socat:1.8.0.3
```
```bash
docker image inspect node:24-bookworm-slim alpine/socat:1.8.0.3 --format '{{index .RepoDigests 0}}'
```
Done when the last command prints two lines, `node@sha256:…` and `alpine/socat@sha256:…`.

**Step 5 — Fill the two contracts.** From `app/` of the repository:
```bash
mkdir -p ~/slice-proof && cp generation/slice-proof/contract-gen-draft-v1.json generation/slice-proof/contract-gen-draft-v2.json ~/slice-proof/
```
In both copies replace every `FILL:` value, and nothing else: both routes (steps 1 and 3) and the two image lines (step 4,
the whole `…@sha256:…` text). Then `grep -c FILL ~/slice-proof/contract-gen-draft-v*.json` must print `0` for each. Hand
both files back and wait: the contracts and the deciding checks are approved and frozen before any generation (G3). The
recording session keeps the approved files as evidence, `sdd/records/evidence/source/<date>/contract-gen-draft-v1.approved.json`
and `-v2.approved.json` (never over the committed `contract-*.json`, which keep their `FILL:` values); use those files
from here on. A filled value may be text or a number; the two image lines must be `…@sha256:` and 64 hex characters. Runs 2 and 3 share gen-draft-v2's contract, so
they cite one digest.

## Each run (run 1, then 2, then 3)

Commands run from the `app/` folder of a clone at the commit the contracts were approved on, unless the step says otherwise.
In these steps `<recipe>` is `gen-draft-v1` for run 1 and `gen-draft-v2` for runs 2 and 3, `<approved>` is that recipe's
approved contract file, `<ws>` is a new folder outside the repository (for example `~/slice-proof/run-1-a`), and the port is
11434 for Ollama or 1234 for LM Studio.

**Step 6 — Prepare the workspace and build the route's container.**
```bash
node generation/slice-proof/prepare.mjs <recipe> <ws> <approved>
```
Done when it prints `workspace ready` with `7 files`. It refuses a folder that is not empty, a folder inside a checkout of
the repository, and a contract that differs from the committed one in anything but the filled values (an input changed
after the contract was written: the contract is rebuilt with `node generation/slice-proof/contract.mjs <recipe> --write`
and approved again before any run). Then in `<ws>`, with the route's install command from step 1, quoted:
```bash
AGENT_INSTALL='<install command>' INFERENCE_PORT=11434 docker compose build
```
Done when the `slice-proof-generator` image is built; it starts from the image digest in the contract (`<ws>/.env`).

**Step 7 — Observe the workspace before generating.** In `<ws>`, and note the models the inference server holds:
```bash
INFERENCE_PORT=11434 docker compose run --rm generator sh -c 'node /usr/local/bin/observe.mjs before > /work/obs/before.json'
```
```bash
(shasum -a 256 obs/before.json; ollama list) >> run.txt
```
(With LM Studio, use `lms ls` instead of `ollama list`.)
Done when `<ws>/obs/before.json` shows `"registry": "unreachable …"`, `"internet": "unreachable …"`, `"inference": "reached (HTTP …)"`,
the 7 inputs, and a `mounts` list with `/work/inputs` read-only (`ro`). If inference is unreachable, the inference server is
not running or listens on another port. If the registry or the internet is reached, stop: the isolation failed. The
hash in `run.txt` shows later that `before.json` was not changed during generation.

**Step 8 — Generate.** In `<ws>`, start the container and run the route's CLI inside it with the prompt in `/work/PROMPT.txt`:
```bash
INFERENCE_PORT=11434 docker compose run --rm generator bash
```
Inside: `cd /work/out`, then run the CLI with the model as the CLI's own documentation says (the inference server is at
`$INFERENCE_URL`; `OLLAMA_HOST`, `OLLAMA_API_BASE` and `OPENAI_BASE_URL` are set to it), giving it the text of
`/work/PROMPT.txt` as its instruction. Do not add guidance of your own beyond the prompt; if you must answer the CLI's
questions, note each question and answer. Write the exact command line and start and end times into `<ws>/run.txt`.
When the CLI is done, still inside the same container, record what the run left behind (the CLI's own files in the home
folder are the agent state REQ-SRC-05 asks to capture), then leave:
```bash
node /usr/local/bin/observe.mjs after > /work/obs/after.json
exit
```
Done when `ls <ws>/out` shows `migration.sql`, `route.ts` and `ConflictView.tsx`, and `<ws>/obs/after.json` exists.

**Step 9 — Check the observations.** Compare `home.listed` in `<ws>/obs/before.json` and `after.json`: files the CLI added
(history, settings) are expected and recorded; anything that looks like memory or rules brought from outside is not, and is
reported back with the run. Then run `ollama list >> run.txt` (or `lms ls`) again: the relay reaches the whole inference
server, so a model that appeared during the run means the generator made the server fetch one, which is reported back.

**Step 10 — Run the deciding checks**, from `app/` of the repository, never inside the workspace:
```bash
SLICE_OUT=<ws>/out SLICE_RECIPE=<recipe> SLICE_RESULTS=<ws>/results.json npm run slice:check
```
Done when `<ws>/results.json` exists. The command passes only when all five checks pass; a failure is a result too, with
the reason in each check's `evidence`.

**Step 11 — Hand back.** Tell the agent session the path `<ws>`. It reads `out/`, `results.json`, `obs/before.json`, `obs/after.json`,
`contract.json` and `run.txt`, compares `results.json`'s `harness` hashes with the contract's deciding checks, hashes
everything, and records the run (it copies them to `sdd/records/evidence/source/<date>/run-<n>/`
for custody; the database records wait for T-SETUP01-02). Do not edit anything in `<ws>/out` after step 10.

## After the three runs (agent and Demo, not you)

The recording session writes the run manifests (with `actual_inputs` from `obs/before.json`, `output_hashes` and
`results` from `results.json`), shows the two rejections of AC-33 (a code-only patch and a manifest citing another contract
digest, both refused by the run-manifest route), and writes coverage inventory v2 (the slice demonstrated by the proof; the
product's own draft slice transitional, DEC-215) and the next expansion (package readiness and the Gate 1 transition,
architecture §8). Demo assesses the check results independently (G7); then the Gate 2 on the exact output (DEC-216).

## Limits, stated

- The race check runs on PGlite, one connection: the two saves on one base run one after the other, not in parallel. A real
  concurrent race needs a Postgres with two connections; the product's own suite does that on staging (remote mode).
- The UI check renders the component to HTML and reads it; it does not click. A person looking at the component is part of
  Demo's assessment.
- Inputs are copied as whole files; only the sections the recipe names govern.
- The checks import the candidate's `route.ts` and `ConflictView.tsx` into the checking process on your Mac. The harness
  files are hashed before any candidate code runs, and the recording session compares those hashes with the contract, but
  a hostile candidate could still change what the process sees while it runs. A local model writing to a recipe is not
  expected to try; running the checks in a throwaway container would remove the residue.
