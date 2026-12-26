---
id: REC-AUDIT-007
kind: audit-record
title: State audit of the five places that REC-AUDIT-005 section 7 left open (DEC-600)
date: 2026-12-26
status: dated record; facts as of origin/main 0e6c5f76d and the branches in flight that it names. Read-only audit by an independent agent: 0 high, 4 medium, 16 low. The body is the agent's report as it gave it. A name "wt-<x>" is a local worktree of the coordinating session; the branch names in the body say which branch it holds.
derives_from: DEC-600 (Stephen's answer "Soat nam cho truoc Gate 2 cuoi"); REC-AUDIT-005 section 7; DEC-248
author: an independent agent (read-only), started by the coordinating session; Claude (analyst, recording)
---

# Agent review - not a human review, not an approval: state audit, the five open places

Subject: origin/main at 0e6c5f76d5a6912bc2f3126909af79a079a127a8. Rule: the state rule (DEC-248), its five clauses. Source of the five places: REC-AUDIT-005 section 7. Read only: no code change, no post, no connection to staging.

Counts: high 0, medium 4, low 16.

"Clause n" is a clause of the state rule. "Branches" says what the branches in flight change there. The branch heads that I compared: wt-s246 bd75992e4, wt-ent6 0a1a86d20, wt-ch7 8b6306501, wt-agt5 5fabd2f2f, wt-gall 3a3ab054c, wt-small d5544b03a, wt-n3 8321fb436, wt-b1b e174b125e, wt-v047 cc3ea9322, wt-nojf eb2a18f7d, and the other worktrees of that time.

## Medium

**M-1. Two required settings are not in the check of the configuration page (place 5, clause 4).**
- Place: app/src/middleware.ts:30-42 and :62; app/src/config/installation.ts:97-106; app/src/db/server.ts (`anonKey`, `transitionClient`, `hmacKey`).
- Wrong: the page names a missing `NEXT_PUBLIC_SUPABASE_URL` or a malformed `APP_ORIGIN` only. `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` have no declared read. When one is missing, the middleware throws outside its `try`. The person gets an error 500 with no headers and no name. The comment at :32 says "never a bare 500". docs/guide/operator.md:113-114 lists both as needed values.
- Proof (vitest, a call of `middleware`): "no anon key, session true: THROWS Your project's URL and Key are required to create a Supabase client". "no service key, session true: THROWS SUPABASE_SERVICE_ROLE_KEY is not set". Without a session both answer 200, so the start screen looks correct until a person signs in. `GET /auth/signin` without the anon key also throws.
- Fix: add the two reads to installation.ts with the same error class, use them in db/server.ts, and call them in the `try` of the middleware. Give a test for each variable, with a session and without one. Never show the value.
- UX: a person sees a named cause. DX: one list of the settings. AX: a code.
- Branches: wt-ch6 and wt-ch7 move `requestOriginFrom` and change middleware.ts and db/server.ts, but they do not repair this. Owner: a new implementer branch from main after wt-ch7 merges.

**M-2. A GOD act that sets aside the 30-day limit of a workstation confirmation has no effect, and the answer says that it has (place 2, clause 2).**
- Place: `record_attestation` (schema.snapshot.sql:13965), `attestation_ends_at` (:3565), `current_attestation` (:5520), app/src/domain/god.ts:496.
- Wrong: with the act, the function stores and answers the longer expiry. `attestation_ends_at` always limits the time to 30 days. `current_attestation` also answers the stored value, but `attestation_listing` answers the limited one. No test covers this code: `attestation_too_long` is in no test of app/tests.
- Proof (PGlite, a fixture act on the device, 60 days asked): the answer says `expires_at` 2027-02-23, `current_attestation` says 2027-02-23, `attestation_ends_at` says 2027-01-24.
- Fix: the analyst decides one of two. (a) The limit is never set aside: take the code from the settable list. (b) The act raises the limit: store that, and let `attestation_ends_at` read it. In both cases `record_attestation` and `current_attestation` answer the value of `attestation_ends_at`.
- Branches: none changes these functions. Owner: analyst/v0.47-2026-12-26 for the choice, then the new implementer branch.

**M-3. The stage of a delivery reads the sentences of the blockers (place 3, clause 4). Known, a fix is in flight.**
- Place: app/src/ui/stage.ts:18 (`SUBMITTER`) and `TO_ASSESS`.
- Wrong: regular expressions on the text of `submission_blockers` and `acceptance_blockers_unscoped` decide who acts next. A new wording in SQL changes the turn, and no code tells it.
- Proof: the two expressions, and the comment "each blocker but a scope or team blocker is read from its sentence".
- Fix: a code for each blocker. Branches: wt-s246 (`0255_acceptance_blocker_codes.sql`, stage.ts) does it. Owner: impl/state02-04-06-2026-12-25. Its open findings of the review at bd75992e4 stay as I reported them (1 high, 4 low).

**M-4. No rule and no workflow runs the end-to-end suite, and its stored evidence is old (place 4).**
- Place: app/package.json:16; .github/workflows and sdd/required-workflows (no use of `test:e2e` or Playwright); sdd/records/evidence/e2e/MANIFEST.md.
- Wrong: the plan names e2e files as the evidence that decides rows. A person runs the suite by hand when he wants. The constitution, AGENTS.md, docs/guide/agent.md and docs/guide/reviewer.md do not say at which commit it must pass. An implementer must guess.
- Proof: the last stored run is 2026-12-04 at a074518b3 (41 of 41, local). The last staging run is 2026-11-02. A later run (42 passed, PRG-4704, 2026-12-24) has no stored evidence. app/e2e changed again on 2026-12-25 (654809e98). Migration 0175 made the suite fail, and a hand run found it only on 2026-12-23 (PRG-4277). My own run of the full suite at 0e6c5f76d, local mode, passes: 42 passed, 3.0 minutes, exit 0. So the suite is good today, but nothing keeps it good.
- Fix: write one sentence in the agent guide: the suite passes, with stored evidence, on the exact head of each Gate 2 candidate. Later, a scheduled workflow can run it.
- Branches: none. Owner: analyst/v0.47-2026-12-26 for the sentence.

## Low

**L-1 (place 5).** app/src/app/auth/signin/route.ts:12 and :17 answer JSON to a browser that follows the sign-in link. Proof: with no `GOOGLE_WORKSPACE_DOMAIN` and `accept: text/html` the answer is 503 `application/json`. The start screen does not tell it before the click. Fix: use the page of the middleware (one function), or go back to `/?signin=not-configured`, as the callback does. Branches: wt-ch6 and wt-ch7 change this route, but not this answer. Owner: the new branch.

**L-2 (place 5, clause 4).** The page has no `lang`, no heading, no `main` and no link to try again. The JSON has the code `CONFIGURATION`, but the variable and the reason are only in the sentence. `installationConfig()` ("every value at once") has no caller in the application: only tests use it. Proof: the text of the page from the probe; grep of `installationConfig`. Fix: add these parts, add the fields `variable` and `reason`, and let the middleware call one function for all needed values (joins M-1).

**L-3 (place 2, clause 1).** `SHELL_CODE_SECONDS` (app/src/domain/shellHandover.ts:15) has no reader. `shell_handover_issue` has its own `interval '60 seconds'` (:17678), and the sentence at shellHandover.ts:21 is a third copy. No test compares them. Fix: build the sentence from the constant, and compare the constant with the SQL in a test, as the tests do for `PAIRING_CODE_MINUTES`.

**L-4 (place 2, clause 2).** An open pairing code (not used, not expired) has no function. `pair_device` (:12634, :12643), `export_snapshot` (:6704, :6707) and app/src/app/devices/page.tsx:45-47 each compute it. The page uses the clock of the application server, not the clock of the database. Fix: one SQL function for all.

**L-5 (place 2, clause 2).** In a maintenance window `inference_job_view` does not end late jobs, and it still says that work goes on. Proof (PGlite): with an open window, a job whose lease ended 5 minutes ago and a job that expired 2 minutes ago both answer `state: running`, `held_by: server`. The screen says "The server is sending it to the AI provider". After the window the same jobs answer `waiting` and `expired`. Migration 0219 repaired only the waiting state. Fix: derive the state from the times in the view, as `work_item_state` does.

**L-6 (place 2, clause 2).** "Newest" is read from `now()`, the start of the transaction, although the writer waits for a lock. Proof (PostgreSQL 17, two sessions): A starts, B replaces the organization key and commits, then A removes the key. The remove answers `removed`. `provider_key_slot` then answers `none`, not `removed`, and the history ends with "replaced". Same class: `decisions.decided_at` in `accepted_submissions` and `capability_state` (:4234), and `proofs.created_at <= decided_at` in `counted_proof`. The window is some milliseconds. Fix: `clock_timestamp()` after the lock, or a sequence, as `module_switches` and `independent_reviews` have. Finding L-1 of the wt-s246 review (`coverage_units.created_at`) is the same class.

**L-7 (place 1, clause 3).** For these pairs no constraint ties the status to its column; only the writing function does: inference_jobs (`lease_until`, `claim_id`, `completed_at`, `cancelled_at`, `failure`, `refusal_reason`), assumptions (`retracted_at`), object_uploads (`bound_at`), proposals (`applied_version`), lessons (`adopted_in`), work_items (`closed_by`), device_attestations (`revoked_at` with `revoked_by`). Proof: a query of `pg_constraint` on a database with all migrations answers "NO CONSTRAINT" for each. I found no writer that leaves a wrong pair. Also `expired` leaves `completed_at` empty. Fix: one check for each table, as `work_items_held` and `god_acts_decided`.

**L-8 (place 1, clauses 1 and 4).** `pairing_authorizations.used_at` with no `credential_id` means two things: the end of the admission stopped it (:6056), or a wrong redemption used it (:14771). Nothing tells them apart. Branches: wt-gall (and wt-g216) adds the same write for `pairing_codes`, so a stopped code will also read as used. Fix: a column for the cause, or a sentence in the schema that both are "not usable" on purpose. Owner: impl/god-joint-2026-12-26, or the new branch after it.

**L-9 (place 1, clause 4).** `devices.revoked_at` has no `revoked_by`. The person's own act (:16112) and the end of an admission (:6049) look the same, and the page says only "revoked" (devices/page.tsx:75). An attestation and a paired credential do name who did it. Fix: add the column, and show it.

**L-10 (place 3, clause 1).** The application copies these sets by hand, and no test compares them with the database: adapter names, adapter migration steps, `assumptions.status`, `authorizations.state`, `context_selections.ref_type`, `contributions.kind`, `device_attestations.runtime`, `entitlement_files.source`, `exports.kind`, finding severity, `finding_resolutions.status`, subject kind (revision, delivery), `objects.mirror_status`, `profiles.route_class`, `proofs.verdict`, source (manual, ai), `recovery_claims.status`, `recovery_imports.provenance`, `service_identities.purpose`, `submission_declarations.role`. Proof: a script finds the constraint names in no test, and two or more hand-written copies for most. The sets hold the same values today: I found no drift. Fix: export each list one time, and add lines to `PINNED` in app/tests/value_sets.test.ts.

**L-11 (place 3).** Some screens print the stored word: `lessons.status` and `exports.kind` (packages/[packageId]/page.tsx:107, :105), the finding status (deliveries/[deliveryId]/page.tsx:154-155), contribution kind (RevisionActions.tsx:150), declaration role (deliveries/[deliveryId]/page.tsx:149), `conversations.status` (drafts/[draftId]/page.tsx:46), the question source "ai" (Discovery.tsx:282), and `eligibility` (coverage/page.tsx:35). Revision status, verdict, job state, runner state, GOD act state and refusal codes do have declared words. Fix: a word map with the list of L-10. Branches: wt-s246 changes coverage/page.tsx and the delivery page, but not these words.

**L-12 (place 3). Known.** No code writes these declared states: `conversations.closed`, `questions.skipped`, `decisions.reject`, `lessons.adopted-in-revision`, `lessons.declined`. The triages of 2026-12-13 and 2026-12-17 hold it (class "4/1"). No new work here.

**L-13 (place 4, clause 3).** app/e2e/support/local-supabase.mjs:46 gives `select` on all tables to `authenticated` after the migrations, and the service role runs as the owner of the database. Therefore the suite cannot see a missing grant. Proof: line 46. My script of the grants found no gap on this commit. Fix: remove line 46, and use `set role service_role` for the service key. A run then shows which grants are missing.

**L-14 (place 4).** sdd/plan/plan.md:312 (row 72) names e2e/walk_ai. The file is not in app/e2e and not in the history of any branch. Branches: wt-v047 changes the plan, but not this row. Fix: remove the name, or plan the file. Owner: analyst/v0.47-2026-12-26.

**L-15 (place 4).** No e2e file opens /inbox, /runners, /god, /god/acts/[actId] or /account, and none shows a module that is off or not entitled. /connect and /connect/cli are also not covered on main; wt-ch6 and wt-ch7 add connect.smoke.spec.ts for them. Proof: grep of the addresses in app/e2e. Fix: add these addresses to screens.smoke.spec.ts, and one state with the module off. Owner: the new branch.

**L-16 (place 4).** The stand-in gives a new `session_id` at each refresh (local-supabase.mjs:103). Supabase Auth keeps it. The application binds its last-use marker to that id, so a refresh in the suite takes a path that the real service does not take. Tokens last one hour, so no walk reaches it today. Fix: keep the id with the refresh token.

## What I examined and found correct

- Place 1: approval_requests, god_acts, god_direction_tokens, paired_credentials, maintenance_windows, runners, work_items (holder and lease), service_identities, proposals (discard), installation_settings (mail, owner recovery), package_revisions (guard trigger), god_holders, org_admins, decisions.
- Place 2: one function each for the states of a paired credential, a service credential, a direction token, a GOD act use, a hand-over code, an entitlement, a work item, an owner recovery and a silent runner; every reader that I found calls it. The connector renews its 60-second lease every 20 seconds. Its poll stays below the 45-second connected window. The cloud lease (180 seconds) is longer than the send limit (120 seconds). The runner heartbeat (60 seconds) is shorter than its lease (15 minutes). Tests compare ten time constants with the SQL.
- Place 3: all 199 refusal codes of the SQL text exist in app/src. Every function that app/src calls has its grant. The words for AI refusals, failures and interruptions are complete by type.
- Place 4: the full suite passes at this commit (42 passed, exit 0). The role and the claim are reset in `finally`, and requests run one after the other. The suite has no skipped test and no retry. The test entitlement is installed only on the in-memory database.
- Place 5: the order is configuration, /auth/, no session, idle, refresh. The nonce reaches the answer and the forwarded request. A malformed value is never shown. A missing organization name, sign-in domain in the callback, key-encryption key and entitlement address each have a named state.

## Order of the work that I propose

1. Merge wt-s246 after its findings are zero (M-3).
2. The analyst branch v0.47: the choice of M-2, the sentence of M-4, row 72 (L-14), the cause of L-8.
3. One new implementer branch from main after wt-ch7: M-1, L-1, L-2 first; then M-2, L-3 to L-7, L-9 to L-11, L-13, L-15, L-16. L-7 and L-9 need a migration, so they also wait for the free number.

## What I did not check

- Real Supabase Auth, Vercel, staging, and a real browser on macOS or iOS.
- The next answer of the Next.js server when the middleware throws: I called the function, not a deployed server.
- The end-to-end suite in staging mode. I ran it in local mode only.
