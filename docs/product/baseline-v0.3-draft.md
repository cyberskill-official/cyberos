---
id: BASELINE-SDD-001
version: 0.3
status: draft — not accepted; for Stephen Cheng's acceptance decision
derives_from: v0.2 accepted subject sha256 2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba (docs/product/baseline-v0.2.md, DEC-046)
revision_scope: DEC-157 — SDD 1.0 as a self-hosted distributable package (install, upgrade, first admin without SQL, licence)
open_item: baseline-v03-distribution (PRG-1067; owner Claude for the draft, Stephen for acceptance)
owner: Stephen Cheng
prepared: 2026-10-20 (Claude, analyst)
---

# CyberOS Product Baseline v0.3 — distribution deltas (draft)

**What this is.** v0.3 = accepted v0.2 plus the additive distribution deltas below, the same pattern as v0.2 (v0.1 plus the deltas of OPS-PROP-001 §1, DEC-046). DEC-157 says distribution is outside the accepted baseline and needs this revision, accepted by Stephen, then a spec revision and Gate 1, before any distribution work. No sentence of v0.2 is removed. Each delta says what it **adds**, what it **does not change**, and what **remains open**. Choices that are Stephen's are written as open inputs **U-07 to U-19** (§11), never as decided.

**What this is not.** It is not the frozen subject. After Stephen settles the content and the open inputs, the merged full text (v0.2's subject with these clauses inserted) is prepared as the frozen subject with its SHA-256, as v0.2 was (U-19). Accepting v0.3 is not Gate 1 and does not authorize implementation, provisioning, spending, a release, a push or a deployment (v0.2 §1).

**Source labels** as in v0.2 §1: **H** recorded decision (DEC row), **U** open input for Stephen, **P** proposal from this draft. Facts about the current state cite a DEC, a PRG or a file; anything else is a proposal.

## 1. Why a revision is needed

- **H — DEC-157 (2026-10-18):** SDD 1.0 is a complete SDD module, usable to build CyberOS itself and distributable to other projects as a self-hosted package (option A): a versioned release (web app, migrations, kit tools) that each project installs in its own accounts, its data its own, with install, upgrade, first-admin setup without SQL, and licence terms. 1.0 follows the pilot release and readiness criteria R1 to R7 (PRG-1031, DEC-153). Hosted multi-tenant may follow 1.0.
- **v0.2 assumes one organization run by CyberSkill.** Stephen admits users (D-014). GOD is organization-level with Stephen as first holder (D-026). U-04 delegates only within his organization. Hosting is Vercel + Supabase (D-003). CyberSkill controls AI policy and budgets (D-019). DEC-102 states these facts and concluded that serving other organizations from the CyberOS GUI is a baseline revision.
- **Earlier distribution decisions cover the kit only.** The kit is distributed privately, never open source (DEC-103). It is installed from a CyberOS-controlled channel, never committed (DEC-105). Its package is an OCI artifact on `ghcr.io/cyberskill-official/sdd-kit`, fetched and verified by a committed installer (DEC-107, DEC-108). Only Stephen may create `kit-v*` tags (DEC-112). The kit is process tooling, not a product deliverable of the accepted baseline (DEC-142), and outside projects get a read-only view, not the interactive GUI (DEC-102).
- **Today's install path is not distributable.** The first organization admin is created by running `app/scripts/bootstrap-s.sql` in the Supabase SQL editor. The script hard-codes Stephen's address and the first project's name (that file; OPS-PILOT-0083-0085-20261019 "First organization admin"). Sign-in defaults its Google Workspace domain to `cyberskill.world` (`app/src/app/auth/signin/route.ts:8`). The evaluation found "Stephen" hard-coded in the GUI (PRG-1031). Migrations reach each database by hand under per-push authorization with a hand-adapted guard (DEC-066, DEC-159; OPS-PILOT-0083-0085-20261019 "Exact bytes and guard").

## 2. Decision record — new rows (§2 of v0.2)

| ID | Recorded choice | Boundary or trade-off |
|---|---|---|
| D-027 | SDD 1.0 is distributed as a **self-hosted package**. Each installation serves exactly **one organization** and runs on that organization's own accounts. CyberSkill operates nothing in it and holds no role in it (DEC-157 A) | No multi-tenancy and no CyberSkill-run service. Each customer carries the operating work. Hosted multi-tenant is a later revision |
| D-028 | A **release** is versioned and signed, and is delivered privately by grant. It contains the SDD module's web application, its ordered database migrations, the kit, an installer, the operator documentation and the licence notice. It never contains CyberOS's own records, other modules, repository history or any CyberSkill secret (DEC-103, DEC-105, DEC-157) | Same trust model as the kit (signed and pinned). Release form (built or source) is open at U-08 |
| D-029 | **Install and configuration**: a guided installer checks prerequisites and configuration, applies the migrations, verifies the result and leaves a recorded install report. Organization-specific values are always asked for and verified, with no CyberSkill defaults. Secrets stay only in the customer's own stores | Supported hosting target is open at U-07 |
| D-030 | **Upgrade** is customer-authorized and forward-only. It follows the guarded pattern this repository uses for staging, pilot and main: exact files, a dry run, a backup or export first, apply, then read-back checks. A failed check stops the upgrade and gives a restore path | No automatic updates and no downgrade except restore from backup. Version window is open at U-13 |
| D-031 | **First organization owner without SQL**: a fresh installation designates its first owner (S) through the installer's configuration and the GUI, and records it as a decision with actor and time. The step works once and closes itself | Mechanism open at U-09 |
| D-032 | **Licence**: SDD is proprietary and privately distributed, never open source. Release access and use need a grant under terms that Stephen sets (DEC-103) | Terms are not set by this baseline (U-11). Enforcement is open at U-12 |
| D-033 | **Data ownership and isolation**: all records, attachments, identities and AI traffic of an installation stay in the customer's accounts. The product sends nothing to CyberSkill. Support sees only what the customer chooses to share | No usage telemetry. Support diagnosis depends on customer-supplied output |
| D-034 | **Security baseline carried over**: the controls of ADR-008 (session cookies, security headers, verified TLS, least privilege with the catalog sweep) are requirements of every installation. The installer checks the database part after install and after every upgrade | Customer-side settings outside the package (accounts, keys, network) stay the customer's responsibility and are listed in the operator guide |
| D-035 | **Versioning and support**: SDD releases use semantic versions with release notes and are tagged only by a holder Stephen names (as DEC-112). CyberSkill's own CyberOS installation is installed and upgraded from the same releases | The support window and channel are open at U-13. CyberSkill's own environments keep their recorded authorizations (DEC-066, DEC-158, DEC-159) |

**Qualifying clauses appended to existing rows (additive; the v0.2 text stays):**

- **D-002, D-013, D-014, U-04:** "In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen."
- **D-026:** "In a self-hosted installation, the first GOD holder is its first owner (D-031), and only that installation's S grants or revokes the role. No CyberSkill person holds GOD in a customer installation."
- **D-003:** "A self-hosted installation runs on the customer's own accounts on the supported hosting target (D-027, U-07). No CyberSkill region, plan or project applies to it."
- **D-015:** "In a self-hosted installation, the sign-in domain and provider configuration are that installation's own values (D-029, U-10)."
- **D-018:** "A self-hosted installation starts empty. Loading an earlier record set is out of 1.0 (U-18)."
- **D-019, D-020, D-022, D-023:** "In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility (U-16)."
- **D-025:** "In a self-hosted installation, the package provides export, restore and a drill procedure. The recovery targets are the operating organization's choice (U-15)."

## 3. Self-hosted distribution: who runs what (D-027)

**Adds.** Every party's role in an installation:

| Party | Runs / holds | Never |
|---|---|---|
| Customer organization | Its own database and auth project, its own web hosting, its own Google sign-in client, its own AI provider accounts or workstation runtimes, its own secrets, backups and operators | Receives CyberOS's records or other modules |
| Customer's S (first owner) | Admission, approvers, organization policy, GOD grants, AI catalog and budget, upgrade decisions | Is created by SQL (D-031) |
| CyberSkill | Builds, signs and publishes releases. Grants channel access. Publishes release notes and security advisories. Answers support under the licence terms | Holds credentials, an account, a role or a data path in the installation (D-033) |
| CyberSkill's own CyberOS | One installation among others, upgraded from the same releases (D-035) | Is a special build |

**P — one organization per installation.** This keeps v0.2's single-organization model intact: one organization policy row, one S, one GOD set. Today's pilot database holds exactly one `org_policy` row (OPS-PILOT-0083-0085-20261019, read-back). A second organization means a second installation. Multi-tenancy (DEC-102's hosted tier, DEC-157's "may follow") stays out.

**Does not change.** The two human gates, own-contribution review (D-006, U-06), integrity rules, staged Spec-as-Source (U-05), the optional adapters (U-01/U-02), and the GUI-first delivery (DEC-153) apply unchanged inside every installation. The kit-only path for repository projects (DEC-102 read-only view, DEC-105 to DEC-108) continues beside the package.

**Remains open.** The hosting target (U-07). Reconciliation with DEC-102 (U-17).

## 4. The release package (D-028)

**Adds.**
- **Contents (P):** the built web application; the migrations `0001…NNNN` in order with each file's SHA-256; the schema snapshot the release expects; the privilege catalog used by the post-install sweep (ADR-008 point 5); the kit release it pins; the installer; the operator guide (install, configure, upgrade, recover, uninstall); the release notes; the licence notice.
- **Channel (P, by analogy with H):** the kit's model is reused. A private OCI registry is accessed by grant with a read-only token. The archive is signed in CI with a key held in a protected environment and verified offline by the installer against a pinned signer (DEC-105, DEC-107, DEC-108; `.github/workflows/kit-release.yml`). Tags are created only by the holder Stephen names, under a tag ruleset (DEC-112).
- **Exclusions (H, DEC-103):** CyberOS's records (`sdd/records/**`), approved-subject files, other modules, repository history, any CyberSkill environment value or secret.

**Does not change.** The kit's own release line (`kit-v*`) and its pin in project `sdd.toml` files.

**Remains open.** Built-only versus source in the release (U-08). Signing-key custody, rotation and revocation are still open for the kit (`kit-key-custody`, DEC-123), and a package signed with the same procedure inherits that item before the first outside release.

## 5. Install and configuration (D-029)

**Adds (P).** The installer:
1. **Preflight:** verifies the release signature and checksum. Checks tool versions and that the target database is empty or holds a recognized earlier release. Refuses ambient database variables and unverified TLS (generalizing the pilot guard: OPS-PILOT-0083-0085-20261019 "Exact bytes and guard"; ADR-008 point 3).
2. **Configuration:** asks for every organization-specific value and verifies it before use. That covers the application origin (`APP_ORIGIN`), database URL and CA, public and service keys (`app/.env.example`), sign-in domain and OAuth client, first owner identity (D-031), and organization name. This extends Stephen's request that the kit prompt for and verify project values, flagging missing or invalid ones instead of assuming CyberOS defaults (DEC-099, last sentence). No CyberSkill value ships as a default; today's two are listed in §1.
3. **Apply:** runs the release's migrations through the same guarded path as an upgrade (§6).
4. **Verify:** runs read-only checks (migration count and latest, RLS on every table, privilege sweep against the catalog, nothing executable by anon beyond the catalog), as today's `readonly-checks` does on pilot (OPS-PILOT-0083-0085-20261019). Writes an **install report** with release version, file digests, schema version and configuration digest without secrets (DEC-066's recording rule, applied to the customer's own record).

**Secrets (P).** Secrets live only in the customer's hosting and database secret stores. The installer reads them from the environment or a git-ignored local file, never prints them, and never writes them to the install report. The service key stays server-only (`app/.env.example`; ADR-008).

**Does not change.** CyberSkill's environments and their authorizations.

**Remains open.** The supported hosting target (U-07) and the sign-in providers (U-10).

## 6. Upgrade and migrations (D-030)

**Adds (P).** One upgrade procedure for every installation, CyberSkill's included, taken from the practice recorded for staging, pilot and main:
- **Authorization:** the customer's S (or a named operator) authorizes an upgrade naming the target release. This is the customer-side analogue of DEC-066's per-push authorization naming the files.
- **Guard:** refuses unless the release verifies, the database's applied migrations are a prefix of the release's list, and only the release's later files are pending. This is the guard of OPS-PILOT-0083-0085-20261019, which refuses before connecting unless the exact files and pinned inputs match.
- **Order:** export or backup → migration list → dry run listing the exact files → apply in order → migration list → read-only checks and privilege sweep → app deploy → upgrade report (as the pilot run's table of steps).
- **Forward-only:** no down-migrations. A failure before apply changes nothing. A failure after apply stops with the restore procedure, and the app is not switched to the new version.
- **Versions:** any supported version upgrades directly to the newest release, because migrations are sequential. The installer refuses a database newer than the release.
- **Maintenance window:** writes are refused while the upgrade runs, using the organization-level recovery flag pattern (DEC-126) or its successor.

**Does not change.** CyberSkill's staging-first, per-push authorization for its own databases (DEC-066, DEC-159) until those environments are themselves upgraded from releases (D-035). That changeover is a separate recorded decision.

**Remains open.** Supported-version window and upgrade assistance (U-13, U-14).

## 7. First organization owner without SQL (D-031)

**Today (H).** `bootstrap-s.sql` is run by hand in the SQL editor after one sign-in. It admits a hard-coded address as S, inserts the `org_admins` row and creates the first project with that person as approver (`app/scripts/bootstrap-s.sql`; OPS-PILOT-0083-0085-20261019). Making the sign-in work also took two dashboard fixes on the OAuth client (same record). Readiness R2 asks for no SQL step (PRG-1031).

**Adds (P).**
- The installer takes the first owner's identity as configuration (D-029).
- The first owner is admitted only while the installation has no S. This happens on that person's first verified sign-in, or on a one-time setup step, whichever U-09 selects.
- It is recorded as a decision with actor, time and method. It then closes for good, and later owners are appointed only through the GUI by S.
- The first project is created in the GUI, not by script.
- A failed sign-in configuration is caught by the installer's verify step, not discovered at first sign-in.

**Does not change.** Admission is still separate from authentication (D-015). Membership is still needed for content (D-013). No AI or service identity is ever S or GOD (v0.2 §3).

**Remains open.** The mechanism (U-09).

## 8. Licence, support and versioning (D-032, D-035)

**Adds.** The product is private and proprietary (H, DEC-103), and access to releases is by grant (H, DEC-105). The package carries a licence notice whose text comes from Stephen's terms. Releases use semantic versions. Every release has notes listing migrations, configuration changes and security fixes. Security fixes follow the vulnerability deadlines already set for CyberSkill's own work, critical 7 days and high 30 days (DEC-072), measured to a published release; applying it in a customer installation is the customer's act. First contact is `info@cyberskill.world` (DEC-131).

**Does not change.** `kit-licence` stays open (DEC-103, DEC-123). U-11 proposes settling one set of terms that covers the kit and the module.

**Remains open.** Everything in the terms (U-11), enforcement (U-12), and the support window and channel (U-13). **No licence term is stated or implied by this draft.**

## 9. Data ownership, isolation and AI (D-033)

**Adds (P).**
- An installation's records, attachments, identities, exports and AI prompts and outputs live in the customer's accounts. The application makes no call to a CyberSkill endpoint: no telemetry, no licence check-in, no update ping. CyberSkill gets no credential.
- Support works from customer-run diagnostics: version, schema version, check results and a configuration digest, never content.
- The export and archive contract of v0.2 §6 (portable state, trusted restore) is the customer's exit path. Data remains usable after a licence ends, subject to U-11.
- AI is **off** in a fresh installation. Discovery works manually, as v0.2 already requires during an AI pause. The customer's S adds its own profiles (cloud provider accounts or the workstation connector) under D-019 to D-023 with S as policy holder.
- D-022 (no provider training, retention ≤ 30 days) becomes a configuration check the S is shown before enabling a profile. CyberSkill cannot verify a customer's provider contract.

**Does not change.** D-021 (no cross-project retrieval) and AI's lack of authority.

**Remains open.** AI defaults and guidance (U-16).

## 10. Security baseline carried over (D-034)

**Adds.** The four ADR-008 decisions become installation requirements, not only CyberSkill practice:
1. Hardened session cookies with the 7-day idle limit (DEC-072).
2. The security headers, with HSTS on deployed origins.
3. Verified TLS on every non-local Postgres connection.
4. Least privilege with the declared catalog and the sweep that fails on any undeclared grant.

The installer runs (3) and (4) after install and every upgrade (§5, §6). The operator guide lists the customer-side settings ADR-008 does not cover: key rotation, auth provider settings, hosting access, and RLS-on-by-default in the database project (CyberSkill's project has automatic RLS on, DEC-026). The release-signing controls (§4) are part of the security baseline, because one compromised key reaches every customer.

**Does not change.** ADR-008 itself (approved subject). Revision v0.8's security rules.

**Remains open.** Customer-side hardening checks beyond the database stay documentation in 1.0.

## 11. Open inputs for Stephen

Each needs Stephen's answer before the spec revision that implements it. Independent inputs may be answered together; U-12 depends on U-11.

| ID | Question | Options (main trade-off) | Recommendation |
|---|---|---|---|
| U-07 | Which hosting does 1.0 support? | **A** The customer's own Supabase Cloud project + Vercel project, the stack CyberOS runs and tests on (D-003). Least new work, but ties customers to two vendors. **B** A plus the web app as an OCI container image for any Node host (still Supabase Cloud). Wider reach, one more artifact to test. **C** Fully self-hosted, Supabase self-hosted or plain Postgres on the customer's servers. Widest reach, but Auth and Storage parity is unproven and the test matrix is largest | **A** for 1.0; B when a named customer needs it; C only after a parity evaluation |
| U-08 | In what form is the app delivered? | **A** Built output only (prebuilt deploy bundle or image). Keeps DEC-103's "CyberOS code never in a release" closest, though server bundles are still readable. **B** Source included under the proprietary licence. Customers can patch and audit, with the most IP exposure. **C** A, with source available on request or in escrow under the licence | **A** for 1.0, with C left to the licence terms (U-11) |
| U-09 | How is the first owner created without SQL? | **A** The owner's email is set in installation configuration and admitted on their first verified sign-in while no S exists. Simple, and relies on the identity provider's email verification. **B** A one-time setup secret printed by the installer and entered on a first-run page. Works whatever the email, but the secret must be handled. **C** An installer command using the service key. No GUI step, but still a privileged console step | **A**, recorded as a decision row and closed after use |
| U-10 | Which sign-in methods does 1.0 support? | **A** Google work accounts only, domain configured (D-015). No new auth work, but excludes non-Google organizations. **B** A plus Microsoft Entra ID. Wider reach, more testing. **C** A plus email magic link. Easiest for anyone, weaker identity assurance | **A** for 1.0; B as the first addition |
| U-11 | Licence terms, Stephen's to set | Inputs needed: licence type; fee model and price; term and renewal; scope (one organization per installation? number of users or projects?); permitted use, modification and internal hosting; source access and escrow (U-08 C); warranty and liability; support and update entitlement (U-13); governing law; termination and the customer's data afterwards (D-033); whether one set of terms also closes `kit-licence` | No recommendation on the terms themselves. Recommend counsel drafts one set covering kit and module, before the first outside release (as DEC-123 requires for the kit) |
| U-12 | How is the licence enforced? | **A** Contract plus channel access only (no grant, no new releases). Nothing in the app, and D-033 holds. **B** A signed licence file checked offline by the app (organization, expiry). Some technical control, more code and support cases. **C** Online activation. Strongest control, but breaks D-033's no-call rule | **A** for 1.0 |
| U-13 | Support and version window | **A** Latest release only. **B** Latest two minor versions, with security fixes on both. **C** Long-term-support lines. Channel: email `info@cyberskill.world` (DEC-131) or a ticket system. Response times belong in U-11 | **B**, with email support in business hours |
| U-14 | Who performs upgrades? | **A** The customer's operator with the installer (D-030). **B** CyberSkill performs them under a support agreement, which conflicts with D-033's no-credential rule | **A**; assisted sessions over screen share only, the customer's hands on the keys |
| U-15 | Do D-025's recovery targets (1 h loss, 4 h restore) bind customer installations? | **A** No. The package provides export, restore and a drill procedure, and the targets are the operator's choice. **B** Yes as a product guarantee, which CyberSkill cannot meet without operating the installation | **A** |
| U-16 | AI in a fresh installation | **A** Off. The customer's S adds its own profiles. **B** A plus CyberSkill-published guidance listing evaluated profiles (D-020 evidence), as documentation only. **C** A preconfigured default profile, which needs the customer's provider account anyway and conflicts with D-019's policy holder | **B** |
| U-17 | DEC-102 said outside organizations get a read-only view, the interactive GUI only through hosted multi-tenant, and self-hosting (its option B) was declined. DEC-157 now chooses self-hosting. How is DEC-102 recorded? | **A** A decision row narrowing DEC-102 (self-hosted installations may run the full GUI; the kit-only read-only path stays). **B** DEC-102 superseded entirely | **A**, recorded when v0.3 is accepted |
| U-18 | Can a kit-only project (for example gam, DEC-106) import its repository records into a new installation? | **A** Out of 1.0: start empty, records stay in the repository. **B** An import tool in 1.0, which needs D-018-style provenance checks per customer | **A** |
| U-19 | Form of the accepted v0.3 | **A** As for v0.2: after the content is settled, a merged full text (v0.2's subject plus these clauses, nothing removed) is frozen by SHA-256 in `baseline-v0.3.md`. **B** This delta document frozen on its own and read with v0.2 | **A**, so one file holds the governing baseline |

## 12. Acceptance criteria for distribution (proposed, P)

Prefixed `AC-DIST-` so they do not collide with v0.2's AC-01 to AC-33 or the spec's own AC numbers (the spec reaches AC-56).

| ID | Criterion |
|---|---|
| AC-DIST-01 | On empty accounts of the supported target, a person outside the development team installs a release from the operator guide alone, with no SQL editor, database console or hand-edited JSON, and reaches a signed-in first owner and a first project created in the GUI |
| AC-DIST-02 | The install report lists release version, file digests, schema version and configuration digest. It contains no secret (scanned) |
| AC-DIST-03 | Post-install and post-upgrade checks pass: every table has RLS on, and the privilege sweep finds no grant outside the catalog. A seeded undeclared grant makes the check fail |
| AC-DIST-04 | Upgrade from each supported earlier version to the new release preserves every record, decision and attachment digest. A forced failure after apply leaves the old app serving and the restore procedure works |
| AC-DIST-05 | The release verifies against the pinned signer. A tampered archive or a release older than the database is refused before any connection |
| AC-DIST-06 | The release contains no CyberOS records, other-module code or CyberSkill value. Checked by a manifest diff in the release job |
| AC-DIST-07 | A packet capture of a running installation shows no call to a CyberSkill host |
| AC-DIST-08 | The first-owner step works once, is recorded as a decision, and is refused once an S exists |
| AC-DIST-09 | CyberSkill's own CyberOS installation is upgraded from a published release with these same checks (D-035) |

**Order (H, DEC-157):** 1.0 follows the pilot release and readiness R1 to R7. R2 (no SQL, console or hand-written JSON in the last three changes) and R7 (a release of SDD accepted at Gate 2 and deployed, recovery rehearsed once) overlap with AC-DIST-01 and AC-DIST-04 and are evidence for them (PRG-1031).

## 13. Out of 1.0 (non-goals)

- A hosted multi-tenant CyberOS, or more than one organization per installation (DEC-102, DEC-157).
- Other CyberOS modules, and API, CLI or MCP distribution channels (DEC-101; later revisions).
- Hosting targets beyond U-07's choice. Air-gapped installs.
- Automatic updates, down-migrations or downgrades.
- CyberSkill access to, operation of, or telemetry from customer installations.
- Importing earlier repository records (U-18). Data migration between installations.
- Sign-in beyond U-10's choice. In-app billing or licence purchase. Public listing or open-source release (DEC-103).
- Any change to the gates, GOD integrity limits, Spec-as-Source staging or the kit-only path.

## 14. Residual risks (continuing v0.2's R-01 to R-09)

| ID | Risk | Mitigation in this draft | Residual |
|---|---|---|---|
| R-10 | Customer misconfiguration (exposed service key, RLS off, wrong OAuth domain) | Verified configuration and post-checks (§5, §10) | Settings outside the package remain the customer's |
| R-11 | A failed migration on a database CyberSkill cannot see | Guard, dry run, backup first, forward-only with restore (§6) | Diagnosis depends on customer-supplied output (D-033) |
| R-12 | Signing-key compromise reaches every installation | Protected environment, tag ruleset, offline verification (§4) | `kit-key-custody` still open (DEC-123). Tags held by one person (DEC-112) is also a continuity risk |
| R-13 | Licence terms delay the first outside release | U-11 named as a precondition | Calendar risk, Stephen's |
| R-14 | Support load across versions and hosts | One hosting target (U-07 A), two-version window (U-13 B) | Grows with each customer |
| R-15 | IP exposure through delivered code | U-08 A plus contract (U-11) | JavaScript server bundles stay readable. Protection is mainly contractual |
| R-16 | Vendor changes (Supabase, Vercel, Google OAuth) break installations CyberSkill does not run | Release notes, pinned CLI versions (pilot guard uses `supabase@2.119.0`, OPS-PILOT-0083-0085-20261019) | Customers on old releases are exposed until they upgrade |
| R-17 | SDD's process cost is too high for outside teams | Readiness R3 and R4 before 1.0 (PRG-1031) | Unmeasured until a second team uses it |

## 15. Adoption sequence after acceptance (as OPS-PROP-001 §0, under DEC-157)

1. Stephen answers U-07 to U-19 and accepts the merged v0.3 text by its SHA-256. It gets a custody tag like `baseline-v0.2-accepted`, and v0.2 stays frozen.
2. The DEC row for U-17 and the standing register lines are recorded by an analyst session.
3. A spec, plan and tasks revision states D-027 to D-035 and AC-DIST-01 to 09. It goes through review (C-11) and Gate 1.
4. Implementation, then Gate 2, then a separately authorized first release. The first outside installation waits for U-11's terms (and `kit-licence`, `kit-key-custody`).
