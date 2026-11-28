---
id: OPS-QUESTIONS-BATCH-2-ADDENDUM
title: Questions for Stephen, batch 2 — the two questions the Gate 2 round added (11 and 12)
date: 2026-11-29
status: asked in session on 2026-11-29 together with questions 1 to 10 of batch 2 (sdd/plan/ops/questions-batch-2-2026-11-29.md, on branch claude/baseline-v06-draft-96718f until that branch merges); answers are recorded as a decision row, not here
derives_from: DEC-333; the independent review of the SDD-TEAM-01 delivery at ec2f1fea5 (sdd/records/evidence/team/gate2-review-ec2f1fea5-2026-11-29.md, findings EV1-02 and EV1-07); open items team01-full-proof-views (PRG-2413) and team01-owner-letter (the implementer's row on branch impl/team01-wording)
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 2, questions 11 and 12

**Q11. The role letter "S" in sentences the database writes and a screen shows: which approved rule wins?**
AC-70 and AC-83 say no role letter is shown. ADR-013 point 3, REQ-TEAM-11 and AC-TEAM-03 say that in full separation
(three or more counted people, the setting off) every refusal keeps its wording verbatim. One sentence of
`assessment_refusal`'s full branch says "(S designates one)", and thirteen functions of earlier packages write the
letter too (for example `maintenance_guard`: "The system is read-only until S ends it"; `grant_god`: "only S grants
GOD"); the list is in the open item team01-owner-letter.
- A (R): the plain-words rule wins. The letter is replaced by the glossary's words in every database sentence that
  reaches a screen, the full-separation sentence included, in one migration, and the approved text is restated to say
  that full separation keeps its checks, outcomes and wording apart from the role letter. Words change; no behaviour does.
- B: full separation stays verbatim. Its sentence keeps the letter, the other thirteen are replaced. The promise "exactly
  as before" holds to the letter; one screen sentence keeps breaking the plain-words rule, by a recorded exception.

**Q12. A dead end in full separation that predates SDD-TEAM-01 (review finding EV1-07, open item team01-full-proof-views)**
When the evidence reviewer both submitted a delivery version and recorded the regeneration proof of its run, Gate 2
refuses and the page says the proof does not count, but no control or queue item appears for anyone, also after S
designates another evidence reviewer; only a direct request or a C-12 override clears it. ADR-013 point 3's last
sentence says the views call `counted_proof`; in full separation they still read `run_reviewer_proof`'s choice.
- A (R): keep the behaviour in the first release, restate ADR-013 point 3's last sentence to what is built, and record
  a task for a later release that offers the proof to the newly designated evidence reviewer. Full separation stays
  exactly as before, as REQ-TEAM-11 promises; the dead end stays, with its two ways out.
- B: fix it now: in full separation the proof control and the queue item are offered to the newly designated evidence
  reviewer. No dead end; it changes what full separation does, so REQ-TEAM-11 and AC-TEAM-03 are restated first, and
  a revision, its Gate 1 and a build precede the Gate 2 of SDD-TEAM-01.
