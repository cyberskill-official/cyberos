# Questions batch 10: setting rules aside in T-GOD02-04, 2026-12-04

Analyst session of 2026-12-04, branch `analyst/settle-god02-questions-2026-12-04`, from analyst-handoff-8 (the implementer session). T-GOD02-04 (migration `0149_god_set_aside.sql`) gives every existing refusal a declared rule code and calls `god_set_aside` from every guard. Measured on the merged GOD-02 tree (local `impl/sdd-god-02-integ`, merge 4e37c66f2, 149 migrations): 726 `raise` statements in 202 of 375 functions, 72 with a code today; the rest are 393 `ERR_UNPROCESSABLE`, 174 `ERR_NOT_FOUND`, 96 `ERR_FORBIDDEN`, 36 `ERR_STALE`, 22 `ERR_CONFLICT`, 1 `ERR_MAINTENANCE` and 4 internal invariants. Routes call about 229 distinct functions, each to be placed in `god_operations()` (4 entries today) or the declared-outside list. The approved text (REQ-GOD-05, REQ-GOD-11, plan §6 row 89, tasks row T-GOD02-04) does not settle the four points below, so the answers go into a small revision (v0.26.5) to Gate 1 before T-GOD02-04 is built. Answer "as recommended" or name the exceptions (DEC-333).

## S. What is set aside

### S1. Which raises are refusals of a rule

REQ-GOD-05 says "every refusal that a protected operation raises with a declared rule code can be set aside"; row 89 and the task row scan for "a `raise` without a declared rule code", which read literally means every raise.

- A (recommended): a rule refusal is a raise that forbids an act the data would allow: the permission, ordering, state, staleness, conflict, immutability and team-size refusals (today's `ERR_FORBIDDEN`, `ERR_STALE`, `ERR_CONFLICT`, the immutability triggers and the `ERR_UNPROCESSABLE` raises that state a rule). Each gets a declared code and calls `god_set_aside`. A raise that states a fact (`ERR_NOT_FOUND`, an input that has the wrong shape, such as "must be a UUID") or an internal invariant (a state the code assumes can never occur) is declared "not a rule" in `god.ts`, with its own code, and the scan lists it and fails on any raise in neither list. Setting it aside would let a function run on with missing or malformed data, which no GOD act can make true. `ERR_MAINTENANCE` stays as the maintenance check it is (DEC-283). Each `ERR_UNPROCESSABLE` raise is sorted into one list or the other, and the sorting is reviewed with the task.
- B: every raise gets a code that a GOD act can set aside, as the scan's words read. It is literal and needs no sorting, but an act could then run an operation on a project that does not exist or on an input the function cannot read, and the function's behaviour after that is undefined.
- C: every raise gets a code, and the fact and invariant ones are never set aside. This is close to A, but it widens REQ-GOD-11's closed list of codes never set aside by several hundred, against REQ-GOD-05's "any rule".

### S2. The subject an act names for an operation

An act names "the exact subject" (REQ-GOD-05), and `god_operations()` needs a subject kind and id for each operation. Some operations touch several records (a project, a revision, an actor); some create their subject (`create_project`), so there is nothing to digest at proposal.

- A (recommended): each operation declares one subject kind in `god_operations()`, the record the operation changes; for an operation that creates a record, its subject is the record it creates in (the organization for `create_project`, the project for a new revision), and the new record's inputs are digested as the act's `operation_input` (already canonical and digested by T-GOD02-03). The other records an operation reads are named in `operation_input` and digested with it, so a change to any of them before approval makes the act stale (the statement built again differs). One rule for every operation, and the statement shows everything the act will touch.
- B: an operation over several records names each as a subject, the act holding a list of subjects. More exact, but `god_acts` and `god_set_aside` change shape after T-GOD02-03 is reviewed, and every guard has to say which subject its refusal is about.

### S3. Codes and wording for about 650 new codes

`god.ts` qualifies a code by the declaration that raises it (`team:`, `module:`, `core:`), and each code needs a plain sentence and an undo note; each operation needs the effect and undo sentences of the statement (REQ-GOD-04).

- A (recommended): the qualifier is the declaration that owns the function or table: `core:` for the core's (the module declaration's core list, T-GOD02-01) and `sdd:` for SDD's, `team:`, `module:` and `god:` unchanged. The implementer drafts each sentence from the raise's present message by fixed patterns (a refusal: "This is refused because ..." and what the person can do; an undo note per operation kind: undone by the reverse operation, or cannot be undone, with what the record keeps). The patterns go in the task's delivery, and the agent review checks every sentence against the guard. Stephen reads the patterns and a sample at Gate 2, not 650 sentences one by one.
- B: the same qualifiers, but Stephen approves every sentence before the build. Each word is his, but it is a long read before anything runs.

## O. Order of the work

### O1. Split the T-GOD02-04 row

Even with S1 to S3 settled, the row patches about 200 functions in one migration (signatures and grants unchanged), tests some 650 codes each in a fixture act, and carries the job gate's `X-God-Act` path, the pairing act, `record_override` as an act and the declaration test.

- A (recommended): split it in revision v0.26.5 into T-GOD02-04a (`god_set_aside`, `god_operations()`, the declaration and the schema scan with the "not a rule" list, `record_override` as an act, the job gate and pairing), T-GOD02-04b (the core's guards and triggers) and T-GOD02-04c (SDD's guards and triggers), each its own migration and review. The scan runs in each and must pass only at 04c. Same content, smaller reviews, and each part can be checked on its own.
- B: keep one row. Fewer records, but one review of about 200 functions is where things get missed.

### O2. Merge the other GOD-02 rows before T-GOD02-04

T-GOD02-02 (identities and credentials), T-GOD02-03 (the act), T-GOD02-05, -06, -07 and -08 are built and reviewed, or nearly so, on the local GOD-02 stack. SDD-CH-01's first task depends on T-GOD02-02, so CH-01 waits for that merge.

- A (recommended): the other GOD-02 rows merge into `impl/first-wave` once each is reviewed, before T-GOD02-04; the package's Gate 2 still waits for T-GOD02-04, and no row is reported accepted before it. Until T-GOD02-04 lands, no refusal can be set aside (every guard refuses as today, REQ-GOD-11's "without an applying act every refusal stays as it is"), so merging earlier opens nothing. SDD-CH-01 can start.
- B: GOD-02 merges as one, after T-GOD02-04. One merge point, but SDD-CH-01 and the work on top of it wait for the whole of T-GOD02-04.

## For the record, not a question

DEC-370 (batch 5, B1 A) already settles that `owner_never_service` raises `god:not_owner`; `god.ts` still says "pending an analyst decision", and T-GOD02-04 carries that change.
