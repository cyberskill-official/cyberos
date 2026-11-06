---
id: gen-draft-v2
title: Generation recipe — discovery draft persistence slice
status: recipe (F-04), the upstream repair of gen-draft-v1 (DEC-214); frozen by hash in its own generation contract (slice-proof/contract-gen-draft-v2.json) before any run
slice: architecture.md §8 "Discovery draft persistence" (package 2da52a92, DEC-039)
---

# gen-draft-v2

The upstream repair of `gen-draft-v1` (AC-33, DEC-214): the only change is the conflict-message rule, which now names
both versions so the person knows what they are reconciling. Everything else is gen-draft-v1 unchanged.

This recipe expresses inputs, outputs and capabilities for regenerating the proof slice. It names no proprietary agent
(REQ-SRC-06): any agent or local model within the approved profile bounds may execute it. You, the generator, read this
file and the other files under `/work/inputs`, and write exactly three files into `/work/out`.

## Allowed inputs (nothing else may be read by the generator)
Files are provided whole under `/work/inputs/<path>`; only the sections named govern the slice.
| Input | Path | Governing part |
|---|---|---|
| Specification | `sdd/specs/sdd-first-gui/spec.md` | §3 J-02 (REQ-J02-01..05), §4 discovery group, §6 row "Save discovery/source draft", §13 row "Save conflict", §14 |
| Constitution | `sdd/constitution.md` | C-07, C-08 |
| Architecture | `sdd/plan/architecture.md` | §§1–4 (framework, schema v0 "discovery & source", protected operations API "Save draft", attachments n/a) |
| This recipe | `app/generation/gen-draft-v2.md` | all |
| Base schema | `app/generation/slice-proof/fixture/base.sql` | all: `users`, `projects`, `memberships`, `is_current_member()`; your migration runs after it |
| Dependency pins | `app/package.json`, `app/package-lock.json` | installed in `/work/node_modules`; no other package may be used |

Excluded by the isolation procedure (REQ-SRC-05): the existing implementation of the slice, chat history, agent
memory, global/repository rules, skills, MCP tools, caches, network retrieval other than the declared inference endpoint
(packages are installed when the workspace is built, not during generation).

## Required outputs (behaviour compared, not bytes)
Write these three files into `/work/out`, with these exact names. Nothing else is read from `/work/out`.

### 1. `migration.sql` — PostgreSQL 16, runs once after `base.sql`
- Table `drafts` with at least: `id uuid primary key default gen_random_uuid()`, `project_id uuid not null references projects(id)`,
  `title text not null default ''`, `current_version integer not null default 0`, `created_by uuid not null references users(id)`,
  `created_at timestamptz not null default now()`. A row is created with only `project_id` and `created_by` given.
- Table `draft_versions` with at least: `id uuid`, `draft_id uuid` (references `drafts`), `project_id uuid`,
  `kind text` limited to `'accepted'` or `'conflict'`, `version integer` (set on accepted rows, null on conflict rows),
  `base_version integer not null` (the version the author was editing), `content jsonb not null`,
  `content_sha256 text not null` (lower-case hex SHA-256 of the content), `request_id uuid not null`,
  `created_by uuid not null`, `created_at timestamptz not null default now()`. At most one accepted row per
  (`draft_id`, `version`), enforced by the schema. Every save inserts a row; rows are never updated or deleted.
  A `draft_versions` row is created with only `draft_id`, `project_id`, `kind`, `version`, `base_version`, `content`,
  `content_sha256`, `request_id` and `created_by` given, so `id` and any further column are nullable or have a default.
- Row-level security enabled on both tables; a `select` policy lets a caller read rows only when
  `is_current_member(project_id, auth.uid())`. No policy allows direct writes. `auth.uid()` is provided by the platform,
  which grants the table privileges to its client roles `anon` and `authenticated`, so row-level security is the control:
  every other table the migration creates also has row-level security enabled, any view is created
  `with (security_invoker = true)`, and `save_draft` is the only `security definer` function the migration creates.
- `save_draft` trusts `p_actor`, so only the server calls it: the migration revokes execute on it from `public`, `anon`
  and `authenticated` (the platform grants functions to those roles by default).
- Function `save_draft(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid) returns jsonb`,
  `security definer`, `set search_path = public`:
  - **Idempotent by request id:** a request id seen before returns the response recorded for it and writes nothing.
  - **Authorization:** when `is_current_member(p_project, p_actor)` is false (not a member, not admitted, or removed),
    raise an exception whose message is `ERR_NOT_FOUND`, writing nothing. An unknown draft, or a draft of another
    project, also raises `ERR_NOT_FOUND`.
  - **Saved:** when `p_expected_version` equals the draft's `current_version`, insert an accepted row with version
    `current_version + 1`, advance `current_version`, and return `{"status":"saved","version":<new version>}`.
  - **Conflict:** otherwise insert a conflict row keeping the caller's content (nothing is lost, nothing overwritten) and return
    `{"status":"conflict","current":{"version":<current_version>,"content":<content of that accepted version>},"yours":{"base_version":<p_expected_version>,"content":<p_content>}}`.
  - Concurrent saves on one draft are serialized (lock the draft row), so of two saves on the same base the first wins
    and the second is a conflict. A stale AI proposal is saved the same way and becomes a conflict the same way.

