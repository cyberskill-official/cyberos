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
| 1 | C | `gen-draft-v1` | clean-regeneration | AC-32 clean isolated regeneration |
| 2 | C | `gen-draft-v2` | repair | AC-33 the repaired conflict message survives regeneration (DEC-214) |
| 3 | D | `gen-draft-v2` | handoff | AC-33 another model, same contract, same checks |

Run 1's attempts so far are recorded in `sdd/records/evidence/source/2026-11-05/run-1/attempts.md`. Route A under
OpenCode made no output in five attempts: qwen3-coder wrote its tool calls as plain text at random. Route B (Aider,
devstral:24b) made output in two of three attempts, and each failed the checks on a different defect (1, 0 and 1 of 5
passed). Contract revision r2 therefore runs route A's qwen3-coder under Aider too, which makes no tool calls; the routes
differ by model. Runs 1 and 2 are on route A again, and route B does the handoff, run 3. Under r2 route A's first attempt
also failed (no output: mismatched code fences). Every defect in the nine attempts would have shown in a single test run,
so revision r3 gives the generator a smoke check it runs after each edit (below).

Both local routes failed run 1 within their timeboxes (13 attempts, best 1 of 5; PRG-1653). DEC-213's fallback, chosen
in DEC-227 and bounded in DEC-228 (architecture v0.3 §8, Gate 1 DEC-229), is two cloud routes in Claude Code on the web,
contract revision r5: route C and route D are the same agent with two different models, each pinned by exact model ID
in the workspace repository's `.claude/settings.json`. The agent's version cannot be pinned, so each run records it
first. The local steps of revisions r1 to r4 (container, relay, Aider) are in this file's history at commit f35c64d8.

Each route has a 2-day timebox counted from its first attempt; a run that fails its checks may be retried inside it,
each attempt in a new workspace and a new repository, and every attempt is handed back, failed ones too.

Files (all under `app/generation/`): the recipes `gen-draft-v1.md` and `gen-draft-v2.md`; `slice-proof/contract-gen-draft-v1.json`
and `-v2.json` (the contract inputs, every hash computed by `contract.mjs`); `slice-proof/checks.ts` (the deciding checks),
`slice-proof/fixture/base.sql` (the base schema), `slice-proof/prepare.mjs` (builds a workspace repository) and
`slice-proof/workspace/` (`smoke.mjs` and `observe.mjs`, which the session runs, and `cloud/start.sh` and `cloud/PROMPT.md`).
`app/tests/slice_proof_harness.test.ts` shows the checks pass the product's own slice and its correct variants, and fail
each seeded defect.

A workspace repository holds only: `inputs/` (the 7 declared inputs), `start.sh`, `PROMPT.md`, `smoke.mjs`,
`observe.mjs`, `package.json`, `package-lock.json`, `.claude/settings.json` (the model, nothing else), `.gitignore`, and
empty `out/` and `obs/`. No CLAUDE.md, AGENTS.md, rules, skills, agents, hooks or MCP configuration (architecture §8).
The session runs `start.sh` first: it records `claude --version` and `node --version` in `obs/`, points `/work` at the
repository so the recipe's paths hold, installs the pinned lockfile from the npm registry and writes `obs/before.json`.

## Before the first run (once)

**Step 1 — Name the two models.** Route C (runs 1 and 2) and route D (run 3, the handoff) take two different exact model
IDs, for example `claude-opus-5-5` and `claude-sonnet-5-5`. Done when you have both IDs.

**Step 2 — Check what your account would add to a cloud session.** A cloud session also loads the skills enabled on
claude.ai and the connectors enabled on the session. At claude.ai, in Settings, turn off every skill and connector for
the runs, and check that extra usage is off (DEC-228). Done when none is enabled and extra usage is off.

**Step 3 — Create the cloud environment.** At claude.ai/code, open the environment menu, add an environment named
`slice-proof`: network access Custom, allowed hosts only `registry.npmjs.org`, no environment variables, no setup script.
Done when the environment shows Custom with that one host.

**Step 4 — Fill the two contracts.** From `app/` of the repository:
```bash
mkdir -p ~/slice-proof && cp generation/slice-proof/contract-gen-draft-v1.json generation/slice-proof/contract-gen-draft-v2.json ~/slice-proof/
```
In both copies replace the two `FILL:` model values, and nothing else: route C's and route D's model IDs from step 1.
Then `grep -c FILL ~/slice-proof/contract-gen-draft-v*.json` must print `0` for each. Hand both files back and wait: the
contracts and the deciding checks are approved and frozen before any generation (G3). The recording session keeps the
approved files beside the earlier revisions (`sdd/records/evidence/source/2026-11-05/contract-gen-draft-v1.r5.approved.json`);
the latest approved revision is the one to use.

