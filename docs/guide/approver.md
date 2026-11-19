# Guide — designated approver

One per project, appointed by the organization admin (C-06). You hold both human gates (C-10) and you never manufacture one fact from another (C-15).

**Plan approval (Gate 1) — approve one exact revision**
1. The revision is marked ready, every criterion has a deciding check, and the open inputs are listed.
2. If you contributed to the revision (you usually do), another member must review that exact subject first (C-11). The review must cite the sections checked and list findings or say "none" per section (REC-AUDIT-002 F-05); request templates never pre-fill expected values.
3. The evidence reviewer has checked that every criterion is testable (DEC-067).
4. On the revision page, under "Plan approval", give the one-line rationale and press "Approve this plan …" for the exact subject fingerprint. A retry returns the same decision; a newer revision needs its own approval.

**Delivery acceptance (Gate 2) — accept one exact delivery**
1. Every criterion has passing evidence bound to the delivered commit; no blocking finding is open; the delivery is the latest version and was made against the package's current approved revision.
2. The evidence reviewer has recorded the evidence review (DEC-067). Only the project's evidence reviewer can record criterion assessments — never you, a contributor or the submitter (REQ-ACC-07); the designation is made by S, not by you (DEC-073). If you contributed to the delivery, another member's review of that exact submission is also required (C-11).
3. State generated scope (AC-42): list the units the delivery changes; the delivery page shows the coverage-inventory version they are checked against. If a changed unit is generated scope, attach the revision's generation contract and the regeneration run for the exact delivered output, assessed by the evidence reviewer; otherwise the decision records "not applicable" with that inventory version. A decision silent on generated scope is refused, and so is one citing an inventory version that has since changed.
4. Press "Accept this exact version" under "Delivery acceptance" on the delivery page; it is the page's main button once nothing blocks. Acceptance is not deployment: releases are recorded separately by the organization owner (DEC-062).

**Other decisions you hold**: project membership among admitted users, project settings and adapters, reconciling overlapping capabilities on the capabilities page (exact state fingerprint), pausing or resuming external work on a package ("Pause external work", "Resume external work" on its Work tab). People, AI profiles and toolkit adapters are on the project's People and settings tab.

**Repository**: the first Gate 2 is recorded by hand in `sdd/records/decisions.md` with exact-subject evidence (tasks §15, T-BOOT-05), by an analyst session — never by the implementer. The format is `sdd/records/gate2-record-and-review.md` (T-EVID01-04): a delivery manifest whose SHA-256 is the delivery digest, the evidence reviewer's review record, the C-11 review when you contributed, then your verdict row with `gate:2 verdict:<accept|reject> subject:<delivered commit>`, the delivery digest, the scope and one sign-off line per role (C-34). Give the verdict only after the reviews cite the same digest. A rehearsal on SDD-GOD-01 is `sdd/records/gate2-dry-run.md` (marked dry run; it records what is still missing).
