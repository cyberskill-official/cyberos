---
id: ADR-015
title: Module publication - one ordered, append-only stream of pointers in the core
status: proposed (revision v0.26; points 2 and 4 restated by revision v0.26.1)
derives_from: baseline v0.6 D-048, proposals 3, 4 and 27, AC-MOD-05, R-41 (DEC-330, DEC-341); baseline v0.7 D-065, D-066 (a GOD act may change or remove an event, the GOD record keeps the act; DEC-358); spec §24 REQ-MOD-07, REQ-MOD-08 (v0.18); ADR-014; ADR-016; DEC-248; plan §22
---

# ADR-015 - Module publication

**Context.** DEC-330 asks that the module core let a module publish events and records so that later modules (BRAIN, OBSERVER) attach without a change to SDD or EVOLVE. Today SDD keeps an append-only decision journal with chained digests (`journal`, `app/src/ops/journal.ts`), immutable decisions and evidence tables, and no stream of events. The first release has no reader besides the modules' own screens and a test reader (D-048).

**Decision (proposed).**
1. **One table (REQ-MOD-07).** `module_events (seq bigint primary key, module text, kind text, occurred_at timestamptz, actor_id uuid, subject_id uuid, record_sha256 text check (~ '^[0-9a-f]{64}$'))`, immutable (`forbid_change` unless a GOD act applying in the transaction names the event, ADR-016; `forbid_truncate`). No column holds content.
2. **Written with the record, in commit order (REQ-MOD-08).** `publish_event(p_module, p_kind, p_actor, p_subject, p_sha)` takes a transaction-scoped advisory lock on the stream, assigns `seq` as one above the current maximum, and inserts; it refuses a kind the declaration does not list for that module. Lock order (revision v0.26 review, L6; restated by revision v0.26.1): a transaction takes the locks it needs in one order, the GOD record's lock first (ADR-016 points 3 and 5), then the module switch's lock `module:switch` (ADR-014 points 2 and 4: shared for a write of a declared record kind, exclusive for `set_module_state`), then the stream's lock `module:events`; so the stream's lock is always the last taken. Holding the lock to commit makes `seq` order equal commit order, so a reader that reads after `seq` N never later finds a smaller `seq`. It is called by an `AFTER INSERT OR UPDATE` trigger on each declared record kind (SDD's decisions, package revisions made ready, submissions, assessments, proofs, reviews, independent reviews, findings and their resolution, releases, memberships and role assignments), not by the audited functions, so no gate function changes; the declaration states, for each kind, which insert or which change of state publishes (for example `package_revisions.status` becoming `ready`, a membership's end), and the trigger publishes only that (revision v0.26 review, M2). It is also called by `set_module_state` (`module_switched`) and, once SDD-GOD-02 declares the kind, by `append_god_entry` (`god_record_entry`; revision v0.26 review, M3). The trigger takes the actor and subject from the row and the digest from its stored digest column, or the SHA-256 of `row_to_json` in a declared key order.
3. **Reading (proposals 4, 27).** `read_module_events(p_reader text, p_after bigint, p_limit int)` returns events of the modules whose declaration entry lists `p_reader` under `readsStreamOf`, refusing `[module:stream_not_permitted]` otherwise; it is granted to service_role, and no route grants or changes a permission. The record itself is read through the owning module's existing read operation, under the reader's permission.
4. **Off (REQ-MOD-04).** A module that is off writes no declared record (ADR-014 point 4), except by a declared core writer (`end_admission`, the handover, the restore and the upgrade's migrations; ADR-014 point 4, revision v0.26.1); the publishing trigger reads `module_state` of the kind's module and publishes nothing while it is off, so no event of an off module is published, also for a core writer's change (revision v0.26 review round 2, N1). `module_switched` is the core's and is always published.
5. **Test reader.** A synthetic module `probe`, added only to the test declaration, reads every event of `sdd` (and of `evolve` once it publishes) and is refused without its entry.

**Alternatives considered.**
- *Each module exposes its own tables to later modules.* A later module would then depend on SDD's schema (proposal 3 rejects it).
- *Events carry the record.* A second store of content, read without the record's permission (proposal 4 rejects it).
- *Calls from each audited function.* Changes the gate functions again (R-33); a trigger on the record tables reaches every writer by construction (DEC-248 clause 3).
- *A sequence instead of the lock.* Gaps and commit-order inversions under concurrency would let a reader skip an event.

**Consequences.** One table, three functions, one trigger per declared record kind. Every write of a declared kind takes the stream's lock briefly, serializing those writes at commit; the first release's volume is small, and a later revision may partition the lock per module if needed. The stream keeps every event's actor forever, which the lawyer's reading on personal data (`brain-personal-data-law`) may bear on (R-41).

**Open.** Names are proposals. Whether BRAIN needs more than this stream is decided with BRAIN's baseline (D-048 "Remains open").
