Agent review - not a human review, not an approval

Round 1 (full sweep) of revision v0.26 at cd914c128, by a separate agent (sdd-reviewer) that did not draft the package. Stored by the main session as the reviewer reported it.

Nothing in the package adds back a limit DEC-350 or DEC-357 declined, except H5. AC-MOD-01 to 07 and AC-GOD-01 to 05 match the baseline text word for word. The ids AC-85 to 89, REQ-MOD/KITOFF/GOD (29 in all), the plan §6 rows, ADR-014 to 016 and migrations 0143 to 0150 (the latest existing one is 0142) are unique and resolve.

## High

H1. An agent decides for itself whether its act is directed or unattended. Evidence: spec.md:721 (REQ-GOD-09, "names the person who directs its session, or none"), ADR-016:19, manifest:42. An agent being led by hostile text (R-54) can name "none", which skips the directing person's approval and records S as approver for an act a person directed. That goes against U-59 A's scope ("where no person directs the session") and against AC-GOD-04. Fix: work out directed or unattended from facts the agent cannot set. For example, S marks a credential as "scheduled job" at registration, and a directed act carries a session token the person creates while signed in. This needs Stephen's decision.

H2. Nothing says how a service identity is recorded as the actor of a change. The schema has about 60 foreign keys to `users(id)`: `created_by` 31, `actor_id` 11, and others (app/supabase/schema.snapshot.sql:34, 63, 89 and so on). ADR-016:17 says only "resolving the actor to the identity's id". Today any write by an identity that holds GOD would fail those keys. Fix: state how an identity is stored as an actor (a `users` row of a non-person kind that sign-in and admission exclude, or actor columns that can point to an identity), and add that to T-GOD02-02 and migration 0147.

H3. The off trigger blocks a core operation. `end_admission` (schema.snapshot.sql:4181-4232) updates `memberships`, `devices`, `inference_jobs`, `allowance_reservations` and `provider_keys`. Those are SDD record kinds under REQ-MOD-02 and REQ-MOD-08 (spec.md:687, 693). The trigger in ADR-014:20 would refuse them, so with SDD off, admission breaks, which goes against REQ-MOD-05 and AC-MOD-04. The same function also ends `god_holders` rows without adding a GOD record entry (D-066: every revocation is an entry). Fix: let core functions write module record kinds while the module is off (for example a transaction flag the trigger accepts), and have T-GOD02-02 patch `end_admission`, the handover and identity retirement so each appends a revocation entry.

