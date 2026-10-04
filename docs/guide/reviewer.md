# Guide — second reviewer and evidence reviewer (QA)

You review; you never approve (C-11). Since DEC-067 (accepted 2026-10-04) you are also the project's evidence reviewer — slide 12's "QA owns Verify".

**Gate 1 second review (C-11)** — review the exact committed revision, never a working copy.
- Answer each review question naming the section you checked.
- Record every finding with an id, severity (blocking or not) and what would resolve it; if a section has none, say "no findings in §…".
- Check that each acceptance criterion is testable as written (DEC-067).
- Write the review yourself from your own account (GitHub `cyberskill-demo` or the app); nobody else edits it. Verify the hashes yourself with the command in the request; do not rely on values printed in the request.
- Run the hash command in your own clone and paste its terminal output; output someone else supplied is not your verification (RV4, PRG-236). Compare full digests, not prefixes.
- AI assistance is allowed, but the review must say in your own words that you personally examined the subject and stand behind the conclusion (C-08, C-36). A draft that says attestation is still pending does not count (PRG-240).
- Never post a template with unfilled slots such as `<paste output>`; the `review-evidence` check refuses an approval that still contains one (PRG-239).

**Verify and Gate 2 evidence review (DEC-067)** — before the approver's verdict:
- For each criterion: does its test really check the criterion (not just share its name)? Did it pass on the exact commit delivered? Is the report stored with its digest?
- Record your assessment per criterion on the delivery page (satisfied / not satisfied, with rationale) and raise findings; blocking findings stop acceptance until resolved.
- On a bug or gap fix (light path), you approve the verification too.

**Pull requests (DEC-069, DEC-070)** — every change to `impl/first-wave` reaches you as a pull request opened by Stephen.
- Review the latest commit: read the diff and the description's "For the reviewer" section.
- Approve with a review whose text contains a line `Checked: <what you examined>` — for example `Checked: read the script; only SELECTs inside a read-only transaction; ran it locally`. The required check `review-evidence` passes only then; an approval without it, or on an older commit, does not count.
- An approval that still contains an unfilled template slot (`<…>` with words inside) does not count; fill it in or delete it.
- If something is wrong or unclear, choose "Request changes" and say what.

**You do not**: approve gates, accept deliveries, edit approved files, or let anyone else write your review.
