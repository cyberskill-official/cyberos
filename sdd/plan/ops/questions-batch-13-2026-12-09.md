# Questions batch 13: the open items before Gate 2 of revisions v0.26.1 to v0.26.8 and v0.27, 2026-12-09

Analyst session of 2026-12-09, branch `analyst/questions-batch-13-2026-12-09`, at origin/impl/first-wave 37af3f785. The coordinator's Gate 2 path (a scratch annex, not in the repository; DEC-359, DEC-407) names eight open items in its steps 5 to 7. The coordinator added a ninth, ch01-revoke-notfound-split (PRG-3252 on branch `impl/grants-ch01-fixes-2026-12-09`). This batch asks one question for each item that only Stephen can settle and that blocks a Gate 2 in scope. Each question has the facts with their sources. It has the options with the trade-off of each, a recommendation, and who acts after the answer. Stephen can answer "as recommended" or name another option for each question.

## Items that this batch does not ask

The approved texts or the merged code already settle four items. Row PRG-3257 closes them with this evidence.

- agt01-round2-questions (PRG-3135), all three parts. DEC-459 (1) and (2) settle parts 2 and 3 (revision-v0.27.4.md line 296). ADR-019 point 2 settles part 1. It says that the raiser of a request that names a project must be a current member of that project, and no approved text gives S or a GOD holder an exception. REQ-INB-04 (spec line 872) adds the party check for a `god_act` request. The code matches: the party check is at `0166_approval_inbox.sql` line 284 and the membership check at line 323. Also `request_own_grant` refuses a request whose granter is its raiser (DEC-459 (2), migration 0167). Under REQ-GOD-04 the granter of a person holder's act is that holder, and of a directed act its director. So a membership exception would help only S and an agent holder. The next AGT-01 revision can add one sentence to ADR-019 point 2 that says this, with no change of meaning.
- agt01-02-review-questions (PRG-3132: M1, M4 and L9). PRG-3132 gives only the ids. The text of each finding is in the review report of the implementer session, which the repository does not store. M1, the staleness of an `approved_text_change` request: revision v0.27.4 part 6 (Q5, DEC-460) states it, and `0167_v0274_approval_inbox.sql` lines 63 to 69 build it. M4, a GOD act that sets aside `agent:request_stale`: REQ-GOD-05 puts on the never list a code that no declared operation answers. Revision v0.27.4 Q10 (DEC-460) declares the inbox's functions outside the GOD act's operations. `god.ts` lines 294 to 307 put the code in `GOD_STATUS_NEVER_CODES`. L9, a request of another raiser that makes S's request stale: DEC-459 (1) limits the staleness to the same raiser, and `0167_v0274_approval_inbox.sql` line 60 builds it.
- maintenance-guard-export-stop (PRG-2777). REQ-GOD-05 (spec line 807) says: "A scheduled job whose route makes a maintenance check (export, inference, mirror and notices) does not run during a window". The export makes that check at `export.ts` line 191. The section 13 row "Recovery in progress" (spec line 314) agrees. The stop is not silent. The scheduled health check fails its `export` check when the newest verified export is older than 45 minutes (`ops/health.ts` lines 9, 10 and 26). It also sends an alert when a window stays open longer than 4 hours (`ops/health.ts` lines 27 and 39 to 44).
- sm2-audit-exception-expiry (PRG-2834, DEC-413). PR #655 merged the code change (PRG-2866). `sdd/tools/audit_exception.py` line 24 sets `EXPIRES` to 2027-01-17, and line 25 sets the seven-day warning. The next expiry is a new question, E1 below.

One part of an item needs no choice. M5 of agt01-analyst-m3-m5: ADR-019 point 6 lists `approval_needs_session` among the codes of `agents.ts`. T-CH01-01 declares the code in `channels.ts` (line 48), and `agents.ts` line 11 points there. The code declares it once, so clause 1 of the state rule holds. The revision that states the answers to A1 and A2 corrects the ADR-019 text.

## A. The agent account and the approval inbox (SDD-AGT-01)

### A1. The refusal code for an agent account that is retired or has no current credential (agt01-analyst-m3-m5, M3)

