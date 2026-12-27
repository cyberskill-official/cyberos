# Licence drafts for SDD: cover note for CyberSkill's lawyer

> **DRAFT for legal review — not legal advice, grants nothing, not in force. Prepared by an AI assistant from the project records on 2026-11-27.**

From: Stephen Cheng, owner of CyberSkill and approver of the SDD project. Prepared for him from the project records.

Until now the rule was that a lawyer drafts the terms and the assistant writes only a facts brief (DEC-192, DEC-224). Stephen has now asked for full first drafts so that you can review them instead of starting from nothing. DEC-299 records that change. Every draft here is a starting point for you to correct, rewrite or throw away. None of it is advice, and none of it has been agreed with anyone.

Note of 2026-12-27: the facts brief and the component list are newer than this cover note and the drafts. Read [`licence-facts-brief.md`](licence-facts-brief.md) and [`third-party-components.md`](third-party-components.md) first. Where they differ from this note, they are correct. Release 2026.12.1 holds the module SDD only (DEC-671). It is for CyberSkill's own and test installations, and the first customer build comes after it (DEC-673). The application now checks a signed entitlement file.

The facts behind the drafts are in [`licence-facts-brief.md`](licence-facts-brief.md) (same folder). This note does not repeat them. Where a draft states a fact, it cites the record it comes from (`DEC-nnn` is a row of the decision log, `D-nnn` and `U-nn` are decisions and inputs of the accepted product baseline v0.4, `REQ-…` and `AC-…` are requirements and criteria of the specification).

## 1. What is being licensed

**SDD** (spec-driven delivery) is CyberSkill's web application for running a software project from an approved specification to an accepted delivery. People sign in with their organization's Google work accounts. A project's members write and review a specification, an approver approves it, work goes to people or coding agents, deliveries come back with their evidence, a reviewer assesses them and the approver accepts an exact delivery. Every step is recorded with who did it and when. AI help is optional and off in a new installation (U-16 B). An organization can enable it with its own AI provider keys (D-036, DEC-288). A macOS and an iOS app that only display an installation's web pages are planned for 1.0.0 (D-037, DEC-287).

The **SDD kit** is CyberSkill's process tooling (Python, standard library only) that a software repository uses to keep its SDD records, run the checks in its CI and produce a read-only view of its records. It is private and never open source; access is by grant (DEC-103). A repository commits a small installer file, its configuration and some workflow files, and fetches the kit itself from a private registry with a read-only token (DEC-105, DEC-107, DEC-108). The **CyberSkill Design System** (`@cyberskill/design`, version 3.3.2 by DEC-292) is CyberSkill's own user-interface package. Its compiled styles are part of SDD's built application. The package is marked UNLICENSED and its current grant covers only CyberSkill's own products (DEC-223).

## 2. To whom, and how it is delivered

- **Who:** one outside organization per installation. A second organization needs a second installation (D-027, REQ-DIST-01).
- **What they receive:** one signed release archive per version, `sdd-<version>.tar.gz`. It holds the built application only (no source code, U-08 A), the database migrations, an installer, an operator guide, release notes, a licence notice and a manifest of every file (ADR-009 Decision 1). The kit itself is *not* inside the archive. The archive carries only a reference to the kit version it pins (`kit.json`, `sdd/tools/sdd_release.py`).
- **Where it runs:** on the organization's **own** Supabase project and **own** Vercel project. CyberSkill operates nothing in it and holds no account, role or credential in it (D-027, D-033, U-07 A).
- **Channel:** a private package repository. Each organization gets read access by grant. The installer refuses an archive whose signature does not verify (D-028, DEC-225, AC-DIST-05).
- **No call home:** the installed application sends nothing to CyberSkill: no telemetry, no licence check, no update check (D-033, REQ-DIST-08, AC-DIST-07).
- **Enforcement is contract plus channel only.** Without a grant, an organization gets no new releases. Nothing in the application checks a licence (U-12 A, D-032). So after termination CyberSkill cannot switch an installation off. The terms have to rely on the customer's promise and on cutting off releases.
- **Support:** a build is supported while the month it was published is the current or the previous calendar month, and the newest build always is; every fix, security fixes included, ships in the newest build and nothing is back-ported (U-28 A, D-035 clause, spec §22). Releases are named `YEAR.MONTH.BUILD` (DEC-305). Support is by email in business hours (U-13 B, D-035). Critical security fixes are published within 7 days and high ones within 30 days (DEC-072). Response times and any entitlement are not yet decided (U-11).

