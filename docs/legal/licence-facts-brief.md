# SDD: facts brief for the licence terms of the first customer build

Prepared for CyberSkill's lawyer (DEC-224). First written on 2026-11-03, brought up to date on 2026-12-27. Facts and open questions only. Nothing here proposes, drafts or reads a licence term. The terms are the lawyer's and Stephen Cheng's (DEC-192). A line marked **Q** is an open question. It suggests no answer.

This repository is public. So this brief holds no address, no bank data and no name of a client.

## 1. What this brief is for

- The first release is 2026.12.1, and it holds the module SDD only (DEC-671). It is for CyberSkill's own and test installations. This is Stephen's answer to choice K1 of the release plan, as the coordinator reported on 2026-12-27. Its decision row is not on this branch.
- The first customer gets a later build, with licence terms. This brief is for that build. Its name is not known yet, and it is not decided if it holds more modules than SDD.
- Until the terms exist, releases go only to CyberSkill's own and test installations (DEC-192). The facts below describe the code at commit `74e891fe3`. The customer build can differ, so read this brief again against that build.

## 2. What SDD is

SDD (Spec-Driven Delivery) is CyberSkill's software to run a software project from an approved specification to an accepted delivery. People sign in with the Google accounts of their organization. The members of a project write and review a specification, and an approver approves it (Gate 1). People or coding agents do the work. A delivery comes with its evidence, an evidence reviewer assesses it, and the approver accepts one exact delivery (Gate 2). SDD records who did each act and when.

AI help is optional and off in a new installation. It uses a model that the organization runs itself, or an AI provider with a key of the organization or, if the organization permits it, of a member (D-036, DEC-284, DEC-288, DEC-289).

## 3. How it reaches an organization

- **On the organization's own accounts.** The organization installs SDD on its own Supabase project (database, sign-in, file storage), its own Vercel project (web application) and its own Google sign-in. CyberSkill does not host it, does not operate it and holds no access to it (ADR-009, REQ-DIST-01, REQ-DIST-02).
- **One organization for each installation.** A second organization needs a second installation (D-027, REQ-DIST-01).
- **One signed archive for each release**, `sdd-<version>.tar.gz`. The signature is made in GitHub with a key that only the release process holds. The installer refuses an archive whose signature is not good (DEC-225, AC-DIST-05).
- **The channel is not set up.** The plan is a private package store with read access for each customer (T-DIST01-12). Today a signed archive exists only as a file of a GitHub run. The repository is public, so we expect that each person with a GitHub account can download that file for 90 days. This was not checked.
- **The source code is public today.** The repository `cyberskill-official/cyberos` is public and has no licence file. Stephen keeps it public for now (DEC-664). The coordinator reports his later answer that he makes it private after the release of SDD. The specification says that SDD is proprietary, privately distributed and never open source (REQ-DIST-10).
- **Versions.** A release has the name `YEAR.MONTH.BUILD` (DEC-305). A correction goes only into the newest build. A build has support while the month of its release is this month or the month before, and the newest build always has it (U-28).

**Q1.** What does the public source code with no licence file mean for the terms of the customer build, also after the repository becomes private?

**Q2.** Do signed candidates that people could download before the terms exist need an act of CyberSkill?

## 4. What a release archive contains

| Part | What it is | Whose work |
|---|---|---|
| `app/` and `app-files/` | The built web application, and the files that its server functions need. The server code is readable JavaScript | CyberSkill, with third-party packages (section 6) |
| `migrations/`, `schema.snapshot.sql` | The database schema as SQL text | CyberSkill |
| `privilege-catalog.json` | The list of permitted database rights | CyberSkill |
| `installer/` | The Node program that installs, upgrades, restores and checks | CyberSkill. Its packages `pg` and `nodemailer` are not in the archive |
| `cli/` | A command line tool that connects coding agents to an installation. It is in the archive from pull request 752 on | CyberSkill, no third-party package |
| Operator guide, release notes | Documents. The notes name tasks by number only (DEC-603) | CyberSkill |
| Licence notice | Today a placeholder. It says that it grants no licence | To be written |
| `kit.json` | A reference to one version of the SDD kit. The kit is not in the archive. A repository gets it by a separate grant (DEC-103) | CyberSkill |
| `release.json` | The list of all files with size and SHA-256, and the state of the licence notice | CyberSkill |

- The build tool accepts only paths on its list. The list has no path for a file with third-party notices.
- The build tool refuses the domain `cyberskill.world` in each file, the licence notice included.
- The tool marks the licence state of a release as `placeholder` until a notice file is in the repository. That file needs a decision of Stephen with its SHA-256 (T-DIST01-11).

**Q3.** Does a customer need the notices of the third-party components in the archive, in the application or in another place? The archive has no place for them today.

**Q4.** Must the notice name an address of CyberSkill? The build tool refuses the company domain today.

## 5. What the application checks about a licence

This part is new since the brief of 2026-11-03. The old sentence "nothing in the application checks a licence" is no longer true for modules (D-070, REQ-DIST-10).

- CyberSkill issues one signed entitlement file for each installation. It holds the installation id, the names of the modules, an end time and a serial number (REQ-ENT-01).
- The application checks the file on the installation, with no connection to CyberSkill. With no file, SDD cannot be switched on. Only the core works.
- From 30 days before the end, the administrator sees a notice. At the end, SDD switches off. All records stay, and the administrator can still export them (REQ-ENT-04, REQ-ENT-05, AC-ENT-01).
- A restore onto a new database gives a new installation id. The old file does not work there, and the organization needs a new file from CyberSkill (AC-ENT-02).
- CyberSkill cannot switch off an installation from outside before the end time of its file.
- Payment is outside the application (REQ-ENT-01).
- The mechanism is built, but the public key and the signing tool do not exist yet. Each file is refused today.
- It is an open choice of Stephen if SDD needs a real entitlement file in 2026.12.1 (choice K3).

