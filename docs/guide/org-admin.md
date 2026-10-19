# Guide — organization admin (S), GOD and release authority

Held by Stephen Cheng (C-05, C-05a, DEC-062). Administrative status alone grants no project content (C-07).

**Organization admin (S)**
- Administration screen: Home > Organization administration (`/admin`), shown only to S. The "Admission" section lists everyone who signed in but is not admitted, each with an "Admit" button; the home page's admission items link there. "Create project" takes a name and the initial approver (an admitted user). For each project, choose an approver and press "Appoint approver" to appoint or replace one, and choose a member (not the approver) and press "Designate evidence reviewer" (DEC-073). The "Rule overrides" section (the GOD role) has "Grant override right" and "Revoke override right" per admitted user.
- On the project page the current approver (A) adds a member with "Add member" (admitted users only), removes one with "Remove" (future access only; attribution stays), and pauses AI assistance for the project with "Pause AI" and a reason that members see, or ends the pause with "Resume AI".
- Organization policy, budgets (shared AI cap USD 0 — DEC-021), the approved AI and toolkit catalog.
- Every consequential action — push, merge, settings, spend, provisioning, deployment, migrations to the main database — needs your explicit authorization for that action (C-26). Migrations reach the main database only with your per-push authorization naming the files (DEC-066).

**Database connections and the migration push (AC-40, T-SEC01-03)** — every connection to a database that is not on localhost verifies the server certificate against the pinned Supabase CA (`app/supabase/prod-ca-2021.crt`, or the file named by `SUPABASE_CA_FILE`; download it once from the Supabase dashboard → Project Settings → Database → SSL Configuration and commit it with its SHA-256). Scripts and remote-mode tests connect only through `app/scripts/pg-connect.mjs`, which refuses any other `sslmode` and never falls back to an unencrypted or unverified connection. Push migrations with the verifying connection, from `app/`, never with the linked project's default connection:
`supabase db push --db-url "postgresql://postgres.<ref>:<password>@<pooler host>:5432/postgres?sslmode=verify-full&sslrootcert=supabase/prod-ca-2021.crt"` — staging first; main only under your per-push authorization naming the files (DEC-066). A push that cannot verify the certificate must fail; do not retry it with a weaker `sslmode`.

**Release authority (DEC-062)** — only as a current member of the project, record a deployed release on the capabilities page: label, deployed reference, schema version, configuration digest, and only Gate 2-accepted deliveries. Recording a release is not deploying it.

**GOD (C-32)** — a recorded, immutable override of a process rule on one exact subject, with rationale; never for C-08, C-14, C-17 or C-30, never content access without membership. No GOD grant or override is recorded before the GOD-role Gate 2 (DEC-051).

**Changing the constitution** — you adopt changes (C-31); a change that alters governing scope revises the affected packages before they govern work.
