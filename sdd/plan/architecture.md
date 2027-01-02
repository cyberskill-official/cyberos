---
id: PLAN-ARCH-001
title: PLAN-01 detailed architecture proposals (T-PLAN01-01 … 08)
version: 0.5
approval: derived, never written here - the Gate 1 verdicts in sdd/records/decisions.md (DEC-039 onward) say whether this exact revision governs; run sdd/tools/status.py. This header is written before hashing and does not change afterwards (C-13; REC-AUDIT-001 F-2). Content unchanged from 0.1 except this header, the title line and, in 0.3, §8's generation contract, isolation and exit conditions for the cloud routes (DEC-227), in 0.4, §7's pairing, jobs, claim and result lines for a service identity (revision v0.26.2; DEC-366, DEC-367, DEC-368), and in 0.5, §4's points 3 and 4 and §5's complete project archive (revision v0.49; DEC-618, T-ENT01-07)
derives_from: SPEC-SDD-001 §§4–11; PLAN-SDD-001 §2, §5; ADR-001, ADR-002, ADR-003; DEC-014, DEC-016, DEC-019–DEC-024; DEC-213, DEC-227; DEC-366, DEC-367, DEC-368 and ADR-016 point 1a (0.4)
---

# PLAN-01 detailed architecture proposals v0.5

Labels: **B** accepted outcome · **P** proposed · **U** unresolved · **UF** unverified feasibility. Every proposal names at least one alternative. A proposal that would change a B outcome needs a product decision instead.

## 1. Framework and runtime (T-PLAN01-01, P)

| Choice | Proposal | Alternatives considered | Why |
|---|---|---|---|
| Web application | **Next.js (App Router), TypeScript**, deployed on Vercel with Fluid compute; server-side domain layer in Route Handlers; no client-side authority | SvelteKit or Remix (equally capable; fewer Vercel-specific references); separate API service (more infrastructure than the pilot needs) | Vercel-native deployment, previews and rollback; one codebase |
| Data access | `@supabase/supabase-js` with the user's session for **reads under RLS that ask the read check (member, reader or holder above)**; **privileged writes only inside the domain transition layer** (Postgres functions invoked with the service role from server code) | Direct table writes from the client (would rely on RLS alone — rejected by ADR-001) | RLS is a safety net; the transition layer is the authority (spec §6) |
| Transactions | Gate and revision transitions as **Postgres functions** (`SECURITY DEFINER`, explicit checks of identity, membership, holding, current approver assignment, subject hash, prerequisites, idempotency key) so one transaction records the verdict | Application-side transactions across several statements (race-prone) | AC-18 ordering guarantees in one place |
| Migrations | Supabase CLI `supabase/migrations`, expand/contract discipline; applied to the staging branch first, to production only by the release authority | ORM-driven migrations (adds a second schema source) | Matches plan §3.1 |
| Testing | Vitest + Playwright against a Supabase branch with synthetic data; race tests via parallel API calls | — | AC test map |
| Secrets | Vercel environment variables per environment; service role never in the browser; Blob token server-only | — | Spec §10 credential rules |

## 2. Physical schema v0 (T-PLAN01-01, P)

All tables carry `project_id` where scoped, `created_at`, `created_by`; immutable tables have no `UPDATE` grants. Content-bearing immutable rows store `content_sha256`. A `journal` table chains hashes of decision rows nightly (runbook §0).

