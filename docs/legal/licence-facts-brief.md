# SDD 1.0 — facts brief for the licence terms

Prepared for CyberSkill's lawyer (DEC-224, 2026-11-03). **Facts only.** Nothing here proposes, drafts or interprets a licence term; the terms are the lawyer's and Stephen Cheng's to write (DEC-192). Questions marked **Q** are facts the terms will need to address, not suggested answers.

## 1. What SDD is

SDD (spec-driven delivery) is CyberSkill's software for running a software project from an approved specification to an accepted delivery: people sign in with their organization's Google accounts; a project's members draft and review a specification, an approver approves it (Gate 1), work is handed to people or coding agents, deliveries are submitted with their evidence, an evidence reviewer assesses them, and the approver accepts an exact delivery (Gate 2). Everything is recorded with who did it and when. Optional: AI assistance (off by default) through locally run models or AI profiles using the organization's own provider key or, where the organization allows it, a member's own key (baseline v0.4 D-036; DEC-284, DEC-288, DEC-289), and exports to two open-source specification toolkits (Spec Kit, OpenSpec).

## 2. How it reaches an outside organization

- **Self-hosted.** The organization installs SDD on **its own accounts**: its own Supabase project (database, sign-in, file storage) and its own Vercel project (the web application). CyberSkill does not host it, operate it or hold the organization's data (ADR-009; spec §18, REQ-DIST-01, -02).
- **One signed release archive per version** (`sdd-<version>.tar.gz`), published to a **private OCI repository**; each organization receives a **read-only access token** (T-DIST01-12). The archive is signed in CI with a key held in a protected GitHub environment; the installer refuses an archive that does not verify (DEC-225, AC-DIST-05).
- **An installer** in the archive (a Node command-line tool) installs and upgrades: it checks the signature and every file's checksum, asks for the organization's own settings (no CyberSkill defaults), applies the database migrations, verifies, and writes a report (ADR-009 Decision 2).
- **No calls home.** The installed application connects only to the organization's own application, Supabase and sign-in origins; nothing is sent to CyberSkill (REQ-DIST-08, AC-DIST-07).
- **Versions.** Releases are named `YEAR.MONTH.BUILD`: the month the release's first candidate was built, then a build number that counts up with every release (spec §22, DEC-305). Every fix ships in the newest build and nothing is back-ported; a build is supported while the month it was published is the current or the previous calendar month, and the newest build always is (U-28 A). **Q:** support entitlement, response times and upgrade rights per version are open (U-11).

## 3. What a release archive contains (ADR-009 Decision 1)

| Part | What it is | Whose work |
|---|---|---|
| Built web application | the compiled Next.js output (no source) | CyberSkill, plus the third-party packages in §4 compiled in |
| `migrations/`, `schema.snapshot.sql` | the database schema as SQL files | CyberSkill |
| `privilege-catalog.json` | which database privileges are allowed | CyberSkill |
| The installer | Node tool, with one dependency (`pg`) | CyberSkill, plus `pg` (MIT) |
| Operator guide, release notes | documentation | CyberSkill |
| Licence notice | **today a placeholder that grants nothing**; a release marked for an outside organization is refused while it is the placeholder (T-DIST01-11) | to be written |
| `release.json` | manifest of every file with its SHA-256 | CyberSkill |
| Kit reference | a pinned reference to CyberSkill's SDD kit, distributed separately | CyberSkill (`kit-licence`, DEC-103) |

The archive must not contain CyberSkill's internal records, other modules, or CyberSkill's own domains, project references or addresses; the release build checks this (AC-DIST-06).

## 4. Third-party components inside the built application

From `app/package-lock.json`, runtime (non-development) packages, 2026-11-03:

