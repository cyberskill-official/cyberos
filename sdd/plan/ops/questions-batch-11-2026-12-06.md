# Questions batch 11: the second state-machine audit (REC-AUDIT-006), 2026-12-06

Analyst session of 2026-12-06, branch `analyst/record-four-standards-2026-12-06`. REC-AUDIT-006 (`sdd/records/audit-2026-12-06-state-machines.md`) found defects where the approved text is silent. Those go to revision v0.26.8 (section R), which needs Stephen's choice of the text for each. Two more questions are about the dependency audit exception (E1) and about lows that a finder decided to leave (E2). Each question has its options, the trade-off of each and a recommendation. Stephen can answer "as recommended" or name the exceptions.

## E. Before the revision

### E1. The dependency audit exception expires on 2026-12-18 (TOOL-5, item sm2-audit-exception-expiry)

`sdd/tools/audit_exception.py` lets the gate pass the picomatch advisory GHSA-fc5q-39xc-vjpf (ReDoS, high) while it stays in dev tooling only and no patch exists, until 2026-12-18 (Stephen's choice A, PRG-2094). From 2026-12-19 every gate run fails, records-only pull requests too. On 2026-12-06 the registry's latest picomatch is 4.0.7, inside the vulnerable range, so no patch exists.

- A (recommended): renew for 30 days, to 2027-01-17, with the same conditions (dev tooling only, no patch, range unchanged); the script warns from seven days before the date; the analyst checks again before then. The risk stays what Stephen accepted, for one more month.
- B: renew to a longer date (for example 90 days). Fewer renewals, but a patch could arrive and the conditions catch it anyway, so the date is the only reminder.
- C: let it expire and audit the production tree only (npm audit --omit=dev). No renewals again, but dev-tooling advisories then never block, which removes the check for that whole class.

### E2. Lows that a finder decided to leave (TOOL-8, TOOL-13, L-8, and REC-AUDIT-005 domain-1#4 for C-4)

DEC-408 asks that no low is open at a Gate 2 candidate. Some lows are by design: six readers of the kit state with opposite doubt directions (TOOL-8), prose refusals in CLI tools (TOOL-13), the specified shell cookie (L-8).

- A (recommended): a low decided "leave" closes when its reason is recorded in the code or the guide and the closing row cites it. The rule stays checkable and nothing is changed only to close an item.
- B: every low is changed in code. Stricter, but it changes behaviour that the approved text or an earlier decision chose.

## R. Revision v0.26.8: the text for each silent finding

### R1. The form of the refusal `reason` (C-1, medium)

- A (recommended): qualified everywhere: `team:<code>`, `module:<code>`, `god:<code>`, as core and route codes are. An agent reads the remedy and the rule code a GOD act names from one field. Tests that assert bare reasons change, and the GUI strips the prefix where it needs to.
- B: bare everywhere. Fewer test changes, but codes that share a name in two declarations collide, against god.ts's purpose.

### R2. The promise form of the shared action hook (UI-2, medium)

- A (recommended): every network action uses the intent form (one request id per intent); the promise form stays only for local results. KeyActions keeps a fresh id for each send, and the text states why: a typed key never stays in client state. A retry after a lost answer then shows the first answer, and the one-time credentials of identity register and rotate are not lost.
- B: keep the promise form, with a caller-built id for each intent stated as allowed. Less change, but about 25 sites keep today's retry behaviour.

### R3. The frame when the session ends while a page is open (UI-5, medium)

- A (recommended): on 401 the frame shows "Signed out. Sign in again." with a link, and stops polling. The person sees what happened before the next action fails.
- B: the frame reloads to the sign-in screen. Shorter, but the person can lose unsaved text on the page.

### R4. When a proof "awaits" (DB1-3, medium)

- A (recommended): a run awaits a proof only when its contract is approved and bound for that revision, the same test Gate 2 applies; the proof queue and the delivery page then agree. Nobody does proof work that cannot count.
- B: keep the definition; the row carries a blocker code that names the contract state. The reviewer still sees the run, but with a reason.

### R5. The GOD entry kind "correction" (DB2-3, medium)

- A (recommended): a task builds a correction writer: only S, through append_god_entry under the record's lock, citing the entry it corrects (cites_seq) and carrying only the corrected fields. REQ-GOD-06 then has a path, and nobody needs a direct database write that the chain reports as a break. Cost: one more task in SDD-GOD-02.
- B: drop "correction" from the declaration and from REQ-GOD-06 until a writer is needed. Less work now, but a mis-recorded entry can then not be corrected in the application.

### R6. An identity whose answerable person's admission ends (DB2-5, medium)

- A (recommended): end_admission refuses while the person answers for a current identity, as it refuses for an approver; S first re-assigns or retires the identity. One more refusal code, and nothing is left without an answerable person.
- B: end_admission retires the person's identities at once. Simple, but it can stop running work without warning.
- C: only flag the identity in the organization view. No change to end_admission, but the identity keeps acting with nobody answerable.

### R7. The approver of record after an owner handover (DB2-6, medium)

- A (recommended): an unattended act under a standing statement names as approver the granter who approved that statement (the entry already carries granter_id). The record says who approved; no new step at the handover.
- B: at a handover, the new S approves each standing statement again before unattended acts continue. Stricter, but every handover stops the identities until S acts.

### R8. Acts awaiting a person's approval (DB2-10, low)

- A (recommended): a My work item lists the acts awaiting the person's approval, and S may cancel a directed act whose director is no longer admitted.
- B: no list; an act is reached by its id only. Less work, but an act can stay proposed with nobody aware of it.

### R9. Leaving generated scope (DB1-4, low)

- A (recommended): the approver releases a unit from generated scope by a recorded act on the coverage page; the next coverage version shows it as hand-written.
- B: no path out; a generated unit stays generated. No work, but a wrong classification cannot be undone.

### R10. A member's own key and notice setting while SDD is off (C-10, low)

- A (recommended): removing one's own provider key and turning one's notices off stay available while SDD is off (core operations). A person can always withdraw their own key.
- B: keep them SDD operations; S removes a key for the member. No change, but a member depends on S to withdraw a key.

### R11. The direction token's life (C-12 and DB2-4, low)

- A (recommended): a token must still be valid when its act is approved; its maker or S can revoke it; it lasts at most 90 days, as a paired credential does.
- B: keep today's rule: checked at proposal only, no revocation, no ceiling.

### R12. Codes for acceptance blockers (L-1, low)

- A (recommended): each blocker that acceptance_blockers returns carries a code; the screen classifies by code, not by sentence.
- B: keep sentences; a wording change can move a blocker to the wrong party without a test failing.

### R13. status.py --check while the kit is off (TOOL-7, low)

- A (recommended): REQ-KITOFF-02 states what the guide says: `--check` passes while the kit is off, and prints that it did not check.
- B: `--check` runs fully when a person starts it. Stricter locally, but it disagrees with the gate's reading.

### R14. Release candidate numbers (TOOL-10, low)

- A (recommended): candidate N must be the next number after the last published candidate of that release; the name check refuses a gap.
- B: any number is allowed. No change, but numbers can skip.

### R15. The fail-open reads (L-11, low)

- A (recommended): the text states that workstationSelected and aiOn read as true on a failed read, and why (the screen offers the step rather than hiding it), beside module state, which fails closed.
- B: make them fail closed. Consistent, but a read failure then hides the AI steps from a person who has them.