| Group | Tables (key columns) | Invariants |
|---|---|---|
| People & policy | `users` (admitted_at), `projects`, `memberships` (user, project, member role (a role of the list), effective range), `approver_assignments` (project, user, effective_from, effective_to), `org_policy` (catalog, budgets, cap), `project_settings`; the areas; the area and the restricted mark of a project; the list of rights; the roles; the holdings (person, role, scope, start, end, given by); the record of role changes; `users.display_name`; `projects` and `memberships` are records of the core | Current assignment = row with open effective_to; RLS: membership on `project_id` |
| Discovery & source | `conversations`, `questions`, `answers`, `assumptions`, `context_selections` (ref type, ref id, hash), `drafts` (version, base_version, content, content_sha256), `spec_sets` (versioned), `criteria`, `policy_versions`, `adr_refs` | Draft save requires `expected_version = current`; conflict keeps both rows |
| Approved work | `packages`, `package_revisions` (immutable: spec_set ref, criteria, plan, tasks, content_sha256, predecessor), `contributions` (human, kind, subject hash), `reviews` (reviewer, subject hash, findings, verdict), `decisions` (gate 1/2, verdict, subject hash, actor, at, idempotency key), `authorizations` (active/paused history) | Exactly one current approved revision per package; supersession in the same function as approval |
| Delivery & evidence | `progress_reports`, `deliveries` (identity, version), `submissions` (immutable declarations), `check_definitions`, `check_runs`, `evidence_items` (criterion, run, delivery, object_sha256), `objects` (sha256 PK, size, mime, storage path, mirror status), `assessments`, `findings`, `resolutions` | Acceptance function checks every required criterion satisfied, no blocking finding, versions match, review present |
| Capability & release | `capabilities` (target intent, accepted delivery), `releases` (deployed version, schema version, authorized_by) | None derived from another |
| Portability & proof | `exports` (manifest JSON, scope, hashes), `adapter_configs` (name, version pins, enabled, generation), `projections` (isolated outputs, loss report), `handoffs` (checkpoint), `coverage_units`, `generation_contracts`, `run_manifests`, `proofs` | Neither toolkit required; proof links exact source/config/output |
| Inference & continuity | `profiles` (runtime, route class, model id + digest, bounds, tier), `devices` (user, pairing, revoked_at), `inference_jobs` (status, lease_until, idempotency, request ref, result ref), `allowance_reservations`, `attestations`, `bootstrap_provenance`, `incidents`, `journal` | Job claim/result re-check membership and pairing; cap USD 0 (DEC-021) |
| Messages (CHAT) | `places` (kind: work talk, project room, company room, direct; home project or none; work id), `place_persons` (the two persons of a direct message; closed_at for each), `messages` (place, writer, created_at), `message_versions` (text, text_sha256, state; immutable), `message_files` (sha256), `mentions`, `read_positions` (readable only by their person), `message_links` (record, oldest source time), `person_questions` (asked person, due date, answer), `proof_copies` (maker, messages, fingerprints, left-out count), `message_holds` (asked by, decided by, outcome), `push_registrations`, `sent_pushes`, (revision v0.58) `message_search` (computed, one row for each shown message: the words and the kinds; no record, not in an export, read by no client) | each row policy asks the read check with the place and the time; no `UPDATE` of a text; no physical delete except the real removal |

Retention: append-only; no physical deletes during the pilot (tombstones), which also keeps the Blob mirror append-only. Messages follow the same rule: Xoa and a hide are states, and the text stays. The real removal of a message text, and the real removal of a project with its messages, are the only physical deletes of a message. One more exception (revision v0.56): the temporary copy of an archive is no record. The application deletes it from the file store, and the table `archive_copies` is a working table that no export and no backup holds (spec REQ-EXP-07). The facts stay in a new table of the core that takes no change, `archive_copy_log` (export, kind of fact, person, way in, time, size, reason). It is no record kind of SDD, so the job writes it while SDD is off. A project archive leaves it out and says so in the list of what is left out, with the reason "It describes temporary copies and links of earlier exports". The row of `archive_copies` has no foreign key to `exports`. Each file that the job reads for the archive has its line in `object_access_log`, as now. A further exception (revision v0.56): when the owner deletes the entry of an export by a GOD act, the row in `exports`, its `export_files`, its facts in `archive_copy_log`, its lines in `object_access_log` and the rows in `request_log` of the requests on its copy go in the same transaction. Each of these rows carries the id of the act, and no read of a member shows it, the history in an archive included. These triggers know this one path and refuse each other delete as before: `exports_immutable`, `export_files_immutable`, `object_access_log_immutable`, `request_log_immutable` and the one of `archive_copy_log`; `exports_module_guard` and `object_access_log_module_guard` let it pass in each state of the module. The row in `archive_copies` stays until the store confirms (spec REQ-EXP-08).

## 3. Protected operations API (T-PLAN01-02, P)

Route handlers under `/api/v1/...`, JSON, session from Supabase Auth cookie; every request carries `projectId`, target ids, `expectedRevision` or `expectedVersion`, `requestId` (idempotency), and `subjectSha256` for decisions/reviews.