The facts:

- `add_member` refuses such an agent account with `[sdd:person_not_admitted]` and the detail "the agent account is retired or has no current credential" (`0165_agent_accounts.sql` line 154). The sentence of that code says: "the person named must be an admitted person, not an agent or service identity" (`god.ts` line 420). For this state the sentence is wrong.
- A direct write to `memberships` reaches the trigger `role_holder_person_only`, which refuses the same state with another code, `core:not_admitted` (schema.snapshot.sql lines 13820 to 13831).
- Clause 4 of the state rule (DEC-248, approved) asks that a refusal names the state in a code. ADR-019 point 6 has no code for this state. The item is due before T-AGT01-04, the AGT-01 state audit (PRG-3123).

Why it matters: the revision that fixes this needs the code's name and form. If Stephen chooses now, the revision goes to Gate 1 with one candidate and no open choice.

- A (recommended): one new code, `agent:account_not_current`, declared in `agents.ts` with the sentence "This is refused because the agent account is retired or has no current credential.". `add_member` and the trigger both raise it for an agent account. It is a settable rule code, as the other agent codes are (REQ-AGT-03). Trade-off: a revision (ADR-019 point 6, T-AGT01-01), a migration and a test.
- C: two codes, one for a retired account and one for an account without a current credential. Trade-off: the most exact answer, but two codes for a case that one detail line already splits.

Recommendation: A. One code names the state, and the detail still tells the two causes apart. Who acts after the answer: the analyst writes the revision with A2 and M5; Stephen gives its Gate 1; the implementer changes `add_member` and the trigger in a later AGT-01 pull request (as T-AGT01-01 then says), before T-AGT01-04.

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "A: một mã mới (Recommended)" (DEC-468). Revision v0.27.6 states the code.

### A2. An agent account can queue a local AI job that it can never claim (agt01-analyst-m3-m5, M4)

The facts:

- An agent account that is a member of a project, with no GOD, can queue a local AI job. The route `POST /api/v1/inference/requests` accepts an agent credential (`app/src/app/api/v1/inference/requests/route.ts` lines 15 to 22; `api/_lib.ts` lines 38 to 46). `create_inference_request` checks only `is_current_member` (schema.snapshot.sql, the function from line 4743). Migration 0165 makes `is_current_member` accept a current agent account (`0165_agent_accounts.sql` lines 20 to 23).
- The identity's own claim needs GOD: `connector_identity` (`0163_paired_credentials.sql` lines 308 to 318), called by the identity overloads of the connector functions (`0156_god_sdd_guards.sql` lines 1656, 1715, 1751 and 1795; `0157_god_change_delete.sql` line 1466). Also the identity's claim reads the job's material "by using the queuing act once" (`0156_god_sdd_guards.sql` line 1670), and a job that a member queued has no act. So such a job stays queued until it expires.
- The cloud path already reads "member or GOD" (`inference_admitted`, schema.snapshot.sql line 9302).
- ADR-019 point 1 (approved) says: where ADR-016 point 1a reads `is_current_god` for a service user, the check becomes "is a current member, or holds GOD". The device routes of point 1a include these connector functions. So the approved text asks for "member or GOD" at the claim, and the code asks for GOD.
- A runner uses its own AI key, which CyberOS cannot see (ADR-019 "Consequences"). No planned client of the agent account uses the local AI job queue.

Why it matters: today the code makes a job that can never run, a broken state under the state rule. The code and the approved text also disagree, so one of them must change before Gate 2.

- A: build ADR-019 point 1 as approved. `connector_identity` accepts a current member, and the claim gets a way to read the material of a job that has no act. Trade-off: no revision, but a migration, tests and a new material path for a case that no planned client uses.
- B (recommended): `create_inference_request` refuses a local job for an agent account that holds no GOD, with a declared code. The revision states in ADR-019 point 1 that the connector functions stay GOD only, because an identity's local job runs only through a GOD act. Trade-off: a revision, a small migration and a test. An agent account cannot use the local queue without GOD.
- C: keep the code and accept jobs that are never claimed. The revision states it. Trade-off: no code change, but each such job waits until it expires with no answer, and the broken state stays.

