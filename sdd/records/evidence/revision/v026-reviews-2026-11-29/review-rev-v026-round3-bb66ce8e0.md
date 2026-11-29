## Revision v0.26, review round 3 (package commit 897a6a9ec, head bb66ce8e0, base c5f2c1a94)

I changed no files and did not switch branches. I read the package with `git show 897a6a9ec:<path>` and checked it against the code at c5f2c1a94.

### 1. Round 2 findings: for each one I tried to show it is still open

| R2 | Status | What I found |
|---|---|---|
| H1 | Fixed | `/` is the core's exact path and the middleware leaves it to the page (ADR-014:26, :28; plan.md:553). Sign-in still works: `middleware.ts:58` passes `/auth/*` before any check, and the callback calls only core functions (`recoverOwner`, `firstOwner`, the `users` upsert, `callback/route.ts:51-66`). Row MOD-04 tests the path through the callback. |
| M1 | Fixed | `module_on` is `STABLE SECURITY DEFINER`, granted to `authenticated` and `service_role`, used as `(select …)`, and `privilege-catalog.ts` is in T-MOD01-03. This matches `is_member_here` (snapshot l.5705-5715). |
| M2 | Fixed | The 54 `GRANT SELECT … TO authenticated` lines include exactly four core tables: `users`, `org_admins`, `god_holders`, `devices`. The other 50 are SDD's. `org_policy` and `profiles` belong to the AI tab. |
| M3 | Partly fixed | The scan is added, but the pattern as written matches none of today's reads. See new Medium 2. |
| M4 | Partly fixed | The guard is now limited to entry points, but the rule that defines an entry point misses most of them. See new Medium 1. |
| M5 | Partly fixed | There is now one record operation per kind, keyed by the subject. The text output it hashes depends on the session. See new Medium 3. |
| M6 | Partly fixed | The no-send pass at switch-on is right, but the call is named in a way that matches the variant that does not set the baseline. See new Medium 4. |
| M7 | Fixed | `set_module_state` refuses `core` (ADR-014:22, plan.md:551, T-MOD01-02), the middleware checks only modules that have a switch, and row MOD-04 tests it. |
| L1 | Fixed | ADR-015:14 makes `publish_event` the act's last statement. The record operation's `module_guard` asks again for a lock the act already holds, which is granted at once, so the advisory lock is still taken last. |
| L2 | Fixed | A new Low 1 remains (does the owner bypass the triggers?). |
| L3 | Fixed | REQ-MOD-03 carries the (P) label, and spec.md:515 (§16) lists the rule. |
| L4 | Fixed | `layout.tsx` is in T-MOD01-03. |
| L5 | Fixed | The signed download address is stated as residual (ADR-014:30, plan §22). |

### 2. New findings

#### High
None.

#### Medium

**M1. The entry-point rule `.rpc("<name>")` misses most of SDD's entry points.**
- **Where:** ADR-014:24; plan.md:553; tasks.md:453.
- **Evidence:**
  - At c5f2c1a94 `app/src` has only 25 literal `.rpc("…")` calls.
  - 22 modules call through a wrapper `db.rpc(fn, args)`: `packages.ts:7`, `deliveries.ts:77`, `connector.ts:7`, `notices.ts:114`, `ui/load.ts:11` and others.
  - So `gate1_approve` (`packages.ts:43`, through `call(db, "gate1_approve", …)`), `notice_people` (`notices.ts:163`) and the connector's functions are not entry points under the text.
  - They are also not triggers, policy helpers or internal helpers. The schema test of row MOD-03 would pass with them unguarded.
  - This matters most for the connector routes (`/api/v1/connector/*`). They carry a device token and no session, so `middleware.ts:60` lets them through and only the function guard refuses them.
- **Fix:** define entry points from the SQL side. Every function of the module granted to `service_role` is an entry point, except functions that return `trigger`, functions named in a policy expression, and a declared list of internal helpers. The test fails when a name on that list appears as a string literal in `app/src`.

**M2. The service-role read scan "`.from` on `transitionClient()`" matches none of the existing reads.**
- **Where:** ADR-014:20; plan.md:549; tasks.md:451.
- **Evidence:**
  - Every service-role read goes through a variable or a parameter. Examples: `const db = transitionClient()` and then `db.from("projects")` (`load.ts:22-24`, `:83-92`, `:100-101`), `service.from("users")` (`callback/route.ts:51-52`), `client().from("projects")` (`health.ts:62`), and `db` passed into `journalStore.ts:23`.
  - Session reads use the same variable name: `const db = await sessionClient()`, `discovery/[conversationId]/page.tsx:21`.
  - Embedded resources are not seen either: `.select("…, drafts(…)")` reads `drafts` (discovery page :23).
- **Fix:** drop the qualifier "on `transitionClient()`". Fail on any `.from("<t>")`, and any embedded `t(` in a `select`, where `t` is a module's table and the file is neither in that module's prefixes nor on its list of direct readers.

**M3. The digest's text form depends on the session's time zone.**
- **Where:** ADR-015:15; plan.md:555; row MOD-05 (plan.md:340).
- **Evidence:**
  - The record is "the subject row as `jsonb` … SHA-256 … as text in UTF-8".
  - `decisions.decided_at`, `submissions.created_at` and the time columns of `module_states` and `package_revisions` are `timestamptz`.
  - `to_jsonb` renders `timestamptz` with the session's `TimeZone` offset. A reader whose session uses a different zone than the act's transaction gets other bytes and a mismatch.
  - The schema already pins the zone where text is hashed: `SET "TimeZone" TO 'UTC'` on `export_archive_response` (l.4364), `bootstrap_at` (l.2556) and `keep_archive_files` (l.5785). It also has `canonical_sha256(jsonb)` (l.3018).
