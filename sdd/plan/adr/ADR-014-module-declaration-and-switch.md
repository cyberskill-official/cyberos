---
id: ADR-014
title: The module declaration and the module switch - one declaration, one state function, the guard at every entry
status: proposed (revision v0.26)
derives_from: baseline v0.6 D-046, D-047, U-41 A, U-50 A, proposals 1, 2, 5 and 30, AC-MOD-01 to 04, R-40 (DEC-341); baseline v0.7 D-065 (a GOD act may set the switch's refusal aside; DEC-358); DEC-342 answer 1; spec §24 REQ-MOD-01 to 06, 09, 10, AC-85 (v0.18); ADR-008; DEC-248; plan §22
---

# ADR-014 - The module declaration and the module switch

**Context.** Today (schema snapshot at migration 0142, app at `impl/first-wave`):
- The application is SDD alone: no record says which module a screen, route or job belongs to. Pages live under `app/src/app`, routes under `app/src/app/api/v1`, and six scheduled jobs are declared in `app/vercel.json` (export, mirror, inference, notices, health check, journal check).
- Every write function calls `maintenance_guard()` first and is granted to service_role only, so every request reaches the database through the application server (`app/src/app/api/_lib.ts` for routes, `loadView` for pages).
- `end_admission` (and the handover and restore paths) write rows of tables that SDD's record kinds include: `memberships`, `devices`, `inference_jobs`, `allowance_reservations`, `provider_keys`.
- Organization-level settings that S changes keep an append-only history (`separation_settings`, 0122 onwards), read by one function and set by one function that refuses anyone but S with `[team:not_owner]`.
- Refusals reach the client as `ERR_*` prefixes with a bracketed code (`app/src/domain/errors.ts`).

**Decision (proposed).**
1. **One declaration (REQ-MOD-02; DEC-248 clause 1).** `app/src/domain/modules.ts` declares each module: `id`, `name`, `screens` (page path prefixes), `operations` (route path prefixes), `jobs` (cron paths), `recordKinds` (table names), `eventKinds`, `readsStreamOf` (module ids), and, for the core, `coreWriters` (the database functions that may write a switchable module's record kinds while it is off: `end_admission`, the owner handover, the restore path). The core is declared the same way under the id `core`, which is never switchable. A test lists every page file, route file and `vercel.json` cron path and fails one that matches no entry or matches two. The database mirrors the switchable ids and the record kinds in a check constraint and one table, tested against the file as `team.ts` is.
2. **The state, stored as history (REQ-MOD-03).** `module_switches (id, module text check in the declared ids, state text check in ('on','off'), set_by, set_at, request_id unique)`, append-only and immutable (`forbid_change`, `forbid_truncate`). No row for a module means its default: `on` for `sdd`, `off` for `evolve`, so a fresh and an upgraded installation need no seed row and an upgrade changes nothing a person sees. `module_state(p_module) returns text` reads the newest row or the default; it is the one function every layer calls (DEC-248 clause 2). `set_module_state(p_module, p_state, p_actor, p_request_id)` refuses anyone but S `[module:not_owner]`, answers unchanged without a row, otherwise inserts one row and appends a `module_switched` event (ADR-015). Route `PUT /api/v1/admin/modules/[module]`; the control on a new Modules tab of the Organization screen, through the shared action hook.
3. **The guard at every entry (REQ-MOD-04, REQ-MOD-09).** `_lib.ts`'s route wrapper, the page loader and the job routes look up the request's path in the declaration and, for a module whose `module_state` is `off`, answer `ERR_UNPROCESSABLE [module:<id>:off]` (code `module_off`) after sign-in and before any other check, and write nothing; the page shows the module-off statement, and the navigation and links to that module's screens are not rendered (revision v0.26 review, L5). The job routes log `skipped: module <id> off` and return success, so the scheduler does not retry. Help reads the declaration and omits the terms of a module that is off.
4. **The database backstop (REQ-MOD-09 clause 3).** A `BEFORE INSERT OR UPDATE OR DELETE` trigger on each declared record kind of a switchable module raises `[module:<id>:off]` while that module is off, unless a GOD act that sets the switch aside is applying in the transaction (ADR-016), or the transaction is marked by a declared core writer: each function of `coreWriters` sets `cyberos.core_write = <its name>` with `set_config(..., true)` (transaction-scoped) and the trigger accepts only a name the declaration lists, mirrored in the database by one table tested against the file (revision v0.26 review, H3). Those functions are granted to service_role only and set the flag themselves, so no route can set it. A request that passed the guard before S switched off therefore stores nothing. The trigger reads `module_state` once per statement.
5. **Switching on (REQ-MOD-06).** Nothing is replayed: the notice job's kept counts advance on its first run after switching on as on any run with no growth, so no notice for the time off is sent later; an inference job whose lease or expiry passed while off expires as stored; no deadline is recomputed.
6. **What stays (REQ-MOD-05).** The core's entries (sign-in, admission, owner, GOD, service identities, the switch, operator routes, backup jobs, health check) are never guarded. Backups and restores read and write every table whatever the state, under the restore path's own guard.

**Alternatives considered.**
- *A guard inside every database function.* Over a hundred audited functions change; the route guard plus the record-kind trigger gives the same refusal with one function changed per kind.
- *A per-project switch.* Offered as U-41 B and not chosen.
- *Seed rows for the defaults.* An upgrade would then need a migration that writes state; defaults by absence keep the upgrade silent.
- *A list per module written by hand in each layer.* Drifts (DEC-248 clause 1).

**Consequences.** One table, three functions, one trigger per declared record kind, a new tab and route, and a test that pins every page, route and job to a module. A module that is off still costs its backups. The guard runs on every request (one indexed read). EVOLVE's entry is empty until revision v0.27 fills it.

**Open.** Table, function, route and code names are proposals. The tab's place is this ADR's proposal (REQ-MOD-03). Whether the Organization screen's AI tab is the core's (recommended) or SDD's is Gate 1 question Q-c (REV-SDD-026 §10).
