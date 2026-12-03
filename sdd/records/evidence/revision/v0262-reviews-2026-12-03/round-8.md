# Revision v0.26.2 - independent agent review, round 8

Agent review - not a human review, not an approval. Reviewer: sdd-reviewer (separate agent, read-only), on 74181fb01 against aaf4bb668 and 83040ccd1. Result: 1 high, 3 medium, 6 low. Round 7's M-2, M-3, M-5 and lows fixed; M-1 fixed too far (H-1); M-4 only in ADR-016.

## High

- H-1. Candidate 8's point 4 (ADR-016:29) drops the approved delivery of a directed agent act's GOD read to the identity's next request on that act for every act, not only `queue_inference`; approved REQ-GOD-05 and row GOD-02 still say holder and approver; no decision covers it. Fix: extend DEC-368's use to every directed read, or put the limit to Stephen.

## Medium

- M-1. The `used_txid` binding is not in T-GOD02-05 (which still says `god_read` runs only inside an applying act) or row GOD-02; nothing says who sets `cyberos.god_act` in the claim's transaction. Fix: state the exception, the flag's setter and two refusal cases.
- M-2. An unusable pairing act: `use_god_act` raises `act_not_usable`, while row GOD-05 expects refusals "as before". Fix: fall through to `pair_device`'s own checks, or name the code.
- M-3. The queuing act's inputs have no column, and its digest over "the request's canonical text" cannot be recomputed at approval. Fix: keep the inputs (for example `operation_input jsonb`) and define the digest over them.

## Low

- L-1 §24 state rule clauses 2 and 3 omit `use_god_act`; L-2 §24 planned migrations stale for v0.26.2; L-3 the example "once the identity no longer holds GOD" is unreachable (`not_god_holder` first); L-4 T-GOD02-02 does not order `pair_person_only` before admission; L-5 `use_god_act`'s rule-code condition per operation unnamed; L-6 `app/src/domain/inference.ts` missing from T-GOD02-02's and -05's files.

No other stale text found. Answered in candidate 9 (manifest §5).
