---
id: OPS-QUESTIONS-BATCH-4
title: Questions for Stephen, batch 4 — what the revision after baseline v0.6 needs before it is drafted
date: 2026-11-29
status: answered 2026-11-29, all ten as recommended (DEC-342)
derives_from: DEC-333, DEC-341 (baseline v0.6 accepted); docs/product/baseline-v0.6-draft.md §9 point 4 and §10 (what the later revision must change); sdd/plan/ops/release-1-plan.md §3; sdd/plan/ops/revision-v0.26-outline.md
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 4

Each question has options, the main trade-off and a recommendation (R). An answer of "as recommended" takes every R.
The questions are in order of consequence. Q1 decides how the revision is cut; Q2 to Q8 are the points that
`docs/product/baseline-v0.6-draft.md` §10 leaves to Stephen (items 5 to 8c); Q9 and Q10 are open items of DEC-302 and
DEC-329. None of the answers authorizes building, spending, a rule change or a constitution adoption by itself: the
answers are written into the revision, which then goes through independent review, adoption (C-31) and Gate 1.

**Q1. One revision for all of baseline v0.6, or the module core first?**
Baseline v0.6 adds the module core (D-046 to D-048), the kit's off setting (D-064), the name (DEC-331) and the EVOLVE
module (D-049 to D-063). `evolve-first-round` (one full round run by hand, DEC-329) is due before the EVOLVE revision is
approved, and the baseline expects what it shows to shape the runner (draft §9 point 7).
- A: one revision v0.26 with constitution v0.11, one Gate 1, every package after it. One review and one verdict; the
  module core waits for the EVOLVE text and for the hand-run round.
- B (R): two revisions. v0.26: the module core and switch, module publication, the kit's off setting, "Spec-Driven
  Delivery" in C-02 and C-06's export sentence (constitution v0.11, small). v0.27: EVOLVE and the first release, with
  the constitution clauses for the loop (v0.12), drafted after the hand-run round. The module core is built while
  EVOLVE is still written; two reviews, two adoptions and two Gate 1 verdicts.
- C: three revisions, the kit's off setting alone first. Smallest steps; one more verdict for a setting CyberOS does
  not use (proposal 33).

**Q2. Which work-package ids for the module core and EVOLVE?**
`ids.package_prefix` in `sdd/sdd.toml` holds one prefix, `SDD`, and the records tool checks it. The release plan
proposed `EVO-`.
- A (R): keep the one prefix and use keys: `SDD-MOD-01` (module core and switch, publication), `SDD-KITOFF-01` (the
  kit's off setting), `SDD-EVO-PKG-01` (package, installer, release channel), `SDD-EVO-RUN-01` (runner, loop, records,
  switches, ceilings), `SDD-EVO-UI-01` (EVOLVE screens). No change of the records tool or its configuration; the ids
  read as SDD's work packages, which they are (SDD is the process every module is built with).
- B: a second prefix `EVO-` for EVOLVE's packages (`EVO-PKG-01` …). Reads as EVOLVE's own; `ids.package_prefix`
  becomes a list, the records tool and its tests change, a `[gate-change]`.

**Q3. Which act counts as Stephen's own while agent sessions work under his account?**
Under C-37 every coding-agent session works under the `zintaen` account and signs with a key on this machine. The
baseline (D-055, D-057, A10.1) says an act of an account an agent also uses is not that person's act, so today nothing
done as `zintaen` can raise a ceiling, turn release authority on or set the kill switch "as Stephen".
- A (R): agent sessions get their own GitHub account (beside the loop's bot of U-46 A), and C-37 names it; `zintaen`
  becomes Stephen's alone again, and his review approvals, merges and commits count as his. One account to create,
  C-37's first sentence and the token in this machine's keychain change; `.github/` and ruleset changes stay his.
- B: a second signing key that no agent can read (a hardware or confirm-on-use key); only commits signed with it count
  as his. No account change; every counted act must be a signed commit, and the runner checks the key's fingerprint.
- C: a reply on a channel no agent can post to (an email address or chat channel the rules file names). Simple for
  answers; it does not cover review approvals, which C-36 asks of an account.

**Q4. Whose approval lets a loop batch merge in CyberOS?**
U-46 A: a dedicated bot account opens the batch pull requests and merges after a listed approver's approval. C-36
lists `zintaen` and `cyberskill-demo`.
- A (R): only Stephen's (`zintaen`, under Q3's answer). Every merge into the working branch stays his act while he
  works alone; one approval per batch from him.
- B: any listed approver other than the author, `cyberskill-demo` included. Less waiting; an account Stephen does not
  hold day to day can let the loop's code in.

**Q5. How is a batch of fixes the loop merged accepted (C-33, C-09; `evolve-adoption`)?**
C-33's bug path ends with Verify by the evidence reviewer and a Gate 2 on the exact corrected delivery. A batch has no
person who directed it (C-09).
- A (R): a merged batch is a reported fix, not an accepted one; it is accepted at the next Gate 2 of the package whose
  criterion it repairs, on that package's exact delivery, with the batch's tests as evidence; the accountable human is
  the approver who approved the batch. No extra verdicts; a fix waits for its package's next gate, at the latest the
  release candidate's.
- B: each batch gets its own Gate 2 (independent agent review, then Stephen's verdict). Each fix accepted at once; one
  verdict per batch, many while the loop is in focused mode.
- C: as A, but the accountable human is Stephen for every batch, as the loop's owner. Simpler to record; it names him
  for code he may only have approved.

**Q6. May a lane change a path inside demonstrated generated scope (C-16)?**
- A (R): no; a finding there becomes a proposal, as a wrong specification does. C-16's regeneration evidence is never
  in question for a lane's patch.
- B: yes, with the generation manifest and regeneration evidence for the exact output. More fixed by the loop; the
  runner must regenerate and prove it.

**Q7. Does setting or clearing a repository's kill switch need a decision row first?**
C-37 asks a decision row before any settings change and a read-back after. The baseline asks for one act (proposal 9).
- A (R): no row first; the act is read back and recorded after it, and only Stephen sets or clears it. Stops at once;
  the record follows.
- B: a row first, as for other settings. One rule for all settings; a stop then waits for an analyst session.

**Q8. Under which authorization do the loop's scheduled jobs run in CyberOS (C-39, C-26)?**
C-39: an agent acts "only under a human's direction and session authorization". A scheduled job has no person in it.
- A (R): one decision row in Stephen's words authorizes the loop's scheduled jobs under the adopted rules file, until
  he withdraws it or a stop holds; the loop's questions are open items, not C-26's one question. The loop runs on its
  schedule.
- B: Stephen starts every round by hand until the stop rule. No standing authorization; the loop runs only when he
  is at hand.

**Q9. `evolve-candidate-audit` (DEC-302): closed by D-062, or still wanted?**
D-062 has the loop run on the release candidate until its stop rule.
- A (R): closed by D-062; the loop's own audit on the candidate replaces the hand-run audit.
- B: kept: one hand-run audit of the candidate by finders per area, beside the loop. A second check on the candidate;
  more spend and time before the release.

**Q10. The D-022 statement before the hand-run round (`evolve-first-round`, proposal 29).**
No round starts, the hand-run one included, until the owner's statement that the model provider's terms meet D-022 (no
training on inputs and outputs, ordinary retention of at most 30 days) is recorded.
- A (R): the analyst reads the provider's current commercial terms and data-retention pages, cites them with the date
  read, and asks Stephen for his statement in his own words. The statement rests on the text he is shown.
- B: Stephen states it now from his own knowledge. Faster; nothing in the records shows what it rests on.