H4. The chain cannot detect removal of the last entries. Deleting the newest N rows leaves a chain that still verifies. Evidence: ADR-016:21, spec.md:719, plan row GOD-03 ("one removed"). Proposal 4 asks that a removal be detected. Fix: record the newest `seq` and `entry_sha256` outside the table (in the journal's chain and in the export manifests), and have `verify_god_chain` compare against the last recorded value and check for gaps in `seq`.

H5. The package adds limits on GOD for agent holders. ADR-016:17 accepts the bearer credential only on routes "the declaration marks as open to identities" (left open at :34). REQ-GOD-02 (spec.md:714) says an identity never holds a membership or role. If these are enforced in `_lib.ts` or by constraints that are not declared codes, no GOD act can set them aside. That goes against D-065 ("anyone S grants it to can do anything", "no restriction"). Fix: accept an identity that holds GOD on every route, or make both rules declared codes that `god_set_aside` accepts. Either way the text must say which.

## Medium

M1. The nightly journal check is assigned to SDD (spec.md:687), yet it carries the GOD chain check (plan §24, T-GOD02-01 files). No task builds the "export of the GOD record" that REQ-GOD-07 names, and REQ-MOD-02 makes every export route SDD's. With SDD off, the core's record is checked only by the installer's diagnostics. Fix: add a core job route for `verify_god_chain`, declare the GOD record export as core, and add it to T-GOD02-06.

M2. Publication fires only on AFTER INSERT (ADR-015:14). "Revision made ready" is an UPDATE of `package_revisions.status` (schema.snapshot.sql:1227-1232), and ending a membership is also an UPDATE, so neither would publish. Fix: AFTER INSERT OR UPDATE, with the state change that publishes declared for each kind.

M3. The core declares `god_record_entry` in SDD-MOD-01, and row MOD-05 needs every declared kind at MOD-01's Gate 2. Only SDD-GOD-02 produces that event, and no GOD task depends on T-MOD01-05. Fix: declare the kind in T-GOD02-01, test it under row GOD-03, and add the dependency on T-MOD01-05.

M4. The migration order is reversed. T-MOD01-03 creates 0145, then T-MOD01-05 creates 0144 and edits 0145 (tasks.md:453, 455). That goes against "the next free number at merge". Fix: 0144 for the guards (T-MOD01-03), 0145 for the stream and its triggers (T-MOD01-05).

M5. Three texts disagree on the kit's workflow files. REQ-KITOFF-03 (spec.md:703) names `review-evidence.yml` and `review-evidence-rerun.yml` as files "the kit writes". The kit writes three files, and `review-evidence-rerun.yml` is not one of them (sdd/tools/sdd_init.py:414-416, sdd/tools/templates/). T-KITOFF01-02 (tasks.md:469) counts "the gate's status step" as the fourth file. Fix: name the three installed files in all three texts.

M6. Proposal 35's review rule, which still applies while the kit is off, is missing from T-KITOFF01-02 and from the plan §23 mechanism (plan.md:586). Only T-KITOFF01-03's test checks it. Fix: add it to T-KITOFF01-02's text.

M7. REQ-KITOFF-06 (spec.md:706) says CyberOS's refusal is "not of the kit". T-KITOFF01-04 (tasks.md:471) puts it in `sdd/tools/status.py`, which ships with the kit. Fix: a workflow-only step, or a CyberOS-only option stated as such.

M8. The refusal codes disagree. Spec REQ-GOD-11 lists `not_god_holder` and `statement_stale`. Plan.md:610 lists `not_god` and `stale`. `god.ts` would declare "every refusal code" next to `app/src/domain/errors.ts`, which already declares codes (DEC-248 clause 1). Fix: one list, with one file declaring it.

M9. A GOD act has one `rule_code` (ADR-016:19), but AC-GOD-02's acceptance by a holder who is not the approver needs several rules set aside. Reads limited by membership return nothing instead of raising, so no guard is there to call `god_set_aside`. And a read done inside `approve_god_act` returns its result to the approver, not to the agent. Fix: a set of codes per act, a read path, and a stated place for its result.

M10. AC-89's test lists only declared codes and declared kinds. A table not declared to any module (the pin test covers pages, routes and jobs only) and a guard raising an undeclared code are left out without notice. That contradicts "no rule is left out by omission" (spec.md:717). Fix: test every table and every `raise` in the schema snapshot.

M11. `god_set_aside` answers yes only "inside an applied act", but the act is marked applied after the operation runs (ADR-016:19-20). Any later transaction that sets `cyberos.god_act` to an old act's id passes again. Fix: an `applying` state tied to `txid_current()`.

M12. `god_delete`'s reach is unstated. The journal keeps chained copies of decisions; the mirror and the exports keep copies of attachments; other tables depend on the deleted rows by foreign key. AC-GOD-02 deletes a decision and an attachment. Fix: say for each record kind what is deleted, what stays, and what the statement says.

M13. DEC-342 has `agent-github-account` due "before constitution v0.11 is adopted". Manifest:54, §5 and T-GOD02-07 put it after adoption. C-37 v0.11 would then bind agent sessions to an account that may not exist. Fix: make it a precondition of manifest §7 step 3, or add a transition sentence to C-37.

M14. The config key `enforcement.god_risks_from_dec` appears only in ADR-016:23. T-GOD02-07 and AC-87 do not name it, and no step sets its value. Fix: name it in the task and list setting it in §5.

M15. Manifest:28 says "Not changed: sdd/constitution.md", but cd914c128 changes it, and the §1 table has no row for it. Fix: add a row for the constitution.

M16. The service identity credential has no expiry or rotation. Nothing says retiring an identity adds a revocation entry, or that the credential is kept out of `request_log`. Fix: state all three in REQ-GOD-02 and T-GOD02-02.

## Low

L1. Spec.md:687 says "30-minute export and mirror jobs", but the mirror runs hourly (app/vercel.json, "17 * * * *").

L2. Plan.md:26 says the v0.26 packages follow "in that order of dependence". SDD-KITOFF-01 is independent, and T-GOD02-07 can merge first. The sentence's place, after the 1.0.0 freeze, also reads as "after 1.0.0".

L3. The plan and tasks `derives_from` lines omit v0.6's sha256, which the spec carries.

L4. C-34 is not qualified for pull requests from the agent account.

L5. The module-off refusal comes "before any other check" (ADR-014:19), so state is shown before sign-in. Hiding the module's navigation and links has no task.

L6. The stream's lock and the GOD record's lock are taken in opposite orders (grant, then act), which risks a deadlock. Fix: one lock order.

L7. The new §2 matrix rows use "yes" and "-" where the existing rows use other marks.

L8. Finding the commit that turned the kit off needs full history in CI. A committed older `kit.py` refuses `off` (sdd/tools/kit.py:135). The guide should say both.

L9. Spec.md:74's "the only GOD holder" is not qualified for S's own holding.

L10. T-GOD02-08 puts the product's guidance on service identities into `docs/guide/agent.md`, which is the repository's guide for agent sessions.

## State rule (DEC-248)

Module on and off: clauses 1, 2, 4 and 5 are met in plan §22. Clause 3 fails for core writers (H3).

GOD grant: clauses 2, 4 and 5 are met. Clause 1 fails on the code mismatch (M8). Clause 3 fails because `end_admission` writes the holding outside `grant_god` and `revoke_god` (H3).

Kit off: one value read by one function. No screen is involved, so clauses 4 and 5 do not apply.

## Analyst's choices (manifest §3)

Reasonable readings: the package id SDD-GOD-02, the Modules tab, the stream's contents, `off = true`, the carried history, keeping the statement's text, `/god`, splitting AC-MOD-06, and `record_override` needing the statement (U-60 A). The new owner holding GOD as S is settled by D-065 and proposal 1, accepted after DEC-262, so the spec should say that it supersedes DEC-262 rather than ask again. The guard plus trigger is sound once H3 is fixed. The migration numbers need M4.

Questions for Stephen:
- How a directed act is told apart from an unattended one (H1).
- Service identities: the routes they may use and the credential's lifecycle (H5, M16).
- The AI tab assigned to SDD. While SDD is off this hides AI policy, which D-047's "organization and administration screens always stay" may cover and EVOLVE may need.
- The timing of the agent's GitHub account (M13).

## Buildability

Tasks that need the fixes above before an implementer can build them without guessing: T-GOD02-02 (H2, H3), T-GOD02-03 (H1, M9), T-GOD02-04 and -05 (M9 to M12), T-MOD01-03 and -05 (H3, M2, M4), T-KITOFF01-02 and -04 (M5 to M7).
