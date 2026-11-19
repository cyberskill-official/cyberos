---
id: REV-SDD-020
title: Revision v0.20 — change manifest (the UX round, package candidate 1)
date: 2026-11-19
status: draft package for Gate 1 in one-person mode; not approved
derives_from: DEC-281 (2), DEC-239, DEC-248
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft)
branch: rev/ux-2026-11-19
---

# Revision v0.20 — the UX round (SDD-UX-01)

DEC-281 (2) puts a UX round before the frozen candidate of 1.0.0: the screens are to be understandable in structure,
flow and wording, not only style, on major 3 of `@cyberskill/design`. The earlier round (SDD-UI-01, revision v0.15)
restyled inside spec §13 and kept every word. This revision states what "understandable" means as requirements with
tests, and adds one work package, SDD-UX-01. It changes how screens are arranged and worded, not what the product
does (REQ-UI-06).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.12. §3 J-01: REQ-J01-06 (work queue that leads to the next step), REQ-J01-07 (first arrival). §13: REQ-UI-03 (one frame, one primary action, five sections, next step), REQ-UI-04 (the screens, their purpose and primary action), REQ-UI-05 (wording), REQ-UI-06 (nothing is removed, B), REQ-UI-07 (short journeys). §15: AC-66 to AC-72. §16: the "Decided for SPEC v0.12" paragraph. §17: one traceability row | DEC-281 (2) |
| `sdd/plan/plan.md` | version 0.17 (derives from spec v0.12). §6: rows UX-01 and 66 to 72 and their note. New §16: what changes, design system on major 3, the two declarations, glossary, work queue and its one migration, screens, measures, evidence | DEC-281 (2), DEC-239, DEC-248 |
| `sdd/tasks/tasks.md` | version 0.17. §1: row "v0.20 package". New §26 SDD-UX-01 with T-UX01-01 to -09 | DEC-281 (2) |

Not changed: `sdd/constitution.md` (v0.9), `sdd/plan/architecture.md`, `sdd/plan/adr/**`, the baselines, and every
existing requirement, criterion, plan row and task. Nothing under `app/` is touched by this package.

## 2. What a first-time member cannot find or understand today

Read from the pages at `impl/first-wave` cc71a29c and from the map in `docs/visual` (PRG-2137).