| Operation (spec §6) | Route | Errors |
|---|---|---|
| Read content / attachment | `GET /projects/:id/...`, `POST /objects/:sha/access` (short-lived signed URL) | 403 not a member; 404; (0.5, revision v0.49) 403 `channel:approval_needs_session` for a paired device of S after the end (REQ-ENT-05) |
| Open a file of a message (revision v0.57) | `GET` at an address of the installation for the file or its preview; it redirects to a signed URL of 60 s, or of 15 minutes for a video (REQ-CHAT-18) | 404 when the person cannot read the place, also with an old address, and when the person cannot read the text of a hidden, held or removed message |
| Admit / appoint / settings | `POST /admin/users`, `POST /projects/:id/approver`, `PATCH /projects/:id/settings` | 403 (S/A checks) |
| Save draft | `PUT /projects/:id/drafts/:draftId` with `expectedVersion` | 409 conflict returns both versions |
| Mark ready / declare contributions / record review | `POST /packages/:id/revisions/:rev/ready`, `.../contributions`, `.../reviews` | 412 stale subject; 422 unresolved attribution |
| Gate 1 approve | `POST /packages/:id/revisions/:rev/approve` | 403 not current approver; 412 stale; 422 review required; 409 already decided (idempotent replay returns the existing decision) |
| Pause/resume; progress | `POST /packages/:id/authorization`, `POST /tasks/:id/progress` | 403 |
| Submit delivery / assess / find | `POST /deliveries`, `POST /deliveries/:id/assessments`, `.../findings` | 422 version mismatch |
| Gate 2 accept | `POST /deliveries/:id/accept` | 403; 412 superseded; 422 unmet criteria / blocking finding / review required / proof missing |
| Export bundle / archive / projection | `POST /exports` (kind, scope) | 403 archive needs current approver; (0.5, revision v0.49) 403 `channel:approval_needs_session` for a paired device of S after the end (REQ-ENT-05) |
| File of a handoff, projection, task bundle or review bundle (revision v0.56) | `POST /files` (kind, id) answers `{url, expires_at, file_name}`; `GET /files/<signed address>/<file name>` answers the file with no cookie | at both, the refusals of the read of that kind; at the GET, 403 for an address that is changed, past its end time, or whose credential is revoked |
| Copy of a complete archive (revision v0.56) | `POST`, `GET` and `DELETE /exports/:exportId/copy` make, read and stop or remove it; `POST /exports/:exportId/kept` records "I have the file"; `POST /files` with the kind `project-archive` gives a signed link of the file store | 403 for each person who did not make the export or may no longer export the project; 409 at `POST /exports` while an older copy of the same person and project is waiting or building; 422 for an export that did not ask the file store |
| Text file of sent notes (revision v0.56) | `POST /notes/file` (notes, textSha256), an approval route; `GET /notes/file/<signed address>/<file name>` | 403 `channel:approval_needs_session` for a credential; 422 for a note that is not sent, a flag or another SHA-256 |
| Inference request / job endpoints | `POST /inference/requests`; connector: `POST /connector/claim`, `POST /connector/jobs/:id/result` | 402 cap (USD 0 → any paid profile refused); 423 profile unavailable; 409 stale draft |
| Post, change, Xoa; set one's read position | `GET` and `POST /places/:id/messages`; `PATCH /messages/:id` with `expectedVersion` | 403 not a reader of the place; 403 a reader by a role, for `POST` only, except a question with the mark by a reader with the right to ask (REQ-CHAT-02, AC-CHAT-02; a writer changes their own message while they can read the place, REQ-CHAT-07, revision v0.56); 403 not the writer of the message (`PATCH`); 409 stale version (`PATCH`); 423 place closed (`POST`, `PATCH`); `module_off` |
| Ask to hide; decide on a hidden message | `POST /messages/:id/hide`; `POST /messages/:id/hold`; `POST /holds/:id/decision` | 403 not a reader of the place; 403 a reader by a role, for `POST /messages/:id/hold` only (an act of taking part; a writer uses Xoa on their own message while they can read the place, REQ-CHAT-07, revision v0.56); 403 not the writer of the message (`POST /messages/:id/hide`); 403 not the decider, the person who asked included (`POST /holds/:id/decision`); `module_off` |
| Make a work, a question, evidence or a plan proposal from a message | `POST /messages/:id/make` (work, question, evidence, plan) | 403 not a reader of the place; 403 a reader by a role (an act of taking part); `module_off` |
| Search and filter the messages; read around a message (revision v0.58) | `POST /messages/search` (the scope, the filters, the words and the cursor in the body); `POST /messages/search/map`, `POST /messages/search/new` (the same body, and the ids of the new messages that the page got) and `POST /messages/search/ways` (the same body); `GET /places/:id/messages?around=:messageId` and `?from=:number` (to read on from an old message; a message that is not in the place gives the same answer as one that does not exist) | 403 not a reader of the place, the same for a place that does not exist; 403 an agent account, an assistant or a paired credential; 422 no filter, or a span that ends before it starts; `module_off` |
| Start, close or open a direct message; keep as proof; check a proof file | `POST /direct`; `POST /direct/:id/close` and `/open`; `POST /proof-copies`; `POST /proof-copies/check` | 403 not a reader of the place; `module_off` |
| Set one's email notices; send notices: the message notices and the push (REQ-CHAT-09) | `PUT /me/message-notices`; `POST` and `DELETE /me/push-token` (the applications); `POST` and `DELETE /me/push-subscription` (the browser); `GET /me/push-place` (the count and the place of the newest notice, for the service worker); `GET /me/push-state` (the applications: whether the installation sends pushes and whether this person has pushes on; the one read route of ADR-011 point 8, P); `GET /cron/push` | `module_off` while `chat` is off for `POST /me/push-token`, `POST /me/push-subscription` and `GET /me/push-place`, and no push goes out; `GET /me/push-state` answers "no" while `chat` is off, so the Android library goes off by the rule of ADR-011 point 8; `DELETE /me/push-token` and `DELETE /me/push-subscription` always work, also while `chat` is off, so that a person can stop pushes at any time and the sign-out can end the registration; `PUT /me/message-notices` stays open while SDD or `chat` is off (T-CHAT-08) |

