---
id: gen-draft-v1
title: Generation recipe — discovery draft persistence slice
status: draft recipe (F-04); frozen by hash in a generation_contracts row when a run uses it
slice: architecture.md §8 "Discovery draft persistence" (package 2da52a92, DEC-039)
---

# gen-draft-v1

This recipe expresses inputs, outputs and capabilities for regenerating the proof slice. It names no proprietary agent
(REQ-SRC-06): any agent or local model within the approved profile bounds may execute it.

## Allowed inputs (nothing else may be read by the generator)
| Input | Reference |
|---|---|
| Specification | `sdd/specs/sdd-first-gui/spec.md` §3 J-02 (REQ-J02-01..05), §4 discovery group, §6 row "Save discovery/source draft", §13 row "Save conflict", §14 |
| Constitution | `sdd/constitution.md` C-07, C-08 |
| Architecture | `sdd/plan/architecture.md` §§1–4 (framework, schema v0 "discovery & source", protected operations API "Save draft", attachments n/a) |
| Dependency pins | `app/package-lock.json` (hash recorded in the run manifest) |
| This recipe | `app/generation/gen-draft-v1.md` |

Excluded by the isolation procedure (REQ-SRC-05): the existing generated implementation of the slice, chat history, agent
memory, global/repository rules, skills, MCP tools, caches, network retrieval other than the package registry and the
declared inference endpoint.

## Required outputs (behaviour compared, not bytes)
1. A migration creating `drafts` and `draft_versions` with `version`/`base_version`, `content_sha256`, member-scoped RLS.
2. A `security definer` transition `save_draft(project, draft, expected_version, content, actor, request_id)` that is
   idempotent by request id, refuses non-members and non-admitted users, and on a stale `expected_version` keeps the losing
   contribution as a conflict row and returns both versions.
3. `PUT /api/v1/projects/:id/drafts/:draftId` returning 200 saved / 409 conflict (both versions) / 401 / 404 (unknown draft, or a caller who is not an admitted current member: DEC-160) / 422.
4. A conflict UI state showing both versions with reconciliation actions and no silent overwrite.

## Deciding checks (approved from the criteria before generation; read-only to the generator)
| Check | Criterion | Expected |
|---|---|---|
| AC-08 race: two saves on the same base + a stale AI proposal | AC-08 | first wins, second is a conflict with both contents; no row lost |
| AC-02 denial subset: non-member / non-admitted / removed member save; non-member read | AC-02 | ERR_FORBIDDEN; RLS returns zero rows |
| Schema conformance of `drafts` / `draft_versions` | REQ-J02-04 | columns and invariants above |
| API contract conformance | architecture §3 | exact status codes |
| Conflict UI renders both versions | spec §13 | both contents visible; reconciliation required |

## Profile bounds and network
Any eligible local profile (DEC-021: cap USD 0, so local only); declared network = package registry + inference endpoint.

## Exit conditions (architecture §8)
Clean regeneration passes all deciding checks; an upstream repair (e.g. a changed conflict message rule in the spec)
survives regeneration; a handoff between two available local agents/models within bounds yields an output passing the
same checks; manifests and isolation observations retained; Gate 2 verdict on the exact output.