Recommendation: B. It removes the broken state at the start and adds no material path that nobody uses. Who acts after the answer: the analyst writes the revision with A1 and M5 (B or C); Stephen gives its Gate 1; the implementer builds the change in a later AGT-01 pull request. For A the implementer builds it now as a bug fix under C-33.

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "B: từ chối lúc xếp (Recommended)" (DEC-468). Revision v0.27.6 states the refusal and the ADR-019 point 1 exception.

### A3. How a GOD act sets aside the inbox's own rules (agt01-inbox-setaside)

The facts:

- Revision v0.27.4 Q10 (DEC-460) declares the inbox's functions (`raise_request`, `withdraw_request`, `grant_request`, `decline_request`, `request_decide`) outside the GOD act's operations. So no GOD act sets aside any refusal of these functions: `agent:request_own_grant`, `agent:not_request_granter`, `agent:not_request_party` (revision v0.27.5 R2, DEC-462), `core:not_admitted`, `C-06-membership` and `channel:approval_needs_session`.
- REQ-AGT-03 (spec line 868) states this limit "until a revision settles agt01-inbox-setaside". D-065 (baseline v0.7, carried in v0.10) says that a GOD act may set aside any rule and that the role has "no list of excluded rules". So the limit is a known gap against D-065, which the texts disclose.
- In CyberSkill's installation the agent account holds no GOD (REQ-AGT-03).
- PRG-3162 gave the due point as the revision after the Gate 1 of revision v0.27.4. That revision, v0.27.5 (DEC-462), did not settle it (revision-v0.27.5.md line 53). So the item needs a new due point.

Why it matters: to close the gap, the inbox's functions must become declared GOD operations whose guards call the set-aside function. Then a GOD act could also set aside `C-06-membership` in `raise_request`, the membership case of agt01-round2-questions.

- A: build it before SDD-AGT-01's Gate 2. Every refusal of the inbox's functions passes through `god_set_aside`. Trade-off: a revision and its Gate 1, then a migration and tests, before SDD-AGT-01's Gate 2.
- B (recommended): keep the stated limit through SDD-AGT-01's Gate 2, and name it in that Gate 2 question as a known gap against D-065. A later revision builds A. Trade-off: no work now. Until then, a customer's GOD holder cannot set aside these rules.
- C: make the limit permanent. Trade-off: this changes D-065 ("no list of excluded rules"), so a baseline revision is necessary.

Recommendation: B. The texts already state the limit, and it has no effect in CyberSkill's installation. Who acts after the answer: for B, the analyst gives the item a new due point (the first AGT-01 revision after SDD-AGT-01's Gate 2) and names the gap in that Gate 2 question; for A or C, the analyst drafts the revision (C: also the baseline change) and Stephen gives its Gate 1.

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "B: để sau Gate 2 (Recommended)" (DEC-469). SDD-AGT-01's Gate 2 question names the gap (open item agt01-gate2-known-gap).

## C. Paired credentials (SDD-CH-01)

### C1. The refusal of a revocation by an actor who is not a party (ch01-revoke-notfound-split)

The facts:

- `revoke_paired_credential` reads the credential only for an actor who is admitted and is the credential's person or S. In every other case it raises one `[core:record_missing]` 404 (`0164_admission_end_credentials.sql` lines 186 to 188). So the fact (no such credential) hides two rules: the actor is not admitted, and the actor is neither the credential's person nor S. REQ-GOD-05 (DEC-385) asks for a fact raise and a rule raise (PRG-3230).
- No approved text names the rule code, the sentence or the answer for these two cases. Plan row 89 and T-CH01-01 list no code for them. Revision v0.27.5 names `agent:not_request_party` for the approval inbox only. The implementer stopped and built nothing (PRG-3252, branch `impl/grants-ch01-fixes-2026-12-09`).
- The precedent: for the inbox, Stephen chose a 404 with no reason for an actor who is not a party, after the fact check (DEC-461, revision v0.27.5). `raise_request` refuses an actor who is not admitted with `core:not_admitted` 403.
- The paired credential's functions are outside the GOD act (revision v0.27.5), so no GOD act sets aside these refusals.

