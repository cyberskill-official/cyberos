---
id: ADR-015
title: Module publication — one ordered, append-only stream of events
status: proposed (revision v0.26)
derives_from: baseline v0.6 D-048, "Module publication (D-048)", AC-MOD-05, proposals 3, 4 and 27, R-41 (DEC-330, DEC-341); spec §24 REQ-MOD-07 (v0.18); ADR-004 (the decision journal); DEC-248; plan §22
---

# ADR-015 — Module publication

**Context.** DEC-330 asks for a way for a module to publish events and records so that later modules (BRAIN, OBSERVER) attach without a change to SDD or EVOLVE. Baseline v0.6 gives it one ordered, append-only stream of events that point to records without their content, read under a permission the module declaration gives, with no reader in the first release besides the modules' own screens and a test reader (D-048; proposals 3, 4, 27). Today (2026-11-29, at c5f2c1a94) the decision journal (`journal`, ADR-004) chains SDD's decisions for integrity and recovery; it is not a stream for other readers, and nothing else records events.

**Decision (proposed).**
1. **The table.** `module_events (seq bigint generated always as identity primary key, module text, kind text, at timestamptz, actor uuid, subject_id text, record_digest text)`; no client privilege; `service_role` may insert through `publish_event` only; triggers refuse update, delete and truncate for every role, the table owner included, as `decisions` has.
2. **Who writes.** `publish_event(p_module, p_kind, p_actor, p_subject, p_record)` checks the kind against `module_registry` (ADR-014 point 1), takes `pg_advisory_xact_lock(hashtextextended('module_events', 0))`, computes the SHA-256 of the record's canonical JSON, and inserts. It is called by the database function of the act, in the act's transaction, so an event exists exactly when its act committed. The lock is held to the end of that transaction, so `seq` is assigned in commit order and a reader that pages by `seq` never skips an event that commits later with a lower number. The cost: acts that publish are serialized from the insert of their event to their commit. A module that is off publishes nothing, because its functions are refused first (ADR-014 point 4).
3. **What SDD publishes.** `sdd.decision` for each decision a person records (read operation `package_view`), `sdd.revision` for each revision created (`revision_view`), `sdd.delivery_version` for each delivery version submitted (`delivery_view`); the core publishes `core.module_switched` (`module_state_view`). The declaration and `module_registry` list each kind with its read operation; adding a kind is a release. Rows written by `bootstrap_load`, `import_project_archive` or a restore are not acts and publish nothing.
4. **Who reads.** `read_module_events(p_reader, p_after_seq, p_limit)` returns events in `seq` order to a reader whose `module_registry` entry permits it, and refuses any other. A reader gets a record through the module's declared read operation under its own permission (D-013, D-021). No route exposes the stream in the first release, and no request grants a permission (proposal 27); the test reader is a synthetic module declared only in the tests.

**Consequences.** One more insert, under one lock, in the transaction of each declared act. The stream keeps the actor of every event forever (R-41; `brain-personal-data-law` may bear on it). The journal is unchanged and stays the integrity record of SDD's decisions.

**Alternatives.** Each module exposing its tables: a later module would need SDD's and EVOLVE's internals (proposal 3). Events carrying the record: a second store, and permission checked away from the record (proposal 4). Writing events by triggers on the record tables: the actor and the subject are known to the act's function, not to a trigger on every table, and a trigger would publish restores and imports as new acts.

**Open.** Whether a later module needs more than this stream and the read operations is decided with that module's baseline.