- **Fix:** each record operation is declared with `SET "TimeZone" TO 'UTC'`, and the digest is `canonical_sha256(<record>)`, the same function the reader calls to compare.

**M4. The baseline pass at switch-on names the call that does not set the baseline.**
- **Where:** ADR-014:27; plan.md:553; tasks.md:452 ("`record_notice_reach` with no recipient").
- **Evidence:**
  - `record_notice_reach` (snapshot l.7430-7448) sets `last_count = p_count` only when `p_advance` is true.
  - With `p_advance` false it keeps the old `last_count`, or writes 0 on a first insert, but still moves `observed_at` to now.
  - The existing call "with no recipient" is the failure path, and it passes `p_advance: false` (`notices.ts:176`).
  - Copied, it keeps the count from before the switch-off and stamps `observed_at` after the switch-on. That also disables the fallback, so the next run notifies growth from before the switch-off, which is the case row MOD-03 forbids.
  - With `p_advance` true, `p_recipient` and `p_outcome` null, and `p_now` left at its default, the semantics fit a pass that sends nothing: no `sent_notices` row, `last_count` = the current count, `observed_at` = now.
- **Fix:** write "`record_notice_reach(p_user, p_count => <current count>, p_advance => true)`, no recipient or outcome" in all three places, and the same for the job's fallback.

#### Low

1. **ADR-014:20, tasks.md:451.** "No role but the table's owner may insert, update or delete" conflicts with "triggers refusing update, delete and truncate": the triggers fire for the owner as well. ADR-015:13 says "the table owner included" for `module_events`, but this text says neither. Revision v0.27 must change `evolve`'s "has parts", and tests cannot remove synthetic rows. **Fix:** say that a release changes a row by a migration that disables and re-enables the trigger, or that the trigger exempts the owner.
2. **ADR-014:24.** `module_guard` takes a "share lock". SHARE mode conflicts with SHARE UPDATE EXCLUSIVE, so a manual `VACUUM` or `ANALYZE` of `module_states` stalls every SDD call. `maintenance_guard` uses ROW SHARE against an EXCLUSIVE lock in `set_maintenance` (l.5838, l.9058), which is enough here too. Neither text says `module_guard` is VOLATILE. `LOCK TABLE` fails inside a non-volatile function. **Fix:** "ROW SHARE, as `maintenance_guard`; `module_guard` is VOLATILE; `set_module_state` takes EXCLUSIVE".
3. **ADR-014:26.** The text does not say what the middleware does with a request that has no session: signed out, a connector's device token, or cron. `module_state_public` is granted to `authenticated` only, and `middleware.ts:60` lets those requests through today. **Fix:** one sentence. The middleware check applies to signed-in requests. Requests without a session fall to the page's sign-in, the function guard, or the job's `skipped`.
4. **ADR-015:15.** It says `module_states` refuses update and delete "by ADR-014 point 2". Point 2 says only "append-only", and plan.md:551 says "no update or delete privilege". Privileges do not bind `SECURITY DEFINER` functions, which run as the owner. `decisions` and `submissions` have `forbid_change` triggers (l.414, l.1950). **Fix:** give `module_states` the same `forbid_change` and truncate triggers.
5. **tasks.md:452.** The baseline pass is built in T-MOD01-02, but its acceptance is row MOD-02, which has no notices case. The case is in row MOD-03 (T-MOD01-03), which already lists `domain/notices.ts`. **Fix:** move the pass to T-MOD01-03, or add the case to row MOD-02.

### 3. Hash table
- All six SHA-256 values in §8 of bb66ce8e0 match `git show 897a6a9ec:<path> | shasum -a 256`.
- bb66ce8e0 changes only `sdd/plan/ops/revision-v0.26.md`.
- Against c5f2c1a94, 897a6a9ec changes only the six subject files, the manifest and the two review reports with their `SHA256SUMS` files. Both `SHA256SUMS` files match their reports.
- 897a6a9ec and bb66ce8e0 are signed (`%G?` = U).

**Counts:** high 0, medium 4, low 5. Of round 2's findings, 8 are fixed (H1, M1, M2, M7, L2 to L5, with L2's remainder counted as new Low 1). L1 is also fixed. 4 are partly fixed (M3, M4, M5, M6); what remains of them is counted above as new Mediums 2, 1, 3 and 4. Round 1's L4 and the `<agent-account>` placeholder stay open, as intended.

Files read, all at 897a6a9ec:
- `sdd/plan/adr/ADR-014-module-declaration-and-switch.md`
- `sdd/plan/adr/ADR-015-module-publication.md`
- `sdd/plan/plan.md`
- `sdd/specs/sdd-first-gui/spec.md`
- `sdd/tasks/tasks.md`
- `sdd/plan/ops/revision-v0.26.md`
- the round 1 and round 2 reports

Code checked, all at c5f2c1a94:
- `app/supabase/schema.snapshot.sql`
- `app/src/middleware.ts`
- `app/src/app/page.tsx`
- `app/src/app/layout.tsx`
- `app/src/app/auth/callback/route.ts`
- `app/src/domain/notices.ts`, `packages.ts`, `connector.ts`
- `app/src/ui/load.ts`
- the route tree