Error taxonomy is fixed before implementation so direct-request tests (AC-02/03/18) assert exact codes.

## 4. Attachments (T-PLAN01-03, P)

1. Client computes SHA-256 and requests an upload intent (`size ≤ 100 MB` proposed limit; MIME allow-list); server returns a **signed upload URL** to a private bucket at `evidence/<projectId>/<sha256>`; Vercel's 4.5 MB function body limit is never on the path.
2. **Bind:** server verifies the object exists, its size, and recomputes the hash by streaming (bounded by the 800 s function limit — **UF** for the largest allowed size; fallback: verify in the mirror job), then inserts `objects` and `evidence_items`; **copy-on-bind** to Blob `cyberos-blob` at `objects/<sha256>` via `put` with `access: 'private'` (addRandomSuffix off); hourly sweeper lists both sides and repairs.
3. **Retrieve:** every download of an attached file (revision v0.56: the files that the application makes have their own address, spec REQ-HND-06) goes through `POST /objects/:sha/access`, which re-checks the right to read the record that names the file and returns a signed URL valid for **60 s**; a removed member cannot obtain new URLs (spec §7 rule). For a file of a message the check reads the place of the message. (Revision v0.57) That check runs at the address of the file of the message, not at POST /objects/:sha/access, which serves the files of SDD. It also reads the state of the message: for a file of a hidden, held or removed message, a person who cannot read its text gets 404. This holds for each route that gives the file. POST /objects/:sha/access knows no file of a message. When a person also attaches the same file to the project itself, the members open that attachment by its own right. A picture, a video, a preview and a card of a message use an address of the installation that makes the same check. That address sends the browser on to the signed URL, with `Cache-Control: no-store` on its own answer. The signed URL is valid for 60 s, or for 15 minutes for a video (REQ-CHAT-18). (0.5, revision v0.49) While the module is not entitled, S gets only the files that a complete archive of S names, also of a project that S is not a member of, and for such a project only in the browser session (REQ-ENT-05, REQ-CH-06).
4. **Delete:** tombstone only during the pilot. (0.5, revision v0.49) When no binding of the file in the project is live, the access of point 3 ends. One exception: a person whose own complete archive names the report of an independent review as present reads that report also after the tombstone, because the archive has it (T-ENT01-07).
5. **Temporary copies (revision v0.56; spec REQ-EXP-06, REQ-EXP-07).** A private bucket `exports-temp`, with no policy for a signed-in user, holds the copies at `<export id>/<random>.zip`. A job of SDD runs each minute and directly after the export. It takes one row with a lease and writes the zip in parts of 6 MB with the resumable upload form. Before each start it asks the store for the length, so a stopped job goes on and gives the same bytes. It reads the texts page by page and never holds the archive in memory. The row keeps the number and the time of the answers "no such object" and of the wrong SHA-256 for a file, so a stopped job does not count again. A second job, of the core, removes copies by the rows, and each object that no row names.