## 3. The drafts

| File | What it is | Answers open item |
|---|---|---|
| [`sdd-licence-terms-draft.md`](sdd-licence-terms-draft.md) | The customer licence for SDD 1.0 self-hosted | `licence-terms-u11` (U-11) |
| [`sdd-kit-licence-terms-draft.md`](sdd-kit-licence-terms-draft.md) | The kit's terms, drafted as Schedule K to the SDD licence. It can also stand alone for a repository that takes only the kit | `kit-licence` (DEC-103, DEC-123) |
| [`design-system-redistribution-grant-draft.md`](design-system-redistribution-grant-draft.md) | CyberSkill's internal grant allowing `@cyberskill/design` inside SDD releases, plus the sub-licence clause to customers | `ds-redistribution-grant` (DEC-223) |
| [`licence-notice-proposed.md`](licence-notice-proposed.md) | The proposed text of the `licence-notice.md` file that travels in every release, next to today's placeholder | REQ-DIST-10, T-DIST01-11 |
| [`third-party-notices-draft.md`](third-party-notices-draft.md) | The third-party components in a release, with their licences and the notices they require. Copyleft and unclear items are flagged | DEC-224 (notices travel with the terms) |
| [`release-decisions-for-stephen.md`](release-decisions-for-stephen.md) | Stephen's own decisions before the first outside release, each with options and a recommendation | T-DIST01-10 to -12, C-15, `release-notes-names` (decided, DEC-603) |

**One set of terms or two (recommendation).** One master licence with schedules. The SDD terms are the master agreement and the kit is its Schedule K. Reasons from the records:

- DEC-224 asks for one set of terms covering SDD, the kit and the design system's redistribution.
- T-DIST01-11 expects one set may close both `licence-terms-u11` and `kit-licence`.
- Every SDD customer needs the kit's terms anyway, because the release pins a kit version (`kit.json`).
- DEC-103 says CyberOS wants to monetize further modules later, and a master agreement with one schedule per module grows without rewriting the general clauses.

Schedule K is written so that a repository taking only the kit (the kit-only path, DEC-102 as narrowed by DEC-166) signs the master agreement's general clauses with Schedule K alone.

## 4. Questions for you

1. **Licence form.** Is a self-hosted, per-installation licence (Clause 2 of the SDD draft) the right instrument when CyberSkill cannot technically stop use after termination (U-12 A)? What makes the post-termination duties enforceable in practice?
2. **Reverse engineering and LGPL.** The release very probably contains `libvips` binaries under LGPL-3.0-or-later, through the `sharp` image library that Next.js uses (see the notices draft, item F-1). LGPL-3.0 section 4 requires that the terms for a combined work permit modification of the LGPL part and reverse engineering to debug such modifications. Is Clause 3.2's carve-out enough, or should image optimisation be removed from the build instead (decision sheet, item 8)?
3. **Readable server code.** Server bundles stay readable JavaScript (baseline R-15). Does Clause 8 (confidentiality) plus Clause 3 give enough protection, or is source escrow or a trade-secret clause needed (U-08 C, U-11)?
4. **Design system.** The rights holder of `@cyberskill/design` and the publisher of SDD appear to be the same company (its `LICENSE`: "Copyright CyberSkill"). Is an internal written grant plus a sub-licence clause the right form, or is a formal intra-company licence needed? The package's `LICENSE` also mentions materials "whose provenance/distribution review is recorded as pending". Which materials are those, and do any of them reach SDD's compiled CSS?
5. **Third-party notices.** Is a notices file built from the actual release archive, shipped beside the licence notice, enough for MIT, Apache-2.0, BSD, ISC, OFL, CC-BY-4.0 and LGPL? Are any offers of corresponding source (LGPL) needed?
6. **Kit files in public repositories.** A repository that uses the kit commits the installer file `sdd/kit.py`, workflow files and scaffold files, and some of those repositories are public (gam, DEC-106, DEC-110). Schedule K licenses those files more widely than the private kit tools. Does that keep the kit's tools protected?
7. **AI provider data.** When a customer enables AI, its prompts go to the provider it chose, under its own provider contract. CyberSkill only shows the conditions it expects (no training on the data, retention of 30 days or less, REQ-DIST-08, D-022). Is Clause 6's allocation of responsibility sound?
8. **Data protection.** CyberSkill receives no customer data by design (D-033). Does any data-protection role arise during support, when a customer chooses to share diagnostic output (REQ-DIST-08)?
9. **Contact address in the release.** Every release file is scanned, and the build refuses the `cyberskill.world` domain in any file, the licence notice included (`sdd/tools/sdd_release.py`, deny-list). So the support email of D-035 (DEC-131) cannot appear in the notice as the tool stands. Is a notice that refers to "the address in your agreement" acceptable?
10. **Export control, sanctions, tax on cross-border licence fees.** The records say nothing. Do any of these apply?
11. **Mobile and desktop apps.** Distribution through TestFlight or directly to named testers (D-037, DEC-287) comes with Apple's own terms. Should those apps sit under this licence, or under separate terms?