Why it matters: the implementer cannot build the split until a text names the codes. The item is due before SDD-CH-01's Gate 2. Each answer needs a small revision (v0.27.6) and its Gate 1 before the build.

- A: one rule raise for both cases, a new code `channel:not_credential_party`, 404 with no reason, after the fact check. Trade-off: the simplest text. An actor who is not admitted gets the same answer as one who is not a party, so the code names two states.
- B (recommended): two rule raises, in the order of DEC-461. First the fact (`core:record_missing` 404). Then an actor who is not admitted gets `core:not_admitted` 403, as in `raise_request`. Then an actor who is neither the credential's person nor S gets a new code `channel:not_credential_party`, 404 with no reason, as `agent:not_request_party`. Trade-off: one more code in the text and in `channels.ts`. Each state has its own code.
- C: keep the one `core:record_missing` raise, and state in the revision that this function is an exception to REQ-GOD-05's split. Trade-off: no code change, but a fact raise still hides two rules.

Recommendation: B. It follows the inbox precedent that Stephen chose and the existing `core:not_admitted` answer, and it names each state in a code (clause 4 of the state rule). Who acts after the answer: the analyst writes revision v0.27.6 (REQ-CH-03, plan row 89, T-CH01-01, `channels.ts` codes); Stephen gives its Gate 1; the implementer builds the split with a test. The migration line names a function of the credential, so the implementer checks whether REQ-MERGE-01 marks the pull request dangerous.

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "B: tách theo DEC-461 (Recommended)" (DEC-468). Revision v0.27.6 states the split.

## S. Database privileges

### S1. The service role can call `move_org_admin` directly (move-org-admin-grant)

The facts:

- `move_org_admin` moves the owner role (S). It checks no actor and takes no channel. Each caller checks its own actor under the owner lock (`0110_owner_handover.sql` lines 10 to 16). The current body is `0156_god_sdd_guards.sql` line 736 (schema.snapshot.sql line 10132).
- Only two SQL functions call it: `hand_over_org_admin` and the recovered sign-in (`0111_owner_recovery.sql` line 156). No route or server code in `app/src` calls it. A test calls it directly (`tests/first_owner.test.ts` line 530).
- Migrations 0110 and 0111 grant EXECUTE on it to `service_role` (`0110_owner_handover.sql` line 112; `0111_owner_recovery.sql` line 140). ADR-008 point 4 and the privilege catalog cover only PUBLIC, anon and authenticated. So no approved text settles the service role's EXECUTE.
- The service role also holds `DELETE, INSERT, SELECT, UPDATE` on `org_admins` (schema.snapshot.sql line 1496). A direct call of `move_org_admin` also writes an installation decision and the GOD record entries, with no actor check.
- The T-CH01-01 review found this as low L4 (PRG-3072). DEC-408: no Gate 2 candidate goes out while a low is open.

Why it matters: the server key gets a function that moves S with no actor check, and the application never calls it. DEC-463 already removed the table rights that the service role does not need.

- A (recommended): one migration revokes EXECUTE on `move_org_admin` from `service_role`. The two callers keep working, because they run as the function owner (SECURITY DEFINER). The test calls the function as the owner. Trade-off: a small migration. The gain is small while the service role can still write `org_admins`.
- B: a wider sweep. Every internal function that no route calls loses the service role's EXECUTE, and the privilege catalog gets a list for the service role. Trade-off: the most complete answer, but it touches many functions and tests before Gate 2.
- C: keep the grant. Record that the service role is trusted server code, and close the low with that reason (DEC-414 E2). Trade-off: no work, but the server key keeps a right that the application does not use.

Recommendation: A. It removes an unused right at a low cost, as DEC-463 did for the tables. B can follow after Gate 2 as its own item. Who acts after the answer: the implementer writes the migration and its test; after the merge, the staging push runs under DEC-464; the main push needs Stephen's word under DEC-066.

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "A: thu hồi EXECUTE (Recommended)" (DEC-470). Open item s1-move-org-admin-revoke, owner the implementer.

## K. The kit release

### K1. The kit tests run in the same job as the build (kit-release-tests-before-build)