## 5. Bundle, archive and handoff manifest v1 (T-PLAN01-04, P)

```json
{
  "schemaVersion": "1.0.0",
  "kind": "task-bundle | project-archive | handoff",
  "project": { "id": "", "name": "" },
  "export": { "id": "", "instance": "", "actor": "", "at": "", "scope": {} },
  "records": [ { "type": "", "id": "", "version": "", "path": "", "sha256": "" } ],
  "attachments": [ { "sha256": "", "path": "objects/<sha256>", "size": 0, "present": true } ],
  "history": "history.ndjson",
  "trace": "trace.json",
  "completeness": { "complete": true, "missing": [], "externalOnly": [] },
  "extensions": {},
  "projection": { "adapter": "", "version": "", "templateDigest": "" }
}
```
Rules: unknown optional fields preserved on round trip; unknown required extension → read-only with an incompleteness flag; `present:false` attachments listed explicitly; a handoff adds `approvedSource`, `baseRevision`, `boundedScope`, `requiredChecks`, `authorization`, `attempts`, `openFindings`, `patchRef`.

(0.5, revision v0.49) A complete project archive has schemaVersion 1.1.0 (T-ENT01-07). It adds `persons` (the path, the digest and the count of persons.json), `excluded` (each part that is left out, with its reason) and, in the record of a package revision or a draft version, `row` (the other columns of that record, because its file has the content only).

## 6. Adapter interfaces and pins (T-PLAN01-05, P)

```ts
interface ToolkitAdapter {
  describe(): { name: 'speckit' | 'openspec'; adapterVersion: string; supports: string[]; pins: { toolkit: string; templateDigest: string } };
  probe(declared: ExternalToolConfig): { compatible: boolean; declaredVersion: string; supportedRange: string; reasons: string[] };
  project(revision: PackageRevision, opts): { files: ProjectedFile[]; mapping: IdMap; loss: LossReport; sourceSha256: string; configGeneration: number };
  validateProjection(files: ProjectedFile[]): Diagnostics;
}
```
Pins for the first fixtures: Spec Kit at the research commit `2c0a57ab` (source `1.0.14.dev0`) and OpenSpec release `v1.13.2` (`db230978`) — **research pins, not certified support**; the compatibility matrix (V04/V05) sets the supported ranges before enablement.

## 7. Inference job model and connector (T-PLAN01-06, P)