| Screen | Problem | Evidence |
|---|---|---|
| Every screen | No navigation except a breadcrumb and sign-out. The trail uses generic words, so it reads "Projects › Project › Draft › Discovery" | `app/src/ui/Shell.tsx` (`Shell`); crumbs `label: "Project"`, `"Draft"` in the discovery, package, revision and delivery pages |
| Sign-in, admission, pairing | Three screens, and none says which step is missing. Signed out is one sentence. "Not yet admitted" is a suffix on the email line of Home, above an empty project list. Pairing names a terminal command; the attestation hides in a fold titled "Attest … (tier T2)" | `Shell.tsx` `SignInPrompt`; `app/src/app/page.tsx` line 28; `devices/page.tsx`, `devices/DeviceActions.tsx` line 56 |
| Home | One line mixes account, admission state, two links and sign-out. The queue is a flat list; "last actions" shows operation names (`create draft`). With nothing waiting it says so and offers nothing to do. Workstation and administration are reachable only from here | `app/src/app/page.tsx` lines 28 to 46; `ui/ItemList.tsx` |
| Project | "Create package" sits in the "Discovery drafts" panel with two other unlabelled rows of fields. Packages are identified by a hash and "authorization: active". Coverage and capabilities are a line of links between two panels. Seven blocks, settings mixed with work | `projects/[projectId]/page.tsx`, `ProjectActions.tsx` |
| Draft and Discovery | Two screens for one draft, joined only by the trail; nothing leads from a finished draft to a package | `drafts/[draftId]/page.tsx`, `discovery/[conversationId]/page.tsx` |
| Package | The map counts 14 blocks, 12 with a panel title, in one order whatever the package's state: the new-revision form is open above deliveries and handoff even after approval. Titles carry rules: "Revisions (immutable; every edit is a new revision)", "Deliveries (submitted results — records, not acceptance)". The complete project archive export sits in the package's Authorization panel. The main journey comes back here at least three times | `packages/[packageId]/page.tsx`, `PackageActions.tsx` line 34 |
| Revision | Nine panels; Gate 1 is the seventh, after the rule-override panel. Nothing says what the revision waits for or on whom | `revisions/[revisionId]/page.tsx`, `RevisionActions.tsx` |
| Delivery | Every version is open in full, each with its own action rows named by one bold word ("Assess", "Finding") and buttons "Record", "Raise". Evidence and assessments are two tables over the same criteria. A role is named by its letter: "until S designates one" | `deliveries/[deliveryId]/page.tsx`, `ReviewActions.tsx` |
| Organization administration | Eleven panels in one column: daily work (admission, projects) between rare and risky acts (recovery mode, recovery import, seed load, owner handover) | `admin/page.tsx` |
| Home to a Gate 2 | Five clicks by browsing (the map's caption); the queue item exists but looks like any other line | `docs/visual/build_model.py` view `screens` |

## 3. Proposed information architecture

The table of spec REQ-UI-04 is the proposal: the same twelve screens at the same addresses, each with one purpose
and one primary action per viewer and state, with tabs inside Project, Package and Organization, and Draft and
Discovery as two tabs of one workspace. A frame on every screen gives My work, My workstation and Organization.

How the queue leads (REQ-J01-06): My work has three groups, *your turn*, *in progress* and *for your information*.
An item is one sentence starting with the act; one click opens the screen whose primary action is that act. The
package, revision and delivery screens each state the stage, the next step and who takes it (REQ-UI-03 (5)), so
nobody returns to the package screen to find out. One item is new: a package with approved work and no delivery
yet, shown to its project's members.

## 4. Wording rules

Spec REQ-UI-05, with the glossary in plan §16. In short: one term per thing with a sentence of explanation; gates
shown as "Plan approval (Gate 1)" and "Delivery acceptance (Gate 2)"; headings of at most five words with no
parenthesis; buttons that name act and object; hashes, identifiers and tier codes only in detail; an empty or
blocked state says who does what next. Names change on screen only, never in a record, an export or a route.

## 5. Requirement, criterion, test, task

| Requirement | Criterion | Plan §6 row | Tasks |
|---|---|---|---|
| REQ-J01-06 work queue | AC-66 | 66 | T-UX01-04 |
| REQ-J01-07 first arrival | AC-67 | 67 | T-UX01-03 |
| REQ-UI-03, REQ-UI-04 frame, primary action, screens | AC-68 | 68 | T-UX01-02, -03, -05 to -08 |
| REQ-UI-03 (5) next step | AC-69 | 69 | T-UX01-02, -06, -07 |
| REQ-UI-05 wording | AC-70 | 70 | T-UX01-02, -09 |
| REQ-UI-06 nothing removed | AC-71 | 71 | T-UX01-02, -09 |
| REQ-UI-07 short journeys | AC-72 | 72 | T-UX01-02, -09 |
| Design system on major 3 (plan §16) | AC-DIST-06, AC-45 kept | UX-01 | T-UX01-01 |

## 6. Facts checked (2026-11-19)

- `@cyberskill/design` on the npm registry (`npm view`): `latest` 3.3.2, published 2026-11-16, gitHead cc8e12ef,
  integrity `sha512-oBqmHB+ELUjO4z8nX8ZW5RS7iNlX+Q5g9e19QCbDi1JpKutR5BRpeMrZ7kq8DXONR44gVdOMeQCMtKwafimRTg==`,
  `license: UNLICENSED`, peer React 19 (the app has it). Major 3 lists eight more peer dependencies (plan §16).
  The app pins 2.8.0. **Not checked:** what major 3 renames or removes, whether Kim·steel is unchanged in it, and
  its build output against the release builder; T-UX01-01 does, and nothing was installed for this draft.
- Sizes: 12 pages, 3,140 lines of `.tsx` under `app/src/app` and `app/src/ui`; five journey smokes and one state
  check under `app/e2e`, all asserting on text and roles, so the rewording edits them (plan §16 "Evidence").
- The queue's sentences are written in SQL (`resume_view`, labels such as "Ready for your Gate 1 decision: "),
  hence the one read-only migration.
- No branch and no pull request of revision v0.19 exists (`git branch -a`, `gh pr list`, 2026-11-19 13:36 +07).

## 7. Choices that are the analyst's, not Stephen's

Each is in the package as written. Approving Gate 1 accepts them; any can be changed before it.

1. **The number v0.20.** The records already call the keys and applications revision "v0.19" (PRG-2135,
   `rev-v019-keys-apps`), so this one takes the next free number although it comes first. Other option: this is
   v0.19 and that one is renamed v0.20.
2. **Domain words are kept** (draft, package, revision, delivery), each explained in a sentence, and only the
   surrounding words change (plan §16 glossary). Other option: rename them, which also touches exports and guides.
3. **Screens stay in English.** A Vietnamese interface would be a new capability, not a rewording, and is not in
   this package. It can be asked as its own decision.
4. **The twelve addresses are kept** and the regrouping is done with tabs, so stored links keep working. Other
   option: new routes, fewer screens.
5. **The numbers**: at most five sections per screen or tab, five words per heading, twelve screen changes for the
   main journey, two openings of the package screen, one click from the queue to a gate and three by browsing.
   They come from counting the proposed layout (ten screen changes), with two spare. The before count is measured
   by T-UX01-02, not known today.
6. **One new queue item** (*in progress*: approved work with no delivery). It is a new reading of records members
   may already read, and it is the only thing a screen shows that it did not show before.
7. **One migration**, read-only view functions, so the queue's sentences leave SQL. Other option: reword the
   labels inside SQL, also a migration.
8. **The primary action per screen** (spec REQ-UI-04) and the glossary's replacements (plan §16).
9. **REQ-UI-06 is marked B**, as the statement of DEC-281 (2); the six other requirements are P.
10. **"Make a package from this draft"** sends the existing create-package request from the draft screen and
    opens the existing pre-filled revision form; the person still submits the revision. No new operation.
11. **The spec header still cites baseline v0.3 and constitution v0.8.** This revision restates neither; v0.19
    brings baseline v0.4.
12. **Stephen's own walk on the preview** before Gate 2 is in the phase close.

## 8. Revision v0.19 (keys and application shells)

Its package does not exist yet. It edits the same three files, so **v0.19 must be drafted on top of this
revision's package commit** (or rebased on it), taking spec v0.13, plan v0.18 and tasks v0.18, its criteria from
AC-73 and its tasks from §27. Its add-profile screen (`add-profile-screen`) and key screens follow REQ-UI-03 to
REQ-UI-05 and belong on the Organization screen's AI tab and the project's People and settings tab.

## 9. Open with Stephen after Gate 1, one at a time

- **The exact 3.x version** (decision row under DEC-239 and DEC-281). Proposed: 3.3.2, the registry's `latest`.
  Due before T-UX01-01.

## 10. Path to governing (one-person mode, REV-SDD-018 §3)

1. Stephen reads this annex and the diff: `git diff cc71a29c <package commit> -- sdd/specs sdd/plan/plan.md sdd/tasks`.
2. Gate 1 verdict by Stephen naming the package commit, scope SDD-UX-01, carrying the override tokens; the analyst
   records his words. No review by Demo is waited for.
3. The agent pushes the branch, opens the pull request and merges on the checks; Stephen tags `gate1-v020-<commit>`.
4. The decision row for the 3.x version; then an implementer session takes T-UX01-01 to -09 on one branch.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as
edited; that is expected for a package candidate.

## 11. Package candidate 1 (2026-11-19)

Commit `2c7592f557cc8386d7427feda009ae37d6355184` on `rev/ux-2026-11-19`, from `impl/first-wave` cc71a29c. Subject
SHA-256 at that commit (`git show <commit>:<path> | shasum -a 256`):

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` (v0.12) | `859b45a77a23807a4586af03ca487b39df3702202be644bfe9b80986e19428c7` |
| `sdd/plan/plan.md` (v0.17) | `525d3d8991e47eb074d85fe10aaf3fe928e273a22d42e66e7fc56702ef41706a` |
| `sdd/tasks/tasks.md` (v0.17) | `4d3fd1d65aadbd4973e9b1e7435c3e998a99ecf7c7f4abce396cc95551895123` |
| `sdd/constitution.md` (unchanged, v0.9) | `495add14399ef478eea8f271496dc5f2d19717903ea11087605935df036d1453` |
| `sdd/plan/architecture.md` (unchanged) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |

No agent pre-review round was run on this candidate.