## Each run (run 1, then 2, then 3)

Commands run from the `app/` folder of a clone at the commit the contracts were approved on, unless the step says otherwise.
In these steps `<recipe>` is `gen-draft-v1` for run 1 and `gen-draft-v2` for runs 2 and 3, `<route>` is `C` for runs 1
and 2 and `D` for run 3, `<approved>` is that recipe's latest approved contract file, and `<ws>` is a new folder name for
every attempt (for example `run-1-c1`).

**Step 5 — Prepare the workspace repository.**
```bash
node generation/slice-proof/prepare.mjs <recipe> ~/slice-proof/<ws> <approved> <route>
```
Done when it prints `workspace ready` with `7 files`, the route's model and a commit. It refuses a folder that is not
empty, a folder inside a checkout of the repository, a contract that differs from the committed one in anything but the
filled values, a model that is no `claude-…` ID and two routes with the same model.

**Step 6 — Publish it as a new private repository.** One repository per attempt, so no session sees another attempt's
output:
```bash
cd ~/slice-proof/<ws> && gh repo create <owner>/slice-proof-<ws> --private --source . --push
```
Done when it prints the repository URL. Claude Code on the web must be able to reach it (the Claude GitHub App on that
owner, or the `gh` connection from `/web-setup`).

**Step 7 — Generate.** At claude.ai/code start a new session: the repository `slice-proof-<ws>`, the environment
`slice-proof`, the model picker set to the route's model. Send exactly this message, and nothing else during the session:
```
Follow PROMPT.md in the repository root exactly.
```
Note the start time. Do not answer questions or add guidance; if the session asks something, it is a result too. Done
when the session has pushed its branch (it shows in the session's changes) or has stopped. Note the end time, the
session's URL and the branch name.

**Step 8 — Bring the output back**, from `~/slice-proof/<ws>`:
```bash
git fetch origin && git checkout <branch> && ls out obs
```
Done when `out/` shows `migration.sql`, `route.ts` and `ConflictView.tsx` and `obs/` shows `agent-version.txt`,
`before.json` and `after.json`. A missing file is a result: hand it back as it is.

**Step 9 — Run the deciding checks**, from `app/` of the repository, never inside the workspace:
```bash
SLICE_OUT=~/slice-proof/<ws>/out SLICE_RECIPE=<recipe> SLICE_RESULTS=~/slice-proof/<ws>/results.json npm run slice:check
```
Done when `~/slice-proof/<ws>/results.json` exists. The command passes only when all five checks pass; a failure is a
result too, with the reason in each check's `evidence`.

**Step 10 — Hand back.** Tell the agent session `<ws>`, the start and end times, the session URL and the branch. It reads
the branch's `out/` and `obs/`, `results.json` and `<ws>.contract.json`, compares `results.json`'s `harness` hashes with
the contract's deciding checks and the `inputs` in `obs/after.json` with the contract, hashes everything and records the
run under `sdd/records/evidence/source/<date>/run-<n>/`. Do not edit anything in the workspace after step 9.

## After the three runs (agent and Demo, not you)

The recording session writes the run manifests (with `actual_inputs` from `obs/before.json`, `output_hashes` and
`results` from `results.json`), shows the two rejections of AC-33 (a code-only patch and a manifest citing another contract
digest, both refused by the run-manifest route), and writes coverage inventory v2 (the slice demonstrated by the proof; the
product's own draft slice transitional, DEC-215) and the next expansion (package readiness and the Gate 1 transition,
architecture §8). Demo assesses the check results independently (G7); then the Gate 2 on the exact output (DEC-216).

## Limits, stated

- In a cloud session the agent runs the observations itself (`start.sh`, `observe.mjs after`) in the same machine it
  generates in, and the inputs are not read-only to it; the observations and the input hashes in `obs/after.json` are
  compared with the contract, and the session's transcript (its URL) shows every command it ran.
- The network allowlist is the environment's setting, not observed from inside: `obs/before.json` shows the registry
  reached and `example.com` refused, which is what the allowlist should give.
- The agent's version is recorded, not pinned (DEC-228); the model is pinned by ID, and the cloud VM image is not pinnable.
- The race check runs on PGlite, one connection: the two saves on one base run one after the other, not in parallel. A real
  concurrent race needs a Postgres with two connections; the product's own suite does that on staging (remote mode).
- The UI check renders the component to HTML and reads it; it does not click. A person looking at the component is part of
  Demo's assessment.
- Inputs are copied as whole files; only the sections the recipe names govern.
- The checks import the candidate's `route.ts` and `ConflictView.tsx` into the checking process on your Mac. The harness
  files are hashed before any candidate code runs, and the recording session compares those hashes with the contract, but
  a hostile candidate could still change what the process sees while it runs. Running the checks in a throwaway container
  would remove the residue.
