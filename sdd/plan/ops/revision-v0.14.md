---
id: REV-SDD-014
title: Revision v0.14 — change manifest and review guide (package candidate 1)
date: 2026-11-06
status: draft package for RV14 and Gate 1; Q1 to Q4 answered (DEC-228); not reviewed or approved
derives_from: DEC-213, DEC-226, DEC-227; run 1 attempts 1 to 13 (PRG-1653; sdd/records/evidence/source/2026-11-05/run-1/attempts.md)
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft); Demo (RV14)
branch: rev/v0.14-2026-11-06
---

# Revision v0.14 — the slice proof's cloud routes

Both local routes failed run 1 within their timeboxes (13 attempts, best 1 of 5 deciding checks; PRG-1653). DEC-213 named the fallback, cloud coding agents through a revision and Gate 1; DEC-227 chose it: Claude Code on the web under Stephen's existing plan, two different models, the handoff between models. The approved architecture §8 allows only "any eligible local profile (DEC-021)", so this revision states the cloud routes there. Nothing else in the slice changes: the slice, its governing inputs, the deciding checks and the rest of the exit conditions stay as approved.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/plan/architecture.md` | version 0.3; §8 generation contract: route bounds name local routes (DEC-213) or cloud routes (DEC-227), pinned by model ID with the agent version recorded; declared network for cloud routes, npm registry only (Q1); cost basis, Stephen's existing plan outside DEC-021's cap (Q2); data terms, Team plan (Q3); inputs the declared sections and synthetic data, no secret. §8 isolation: the cloud session's workspace repository holds only declared inputs, no agent configuration beyond a hashed settings file pinning the model. §8 exit conditions: "two available agents/models", local or cloud | DEC-213, DEC-227, DEC-228 |

Not changed: `sdd/constitution.md` (v0.8; C-20 holds because the output is pushed to the repository and the records stay in ordinary files; C-22 and C-23 govern SDD's own inference, not external generation), `sdd/specs/**` (REQ-SRC-05 already allows declared inference and dependency access; REQ-SRC-06 already asks for the actual agent, model and settings "when observable" and the disclosure of unknown metadata), `sdd/plan/plan.md` (§5 already says "two available agents within approved bounds"; §4's DEC-021 rows govern SDD's AI profiles and evaluation), `sdd/tasks/**`, `sdd/plan/adr/**`, the baselines.

## 2. Facts checked (Claude Code documentation, read 2026-11-06)

- Network levels per cloud environment: None, Trusted (package registries, GitHub, cloud SDKs), Full, Custom allowlist. At None the Anthropic API stays reachable for Claude Code's own requests, and package installs fail. The setup script runs under the environment's one network level; switching level between setup and generation is not documented. (code.claude.com/docs/en/cloud-environments)
- Model: an exact ID pins the model (`claude-opus-5-5`, `claude-sonnet-5-5`) through `/model`, or the `model` field of the repository's `.claude/settings.json`, which a single-repository cloud session reads. Whether the session displays the model that served it is not documented. (model-config; settings, "settings in cloud sessions")
- Agent version: pinning the Claude Code version of a cloud session is not documented; the version is observable (`claude --version` in the session).
- Carry-over: the repository's CLAUDE.md, `.claude/rules`, skills, agents, `.mcp.json` and settings hooks load; the user's `~/.claude` files, user skills and user MCP servers do not. There is no switch that disables repository configuration, so isolation comes from what the workspace repository holds.
- Cost: cloud sessions count toward the plan's usage limits, with no separate charge for the cloud VM; how extra usage applies to them is not documented. (claude-code-on-the-web)

## 3. Questions answered by Stephen (DEC-228)

- **Q1 Network while generating.** At None, `npm install` fails, so the smoke check's dependencies must already be in the workspace. Options: (a) Custom allowlist with only the npm registry: matches the approved "package registry + inference only" word for word, installs work; trade-off: not literally none. (b) None, with the dependencies committed to the workspace repository (`node_modules` from the pinned lockfile, hashed); trade-off: a large workspace commit, and the generator cannot add a package. Recommendation: (a). **Answered (a), Stephen, 2026-11-06: "npm registry only".**
- **Q2 Cost basis and DEC-021.** DEC-021's USD 0 cap governs SDD's own paid AI requests and evaluation (P03-5); external generation is billed outside SDD (baseline D-023: "external tool billing is not automatically controlled"). Options: (a) a decision row reading DEC-021 as not covering external generation, with the cost basis "Stephen's existing Claude plan, no marginal spend, extra usage off for the runs"; (b) a new entry granting a small cap for the proof. Recommendation: (a), with Stephen confirming his plan and that extra usage is off. **Answered (a), Stephen, 2026-11-06: "Leave them out"; recorded in DEC-228.**
- **Q3 Data terms (D-022).** The inputs are spec sections from this private repository plus synthetic data. D-022 asks no provider training on CyberSkill inputs. On Pro and Max plans the "help improve Claude" setting decides training; Team and Enterprise do not train by default. Which plan does the account use, and is that setting off? Recommendation: confirm it off before the first cloud run, recorded with the contract. **Answered, Stephen, 2026-11-06: "Team, no training".**
- **Q4 Agent version.** The model ID can be pinned, the Claude Code version cannot. Options: (a) the contract pins the model ID through the workspace's `.claude/settings.json` and each run records `claude --version` first, a different version disclosed in the manifest (REQ-SRC-06); (b) require the same version across all three runs and redo a run on a change. Recommendation: (a). **Answered (a), Stephen, 2026-11-06: "Record each run".**

## 4. What the reviewer should examine (RV14, Demo)

1. That the package changes nothing but the items of §1: `git diff d0051423 <package commit> -- sdd/constitution.md sdd/specs sdd/plan sdd/tasks`.
2. §8 against DEC-213 and DEC-227: local routes unchanged; cloud routes pinned by model ID, version recorded each run, npm-only network, cost basis and data terms as DEC-228 records, declared inputs and synthetic data only, no secret.
3. That REQ-SRC-05 and REQ-SRC-06 are met by the new isolation row without a spec change.
4. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (DEC-147).

## 5. Path to governing

1. Done: Stephen answered Q1 to Q4 (DEC-228); §8 states them; package candidate 1 is committed and hashed in §6.
2. C-11 review RV14 by Demo with own hashes.
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-SOURCE-01; the analyst records it (resolves gate1-v014).
4. The implementer session then drafts contract revision r5 with the cloud routes (DEC-227), for Stephen's approval.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate.

## 6. Package candidate 1 (2026-11-06)

Commit `d74d07df8a04ce12a73c7b0fe3fcf96289cae7c3` on `rev/v0.14-2026-11-06`, from `impl/first-wave` d0051423. Subject SHA-256 at that commit (RV14 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.8) | `76746cc6e87b659792a906db36d539c045683064e2ae5286237891f1743faa62` |
| `sdd/specs/sdd-first-gui/spec.md` (unchanged, v0.9) | `08d8d4bbc16f2e3273940e8124076657b0195ff6f86f1a650a37ecab18c1d370` |
| `sdd/plan/plan.md` (unchanged, v0.13) | `e9c961e51d9c0f8c1ede4eb07152e41735f107e10660bad8918bca8f6045c2d4` |
| `sdd/plan/architecture.md` (v0.3) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |
| `sdd/tasks/tasks.md` (unchanged, v0.13) | `c8d122aa5960679ddf502c5a4c96bd5a00d29feac3ed5e116aec3153e53e5c30` |
