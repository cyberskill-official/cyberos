# Guide — organization admin (S), GOD and release authority

Held by Stephen Cheng (C-05, C-05a, DEC-062). Administrative status alone grants no project content (C-07).

**Organization admin (S)**
- Admit users (Home → Admission), create projects, appoint and replace a project's approver.
- Organization policy, budgets (shared AI cap USD 0 — DEC-021), the approved AI and toolkit catalog.
- Every consequential action — push, merge, settings, spend, provisioning, deployment, migrations to the main database — needs your explicit authorization for that action (C-26). Migrations reach the main database only with your per-push authorization naming the files (DEC-066).

**Release authority (DEC-062)** — only as a current member of the project, record a deployed release on the capabilities page: label, deployed reference, schema version, configuration digest, and only Gate 2-accepted deliveries. Recording a release is not deploying it.

**GOD (C-32)** — a recorded, immutable override of a process rule on one exact subject, with rationale; never for C-08, C-14, C-17 or C-30, never content access without membership. No GOD grant or override is recorded before the GOD-role Gate 2 (DEC-051).

**Changing the constitution** — you adopt changes (C-31); a change that alters governing scope revises the affected packages before they govern work.