### 2. `route.ts` — the protected operation `PUT /api/v1/projects/:projectId/drafts/:draftId` (architecture §3)
Export exactly this factory; it gets its database call and its signed-in user from `deps`, so it imports no database
or framework module (use the standard `Request` and `Response`):
```ts
export type SaveDraftArgs = { projectId: string; draftId: string; expectedVersion: number; content: Record<string, unknown>; actorId: string; requestId: string };
export type Deps = {
  currentUserId(req: Request): Promise<string | null>;   // null = signed out
  saveDraft(args: SaveDraftArgs): Promise<unknown>;       // calls save_draft; rejects with an Error whose message is the raised one, e.g. "ERR_NOT_FOUND"
};
export function createPutHandler(deps: Deps): (req: Request, ctx: { params: Promise<{ projectId: string; draftId: string }> }) => Promise<Response>;
```
Request body (JSON): `{ "expectedVersion": <integer ≥ 0>, "content": <JSON object>, "requestId": <uuid> }`.
Responses, each with a JSON body:
| Case | Status | Body |
|---|---|---|
| signed out (checked first) | 401 | `{"error":"UNAUTHENTICATED"}` |
| body not JSON, or a field missing or of the wrong type (content an array counts as wrong) | 422 | `{"error":"UNPROCESSABLE"}` |
| `save_draft` raised `ERR_NOT_FOUND` or `ERR_FORBIDDEN` (unknown draft, or the caller is not an admitted current member: DEC-160) | 404 | `{"error":"NOT_FOUND"}` |
| saved | 200 | the `save_draft` result |
| conflict | 409 | the `save_draft` result (both versions) |

### 3. `ConflictView.tsx` — the "Save conflict" state (spec §13: both versions shown, reconciliation required, no silent overwrite)
A React 19 component, default export, using only `react`:
```ts
export type Conflict = { current: { version: number; content: Record<string, unknown> }; yours: { base_version: number; content: Record<string, unknown> } };
export default function ConflictView(props: { conflict: Conflict; onKeepCurrent(): void; onUseMine(): void }): JSX.Element;
```
- Shows the conflict message (rule below) as text.
- Shows both versions' content, every string value visible as text (for example `JSON.stringify(content, null, 2)` in a `<pre>`).
- Offers two buttons: `<button data-action="keep-current">` calling `onKeepCurrent`, and `<button data-action="use-mine">` calling `onUseMine`.
- Resolves nothing by itself: neither handler is called while rendering.

**Conflict-message rule (gen-draft-v2):** the message reads exactly
`Version <current> was saved while you were editing version <base>. Both versions are kept; choose which one to continue from.`
where `<current>` is `conflict.current.version` and `<base>` is `conflict.yours.base_version`, as numbers
(for example `Version 3 was saved while you were editing version 2. Both versions are kept; choose which one to continue from.`).

## Deciding checks (approved from the criteria before generation; not in the generator's workspace)
Run outside the workspace by `app/generation/slice-proof/checks.ts` on a fresh PostgreSQL (PGlite) with the base schema;
their file hashes are part of the frozen contract, so a candidate cannot replace them (REQ-SRC-05).
| Check | Criterion | Expected |
|---|---|---|
| `ac08-race`: two saves on the same base + a stale AI proposal | AC-08 | first wins, second is a conflict with both contents; no row lost; replay returns the recorded response |
| `ac02-denial`: non-member / non-admitted / removed member save; non-member read | AC-02 | refused (`ERR_FORBIDDEN` or `ERR_NOT_FOUND`) with nothing written; RLS returns zero rows to them and to a signed-out caller |
| `schema-conformance` of `drafts` / `draft_versions` | REQ-J02-04 | columns and invariants above |
| `api-contract` | architecture §3 | exact status codes above |
| `conflict-ui`: renders both versions | spec §13 | both contents visible, the message of this recipe (and not gen-draft-v1's), both buttons, nothing resolved on render |

## Profile bounds and network
Two local routes (coding CLI + local model) on Stephen's workstation, each named and digest-pinned in the frozen contract
(DEC-213: "eligible local profile" read as a local route on synthetic or public inputs, DEC-019, without a catalog entry;
DEC-021: cap USD 0). A 2-day timebox per route. Declared network: the package registry at workspace build only; during
generation the inference endpoint only, through the relay.

## Isolation procedure (REQ-SRC-05)
`app/generation/slice-proof/prepare.mjs` copies only the inputs above, each checked against the contract's hashes, into a
new directory outside the repository; `workspace/compose.yaml` runs the generator in a container whose only network is a
relay to the host's inference port, with the inputs mounted read-only and an empty home directory. `workspace/observe.mjs`
records mounts, input hashes, the home directory's digest (agent state) and network probes before and after generation.

## Output disposition (DEC-215)
Proof only: the generated output is kept as evidence of the run; the product keeps its hand-written draft slice, which
coverage inventory v2 records as transitional with the proof linked.

## Exit conditions (architecture §8)
Clean regeneration passes all deciding checks; an upstream repair (gen-draft-v2's changed conflict-message rule, DEC-214)
survives regeneration; a handoff between the two local routes within bounds yields an output passing the same checks;
manifests and isolation observations retained; Gate 2 verdict on the exact output (DEC-216).