The facts:

- In `.github/workflows/kit-release.yml` the job `build` runs the step "Kit tests and records check on the tagged commit" (lines 112 to 116), then "Build the archive" and its upload (lines 117 to 130), in one job and workspace. The job `sign` signs the archive that `build` uploads (lines 131 to 164).
- A test file can write to the workspace before the build runs. A test is an ordinary change: baseline v0.10 proposal 2, "Tests and source stay ordinary" (baseline-v0.10.md line 1791), which REQ-MERGE-01 repeats. So an agent's pull request that changes only a test merges on its required checks, and such a test could change what the release key signs (PRG-2972).
- The workflow's header asks Stephen to read `git diff --stat` of `.github/workflows/` and `sdd/tools/` before he tags (lines 19 and 20). That reading covers the test files, but only by hand.
- A change under `.github/workflows/` is Stephen's commit and push (DEC-440), with a code owner's approval (DEC-097, DEC-150).

Why it matters: the release key must sign only what the reviewed tools build. Now a manual reading at each release is the only control on this path.

- A (recommended): split the job. A `test` job runs the tests. The `build` job makes a new checkout of the tagged commit and runs no test code. `sign` needs both jobs. Trade-off: one workflow change that Stephen commits under DEC-440, with its independent review.
- B: make the kit's test files dangerous paths. Trade-off: a baseline revision (proposal 2) and a spec change (REQ-MERGE-01), and each agent change to a kit test then waits for S's grant.
- C: keep the workflow. Record the residual risk, and keep Stephen's reading before each tag as the control. Trade-off: no change, but the control depends on a manual reading at each release.

Recommendation: A. It removes the path at its source and keeps tests ordinary. Who acts after the answer: the implementer drafts the workflow change on a branch with its review; Stephen commits and pushes it (DEC-440) and gives the code owner's approval that the ruleset asks.

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "A: tách job (Recommended)" (DEC-471). Open item k1-kit-job-split: the implementer prepares the file; Stephen commits it under DEC-440.

## E. The dependency audit exception

### E1. The audit exception expires on 2027-01-17 (the next renewal)

The facts:

- `sdd/tools/audit_exception.py` excepts GHSA-fc5q-39xc-vjpf (picomatch ReDoS, dev tooling only) until `EXPIRES` 2027-01-17 (line 24, DEC-413). From 2027-01-10 each run prints a warning (line 25). From 2027-01-18 the gate's audit step fails.
- The exception holds only while four conditions hold: no high or critical finding in the production tree, no patch, the range unchanged (`<=4.0.7`), and the registry's latest picomatch inside the range (DEC-413). On 2026-12-09 `npm view picomatch version` gives 4.0.7, so no patch exists yet.
- The Gate 2 path has no end date. A Gate 2 candidate after 2027-01-17 needs a gate that passes.

Why it matters: if nobody renews the exception, every pull request fails the gate from 2027-01-18. This includes the Gate 2 candidates.

- A: ask again when the warning starts, from 2027-01-10. Trade-off: one more question later. Each renewal stays a human check.
- B (recommended): renew now for 30 days, to 2027-02-16, with the same conditions. The script still fails at once if a condition stops holding, for example when a patch changes the range. Trade-off: one small tools change now. The question comes back in February.
- C: a standing renewal. While all four conditions hold, the analyst renews for 30 days at each expiry, with a decision row that cites this answer. Trade-off: no more questions, but the date stops being a human check.

Recommendation: B. It keeps the date as a human check and removes the risk of a gate failure in January. Who acts after the answer: the analyst records the decision. The implementer changes `EXPIRES` on a branch with its independent review. `audit_exception.py` is a gate tool (`governed_paths.py` line 99), so the pull request is dangerous and carries the `[gate-change]` mark: it merges only after Stephen's approval covers its head commit (REQ-MERGE-01, DEC-465).

Answer: Stephen's answer of 2026-12-09 about 21:08 +07, as the coordinator relayed it: "B: gia hạn ngay (Recommended)" (DEC-472). Open item e1-audit-renewal: `EXPIRES` 2027-02-16, a dangerous pull request that Stephen approves on its head commit.
