## Revision v0.26, review round 1 (package commit 94f6ce8da, head 486340400, against base c5f2c1a94)

I made no edits. One slip to report: I briefly ran `git checkout c5f2c1a94` in my worktree, then switched it straight back to `analyst/batch4-answers-2026-11-29`. Its status is clean.

**What checked out clean:**
- **Hash table:** all six SHA-256 values in the manifest's §8 match `git show 94f6ce8da:<path> | shasum -a 256`. Commit 486340400 changes only `revision-v0.26.md`. 94f6ce8da is signed.
- **AC-MOD-01 to -05 and -07:** spec §15 repeats the baseline's text word for word (I compared them mechanically).
- **v0.27 scope:** nothing leaks in. AC-MOD-06, the EVOLVE parts of D-028 and the D-028/D-035/D-044 clauses, the C-04 sentence and proposal 36 (which is EVOLVE's behaviour under D-056) are all deferred correctly.
- **Version headers** are consistent (spec 0.18, plan 0.23, tasks 0.23, constitution 0.11 proposed).
- **Constitution:** the changes to C-02, C-06, C-18 and C-37 are restated with citations, as C-31 requires.

### High

**H1. Reads of an off module are not refused. The guard sits only in database functions, but SDD reads also go through table selects.**
- **Where:** ADR-014:12 and :21; plan.md:547 and :553; tasks.md:453.
- **Evidence:**
  - At c5f2c1a94, `schema.snapshot.sql` grants `SELECT … TO authenticated` on 54 tables, each under a policy like `is_member_here(project_id)`.
  - The app reads those tables directly under the user's session. `app/src/domain/drafts.ts:37` `readDraft` runs `session.from("drafts")…`, and the route `GET /api/v1/projects/[projectId]/drafts/[draftId]` calls it. Pages do the same (`discovery/[conversationId]/page.tsx:23–61`, `drafts/[draftId]/page.tsx:26`).
  - So a direct request to an `sdd` route still answers while `sdd` is off. That breaks REQ-MOD-04 and AC-MOD-03 ("reads … included … through direct requests").
  - ADR-014's premise ("granted to `service_role` only, so every direct request reaches the database through a route") is false for tables.
- **Fix:**
  - Add `module_on('sdd')` to every read policy on `sdd` tables, or revoke the `authenticated` grants.
  - Add a route and page guard in the shared handler, keyed on the declaration's route prefixes.
  - Extend the coverage and schema tests to tables with `authenticated` grants, and correct ADR-014's Context.

**H2. Event `seq` does not follow commit order, so a reader that pages by `p_after_seq` can skip events for good.**
- **Where:** ADR-015:13–14 ("so an event exists exactly when its act committed and in commit order"); plan.md:555.
- **Evidence:** an identity value is assigned at insert time. Two concurrent acts can commit with the higher `seq` first. A reader that has already passed that `seq` never sees the lower one. This contradicts the baseline's "ordered" stream (D-048) and the ADR's own claim, and AC-MOD-05's test would not catch it.
- **Fix:** have `publish_event` take `pg_advisory_xact_lock(hashtextextended('module_events',0))` before inserting, so that `seq` order equals commit order. State the cost (publishing acts are serialized).

### Medium

**M1. The job split does not follow REQ-MOD-02's own rule, and the spec does not state the exception.**
- **Where:** spec.md:666; plan.md:549; revision-v0.26.md:76.
- **Evidence:**
  - `cron/export` and `cron/mirror` read SDD's records, yet they are assigned to the core.
  - `ops/journal-check` (the route recomputes the whole chain) is an integrity check, which is the "health checks" REQ-MOD-05 keeps always on, yet it is assigned to `sdd`.
- **Fix:**
  - Add to REQ-MOD-02: "the operator's work of REQ-MOD-05 is the core's even where it reads a module's records".
  - Then either move `ops/journal-check` to the core, or state why an integrity check may be off while `sdd` is off.

**M2. Some functions and frame parts serve both the core and SDD, and the plan does not say how to split them.**
- **Where:** plan.md:549 and :553; tasks.md:453 ("signatures and grants unchanged").
- **Evidence:**
  - `org_admin_view` returns `pending` and `users` (core) together with `projects`, team case and packages (SDD).
  - `frameData` (`app/src/ui/load.ts:52`) reads the turn count on every page, the core's Organization screen included.
  - "My work" at `/` is SDD's.
  - If these are assigned to `sdd`, the Organization screen fails while `sdd` is off (against AC-MOD-04). If assigned to the core, SDD data is still served.
- **Fix:** have T-MOD01-03 split `org_admin_view` into a core view and an `sdd` projects view. Have the frame skip the count while `sdd` is off. Name what a signed-in person lands on when `sdd` is off.

**M3. "No backlog" is false for notices.**
- **Where:** plan.md:553; REQ-MOD-06 (spec.md:670).
- **Evidence:** under REQ-DAY-06, `notice_observations.last_count` keeps growth that has not yet been notified (for example, held back by the 60-minute window just before switch-off). The first run after switching on sends that notice, which AC-MOD-03 forbids ("a notice that would have been sent then is not sent later").
- **Fix:** when `sdd` is switched on, `set_module_state` sets every person's `last_count` to their current count. Alternatively the notices job ignores growth older than the switch-on time. Test this in row MOD-03.

**M4. The database cannot read the declaration as the publication and state checks assume.**
- **Where:** ADR-014:19; ADR-015:14 and :16; plan.md:551 and :555; tasks.md:452 and :454.
- **Evidence:**
  - The declaration lives in `app/src/modules.ts`. Yet `publish_event` "checks that the kind is declared", `read_module_events` permits "a reader whose entry in the declaration permits it", and `module_states` uses "a check constraint generated from the declaration".
  - No task generates any of that SQL. The synthetic module or reader "declared only in the tests" would be refused by that constraint when it is switched on (AC-MOD-01) or reads (AC-MOD-05).
  - No declared read operation for each record kind is planned, although D-048 and REQ-MOD-07 require one.
  - `bootstrap_load` inserts into `decisions`, yet ADR-015 says imports must not publish while point 3 says "each row added to `decisions`".
- **Fix:**
  - Add a migration-seeded table of module kinds, readers and read operations, checked against `modules.ts` by the coverage test.
  - Say how tests add the synthetic entries.
  - Name the read operation for each kind.
  - Exclude `bootstrap_load` from publishing in so many words.

**M5. The empty `evolve` can be switched on.**
- **Where:** revision-v0.26.md:67; spec.md:665; plan.md:549.
- **Evidence:** S can switch the empty `evolve` on now. When v0.27 adds EVOLVE's parts, the upgraded installation would then have EVOLVE on without S ever switching the real module on. This works against proposal 5 and AC-MOD-02 ("upgraded … has `evolve` off").
- **Fix:** while its declaration is empty, `set_module_state` refuses to switch `evolve` on (the tab shows the state with no control), until v0.27 lifts it. AC-MOD-04's "evolve on" case then waits for v0.27, as tasks.md says.

**M6. D-046 is not stated in full.**
- **Where:** spec.md:665 (REQ-MOD-01); revision §2 row D-046.
- **Evidence:** baseline v0.6 D-046 has sentences that are stated nowhere in the package:
  - "A module has up to two parts" (the repository part, which is the kit for SDD, and the application part);
  - "A person installs a module as one thing and never chooses between the two parts; the repository part always installs";
  - "Standalone means: SDD works with EVOLVE absent or off".

  C-02 says only "standalone".
- **Fix:** add these sentences, limited to SDD, to REQ-MOD-01. The EVOLVE-specific halves (D-050, D-052) go to v0.27.

### Low

1. **tasks.md:48:** the "v0.26 package" row has one cell, but the table has three (Check | Source | Evidence). Fill in the Source column (DEC-341, DEC-342) and the Evidence column (revision-v0.26.md and the sections).
2. **ADR-014:13, plan.md:547, revision §5:** "116 function bodies" call `maintenance_guard`; at c5f2c1a94 there are 114 (`perform maintenance_guard()`). The "284 GRANT lines" figure includes the `ALTER DEFAULT PRIVILEGES` line, so 283 functions. Correct both counts.
3. **revision-v0.26.md:34:** says "C-37 two sentences". It adds five: the kit-off sentence plus four on the agent account. Correct the count.
4. **plan.md:557:** `kit-name-delivery` is named as an open item but has no `pending:` row (it appears only in `progress.md`). The kit templates that still say "Spec-Driven Development" ship in the release. Record it as pending.
5. **revision-v0.26.md:125–127:** review rounds (step 1) come before the placeholder is filled (step 2), so the constitution text that gets adopted is not the text that was reviewed. Fill the placeholder before the last review round, or require a diff showing that only the placeholder changed.
6. **ADR-015:13:** the trigger refuses update and delete but not truncate. Add a no-truncate trigger, as `decisions` has.
7. **C-37 (constitution.md:65):** "A pull request opened by anyone else … also needs an approval" is not explicitly excepted for `<agent-account>`. Say that `<agent-account>` is not "anyone else" there.
8. **spec.md:671:** "In the first release the readers are the modules' own screens" can be read as a requirement, while plan.md:555 says no route exposes the stream. Use D-048's wording: "no reader besides …".
9. **REQ-KITOFF-06 / REQ-DIST-12:** the §8 exclusion clause "in a repository where the kit is off nothing checks that they [the gates] were held" is not stated. Append it.

**Counts:** high 2, medium 6, low 9.

Files reviewed: `/Users/anhtrinh/Projects/cyberos/sdd/plan/ops/revision-v0.26.md`, `sdd/constitution.md`, `sdd/specs/sdd-first-gui/spec.md`, `sdd/plan/plan.md`, `sdd/plan/adr/ADR-014-module-declaration-and-switch.md`, `sdd/plan/adr/ADR-015-module-publication.md`, `sdd/tasks/tasks.md` (all at `origin/rev/v0.26-2026-11-29`), checked against `docs/product/baseline-v0.6.md`, `app/supabase/schema.snapshot.sql`, `app/src/domain/drafts.ts` and `app/src/ui/load.ts` at c5f2c1a94, and DEC-342 on `analyst/batch4-answers-2026-11-29`.
