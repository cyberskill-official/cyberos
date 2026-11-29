## Revision v0.26, review round 2 (package commit 43813dcb6, head 95d193bb2, base c5f2c1a94)

I made no edits and did not switch branches. I read the package files with `git show 43813dcb6:<path>` and compared them with the code at c5f2c1a94.

### 1. Round 1 findings: for each one I tried to show it is still open

| R1 | Status | What I found |
|---|---|---|
| H1 | Partly fixed | The three layers exist, but there are gaps: the new High below, and new Mediums 1 to 4. |
| H2 | Fixed | The lock is taken before the insert, so `seq` is assigned under it. Postgres makes a commit visible before it releases locks, so no committed event can have a lower `seq` than one that is still open (ADR-015:14). Lock placement is new Low 1. |
| M1 | Fixed | spec.md:666 adds the operator's-work sentence; plan.md:549 moves `ops/journal-check` to the core. |
| M2 | Partly fixed | The view split and the count gate are fixed. The rule for `/` breaks sign-in: see the new High. |
| M3 | Partly fixed | The fix creates a new gap: new Medium 6. |
| M4 | Partly fixed | The registry is seeded, tests can add entries, and the bootstrap/import exclusion is stated. The read operations do not fit the events (new Medium 5) and `core` is in the registry (new Medium 7). |
| M5 | Fixed | ADR-014:21, spec.md:667, plan row MOD-02. |
| M6 | Fixed | spec.md:665 now carries the two parts, installing as one thing, and standalone. |
| L1 | Fixed | tasks.md:48 has three cells. |
| L2 | Fixed | 114 `perform maintenance_guard()` confirmed. There are 284 lines matching `ON FUNCTION…TO service_role;`, one of them the `ALTER DEFAULT PRIVILEGES` line, so 283. |
| L3 | Fixed | The agent-account passage is four sentences. |
| L4 | Open, as you intended | |
| L5 | Fixed | revision-v0.26.md §6 step 1. |
| L6 | Fixed | ADR-015:13, T-MOD01-04. |
| L7 | Fixed | C-37 says `<agent-account>` is not "anyone else". |
| L8 | Fixed | spec.md:671. |
| L9 | Fixed | spec.md:684. |

### 2. New findings

#### High

**H1. With `sdd` off, the text as written turns sign-in and the admission notice into the "SDD is off" page.**
- **Where:**
  - ADR-014:27 ("`/` (My work, `sdd`'s) … shows anyone else one page saying that SDD is off");
  - plan.md:553, plan.md:339 (row MOD-04);
  - tasks.md:453;
  - ADR-014:25 (the middleware answers `MODULE_OFF` for every path of a module, by prefix).
- **Evidence:**
  - At c5f2c1a94, `/` is also the sign-in page. `app/src/app/page.tsx:27` returns `<Gate state="signed-out">` to anyone without a session.
  - Every sign-in outcome redirects to `/?signin=…`: `app/src/app/auth/callback/route.ts:30–57` and `app/src/middleware.ts:71`.
  - `page.tsx:48` shows the "waits for admission" statement to people not yet admitted.
  - "Anyone else" includes signed-out visitors and people not yet admitted. Declaring `/` as an `sdd` prefix would also capture every path, and the middleware would refuse it before the page runs.
  - Either way, nobody can sign in while `sdd` is off, S included. That is against D-047 ("Sign-in, admission … always stay"), REQ-MOD-05 and AC-MOD-04. Row MOD-04 tests both "sign-in works" and "`/` shows anyone else the SDD-is-off page", which cannot both hold.
- **Fix:**
  - Say that `/` keeps the signed-out Gate and the not-admitted statement whatever the state.
  - Only a signed-in, admitted person who is not S gets the SDD-is-off page.
  - The middleware matches `/` exactly, never as a prefix, and leaves it to `page.tsx`.

#### Medium

