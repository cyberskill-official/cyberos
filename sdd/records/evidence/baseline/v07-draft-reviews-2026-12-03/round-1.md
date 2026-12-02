Agent review - not a human review, not an approval

Round 1 of the baseline v0.7 draft, by a separate agent (sdd-reviewer) with no sight of the drafting, on the uncommitted working tree of impl/rev-v026-2026-12-03 at merged subject 376831 bytes, SHA-256 73c1be96887074cc68f50a0a64a7ff5e2dbbf1ecd981841b5c81dbd0f09f33f2. Stored unchanged by the main session.

Scope: docs/product/baseline-v0.7-draft.md (D) and docs/product/baseline-v0.7.md (M), checked against DEC-350, DEC-352 (sdd/records/decisions.md:370, 372), DEC-342, AGENTS.md and baseline-v0.6.md. Read-only; nothing was changed.

Checks that passed
- Additivity (check 3): I extracted both subjects (from after the BEGIN marker's newline to the END marker) and diffed them line by line, then character by character. v0.6: 365458 bytes, 422033b3...553d (matches). v0.7: 376831 bytes, 73c1be96887074cc68f50a0a64a7ff5e2dbbf1ecd981841b5c81dbd0f09f33f2 (matches the header). Every change is an insertion except "0.6" to "0.7" in the subject's `version:` and its title line. v0.5 to v0.6 made the same two substitutions. Every clause, row, proposal and criterion in D appears word for word in M.
- Fidelity (check 1): no limit Stephen declined has been added. Every element of DEC-350 and DEC-352 is present: owner holds and grants, person or agent, risks stated before each act, responsibility with approver and holder, no restriction, disclosed role, and a record that is append-only for GOD too with all of DEC-352's fields (D:30-31, M:151-152). R-54 (M:2189) records the declined limits as declined.
- Ids (check 5): D-065, D-066, AC-GOD and R-54 to R-56 do not occur in v0.6; R-53 is the last risk there. The cross-references resolve: §8 "Continuity, recovery and exclusions" (M:1800), SDD-OWNER-01 (sdd/tasks/tasks.md:321), DEC-342 "(3 A) Agent sessions get their own GitHub account", AC-16 (M:1850), D-004 (M:90), one organization per installation (M:569).

High

H1. Proposal 2's approver for a scheduled job contradicts DEC-350 and the draft's own D-065. M:309 says: "when an agent acts where no person directs the session (a scheduled job), the person who granted it the role is the approver of record, and the statement is written into the entry before the act runs." No person sees the risks or approves before the act. DEC-350 requires that "before each act ... the risks are stated to the person who approves it". D-065 (M:151) says "that person approves the act explicitly", and proposal 2 itself says "Without it nothing changes." The draft settles a real conflict between DEC-350's approval and the wait for the owner that Stephen declined, and it settles it by proposal rather than by asking. AC-GOD-04 (M:1984) encodes this choice. Fix: turn it into a question for Stephen. Options: (a) S approves a standing statement at grant time covering named kinds of unattended acts; (b) unattended GOD acts wait for an approver; (c) no GOD act runs in an unattended job. Rewrite AC-GOD-04 from the answer.

Medium

M1. v0.6 sentences that still contradict D-065 or D-066 and have no qualifying clause (check 2):
- M:437-438, §4 D-045 subsection: "Does not change. ... the GOD role and its limits (D-026), the override list".
- M:701, v0.4 key source: "AI has no authority (D-004)." D-004's row got a clause; this restatement did not.
- M:571, §6 self-hosted: "integrity rules ... apply unchanged inside every installation".
- M:113, D-027: "CyberSkill operates nothing in it and holds no role in it (DEC-157 A)". The new clause at M:181 says S may grant GOD to "a CyberSkill person included".
- M:856, core event stream: "append-only; an event is never changed or removed". D-065 lets a GOD act "change or delete" data, with D-066 as the only exception.

Fix: add a v0.7 clause to each, or drop "a CyberSkill person included" from M:181. Then update the header list at M:44 and D:24, D:37-46.

M2. Proposal 1 makes a new decision instead of proposing a reading. M:308 says: "A holder who is not S and grants or revokes the role does so as a GOD act". That allows onward delegation, including from one agent to another. DEC-350 says only that "the organization owner ... grants it". Proposal 1 also says "S's own holding ends only when S changes", but D-065 says "The only exception is D-066". So it is unclear whether a GOD act can revoke S's GOD or skip the statement of the risks. Fix: ask Stephen about onward grants. In D-065, name what a GOD act cannot set aside: DEC-350's own terms (S holds the role, the risks are stated, an approver answers for the act) and D-066.

M3. D-065 (M:151) says "no wait for another person, no second approval". Proposal 2 (M:309) has an agent wait for the explicit approval of the person directing the session. Fix: "no wait for anyone other than the act's approver".

M4. Proposal 6 (M:313) says "the log is already append-only (no row edited or deleted, AGENTS.md)". AGENTS.md:102 allows "rows of a branch not yet merged may be corrected before its first merge ... DEC-178". Under D-066 a GOD row could still be corrected before merge. Fix: say the DEC-178 correction does not apply to a GOD act's row, or state that it does.

M5. D-065 (M:151) widens DEC-350's "in this repository" to "a repository the kit governs". For a kit-only repository outside any installation, the text does not say who S is or where the GOD record is kept, so an implementer would have to guess. Fix: name the holder and the record for kit-governed repositories, or limit the clause to this repository and installations.

Low

L1. AC-GOD-02 (M:1982) requires the statement to say "that it cannot be undone" for all three acts. Proposal 2 asks for "whether it can be undone and how", and accepting a delivery may be reversible. Fix: "whether it can be undone".

L2. M:803 still lists "The GOD role and its override list (D-026)" as unchanged. The appended clause covers only EVOLVE. Fix: begin the clause "Under v0.7 the role and its list change (D-065);".

L3. No criterion covers proposal 5 (who reads the record), and none covers proposal 1's "entry shown to S" for a grant by a holder who is not S. Fix: add one each, or fold them into AC-GOD-01 and AC-GOD-03.

L4. Proposal 6 and R-56 do not cover the repository's equivalent of a direct database change: a force-push or history rewrite of sdd/records/decisions.md. Fix: one sentence naming how that is detected (for example, the protected branch and status.py).

Check 4, the six proposals
- Proposals 3, 4 and 5 are reasonable readings and need no question. Proposal 3's digest of the earlier content adds a field to DEC-352's list and does not remove one.
- Proposal 6 is reasonable apart from M4 and L4.
- Proposals 1 and 2 each contain a new decision that should be asked (H1, M2).
