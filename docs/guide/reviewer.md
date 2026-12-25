# Guide — second reviewer and evidence reviewer (QA)

You review; you never approve (C-11). Since DEC-067 (accepted 2026-10-04) you are also the project's evidence reviewer — slide 12's "QA owns Verify".

**Gate 1 second review (C-11)** — review the exact committed revision, never a working copy.
- Answer each review question naming the section you checked.
- Record every finding with an id, severity (blocking or not) and what would resolve it; if a section has none, say "no findings in §…".
- Check that each acceptance criterion is testable as written (DEC-067).
- Write the review yourself from your own account (your GitHub login under `[review] approvers` in `sdd/sdd.toml`, after a change adds your login there, or the app); nobody else edits it. Verify the hashes yourself with the command in the request; do not rely on values printed in the request.
- Run the hash command in your own clone and paste its terminal output; output someone else supplied is not your verification (RV4, PRG-236). Compare full digests, not prefixes.
- AI assistance is allowed, but the review must say in your own words that you personally examined the subject and stand behind the conclusion (C-08, C-36). A draft that says attestation is still pending does not count (PRG-240).
- Never post a template with unfilled slots such as `<paste output>`; the `review-evidence` check refuses an approval that still contains one (PRG-239).

**Verify and Gate 2 evidence review (DEC-067)** — before the approver's verdict:
- For each criterion: does its test really check the criterion (not just share its name)? Did it pass on the exact commit delivered? Is the report stored with its digest?
- Checking a stored report (ADR-007 §8): the row cites `report-sha256:<digest>`. In your own clone run `python3 sdd/tools/archive_evidence.py verify` (every stored report against its manifest digest; it fails on any mismatch or unlisted file), then find the cited digest in `sdd/records/evidence/ci/MANIFEST.md` and check that its row names the commit delivered and the counts you expect. `sha256sum sdd/records/evidence/ci/<commit>/vitest.json` must print the same digest. The records check fails when a row cites a digest that is not stored.
- Generated scope (AC-42): when the delivery changes a unit the coverage inventory lists as generated, the regeneration run for the exact delivered output needs your assessment as the project's evidence reviewer (record the proof on the run) before Gate 2 can count it. The delivery page gives you the control only for a run whose generation contract the project approver approved for the revision that the version implements. For another run the page says why a proof does not count.
- Record your assessment per criterion on the delivery page (satisfied / not satisfied, with rationale) and raise findings; blocking findings stop acceptance until resolved.
- On a bug or gap fix (light path), you approve the verification too.
- First Gate 2 by hand: write your evidence review in the form of `sdd/records/gate2-record-and-review.md` §2 — the delivery manifest's digest as you computed it, the sections cited per criterion, your per-criterion assessment, every report as `report-sha256:<digest>` with its commit, generated scope, findings with ids or `Findings: none.`, and a `Checked:` line — posted from your own account. Review the dry run `sdd/records/gate2-dry-run.md` the same way (findings or an explicit none).

**Small teams (REQ-TEAM-03, REQ-TEAM-04)** — what you do depends on the package's case, which the project's People and settings tab states in the statement of who counts, above the project's approver and members.
- **Two people** (the approver and you): when the approver contributed to a revision or a delivery version, you review that exact subject before the gate. As the evidence reviewer (still designated by the organization owner) you record the criterion assessments and the regeneration proofs also when you contributed, submitted or created the run; the approver never does. A review or assessment you recorded while a member still counts after you leave. The verdict's label names you: "Two people: assessed by <name>", and "reviewed by <name>" when you reviewed.
- **One person**: there is no evidence reviewer; the approver records the assessments and proofs, and an independent review from outside the project stands for yours.
- **Full separation** (three or more counted, or the organization owner requires it): as written above — never the approver, a declared contributor, the submitter or the run's creator.
- Who may record is checked when you record and again at Gate 2: if people joined and the case rose, a record the new case does not allow blocks the gate until the right person records it again. A refused attempt says the rule and who clears it, with its code (`team:assessor_not_allowed`, `team:proof_not_allowed`) in the detail when the case is one person or two people (in full separation the refusal is a plain sentence, with no team code), and stores nothing.

**Screens: the Playwright smoke (DEC-072, T-QUAL01-04)** — you check each screen against spec §13 UI states.
- Each run stores one screenshot per screen state of J-01…J-05 under `sdd/records/evidence/e2e/<commit>/<journey>/`, with `SHA256SUMS` and `run.json` (commit, mode, every spec's result, whether a CSP header was on the documents) and a row in `sdd/records/evidence/e2e/MANIFEST.md`.
- Verify the files yourself before looking at them: `cd sdd/records/evidence/e2e/<commit> && sha256sum -c SHA256SUMS`, then `sha256sum SHA256SUMS` must equal the row's digest. A run marked dirty, or a mode other than the one the row claims, is not evidence for that commit.
- For every screenshot: does the screen show the state spec §13 requires (for example the explicit "AI unavailable" state, readiness blockers, "Out of date", acceptance blockers, the override badge)? Record findings with the file name, or an explicit "no findings in J-0n".
- `local` mode runs the production build against a local stand-in for Supabase on PGlite with the real migrations; the run on the staging branch (`E2E_MODE=staging`) is the one that counts for a staging check row. Every spec fails on a reported CSP violation; once T-SEC01-02 is merged, `run.json` must show the CSP enforced on every document (AC-38).
- The UI round's state spec (`app/e2e/ui_states.smoke.spec.ts`, T-UI01-03) adds one screenshot per spec §13 state under `ui-states/`; its header names the variants it does not reach and the unit test that renders each. Every state's `.a11y.json` includes axe's colour-contrast rule (an added check, no WCAG conformance claimed) and `contrastUndetermined`, the nodes axe could not decide, which you look at by eye.
- Run it yourself: `cd app && PLAYWRIGHT_BROWSERS_PATH=<your browsers> npm run test:e2e` (`E2E_EVIDENCE=0` keeps the screenshots out of the records).

**Pull requests (DEC-069, DEC-070, DEC-086)** — every change to `impl/first-wave` arrives as a pull request opened by Stephen. From constitution v0.6 his pull requests merge on the required checks and reach you only when he requests a review; Dependabot's and any other author's still need an approval.
- When a review is requested: read the diff of the latest commit, the description's "For the reviewer" section and the agent review (evidence only, not a human review), and say what you examined and your findings or an explicit none (C-36).
- Approve the latest commit. A message is optional (DEC-077); a short note of what you looked at helps whoever reads the history later. An approval on an older commit does not count.
- An approval that still contains an unfilled template slot (`<…>` with words inside) does not count; delete it or fill it in. An empty approval is fine.
- If something is wrong or unclear, choose "Request changes" and say what.

**You do not**: approve gates, accept deliveries, edit approved files, or let anyone else write your review.

## First day (SDD-DAY-01)

- My work's **Your roles** panel names you "Evidence reviewer" (and also "Reviewer of the approver's work" on a project of two or more
  people), with one sentence each; the first open assessment is one click from My work, and on the delivery the assessments come
  first for you.
- The frame's count, "More", email notices and Help work as in the member guide.
