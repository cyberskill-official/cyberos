# T-DAY01-11 walk 1 again: organization owner, after the W1-F1 fix (daywalk, 2026-11-30)

- Role: organization owner and project approver (account A). Walked by Stephen, recorded, no guides, no questions.
- Installation: daywalk (DEC-345), redeployed with the W1-F1 fix: deployment dpl_8Zcio2imqxFgiSKx3v83seYWMTYM from 21f0f3940 (PR #625); database unchanged at 0142.
- The admission part of walk 1 is not walked again: B is already admitted and only two accounts exist; it passed in one act and the fix did not touch it. This walk measures the part the fix changed: a project with an approver and an evidence reviewer.
- Sentence given: "Set up a new project with you as approver and the other person as evidence reviewer."
- Recording: `Screen Recording 2026-11-30 at 10.12.07 PM.mov`, 217503374 bytes, SHA-256 3944797e0117becd3923ff920089ce0dc548be6f6682890af6517cf7e7f02146, kept by Stephen in ~/daywalk-recordings (not in the repository).

## Steps (as Stephen reported them)

My work, Organization, Projects, created "new project", Project roles: no way to add a member. Stopped there.

Database read-back (read-only; the daywalk guard's connection, its app/src pin relaxed for a read after PR #625): "new project" created 22:12:59 with 1 current member (A, the approver) and no evidence reviewer; create_project the only act after it.

## Result

Failed: the first act was not completed without asking. Project roles said "No member other than the approver yet." with the evidence-reviewer action disabled and nothing that leads to adding a member (members are added by the approver on the project's People and settings tab). In walk 1 the reviewer was a member only because of the mistaken approver appointment, so this path was never walked before; the W1-F1 fix made the dead end visible. Finding W1R-F1. Under AC-DAY-09 it is fixed and walked again; a second failure goes to Stephen with the tour question.
