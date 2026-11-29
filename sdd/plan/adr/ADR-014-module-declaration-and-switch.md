---
id: ADR-014
title: The module declaration and the module switch
status: proposed (revision v0.26)
derives_from: baseline v0.6 D-046, D-047, the D-014, U-04 and D-041 clauses, "Modules (D-046)" and "The module switch (D-047)", AC-MOD-01 to AC-MOD-04, U-41 A, U-50 A, proposals 1, 2, 5 and 30, R-40 (DEC-304, DEC-329, DEC-334, DEC-335, DEC-341); spec §24 REQ-MOD-01 to REQ-MOD-06, REQ-MOD-08 (v0.18); DEC-248; plan §22
---

# ADR-014 — The module declaration and the module switch

**Context.** Baseline v0.6 makes CyberOS a set of standalone modules and gives the organization owner a switch per module per installation; while a module is off, every screen, address and operation of it, reads and exports included, is refused with one code, its jobs do no work, and nothing is deleted (D-046, D-047; U-41 A, U-50 A). Today (2026-11-29, at c5f2c1a94):
- Nothing is declared as belonging to a module; the application is SDD and the core together.
- Every protected database function is granted to `service_role` only, so every direct request reaches the database through a route of the application.
- Recovery already refuses writes installation-wide through one function, `maintenance_guard()`, called first in 116 function bodies, and `fromPostgres` turns its code into one answer (`UNAVAILABLE`).
- Six scheduled jobs run from `app/vercel.json`; each authenticates with `CRON_SECRET`.
- The glossary, stages and roles that help reads are declared once in `app/src/ui/` (DEC-248).

**Decision (proposed).**
1. **One declaration (REQ-MOD-01, REQ-MOD-02; DEC-248 clause 1).** `app/src/modules.ts` declares `MODULES` and the core: for each, identifier, name, default state, screen and API route prefixes, scheduled job paths, database functions and tables, event kinds, stream readers and glossary terms. The switch, the guard's coverage test, the frame, help and the publication read it. A test reads the route tree, `app/vercel.json` and the schema snapshot and fails on anything unassigned, so the declaration is complete by construction rather than by care.
2. **The state (DEC-248 clause 2).** `module_states` is append-only (module, on, actor, time, request id); the newest row per module is its state, and no row means the declared default (`sdd` on, `evolve` off), so no data migration is needed for a fresh or an upgraded installation (proposal 5). The two states are declared once and the database checks the module identifier against a check constraint generated from the declaration.
3. **The act (REQ-MOD-03).** `set_module_state(p_module, p_on, p_actor, p_request_id)` refuses anyone but S, takes an exclusive lock on `module_states` and appends one row and one `core.module_switched` event (ADR-015) in the same transaction. A second identical request with the same request id is a replay, as the other acts are.
4. **The guard (REQ-MOD-04; DEC-248 clause 3).** `module_guard(p_module)` takes a share lock on `module_states`, so a switch waits for running calls and the next call sees the new state, and raises `ERR_MODULE_OFF` naming the module and the time it went off. Every function of a module calls it right after `maintenance_guard`, so recovery's refusal stays first. `fromPostgres` maps it to `MODULE_OFF` (HTTP 423) and the refusal component shows the sentence. The guard is in the database, not only in the routes, because the database is where every path meets.
5. **Jobs (REQ-MOD-04, REQ-MOD-06).** A scheduled route of an off module calls the guard, answers 200 with `skipped`, writes nothing and keeps no backlog; when the module is on again the job does only what is due then. A notice that fell due while off is never sent later.
6. **The frame and help (REQ-MOD-08).** Links, tabs and help entries come from the declaration filtered by the modules that are on; S's Modules tab always shows every module.

**Consequences.** One migration patches every `sdd` function to add one guard call; its cost is one indexed read under a share lock per call, measured on the staging branch. A function added later without the guard fails the coverage test (plan R-54). With `sdd` off the installation is the core: sign-in, admission, the Organization screen's People, Maintenance and Modules tabs, the operator's work and the backups, which still hold every record (AC-MOD-04).

**Alternatives.** A guard in the middleware or each route only: a path that reaches a function another way, or a route that forgets, would answer while off. A list per consumer: drifts (DEC-248). A switch per project: offered and not chosen (U-41 B).

**Open.** Nothing of product. EVOLVE's screens, operations, jobs and kinds join the declaration with revision v0.27.