1. **`module_on` cannot run inside the table policy as planned.**
   - **Where:** ADR-014:24; plan.md:553; tasks.md:453 (the files leave out `app/tests/privilege-catalog.ts`).
   - **Evidence:**
     - A policy runs under the querying role (`authenticated`). `module_states` has no client privilege (ADR-014:20, plan.md:551).
     - No text says `module_on` is `SECURITY DEFINER` or granted to `authenticated`. The model at c5f2c1a94 is `is_member_here`, which is both (schema.snapshot.sql:5709 and :5714).
     - Without that grant, every session read of the 54 tables fails, even while `sdd` is on.
     - `privilege-catalog.ts` is the allow-list for `authenticated` and must gain the entry, but it is not in T-MOD01-03's files.
   - **Fix:** state `module_on(text)` as `STABLE SECURITY DEFINER`, granted to `authenticated` and `service_role`, used as `(select module_on('sdd'))`. Add `privilege-catalog.ts` to T-MOD01-03.

2. **The "54" in "every `sdd` table granted to `authenticated` (54 today)" counts core tables too.**
   - **Where:** plan.md:553; ADR-014:12 and :31; revision §5.
   - **Evidence:** the 54 `GRANT SELECT … TO authenticated` lines include `users`, `org_admins` and `god_holders` (schema.snapshot.sql:1968, :1171, :741). Those hold admission and the roles S and GOD, which are the core's (REQ-MOD-05). Row MOD-03 requires "neither on the core's", which contradicts "54".
   - **Fix:** drop the count, or give the `sdd` count and name the core tables.

3. **Service-role table reads bypass the table layer, and no test catches them.**
   - **Where:** ADR-014:24–25 ("whatever route or page made it"; "the database layers decide what is reachable"); spec.md:668 (P); plan R-54 (plan.md:563).
   - **Evidence:**
     - `transitionClient()` uses the service role key (`app/src/db/server.ts:80`), and the service role bypasses row policies.
     - The app reads `sdd` tables directly through it: `projects` (`app/src/ui/load.ts:24`), `memberships`, `project_profiles` and `profiles` (load.ts:84–92, run by `frameData` on core pages), and `project_settings` (load.ts:101).
     - None of these goes through a function or a policy, and the coverage and schema tests read SQL, not TypeScript.
     - A later core-prefixed page reading an `sdd` table this way would answer while `sdd` is off. That is R-54's case, and it is not caught.
   - **Fix:**
     - Add to T-MOD01-01's coverage test a scan that fails on `transitionClient()…from("<sdd table>")` outside `sdd` route prefixes, except a named list (the frame's booleans, `journalStore`, `health`).
     - Reword ADR-014:25 to say the middleware covers those reads.

4. **"Every function the declaration assigns to `sdd` calls `module_guard`" catches trigger functions and policy helpers too.**
   - **Where:** ADR-014:23; plan.md:553; tasks.md:453; row MOD-03 (the schema test checks every `sdd` function).
   - **Evidence:**
     - All 13 trigger functions are granted to `service_role` (for example `package_revision_guard`, `overrides_immutable`, `object_guard`, `keep_archive_files`). The coverage test forces each to be assigned, and those on `sdd` tables fall to `sdd`.
     - With the guard in them, any core write to `sdd` tables while off is refused. That includes the recovery import on the Maintenance tab (`import_project_archive`, `admin/page.tsx:60`) and a restore (AC-MOD-04).
     - `is_member_here` (used in the row policies) would raise an error instead of returning no row.
   - **Fix:** the guard goes into the functions the application calls (rpc entry points) only. Trigger functions, policy helpers and internal helpers are declared but exempt, and the schema test skips them by that rule. Say whose `import_project_archive` and `recovery_imports_view` are.

5. **The declared read operations cannot return the record an event points to, so row MOD-05's digest check cannot be built.**
   - **Where:** ADR-015:15; plan.md:555; plan.md:340.
   - **Evidence:**
     - `package_view(p_package, p_actor)` (schema.snapshot.sql:6367) takes a package id, not a decision id, and returns a summary of verdicts, not the `decisions` row.
     - `delivery_view(p_delivery, …)` (:3987) takes a delivery id, while the event's subject is a delivery version.
     - `module_state_view(p_actor)` takes no subject.
     - A reader holding `subject_id` cannot call these, and "the digest matches the record … read through the kind's declared read operation" cannot be computed: the digest is over the row's canonical JSON, which these views do not return.
   - **Fix:** either define per-kind read operations keyed by the subject that return the canonical record (for example `decision_record(p_decision, p_actor)`), or define the digest over that operation's output for the subject and say how the reader maps subject to arguments.