## 5. Choices that are Stephen's (commercial terms)

Each one is bracketed in the drafts. The decision sheet carries his recommendations. In short:

| Choice | Options | Trade-off |
|---|---|---|
| Licence model | (a) annual subscription per installation; (b) perpetual licence for versions received, plus paid annual support and upgrades; (c) fixed term of several years | (a) fits channel-only enforcement: when payment stops, releases stop. (b) is easier to sell, but the customer keeps using old versions that are outside the support window (builds published in the current or the previous month, U-28 A). (c) sits in between |
| Fee basis | per installation; per named user; per project | Per installation needs no counting and fits "nothing in the app checks a licence" (U-12 A). Per user needs the customer to report numbers |
| Users in scope | unlimited within the one organization; a capped number | A cap cannot be checked technically (U-12 A) |
| Liability cap | fees paid in the last 12 months; a fixed sum; a multiple of fees | A low cap protects CyberSkill but may be refused by larger customers |
| Support response times | none (best effort); stated targets per severity | Targets are a promise CyberSkill must staff (baseline R-14) |
| Source escrow | none; escrow on request at the customer's cost; escrow included | Escrow answers the risk that CyberSkill disappears. It adds cost and exposes source to the escrow agent |
| Governing law and forum | the law where CyberSkill is incorporated; a neutral law; the customer's law. Courts or arbitration | For you to advise |
| Legal entity | CyberSkill's exact legal name, registration and address | Not in the records |

## 6. Not yet decided in the records

- **U-11, all licence terms** (baseline v0.4 U-11; spec REQ-DIST-10): licence type, fee, term, scope, permitted modification, source access and escrow, warranty, liability, support entitlement and response times, governing law, termination and the customer's data afterwards.
- **`kit-licence`** (DEC-103, DEC-123): the kit's customer terms.
- **`ds-redistribution-grant`** (DEC-223): the design system's grant for redistribution inside releases.
- **The licence notice's text and where it is placed** (T-DIST01-11): placing it at `docs/releases/licence-notice.md` needs Stephen's decision row with its SHA-256. Until then every release carries the placeholder and goes only to CyberSkill's own and test installations (DEC-192).
- **The release channel for customers** (T-DIST01-12): the private repository and its read-only grants are not set up. The signing environment, key and tag ruleset are (DEC-242, read back PRG-1776).
- **The separate release authorization** of C-15 for the first outside release.
- **`README-licence`**: an open item with no recorded meaning (standing register, "Undefined").
- **The legal entity, address and signatory** of CyberSkill: not in the records.
- **Whether Stephen's request for drafts replaces DEC-224's "the agent never drafts terms"**: no decision row yet.
