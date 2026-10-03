# Guide — designated approver

One per project, appointed by the organization admin (C-06). You hold both human gates (C-10) and you never manufacture one fact from another (C-15).

**Gate 1 — approve one exact revision**
1. The revision is marked ready, every criterion has a deciding check, and the open inputs are listed.
2. If you contributed to the revision (you usually do), another member must review that exact subject first (C-11). The review must cite the sections checked and list findings or say "none" per section (REC-AUDIT-002 F-05); request templates never pre-fill expected values.
3. The evidence reviewer has checked that every criterion is testable (DEC-067).
4. Approve the exact subject digest on the revision page. A retry returns the same decision; a newer revision needs its own approval.

**Gate 2 — accept one exact delivery**
1. Every criterion has passing evidence bound to the delivered commit; no blocking finding is open; the delivery is the latest version and was made against the package's current approved revision.
2. The evidence reviewer has recorded the evidence review (DEC-067). If you contributed to the delivery, another member's review of that exact submission is also required (C-11).
3. Accept on the delivery page. Acceptance is not deployment: releases are recorded separately by the release authority (DEC-062).

**Other decisions you hold**: project membership among admitted users, project settings and adapters, reconciling overlapping capabilities on the capabilities page (exact state digest), pausing or resuming an implementation authorization.

**Repository**: the first Gate 2 is recorded by hand in `sdd/records/decisions.md` with exact-subject evidence (tasks §15, T-BOOT-05), by an analyst session — never by the implementer.