- **Pairing:** member generates a one-time code in the GUI; the connector exchanges it for a device token stored in the OS keychain; `devices` row bound to user + device; revocation immediate on the next claim. A service identity is not paired (refused with a declared code that a GOD act may set aside) (revision v0.52: only by an act of that identity, for its own account, REQ-GOD-05): it is its own connector, using its credential in place of a device token (ADR-016 point 1a; revision v0.26.2).
- **Jobs:** `inference_jobs` created by the GUI with the neutral request (spec §10), profile, context hashes, allowance reservation (cap USD 0 → local profiles only), expiry **10 min**. A service identity's job is created instead by its `queue_inference` GOD act, which the workstation connector run with the identity's credential proposes with its `queue` command for a request its own configuration names; the job's material is read and returned when the identity's connector claims the job, using that act once (ADR-016 points 1a and 4; DEC-367, DEC-368).
- **Claim:** connector polls `POST /connector/claim` every 2–5 s while the GUI has an open request (backs off otherwise; a service identity's connector, with no GUI request to follow, polls at the backed-off rate); lease **60 s**, renewable; one active job per device by default.
- **Execute:** connector calls the configured runtime endpoint only (LM Studio `/v1/chat/completions` or `/api/v1/chat` with `store:false`; Ollama `/v1/chat/completions` or `/api/chat`), never forwards tool fields, rejects tool-call outputs, records observed endpoint/model/usage, classifies route (loopback + local model) → tier T1 observations.
- **Result:** `POST /connector/jobs/:id/result` with idempotency; server re-checks membership, pairing, draft version (for a service identity, that it holds GOD; DEC-366); stale draft → result stored for reconciliation, not applied.
- **Failure:** device asleep/unloaded → job expires → GUI shows unavailable; no fallback (spec §10). Optional Realtime wake-up later (ADR-003).

## 8. Regeneration proof slice — proposed definition (T-PLAN01-07, P; Gate 1 approves)

| Element | Definition |
|---|---|
| Slice | **Discovery draft persistence**: save/load a draft with `version`/`base_version` conflict detection (REQ-J02-04), membership-scoped read/save authorization (REQ-ACC, AC-02), the draft data contract (schema + API), and the conflict UI state (spec §13) |
| Governing inputs | spec §3 J-02, §4 discovery group, §6 save operation, §7 n/a, §13 conflict state, §14 constraints; constitution C-07, C-08 |
| Generation contract | recipe/prompt version `gen-draft-v1` (to be authored), allowed inputs = the sections above + this file §§1–4, dependency pins (lockfile), route bounds = the routes the frozen contract names, either local routes (a coding CLI and a local model on the workstation, digest-pinned; DEC-213) or cloud routes (Claude Code on the web under Stephen's existing plan, two different models, each pinned by exact model ID through the workspace's settings file, since a cloud model has no digest, and each run recording its agent version first, a different version disclosed in its manifest (REQ-SRC-06); DEC-227), declared network = package registry + inference only (for cloud routes: a custom network allowlist holding only the npm registry; the Anthropic API stays reachable for the agent's own inference requests); cost basis: Stephen's existing Claude plan with extra usage off for the runs, no marginal spend; DEC-021's USD 0 cap governs SDD's own paid AI requests and evaluation, not external generation (baseline D-023); data terms: the account is on a Claude Team plan, which does not train on inputs or outputs (D-022); inputs limited to the declared sections and synthetic data, no secret in the workspace or the cloud environment |
| Isolation | fresh clone into a fresh container/user profile; agent memory, global rules, skills, MCP tools disabled or captured and hashed; `.remember/` and any local agent state excluded. For a cloud route: a fresh cloud session on a workspace repository that holds only the declared inputs and checks, with no CLAUDE.md, AGENTS.md, rules, skills, agents, hooks or MCP configuration beyond a declared, hashed `.claude/settings.json` that pins the model; Stephen starts each generation; the agent preparing the run never generates |
| Deciding checks (pre-approved, read-only to the generator) | AC-08 race test (two saves + stale AI proposal); AC-02 denial subset (non-member read/save via direct API); schema conformance of `drafts`; API contract conformance; conflict UI state renders both versions |
| Exit conditions | clean regeneration passes all deciding checks; an upstream repair (e.g., change the conflict message rule in the spec) survives regeneration; a handoff between two available agents/models within bounds (two local routes, or two cloud routes with different models) yields an output that passes the same checks; manifests and isolation observations retained; Gate 2 verdict on the exact output |
| Next bounded expansion | package readiness + Gate 1 transition |
| Limitations | one slice, not the product; behaviour comparison, not identical bytes; undeclared agent inputs excluded only by the declared isolation procedure |

## 9. First-wave criterion-to-check coverage (T-PLAN01-08)

| AC | Task(s) | Deciding check (plan §6) | Evidence |
|---|---|---|---|
| 01 | GUI-01…03 (+ manual result form from GUI-04 if in wave) | two-member loop | session recording + records |
| 02 | GUI-01-01, -04 | sign-in + denial matrix | test report |
| 03 | GUI-01-02 | role matrix | test report |
| 04 | GUI-02-01 | one-question flow | test report |
| 08 | GUI-01-03 | race test | test report |
| 09, 11, 13, 14, 18 | GUI-03-01…04 | gate/race/revision tests | test report |
| 12 | GUI-03-05 | export comparison | fixture diff |
| 22 | PORT-01 core (toolkits off) | native loop | test report |
| 29 | PORT-01-01 | trace traversal | fixture |
| 31 | SOURCE-01-01 | coverage inventory | inspection |
| 32, 33 | proof slice (§8) | regeneration checks | manifests + verdict |

Criteria 05–07, 10 (Gate 2 part), 15–17, 19–21, 23–28, 30 belong to later waves and keep their milestones.

## 10. Open engineering items (U / UF)

Largest attachment size versus the 800 s verification window; logical-export runner; Realtime wake-up; exact adapter supported ranges; Vercel project names; whether Next.js middleware is used for session checks or handlers only; test data seeding for branches. For CHAT the open place asks for new messages at the times of REQ-CHAT-05; a later live signal only tells the browser to read again.