| Licence | Packages |
|---|---|
| MIT | 53 (incl. Next.js, React, Supabase client libraries, Vercel Blob client) |
| Apache-2.0 | 23 |
| ISC | 5 |
| BSD-3-Clause, 0BSD | 1 each |
| **LGPL-3.0-or-later** (alone or with Apache-2.0/MIT) | 14 — the `libvips` binaries of the `sharp` image library, which Next.js can use for image optimisation (platform-specific builds) |
| **CC-BY-4.0** | 1 — `caniuse-lite` (browser support data) |
| not stated in the lock file | 7 — the platform builds of Next.js's compiler (`@next/swc-*`) |

**Q:** whether the LGPL `libvips` binaries are shipped in the prebuilt output, and what notice or relinking obligations follow, needs checking against the actual archive; the CC-BY data needs attribution if shipped.

## 5. The CyberSkill Design System (`@cyberskill/design`)

The 1.0.0 user interface is being restyled on CyberSkill's own design system (DEC-222, DEC-223), version 3.3.2 (DEC-292, taken with T-UX01-01 and accepted at the SDD-UX-01 Gate 2, DEC-298; it replaced 2.6.0 of DEC-239 and 2.8.0 of DEC-249; major 3 has no element or variant, so SDD keeps the identity CyberOS Agent Spine by name only, DEC-293), installed from the npm registry as `@cyberskill/design` (source `github.com/cyberskill-official/design`):

- The package is marked **UNLICENSED**. Its written **consumer grant** (`docs/consumer-grant.md` in that repository) lets CyberSkill use it in named CyberSkill products; SDD is treated as part of the listed product "CyberOS Agent Spine". The grant states that redistribution outside those products, including shipping it to others, is **not** covered.
- Its fonts are under the **SIL Open Font License (OFL)**, and some vendored runtimes under **MIT**; they keep their own licences (`THIRD-PARTY-NOTICES.md` there).
- **Q:** SDD release archives given to outside organizations would contain the compiled design system. The terms need to cover that redistribution (DEC-223).

## 6. Data and responsibility (facts of the design)

- The organization's records live only in its own Supabase project; CyberSkill has no access unless the organization gives it (REQ-DIST-02, D-033).
- Backups, recovery and uptime of an installation are the organization's (U-15 A: recovery targets are the operator's).
- AI assistance is off in a new installation (U-16 B). When an organization enables it, it runs on models the organization chooses, either on its own workstations (DEC-019, DEC-021) or at an AI provider with the organization's own key or, where its owner allows it, a member's own key (baseline v0.4 D-036; DEC-288); before a profile is enabled the owner is shown the provider conditions (no training, retention of 30 days or less), which CyberSkill cannot verify (REQ-DIST-08). Nothing goes to CyberSkill (D-033).

## 7. What else the terms are expected to cover (from the records)

- **One set of terms** for SDD, the kit and the design system's redistribution (DEC-224).
- The open input **U-11**: the licence notice's text, support entitlement and response times (ADR-009 "Open"; spec §16).
- Until the terms exist, releases go only to CyberSkill's own and test installations (DEC-192).

## Sources in the repository

`sdd/plan/adr/ADR-009-self-hosted-distribution.md` · `sdd/specs/sdd-first-gui/spec.md` §15–§18 · `sdd/tasks/tasks.md` §22 (T-DIST01-*) · `sdd/records/decisions.md` (DEC-019, DEC-021, DEC-103, DEC-157, DEC-192, DEC-220 to DEC-225, DEC-284, DEC-288, DEC-292, DEC-293) · `app/package-lock.json` · `github.com/cyberskill-official/design` (`docs/consumer-grant.md`, `THIRD-PARTY-NOTICES.md`).

*Corrected 2026-11-27 from decision rows only:* design-system version 2.6.0 → 3.3.2 and the end of element and variant (DEC-292, DEC-293, DEC-298; review low `pr506-review-lows` L1); AI no longer local-only (D-036, DEC-284, DEC-288, DEC-289). The counts in §4 are as of 2026-11-03; the current list is `third-party-notices-draft.md`.
