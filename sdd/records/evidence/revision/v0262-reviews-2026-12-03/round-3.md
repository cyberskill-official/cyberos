# Revision v0.26.2 - independent agent review, round 3

Agent review - not a human review, not an approval. Reviewer: sdd-reviewer (separate agent, read-only), on f3eba3f15 against c15c36552 and 83040ccd1. Result: 1 high, 2 medium, 6 low. Round 2's M-b, M-d, M-e, M-f fixed; M-a and M-c partly.

## High

- H1. A device paired to an identity can never complete a job: the shipped connector builds the prompt only from the claim's `material` (app/connector/worker.ts:39-43, runtime.ts:81,87, adapters.ts:155,158) and the server checks the proposal against the real draft (0114:184-187). T2 jobs (the default, 0029:89-91) need an attested device, so no local protected job queued by an identity can complete, while the queuing act has already handed out its material.

## Medium

- M1. REQ-KEY-06, ADR-010 point 4 and plan row 74 still say the server checks the requester's admission and membership; point 1a says GOD for an identity.
- M2. The queuing act's operation (create the request, read and return the material) is declared by no task; row GOD-01, T-GOD02-02's deciding row, needs acts, set-aside and GOD reads built by -03 to -05.

## Low

- L1 the manifest §1 omits rows GOD-02, GOD-03 and T-GOD02-06; L2 `scheduler_secret` fail or skip when unset, `health.ts` missing; L3 ADR-003's "creation" and a device an identity owns; L4 a directed act's material delivery and the job's life; L5 a result stored on holding alone; L6 row GOD-03 wording, `inference_job_view` for an identity's job.

The high went to Stephen as a design question; he chose option B (DEC-367). Answered in candidate 4 (manifest §5).