**Q5.** What must the terms say about the end of the file, the switch-off of SDD and the export after the end?

**Q6.** What must the terms say about the new file after a restore, for example during a recovery outside business hours?

## 6. Third-party components

The full list, with the version and the licence of each component, is [`third-party-components.md`](third-party-components.md). Its section 2 names the components with an unclear licence or with conditions on distribution. In short:

- The lock file of the application has 105 production packages: 63 MIT, 19 Apache-2.0, 14 with LGPL-3.0-or-later alone or together with other licences, 4 ISC, and one each under MIT-0, BSD-3-Clause, 0BSD and CC-BY-4.0. One is CyberSkill's own package, marked UNLICENSED.
- The 14 packages with LGPL parts are builds of the image libraries `sharp` and `libvips` for different systems. We expect that a Linux build of `libvips` is in a release archive. No archive was opened.
- Other licences with conditions: MPL-2.0 (`@vercel/og`, inside Next.js), MPL-1.1 (`cairo`, inside `libvips`), CC-BY-4.0 (`caniuse-lite`) and the SIL Open Font License (fonts of the design system).
- Some components have no licence text or no licence statement in the installed copy.

**Q7.** What do the LGPL parts ask of CyberSkill and of the customer, if they are in the archive? The installed application runs on Vercel, on the account of the customer.

**Q8.** Who confirms the final list against the archive of the customer build, and when?

## 7. The CyberSkill Design System

- The user interface uses CyberSkill's own package `@cyberskill/design`, version 3.3.2 (DEC-222, DEC-292). The application imports its style sheet.
- The package is marked UNLICENSED. It can be installed from the public npm registry. Its LICENSE file says that this gives no general right to use it or to distribute it.
- A written grant (`docs/consumer-grant.md` in the repository of the package) covers named CyberSkill products. SDD counts as a part of the listed product "CyberOS Agent Spine". The grant does not cover distribution to others (DEC-223). We did not read that document again for this version.
- The LICENSE file speaks of materials whose review of origin and distribution is pending. It does not name them.

**Q9.** Which document must permit the distribution of the compiled design system to a customer (DEC-223)?

**Q10.** Which materials have a review that is pending, and is one of them in the compiled styles?

## 8. Data, connections and responsibility

- The records, files and identities of the organization are in its own accounts. CyberSkill gets no telemetry, no records and no access (D-033, REQ-DIST-08).
- By default, the application makes no request to CyberSkill. Two requests exist that an administrator can switch on: a check for a newer release, and the fetch of a new entitlement file. They are off in a new installation. The fetch sends only the installation id and the serial number of the file (REQ-UPD-02, REQ-UPD-03). No address at CyberSkill serves them yet.
- A person can also send a note about an improvement to CyberSkill from their own browser, after a preview (REQ-DIST-08).
- Email notices are possible with the mail service of the organization. They hold the number of items that wait, and no text of a record (REQ-DAY-06).
- If an organization uses an AI provider, its text goes to that provider under its own contract. The application shows the conditions that it expects. CyberSkill cannot verify them (REQ-DIST-08).
- Backups, recovery and uptime are work of the organization that operates the installation (U-15). The application makes an export each 30 minutes into the file storage of the organization.
- For support, the operator can run a diagnostics command and send its result. It holds versions and results of checks, and no content of records (REQ-DIST-08).

**Q11.** Does CyberSkill have a role in data protection law when it issues an entitlement file, gets a note or reads diagnostics?

## 9. What the records say about the terms

- One set of terms is planned for SDD, the kit and the distribution of the design system (DEC-224).
- Not decided (U-11): the kind of licence, the price, the duration, the scope, changes by the customer, access to the source code, warranty, liability, response times of support, the law that applies, the end of the contract, and the data of the customer after it.
- Support is by email in business hours (D-035). The planned times for a published security correction are 7 days for a critical fault and 30 days for a high one (DEC-072). To install it is the act of the organization.
- The records say nothing about export control, sanctions or taxes on licence fees.
- DEC-299 permitted first drafts by an agent for the review of the lawyer. They are in this folder, dated 2026-11-27, and they are not in force. They are older than DEC-671 and than the facts of section 5. This brief does not change them.
- The records say that a lawyer is engaged (PRG-1779). They hold no reply of the lawyer to the drafts that we found.

**Q12.** Are the drafts of 2026-11-27 still useful as a base, now that each module needs an entitlement file and the first release holds the module SDD only?

## 10. What was not checked

- A signed release archive. The contents in section 4 come from the build tool and the code.
- The live settings on GitHub and the npm page of the design system.
- The grant and the notices in the repository of the design system. Only the installed package was read.
- The facts against a customer build, which does not exist yet.

## Sources in the repository

- `docs/product/baseline-v0.15.md`; `sdd/plan/adr/ADR-009-self-hosted-distribution.md`
- `sdd/specs/sdd-first-gui/spec.md`: REQ-DIST, REQ-ENT, REQ-UPD, REQ-DAY and REQ-VER
- `sdd/tasks/tasks.md`: T-DIST01-11, T-DIST01-12
- `sdd/records/decisions.md`: DEC-072, DEC-103, DEC-192, DEC-222 to DEC-225, DEC-284, DEC-288, DEC-289, DEC-292, DEC-299, DEC-305, DEC-603, DEC-664, DEC-671
- `sdd/tools/sdd_release.py`, `app/package-lock.json`, `app/installer/package-lock.json`
