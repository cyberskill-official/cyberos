# Revision v0.26.2 - independent agent review, round 2

Agent review - not a human review, not an approval. Reviewer: sdd-reviewer (separate agent, read-only), on c15c36552 against 91f8e8860 and 83040ccd1. Result: no high, 6 medium, 9 low. Round 1's H1 and H3 fixed; H2 partly.

## Medium

- M-a. `cloud_renew`, `cloud_result` and `cloud_fail` call `job_renew`/`job_held` with the requester, which recheck membership (0114:228, :138, :298; 0117:186; 0119:83), so an identity's cloud results would be refused.
- M-b. `pair_device` refuses a code whose owner is not admitted (0065:67), so a code issued to an identity under an act can never pair; "as today" is untrue; the token-hash device functions check admission too.
- M-c. Handing material at a later claim is a deferred effect of an act, which REQ-GOD-05 and point 4 do not allow.
- M-d. REQ-GOD-11 still says every guard calls the set-aside function.
- M-e. `/god-check` is added by T-GOD02-06, which the package did not change.
- M-f. The installer's diagnostics cannot see `CRON_SECRET`; the manifest named a third mechanism.

## Low

- L-1 requeue keeps `identity_id`; L-2 the act's rule code, subject and the 15-minute constant; L-3 no declared text of a run's effect; L-4 the entry cannot hold `used_at`; L-5 files for `started_by` and alerts; L-6 T-GOD02-03's rows lack `use_god_act` cases; L-7 plan mechanism and "reaches every route"; L-8 overloads given a person's id, the code after revocation; L-9 ADR-003's `derives_from`. Remainder: the 503 pre-check at the route; whether `use_god_act` checks maintenance.

Answered in candidate 3 (manifest §5).