6. **The notices reset drops real notices after switching on.**
   - **Where:** ADR-014:26; plan.md:553; row MOD-03.
   - **Evidence:**
     - `notice_observations` has `observed_at` (schema.snapshot.sql:1041–1048), and the job runs every 15 minutes (`vercel.json`).
     - A person last reached before the switch-on is "treated as new": the first run records the current count and sends nothing.
     - A turn that arrives between the switch-on and that run is never notified unless more growth follows. That breaks REQ-DAY-06 and "every screen and operation answers as before" (REQ-MOD-06).
   - **Fix:** record the baseline at the switch-on itself. Either `set_module_state` ends with each person's `last_count` set as of the switch-on, or the switch's route runs a no-send baseline pass before it answers. Test growth after the switch-on in row MOD-03.

7. **`core` is in `module_registry`, but nothing stops S from switching it off.**
   - **Where:** ADR-014:19–21 and :25; ADR-015:15; plan.md:549 and :551.
   - **Evidence:**
     - `core.module_switched` must be a registry kind, so `core` is a registry row with parts.
     - `module_states.module` references the registry, and `set_module_state` refuses only someone other than S and empty modules.
     - The middleware checks "a module's path" against its state. A row "core off" would refuse the Organization screen and the switch itself, against "the core, which has no switch" (plan.md:549) and REQ-MOD-05.
   - **Fix:** `set_module_state` refuses `core` (or the registry marks it as having no switch), and the middleware checks only switchable modules.

#### Low

1. ADR-015:14: the position of `publish_event` in the act is unstated. `gate1_approve` and `gate2_accept` take row and advisory locks (schema.snapshot.sql:4773–4774 and :4966). If the global lock comes before an act's other locks or writes, two acts can deadlock. Fix: `publish_event` is the act's last statement.
2. ADR-014:21: `module_registry` gets DML for `service_role` by default privileges (schema.snapshot.sql:9913). The reader permission, which REQ-MOD-07 says changes "only by a release", can then be inserted at run time. Fix: revoke and add triggers, as for `module_events`.
3. spec.md:667: "A module whose declaration holds no screen … cannot be switched on" is an analyst rule beyond D-047, and constitution C-02 says "the organization owner switches it on or off". It is labelled (B) and not listed in §16. Fix: mark it (P) or as the analyst's, limited to "until revision v0.27".
4. `app/src/app/layout.tsx:13` calls `turnCountOf` for the page title on every page. It is not in T-MOD01-03's files, although the frame "reads the turn count only while `sdd` is on". Fix: add `layout.tsx`.
5. `readpaths.ts:6`: an attachment's signed download address issued just before switch-off still works for up to 60 seconds, outside all three layers. Fix: state it as residual, or have the switch-off wait 60 seconds before it answers.

### 3. Hash table

All six SHA-256 values in §8 of 95d193bb2 match `git show 43813dcb6:<path> | shasum -a 256`. 43813dcb6 and 95d193bb2 are both signed (`%G?` = U). 95d193bb2 changes only `sdd/plan/ops/revision-v0.26.md`. Against c5f2c1a94, the package changes only the six subject files, the manifest and the round 1 evidence.

**Counts:** high 1, medium 7, low 5. Of round 1's findings, 13 are fixed, 4 are partly fixed (H1, M2, M3, M4; what remains of them is counted above as new findings), and L4 is open as you intended.

Files read: `sdd/plan/adr/ADR-014-module-declaration-and-switch.md`, `sdd/plan/adr/ADR-015-module-publication.md`, `sdd/plan/plan.md`, `sdd/specs/sdd-first-gui/spec.md`, `sdd/tasks/tasks.md`, `sdd/constitution.md` and `sdd/plan/ops/revision-v0.26.md` (all at 43813dcb6). Checked against `docs/product/baseline-v0.6.md`, `app/supabase/schema.snapshot.sql`, `app/src/middleware.ts`, `app/src/app/page.tsx`, `app/src/app/admin/page.tsx`, `app/src/ui/load.ts`, `app/src/db/server.ts`, `app/src/domain/notices.ts`, `app/src/domain/readpaths.ts`, `app/src/app/layout.tsx`, `app/src/app/auth/callback/route.ts`, `app/tests/privilege-catalog.ts` and `app/vercel.json` (all at c5f2c1a94).
