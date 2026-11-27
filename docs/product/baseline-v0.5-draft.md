---
id: BASELINE-SDD-001
version: 0.5
status: draft — inputs U-23 to U-30 answered by Stephen Cheng 2026-11-27 (DEC-308, DEC-309); merged full text in baseline-v0.5.md, not accepted
derives_from: v0.4 accepted subject sha256 1649ec0edfcd48a824e30d352bc5bf20560de776a72cb5265a9eedb93f977f52 (docs/product/baseline-v0.4.md, DEC-289)
revision_scope: DEC-301 — the "first day" usability round before 1.0.0; DEC-305 — release names by year, month and build; DEC-308 — review rules that follow the number of people on a project
open_item: baseline-v05-first-day (DEC-301; owner Claude for the draft, Stephen for the answers and acceptance)
owner: Stephen Cheng
prepared: 2026-11-27 (Claude, analyst)
merged_text: docs/product/baseline-v0.5.md
---

# CyberOS Product Baseline v0.5 — first-day, release-name and team-size deltas (draft)

**What this is.** v0.5 = accepted v0.4 plus the additive deltas below, the same pattern as v0.3 and v0.4. No sentence of
v0.4 is removed. Stephen answered U-23 to U-30 (DEC-308, DEC-309); the merged full text is made in `docs/product/baseline-v0.5.md`,
with the byte count and SHA-256 of its subject in its header; Stephen accepts it by a statement naming that SHA-256.
Accepting v0.5 is not Gate 1 and authorizes no implementation, provisioning, spending, release, push or deployment.

**Source labels** as in v0.3 and v0.4: **H** recorded decision, **U** input answered by Stephen, **P** proposal of this
draft.

## 1. Why a revision is needed

- **H — DEC-301 (2026-11-27):** a "first day" round is one of the updates before 1.0.0. A new person of any role can
  see what they are, what waits on them and what to do next by looking at the screen. A guided tour is the last resort.
  Stephen's words: the current UI is too complicated even for him, and a new user must be able to use it from day one
  by looking.
- **The last UX round arranged and worded the screens; it added nothing** (SDD-UX-01, DEC-291, DEC-297, DEC-298; spec
  REQ-UI-06: "changes how screens are arranged and worded, not what the product does"). A notice, a help page, a
  first-run panel and an example are new behavior, so they need a baseline change and their own revision.
- **v0.4 says nothing about notices, help or onboarding.** Its only related line is the non-goal "push notifications"
  for the macOS and iOS applications (D-037). Nothing in v0.4 or the spec excludes or provides email.

What the code shows today (read 2026-11-27 on `analyst/first-day-2026-11-27`, `app/` at the SDD-UX-01 delivery):

| Fact | Where |
|---|---|
| No message reaches a person about their work. The only outgoing message is the operators' alert: function log, plus an optional chat webhook (`ALERT_WEBHOOK_URL`) for failed scheduled jobs | `app/src/ops/alerts.ts`; operator guide §2 |
| No mail path exists. No mail library or provider in `package.json`; no SMTP in the installer's configuration. Supabase Auth's mailer sends sign-up, magic-link and invite mails only, and sends none here because sign-in is Google only (D-015, U-10 A) | `app/package.json`, `app/installer/config.mjs`, `app/supabase/config.toml` |
| One home screen, My work, for every role: 17 kinds of item in three groups. Its project list names only "where you are the project approver"; it never says that a person is the evidence reviewer, a reviewer or the organization owner | `app/src/app/page.tsx`, `app/src/ui/steps.ts` (`QUEUE_KINDS`) |
| 12 screens and 15 tabs: project 5 (Work, Capabilities and releases, Coverage, People and settings, Records), package 4, draft 2, Organization 4. Every member sees every tab | `app/src/ui/Tabs.tsx`, package and admin pages |
| The glossary exists only in code. `TERMS` declares 19 terms, each with one sentence, and the wording check reads it; only the "My work" sentence is shown on a screen. There is no help link, help page, tour or first-run checklist | `app/src/ui/terms.ts`, `tests/ui/wording.test.ts`, `e2e/support/wording.ts` |
| The role guides (`docs/guide/*.md`) and the journey picture (`docs/visual/cyberos-sdd.html`, 2.6 MB, drawn with umlimator) describe CyberOS's own repository and people. Neither is shipped: the release carries only `guide/operator.md`, and its builder fails on any CyberSkill value (deny-list in `sdd/tools/sdd_release.py`; the picture and `reviewer.md` contain one) | `sdd/tools/sdd_release.py` lines 60, 91 |
| One stage, "Approved, being built", covers everything from Gate 1 to the first delivery. The package's Work tab holds the handoff export and progress reports, but the stage line and My work do not say whether a handoff was exported or what progress was reported | `app/src/ui/steps.ts` (`STAGES.work`), package page Work tab |
| The design system 3.3.2 offers empty state, alert, popover, tooltip, drawer, stepper and toast, as CSS classes and React components. It has no tour or coach mark. The app uses its CSS only (`styles.css`, `cs-button`, `cs-card`), with native `details` for expandable parts | `node_modules/@cyberskill/design/dist`, `app/src/app/layout.tsx` |
| A step counter and a first-arrival walk already exist (REQ-UI-07, AC-72; `walk_first_arrival`) | `app/e2e/support/steps.ts`, `app/e2e/walk_first_arrival.smoke.spec.ts` |
| No project or record can be deleted. Decisions are immutable and hash-chained in the decision journal; the 30-minute logical export writes every table | schema snapshot (`create_project` only), `app/src/ops/journal.ts` |

**Why a small team gets blocked.** The baseline requires one separation: another member reviews the approver's own
contribution (D-006, U-06 A). The product adds a second, at spec level: the evidence reviewer is a member who is not
the approver, never a declared contributor and never the submitter of the delivery assessed, designated by S only
(spec §2 actor E, REQ-ACC-07; DEC-067, DEC-068, DEC-073). So the whole loop without an override needs three people:
an approver, a member who writes and submits, and an evidence reviewer. With two people, it passes without an override
only when the approver writes and submits everything and the other person reviews and assesses; once the other person
writes or submits, Gate 2 needs a recorded GOD override of C-12, which stands in for every evidence blocker, missing
assessments included (Gate 1 honours C-10 and C-11, Gate 2 honours C-11 and C-12; REQ-J05-09). With one person, Gate 2
cannot pass at all: the only member is the approver and must be declared on the delivery, so Gate 2 needs an override
of C-11 (no other member's review) and of C-12 (no assessments), and `gate2_accept` takes one override (`p_override`). This is a product rule, not
CyberOS's constitution: CyberOS's own one-person mode (DEC-283) names these overrides in its verdict rows in the
repository's records, where one row can name several. No screen says any of this before a person is blocked. DEC-308
(below) answers it with a rule.

- **H — DEC-305 (2026-11-27):** releases are no longer numbered major.minor.patch. A release is named by the year and
  month it is published and a build number that only counts up, for example "2027 Jan build 1", written `2027.1.1`.
  v0.4's D-035 says "semantic versions" and its support window counts "minor versions" (U-13 B), so both need a clause.
- **H — DEC-308 (2026-11-27):** in 1.0.0 the review rules follow the number of people on a project, so SDD serves one
  person and a team alike. Both gates stay in every case. One person: the same person approves and accepts, an
  independent review (an agent's or an outside person's) is attached as evidence before acceptance, and every verdict
  and export says that no second person reviewed. Two people: the other person reviews and assesses. Three or more: the
  full separation of today. The rule applies by itself as people join; the owner can require full separation for the
  organization. Stephen asked whether SDD can serve one-person companies as well as teams. This answers U-26 in place
  of its options; U-29 A then asks the independent review before both gates (DEC-309). It changes who must be a
  different person at a gate, which the v0.3 non-goal "any change to the gates" keeps out of 1.0, so it comes with its
  own decision row (D-045) and a clause on that non-goal. It authorizes no implementation by itself.

## 2. New decision rows (§2)

| ID | Recorded choice | Boundary or trade-off |
|---|---|---|
| D-038 | **First-day use**: a newly admitted person of any role, signed in for the first time, can tell from the screen alone which role they hold in each project, what waits on them and what to click next. Fewer things on screen per role comes first, explanation second, a guided tour last (DEC-301) | No capability is removed and no permission, gate or record changes. No tour in 1.0.0 unless the first-session walk (AC-DAY-09) still fails after one round of fixes; then Stephen decides |
| D-039 | **First-run panel and arrangement by role**: My work shows, per project, the person's roles in words with one sentence each and their next step; per role, the tabs and sections a role does not use on day one are collapsed behind one control on the same screen (U-25) | Derived from records the person may already read; nothing new is stored for it. Every address and every act stays reachable, one click away at most |
| D-040 | **Turn notices**: every signed-in screen shows how many items wait on the person. A content-free email also tells a person that something new waits on them, through the installation's own mail provider, off until the operator configures it (U-23 B) | A notice never carries record content and never acts. A failed notice blocks nothing. Each person can turn email off. No push notification in the applications (D-037 unchanged) |
| D-041 | **In-app help**: a help page reached from every signed-in screen holds the glossary, the journey picture (the nine stages and who acts at each) and what each role does. It is built from the same declarations the screens use, and ships in the release | No link to repository documents and no CyberSkill value (D-028). The role guides and the umlimator picture stay repository documents |
| D-042 | **Practice**: a way to see the whole journey without doing real work: an example shown read-only that is never a record (U-24 A) | Nothing is seeded into an installation; the example holds no approval, acceptance or other decision as a record (D-018) |
| D-043 | **Small teams, said on screen**: where S names an approver or evidence reviewer and on a project's People tab, the screen states which case of D-045 the project's current members make (one person, two people, three or more, or full separation required by the organization), what each gate then needs and who does it, and lists each package whose case is higher, with the reason; a blocked gate names the rule and who can clear it (U-26, answered by D-045) | Generated from the same declaration of the cases that the gates use; adds no rule of its own. A GOD override is no longer the only path for a small team; it stays for exceptions |
| D-044 | **Release names**: a release is named by the year and the month its first candidate was built (proposal 12; DEC-305 says the month it is published, Stephen to confirm) and a build number, written as three whole numbers `YEAR.MONTH.BUILD` with no leading zero (`2027.1.1`, read "2027 Jan build 1"). The build number counts up by one with every release of that module and never restarts (DEC-305) | The name says when and in which order, not whether a release needs action; every release's notes say that in their first line (P). The three-number form is what packaging tools accept and sort. Each module (the SDD application, the kit, the shells) has its own counter (P, reading DEC-302's separate modules) |
| D-045 | **Review rules follow the team's size**: at each gate, the number of people on the project decides which roles must be different people. One person: that person approves at Gate 1 once an independent review (an agent's, or a person's from outside the project) of the exact revision is attached, records the assessments, and accepts at Gate 2 once an independent review of the exact delivery version is attached (U-29 A). Two people: the person who is not the approver reviews the approver's contribution and assesses the evidence, also when they contributed or submitted. Three or more: the separation of today. The case follows the people with no act; S can require full separation for the whole organization (DEC-308) | Both gates, exact subjects, attribution, every criterion satisfied, no open blocking finding, scope, generated scope and ordering stay in every case. The case is a label recorded on the verdict, not a GOD override; the override stays for exceptions. A one- or two-person verdict carries less review than full separation, and every verdict, screen and export says so |

**Qualifying clauses appended (the v0.4 text stays):**

- **D-035:** "semantic versions" reads as the release names of D-044, and the distribution text of §6 gains the
  subsection "Release names and support — v0.5" (§3 of this draft, §6 of the merged text). The support window of
  U-13 B, counted in minor versions, reads by U-28 A: every fix, security fixes included, ships in the newest build; a
  build is supported while the month it was published is the current or the previous calendar month, and the newest
  build is always supported; its customer upgrades to the newest build to receive a fix. Tags stay with the holder
  Stephen names (DEC-112).
- **"The latest two minor versions" wherever v0.4 says it** (the D-030 row, the §6 Upgrade "Answered" text, the §6
  licence paragraph, U-13 and R-14's "two-version window"): read by U-28 A and the window of the D-035 clause; "with
  security fixes on both" no longer applies. Support is a contractual promise and has no test criterion. **AC-DIST-04:**
  "each supported earlier version" reads as each build in that window, each upgrading directly to the newest build.

- **D-018:** the practice of D-042 loads no record into an installation as fact; an example is not a record, and no
  approval, acceptance or other decision is seeded.
- **D-029:** a mail provider for D-040's email is an optional third account of the customer, beside its Supabase and
  Vercel projects. Its values (server or API address, credential, sender address) are asked for and verified like the
  others, with no CyberSkill default and no default sender.
- **D-033:** with email notices on, the recipient's address and a content-free message go to the installation's own
  mail provider account. Nothing goes to CyberSkill, and no record content leaves the installation in a notice.
- **D-037 and the non-goal "push notifications":** unchanged. The applications show D-040's in-app count as the browser
  does; an email notice is not a push notification.
- **§8 exclusions, one sentence:** under v0.5 a notice that something waits on a person is in scope; it carries no
  record content and never decides or changes anything (D-040).
- **AC-DIST-07:** with email notices on, the configured mail provider is the only host added to the capture; still no
  CyberSkill host.

For D-045 (the v0.4 text stays):

- **D-006, and U-06 A (its §2 row and its §10 paragraph):** "another project member" applies on a project of two or
  more people (D-045); on a project of two, it is the person who is not the approver. On a project of one person there
  is no other member: before each gate the independent review of D-045 is attached in the other member's place
  (U-29 A); it is the one-person form of the own-contribution review. Attribution is required in every case, and
  missing attribution still blocks.
- **§3 roles paragraph** ("reviewers also require membership") **and D-013** ("including reviewers"): the independent
  reviewer of D-045 is not a project reviewer. They get no account or membership and read nothing in SDD. Handing them
  the work is the person's own export (the task bundle), under v0.4 §8's rule for external agents, and the person
  attaches their report.
- **§3 U-04 paragraph** ("Both human gates and own-contribution review remain unchanged except by a recorded GOD
  override (D-026)") **and §6 D-027 "Does not change"** ("The two human gates, own-contribution review (D-006, U-06) …
  apply unchanged inside every installation"): both read with D-045. Who gives the own-contribution review follows the
  number of people on the project, in every installation; otherwise only a recorded GOD override changes them.
- **D-014, J-01 and AC-03** (approvers manage already-admitted project members): except a removal that would lower the
  case the project's current members make, which is S's act (D-045, proposal 23); S acts on the project identifier
  without membership or content access, as for appointments (§3).
- **§4 Gate 1 paragraph:** on a one-person project the approver approves their own content without another member's
  review, once an independent review of the exact revision is attached (U-29 A), and the verdict records the
  one-person label (D-045). The rest of the paragraph stands.
- **§4 Gate 2 paragraph and J-05:** the own-contribution review reads as in the D-006 clause. The "satisfied
  assessment" is recorded, on a one-person project, by the approver; on a two-person project, by the person who is not
  the approver, also when that person contributed or submitted; on three or more, as the specification states today.
  "No waiver route other than a recorded GOD override" stands: D-045 waives no condition, it says who meets each one.
- **§4 generated-scope paragraph** ("independently assessed checks"): on a two-person project the person who is not
  the approver assesses them, also when they created the run; on a one-person project the approver does, and the
  independent review of D-045 covers the delivery, its proof included.
- **AC-10:** "another member's recorded review" applies on projects of two or more people; on a one-person project the
  criterion is met before each gate by the independent review of D-045 of that gate's exact subject (U-29 A,
  AC-TEAM-01).
- **Non-goal "Any change to the gates, GOD integrity limits, Spec-as-Source staging or the kit-only path":** one part
  is lifted for 1.0, who must be a different person at a gate, which D-045 makes follow the number of people on the
  project. The rest stays a non-goal: the two gates, their subjects and order, their conditions (criteria, evidence,
  blocking findings, attribution, scope, generated scope), the GOD integrity limits, Spec-as-Source staging and the
  kit-only path.

## 3. Subsections for the merged text: "First-day use — v0.5 (D-038 to D-043)", at the end of §3; "Review rules by team size — v0.5 (D-045)", at the end of §4, after the Gate 2 paragraphs; "Release names and support — v0.5 (D-044)", at the end of §6, after the distribution and v0.4 subsections

**H — DEC-301 (2026-11-27).** A new person of any role uses SDD from the first day by looking at the screen; a guided
tour is the last resort.

### Arrangement by role and first run (D-038, D-039)

**Adds.**

- My work opens with a first-run panel. For each of the person's projects it names their roles in words (member,
  project approver, evidence reviewer, reviewer of the approver's work), one sentence per role taken from the glossary,
  who holds the other roles, and the person's next step: the first item of their turn, or that nothing waits. For the
  organization owner it lists the setup steps still open, each from records: people waiting for admission, no project
  yet, a project without an approver, or of two or more people (D-045) without an evidence reviewer. The panel is
  open while the person has no recorded action in that project and collapsed after, never gone.
- Per role, what a role does not use on day one is collapsed behind one "More" control on the same screen (U-25 A).
  The starting table, P, for the plan to confirm against the walk:

  | Role | Shown up front | Behind "More" |
  |---|---|---|
  | Member | My work; project Work; draft Write (and Discover when AI is on); package Plan, Work, Deliveries; revision; delivery | Capabilities and releases, Coverage, Records, package History; My workstation when no workstation profile is enabled in any of the person's projects |
  | Project approver | Member's, plus People and settings, and the decision on revision and delivery | Capabilities and releases, Coverage |
  | Evidence reviewer | Member's; on a delivery, the assessments first | as Member |
  | Project approver of a one-person project (D-045) | Approver's, plus the assessments first on a delivery and the independent-review form before each gate | as Project approver |
  | Organization owner | Organization People and Projects | Organization AI and Maintenance, until a profile or a maintenance task exists |
  | GOD holder | Unchanged: the override control stays in the detail where the gate is blocked | — |

- During the stage "Approved, being built" the stage line and My work also say the latest handoff export (when, by
  whom) and the latest progress report (status, by whom, when), or that no handoff was exported yet. Read from records
  that exist today; the nine stages stay as they are.

**Does not change.** Every address answers as before; every act can be taken by the same people; no permission,
protected operation, record or stored value changes by this arrangement (spec REQ-UI-06 carried over); what D-045
changes is its own. The stage function stays the one
source of stage and next step (DEC-248).

**Remains open.** The exact collapse per screen is plan work, checked by the first-session walk.

### Turn notices (D-040)

**Adds.**

- The frame of every signed-in screen shows the number of items in the person's turn beside My work, and the browser
  tab's title carries it, so a person who keeps the app open sees new work without reloading My work.
- A scheduled job sends one email to a person when the number of items in their turn has grown since the last notice,
  at most once an hour (U-23 B). The message names the organization, says how many things wait, and links to My
  work. It names no project, package, draft, delivery or person.
- Email is off until the operator configures a mail provider with the installer; the installer verifies it with one
  test message to an address the operator gives. Each person can turn email off for themselves on My work.
- Each notice sent or failed is recorded (recipient, time, count, outcome) for the operator's diagnosis; the record
  holds no content. It is an organization-level record, in no project archive or task bundle. A failed send also raises
  the operators' alert.

**Does not change.** My work stays the place where work is found and opened; a notice never links past it. The
operators' alert path stays as it is and carries no work items. D-033: no CyberSkill host.

**Remains open.** SMTP (one new dependency) or one provider's HTTPS interface (no dependency, one provider) is a plan
choice. Notices go at most hourly (U-23 B); a longer interval is a plan choice.

### In-app help (D-041)

**Adds.**

- A "Help" link in the frame of every signed-in screen opens one help page with three parts: the glossary (every term
  of the declared list with its sentence), the journey (the nine stages in order, who acts at each, as a plain stepper
  drawn in HTML and CSS) and the roles (what each does and on which screens).
- Each part is generated from the declarations the screens already use (`TERMS`, `STAGES`, `QUEUE_KINDS`,
  `PRIMARY_ACTIONS`), so help cannot say something the screens do not.
- The stage line on the package, revision and delivery screens links to the journey with the current stage marked.
- A screen's first use of a glossary term links to its entry, which completes what spec REQ-UI-05 (1) already asks.

**Does not change.** Screens stay in English (REQ-UI-05). The repository's role guides and journey picture stay where
they are and are not shipped.

**Remains open.** Whether help is also reachable signed out. Proposed: no, the sign-in screen keeps its one action
(REQ-J01-07).

### Practice (D-042)

**Adds.** The help page's journey offers an example package: a fixed sample shown read-only at each of the
nine stages, as each role would see it, every view marked "Example, not a record". It sends no request that writes,
is in no table, export, archive or journal, and needs no other person (U-24 A).

**Does not change.** D-018: nothing is loaded as fact. Real practice on a real installation stays possible as today,
by S creating a project for it; its records are real and stay.

### Small teams, said on screen (D-043)

**Adds.** Where S names a project's approver or evidence reviewer, and on the project's People tab, one statement of
the case of D-045 that the current members make: how many people count, the case, and what each gate needs and from
whom. Below it, each package whose case is higher (because people who left still count for it) is listed with its case
and the reason. For one person: you approve and accept your own work, attach an independent review before each gate,
and every verdict says that no second person reviewed. For two: who reviews and who assesses. For three or more: the
separation of roles. With the organization's setting on: that S requires full separation. A gate blocked by one of these rules says which rule
and who can clear it, in plain words.

**Does not change.** The statement comes from the declaration of the cases that the gates use (DEC-248) and adds no
rule. The GOD integrity limits (D-026).

### Review rules by team size (D-045)

**H — DEC-308 (2026-11-27).** The review rules follow the number of people on a project. Both gates stay in every case.

**Who counts.** The case is decided per package. For a package at a gate, the people on the project are the distinct
humans who:

- were members of the project at any time since the package was created, whether or not they still are (U-30 A,
  widened by proposal 14).
  The approver and the evidence reviewer are members, so they count. S and a GOD holder count only when they are or were
  members, once each, like anyone else;
- or are declared on any revision or delivery of the package (contributor or operator), member or not. A revision's
  contributor needs only to be admitted today (`declare_contribution`), so this rule is what makes them count.

Never counted: an agent or tool, a person never a member and never declared (the independent reviewer of a one-person
project included). A person counted after their membership ended cannot act; the gate then waits until they are a
member again, another member takes their part as the case then requires, or a GOD override stands in, as today. Removing people never lowers
the case of a package that already exists.

**Removing people (P, Stephen to confirm).** A removal that would lower the case the project's current members make
(three or more to two, two to one) is S's act, whether or not the organization's setting is on. The approver's attempt
is refused with a plain message naming S. Other removals stay as today.

**What each gate needs.** Every condition of today stays: the current approver decides, on the exact subject, with
attribution declared, every criterion satisfied by an assessment, no open blocking finding, scope, the generated-scope
statement, and ordering. What changes is only who must be a different person:

| Case | Gate 1 (approve the plan) | Gate 2 (accept the delivery) |
|---|---|---|
| One person | The approver approves their own revision with no other member's review, once an independent review of the exact revision is attached (U-29 A) | The approver records the assessments and any regeneration proof, also of a run they created, with no designation as evidence reviewer. An independent review of the exact delivery version is attached before acceptance |
| Two people | As today: when the approver contributed, the other person reviews the exact revision | The other person, designated evidence reviewer by S as today, records the assessments and proofs, also when they contributed, submitted or created the run. When the approver contributed, the other person also reviews the exact delivery version. The approver never assesses |
| Three or more | As today | As today: the evidence reviewer is not the approver, a contributor, the submitter or the run's creator |

In the two-person case the "other person" is the counted person who is not the approver. If that person is not a
current member, or no evidence reviewer is designated, the gate is blocked and names who clears it (S designates;
missing assessments block as today, REQ-ACC-07).

**The independent review.** A record of its own, bound to the digest of the exact revision before Gate 1 or the
exact delivery version before Gate 2 (U-29 A), recorded by the one person. It holds: the reviewer's kind (agent or
person); their identity (for an agent, the tool and model as the tool reports them; for a person, their name and organization); what was examined; and the
review's report as an attached file with its SHA-256. SDD checks that it exists, names the exact subject and has every
field filled. It also refuses one that names the acting person (their account, name or address); that is a guard
against slips, easy to get round, and not a control. The controls are the label on the verdict and the hashed report.
SDD never judges its content, as it never certifies an uploaded report (D-009). DEC-308 says "attached as evidence";
it is not an evidence item, because an evidence item is part of the submitted version's digest and adding one would make
a new version (P, Stephen to confirm).

The independent review is the one-person form of the own-contribution review (C-11) at both gates. A missing one is a
C-11 condition of the gate where it is missing, and a GOD override of C-11 on that exact subject stands in for it, as
Gate 1 and Gate 2 already honour (REQ-J05-09). It raises no C-12 blocker, so one override suffices. No rule is added to
the override list.

**When the case is decided.** At each gate, when the verdict is recorded, under the same lock as today's checks, by one
function that the gate, the People tab and every view call (DEC-248). A record made before the gate is checked again
against the case then: when people joined and the case rose, an assessment, review or proof the new case does not
allow is a blocker, recorded again by the right person, as the approver's own assessment already is today
(REC-AUDIT-005 H8). Nothing about the case is stored on the project, so a project moving from one case to another needs
no act.

**The label.** Each gate verdict records its case (one person, two people, full separation), the people counted, and
whether the organization's setting required full separation; a one-person verdict also names its independent review,
or the C-11 override that stood in for it.
It is part of the immutable verdict and of its journal entry. The label states, per gate, only what happened:

- one-person verdict, either gate: "One person: no second person reviewed", with the independent reviewer's identity
  or the C-11 override that stood in for the review;
- two-person Gate 2 verdict: "Two people: assessed by <name>", plus "reviewed by <name>" only when a review was
  recorded;
- two-person Gate 1 verdict: "Two people: reviewed by <name>" when a review was recorded; no label when Gate 1 ran
  exactly as in full separation (the approver did not contribute).

The stage line, the package history, My work's decision items and every export (complete project archive, task bundle,
trace) show these labels; each export also counts the one- and two-person verdicts in its first lines. The complete
project archive and the trace carry each independent-review record, its report listed by SHA-256 and marked missing,
as every attachment is (the archive carries no object bytes, migration 0102). A full-separation verdict shows nothing
new. The label is not an override: it is not counted with overrides and needs no GOD holder.

**The organization's setting.** "Require full separation", set by S only on the organization screen, off by default.
When on, every project uses the full-separation case whatever its size: a gate passes where today's single override
suffices, a project of fewer than three people cannot pass a gate that needs two overrides, and a one-person project
cannot pass Gate 2 at all (§1). No second override is added. Each change is recorded with actor and time and keeps an
effective-time history; it governs the verdicts recorded after it, and a recorded verdict keeps its label.

**Does not change.** The two gates and their conditions, attribution (U-06 A), the GOD role and its limits (D-026), the
override list, S's designation of the evidence reviewer (DEC-073), and every rule on a project of three or more people
with the setting off.

**Remains open.** The exact place of the setting and of the independent-review form are plan work.

### Release names and support (D-044, D-035 clause)

**H — DEC-305 (2026-11-27); U-28 A (DEC-309).** A release of the SDD application, the kit or an application shell is
named `YEAR.MONTH.BUILD`, three whole numbers with no leading zero, read "2027 Jan build 1" for `2027.1.1`. YEAR.MONTH is
the month the release's first candidate was built (proposal 12; DEC-305 says the month it is published, Stephen to
confirm). BUILD counts up by one with every release of that module and never restarts; each module has its own counter,
starting at 1 (P). A candidate is `YEAR.MONTH.BUILD-candidate.N` (DEC-247). The design system keeps semantic versions.
"1.0.0" stays the milestone's name (DEC-220); existing tags are not renamed. The first line of every release's notes
says whether the operator must act before or after upgrading, and why (P).

**Support (U-28 A).** Every fix, security fixes included, ships in the newest build; nothing is back-ported. A build is
supported while the month it was published is the current or the previous calendar month, and the newest build is
always supported; its customer upgrades to the newest build to receive a fix, and every supported build upgrades directly to the newest. Support is contractual and has no test
criterion. The security deadlines of §6 (DEC-072) stay measured to a published release.

**Does not change.** Upgrades stay customer-authorized, forward-only and guarded (D-030); tags stay with the holder
Stephen names (DEC-112).

## 4. Inputs for Stephen (§10)

One question per reply; each has a recommendation.

| ID | Question | Options (main trade-off) | Recommendation |
|---|---|---|---|
| U-23 | How does a person learn that something waits on them when the app is closed? | **A** In-app only: the count in the frame and the tab title. Nothing leaves the installation, no new account; a person still has to open the app. **B** A plus a content-free email through the installation's own mail provider, off until the operator configures it, at most hourly, each person can turn it off. Reaches people who are not looking; adds a third account, a secret, a scheduled job, a sent-notice record and the recipient's address at the provider. **C** A plus a post to a team chat webhook, like the operators' alerts. Cheapest outside channel; one channel for everyone, so it names people in front of members of other projects | **B**; if the round had to shrink, email could move to a later release. **Answered: B as recommended, Stephen 2026-11-27** |
| U-24 | How does a newcomer practise? | **A** A read-only example package in the help, shown at every stage as each role sees it. No record, no export, no other person needed; teaches by looking, not by doing. **B** A practice project S creates in the installation, marked on every screen. Teaches by doing; its decisions are real, immutable records in the journal, exports and archives forever, and it needs the same separate people as real work. **C** Practice in a separate preview installation (D-017). Real flows, isolated; each customer runs a second installation | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-25 | What happens to tabs and sections a role does not use on day one? | **A** Collapse them behind one "More" control on the same screen; every address and act stays one click away. **B** Hide them by role, reachable only by address. Cleanest screen; a person who gains a role must know where to look, and it comes close to removing a capability. **C** Hide nothing; rely on the first-run panel and help. Least work; the screens stay as complex as they are | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-26 | What does SDD do for a team too small for the separate roles? | **A** Say it: state the rules where roles are named and on the People tab, and name who clears a blocked gate. No rule changes; a one- or two-person team still records a GOD override at each gate. **B** Relax the evidence-reviewer rule on projects S marks as small, letting the approver assess. Fewer overrides; changes DEC-068 and a Gate 2 condition, which v0.3's non-goals keep out of 1.0, so it needs its own decision and clause | **A** was recommended. **Answered: the rules follow the team's size (D-045), Stephen 2026-11-27, DEC-308.** Options A and B are kept as what was offered; D-045 replaces both |
| U-27 | Who does the first-session walk that decides "usable by looking"? | **A** People new to SDD, one per role (member, project approver, evidence reviewer, and an organization owner on a fresh installation), each given a sign-in and one sentence of task, no guides, observed. Real evidence; needs three or four people for about an hour each. **B** Stephen and Demo walk as if new. Easy to arrange; they know the product, so it proves little. **C** The automated walks only. Repeatable; a script already knows where to click | **A**, with the automated walks kept as the regression check (AC-DAY-08). **Answered: A as recommended, Stephen 2026-11-27** |
| U-28 | What is supported, now that there are no minor versions? | **A** Fixes ship only in the newest build; a customer on any build of the last two months gets support and is asked to upgrade for a fix. One line of releases and no back-porting; a customer must upgrade to get a security fix. **B** The newest build of each of the last two months gets security fixes. Closest to U-13 B; needs a second line of releases, which a build number that only counts up cannot name cleanly. **C** The latest build only. Simplest; a customer one build behind is unsupported | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-29 | On a one-person project, is an independent review also attached before Gate 1? | **A** Yes, before both gates. Matches D-006, which asks a second look at the plan as at the delivery, and CyberOS's own agent review of each revision package; one more step before each plan approval. **B** Before Gate 2 only, as DEC-308 words it. Less friction; a plan is approved by its only author with no second look, and its errors surface at delivery, later and dearer | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-30 | Does a person who leaves still count for the work they were part of? | **A** Yes: a person who was a member when the subject was made ready or submitted, or who contributed, submitted, reviewed or assessed in the package, counts for that package after leaving. Removing people cannot loosen a gate in flight; a real departure leaves that gate waiting for a returning or new person, or a GOD override. **B** Only current members count. Simplest, no gate waits; S can loosen a pending gate by removing a member, which only the label and the membership history show | **A**. **Answered: A as recommended, Stephen 2026-11-27** |

## 5. Proposals of this draft (P), Stephen's to change before acceptance

1. Content-free notices: no title or text of any record in a message (D-040).
2. Help, the first-run panel and the example are generated from the existing declarations, not written as separate
   text, so they cannot drift from the screens (D-041; DEC-248).
3. No new stored state for "first run": the panel follows from whether the person has a recorded action in the project.
   Nothing is kept on a device, which keeps AC-APP-03.
4. The design system's CSS for alert, empty state and stepper, with native `details` for collapse; no new dependency
   for the screens, no React components of the design system and their peer dependencies.
5. No guided tour or coach marks in 1.0.0; the design system has none, and DEC-301 makes it the last resort (D-038).
6. Help is for signed-in people only.
7. Stage and nine stages unchanged; the "being built" stage only gains the latest handoff and progress (§3).
8. The small-team statement is text and a clearer refusal, generated from the declaration of D-045's cases (D-043);
   the rule itself is D-045's (U-26, DEC-308).
9. Lows of the last UX walk that this round closes, because it touches the same screens (PRG-2227,
   `ux01-walk-lows`): "Save stays primary after the first save" (the primary action names the next step),
   "queue tie" (which tied item is first in the turn), "stage before the delivery review" (the stage line), and "S
   designates" (a role named by its letter, held on screen by DEC-296 until the December review; this round takes it
   only if Stephen lets the pinned tests change). Not taken: "policy prefill v0.7" and the spacing nits.
10. D-044 covers the releases of the SDD application, the kit and the application shells (their shown version;
    Apple's build field takes the build number). The design system `@cyberskill/design` keeps its own semantic
    versions: other code depends on it by version range, where the major number does real work.
11. "1.0.0" stays in the records and the approved subject as the name of the milestone (DEC-220); the release that
    reaches it is published under its D-044 name. Existing tags are not renamed; the new names sort above all of them.
12. A release candidate is `YEAR.MONTH.BUILD-candidate.N`, as today (DEC-247). The name is set when the first
    candidate is built and does not change if the release is published in a later month, because the tested candidate
    must be the released artifact and cannot be renamed at publication. This differs from DEC-305's wording ("the
    month it is published"); Stephen to confirm at acceptance.
13. Each module's counter starts at 1.
14. Who counts (D-045, U-30 A): every person who was a member at any time since the package was created, plus every
    human declared on any of its revisions or deliveries, member or not. Agents and the outside independent reviewer
    never count; S and a GOD holder count only as members. This is wider than U-30 A's option text, which named the
    members at the subject's ready or submission time and the people who acted in the package; Stephen to confirm at
    acceptance.
15. The case is decided at each gate by one function, never stored on the project; a project changes case with no act
    (DEC-248).
16. Two people: S still designates the evidence reviewer (DEC-073 kept). Only "not a contributor, not the submitter,
    not the run's creator" is lifted for that person; the approver never assesses in any case of two or more.
17. One person: the approver records the assessments and proofs with no designation; the setup step "no evidence
    reviewer" is not shown for a one-person project.
18. The independent review is a record of its own bound to the exact subject's digest (kind, identity, what was
    examined, report with SHA-256), refused when it names the acting person (a slip guard); SDD checks its presence and
    form only. DEC-308 says "attached as evidence"; it is not an evidence item, because evidence items are part of the
    submitted version's digest. Stephen to confirm at acceptance.
19. The independent review is the one-person form of the own-contribution review (C-11) at both gates; a missing one
    is a C-11 condition, and the existing C-11 override stands in for it. It raises no C-12 blocker; the override list
    does not change.
20. The label is stored in the verdict (case, people counted, setting in force) and shown only for one- and two-person
    verdicts; a full-separation verdict looks as today.
21. "Require full separation" is S's, off by default, with effective-time history; it governs verdicts recorded after
    a change.
22. When the case rises before a gate, earlier assessments, reviews or proofs the new case does not allow block until
    the right person records them again (as REC-AUDIT-005 H8 already does for the approver's own assessment).
23. A removal that would lower the case the project's current members make is S's act, whether or not the
    organization's setting is on; the approver's attempt is refused naming S (D-045). Stephen to confirm at acceptance.

## 6. Criteria (§9): first-day, release-name and team-size criteria — v0.5 (proposed, P)

Prefixed `AC-DAY-`, `AC-VER-` and `AC-TEAM-` so they do not collide with earlier numbers.

| ID | Criterion |
|---|---|
| AC-DAY-01 | For each role combination (member only; approver; evidence reviewer; reviewer of the approver's work; organization owner who is in no project; GOD holder), a newly admitted synthetic person's My work names their roles in each project in words, one sentence per role, who holds the other roles, and their next step or that nothing waits, with no screen change. The organization owner of a fresh installation sees the open setup steps. A failed read is said, never shown as no role |
| AC-DAY-02 | Every signed-in screen links to help in one click. Help lists every term of the declared glossary, every declared stage with its actor, and every role. A term or stage added to the declarations appears in help with no other edit (a test adds one) |
| AC-DAY-03 | Every signed-in screen shows the number of items in the person's turn, and the browser tab's title carries the same number; it matches My work's "your turn" group |
| AC-DAY-04 | When an item enters a person's turn, one email reaches the configured test mailbox within the stated cadence, and none is sent when the count does not grow (U-23 B). A scan of every sent message finds no project, package, draft, delivery or person name, and the sent-notice record holds only recipient, time, count and outcome. A person who turned email off gets none. With the provider unreachable, every act still succeeds, the failed send is in the sent-notice record and the operators' alert is raised. With no provider configured, nothing is sent and nothing fails. The installer refuses a provider until its test message to the operator's address is sent |
| AC-DAY-05 | The set of requests the screens can send and every address answer the same for members, non-members and signed-out persons as before the round, except the requests the round adds (help, notice settings). Every act of every role is reached in the walks through "More" in at most one extra click. The per-role table of what is shown up front is declared once and checked |
| AC-DAY-06 | The example (U-24 A) shows all nine stages, each view marked as an example; walking it sends no request that writes (request log), and no table, export, archive or journal entry holds it |
| AC-DAY-07 | Between Gate 1 and the first delivery, the stage line and My work show the latest handoff export and progress report, or that there is none |
| AC-DAY-08 | Automated first-session walks, each synthetic person starting on My work, no guide: a member reaches a new draft's editor in at most two screen changes; an evidence reviewer reaches the first open assessment in one; an approver reaches a waiting decision in one (as AC-72); the organization owner of a fresh installation admits the first waiting person in one and has a project with an approver and an evidence reviewer within four more. The structure and wording checks (AC-68, AC-70) pass on every new screen and state, help included |
| AC-DAY-09 | Each person new to SDD (U-27 A) completes their role's first act, the act AC-DAY-08 names for that role, given only a sign-in and one sentence, without the guides and without asking. Each walk is recorded (person's role, steps, where they stopped). Any failure is fixed and walked again before Gate 2; a second failure goes to Stephen with the tour question (D-038) |
| AC-DAY-10 | On every project the People tab states the case of D-045 that the current members make (people counted, case, what each gate needs and from whom, or that S requires full separation) and lists each package whose case is higher, with the reason; for every package, the case shown is the case its next gate applies; a gate blocked by one of these rules names the rule and who can clear it in plain words |
| AC-TEAM-01 | One person (synthetic, the approver the only member): at each gate, the gate is refused with no independent review of its exact subject, with one naming the acting person's account, name or address, with one for another subject's digest or with a field empty, and passes once a valid one is attached (U-29 A), with no other member's review; a GOD override of C-11 on the exact subject stands in for a missing one. The approver records every assessment and proof, including a proof of a run they created. Every other refusal of AC-09, AC-10 (attribution), AC-16 and AC-42 still refuses. The setup step "no evidence reviewer" is not shown for the project |
| AC-TEAM-02 | Two people (approver and one member, the member designated evidence reviewer by S): the member who contributed, submitted and created the run records the assessments and the proof, and the approver accepts with no override; when the approver contributed, each gate is refused until the member reviews the exact subject; the approver's attempt to assess or prove is refused via GUI and direct requests; with no evidence reviewer designated, Gate 2 stays blocked and names S |
| AC-TEAM-03 | Three or more people, setting off: every request, refusal and gate outcome of the existing suites for AC-09, AC-10, AC-16, AC-41, AC-61 and AC-62 is the same as before the change, and no new label is shown; the override list and count are unchanged |
| AC-TEAM-04 | Each gate verdict records its case, the people counted and the setting in force, and a one-person verdict names its independent review, or the C-11 override that stood in for it. The labels are per gate and per fact: "assessed by" only on a two-person Gate 2 verdict, "reviewed by" only when a review was recorded, no label on a two-person Gate 1 verdict that ran as in full separation. The stage line, package history, My work's decision items, the complete project archive, the task bundle and the trace show them, and each export counts the one- and two-person verdicts in its first lines; the archive and the trace carry each independent-review record with its report's SHA-256. The label is never shown or counted as a GOD override |
| AC-TEAM-05 | For a package, every person who was a member at any time since it was created, and every human declared on any of its revisions or deliveries (member or not), counts (U-30 A, widened by proposal 14): ending a membership never lowers that package's case, and its gate is refused naming the rule until a person acts or a GOD override stands in. A person who joins raises the case at the next gate with no act; an assessment the higher case does not allow then blocks until the right person records it. A removal that would lower the case the current members make is refused to the approver, with a message naming S, and succeeds for S. The People tab and the gate give the same case for each package (a test changes the people and compares) |
| AC-TEAM-06 | Only S turns "Require full separation" on or off (anyone else refused via GUI and direct requests); it is off on a new installation; with it on, a one- or two-person project's gates behave as before D-045: a gate needing one override passes with it, and a one-person project's Gate 2 is refused even with one override; each change is recorded with actor and time, the verdicts after it record it, and a recorded verdict keeps its label |
| AC-VER-01 | Every release of the SDD application, the kit and the shells carries a name of the form `YEAR.MONTH.BUILD`; the release tools refuse a leading zero, a month outside 1 to 12, a YEAR.MONTH other than the month the release's first candidate was built (proposal 12), and a build number that is not exactly one above that module's previous release |
| AC-VER-02 | The notes of every release begin with one line saying whether the operator must act before or after upgrading, and why |

## 7. Risks (§11)

| ID | Risk | Mitigation | Residual |
|---|---|---|---|
| R-22 | Notices become noise and are ignored or filtered as spam | Only when the turn grows, at most hourly, content-free, per-person off switch (D-040) | Deliverability depends on the customer's provider and sender domain settings |
| R-23 | A mail provider is one more account, secret and data recipient per installation | Optional, off by default, verified by the installer, recipient address and count only (D-029, D-033 clauses) | The provider sees who uses SDD and when |
| R-24 | An example or practice data is mistaken for real work | Example is read-only, marked on every view, never a record (U-24 A) | A practice project S creates on a real installation holds real records, which stay in history and exports for good |
| R-25 | Collapsing hides what a person needs | One "More" control, one click; the walks measure it (AC-DAY-05, AC-DAY-08, AC-DAY-09) | A rare act takes one click more |
| R-26 | The round delays 1.0.0 | Bounded to D-038 to D-043; no tour; email (U-23 answered B) can move to a later release by Stephen's word | Calendar risk, Stephen's |
| R-27 | Small teams keep needing an override at every gate, and overrides become routine | D-045 gives one- and two-person projects a rule with no override; D-043 states it before a person is blocked; overrides keep their running count (AC-34) | A team of three or more without an available evidence reviewer, or an organization with full separation required, still overrides, and that stays visible |
| R-28 | Help says something the screens do not | Generated from the screens' own declarations; wording check (AC-DAY-02, AC-DAY-08) | Sentences in the declarations can still be unclear; the human walk is the check |
| R-29 | A customer cannot tell from a release's name whether upgrading needs action | The first line of every release's notes says so (AC-VER-02); upgrades stay forward-only and guarded (D-030) | A reader who skips the notes learns it from the installer's checks |
| R-30 | Reviews are skipped by keeping a project at one person while others do the work outside SDD, or by removing people | Every human declared on a revision or delivery counts, member or not; everyone who was a member since the package was created counts (U-30 A); a removal that lowers the case is S's (proposal 23); the label on every verdict and export; S's full-separation setting | SDD sees only declared humans; declarations stay evidence for human assessment (§3). Recreating a project or a package after removals, and S creating a project with only themselves, lower the case; only the label and the membership history show it |
| R-31 | The independent review becomes a formality, such as an agent told to approve | It names the exact subject, the reviewer's identity, what was examined and a hashed report; the verdict says no second person reviewed. Refusing a review that names the acting person only guards against slips | SDD checks form, not content |
| R-32 | Readers ignore the label and treat a one-person acceptance as fully reviewed | Shown on the stage line, history, My work and in every export's first lines; organizations that need separation turn the setting on | A reader who skips the label |
| R-33 | More gate logic late before 1.0.0 reopens the most checked functions (Gate 1, Gate 2, assessment and proof rules, REC-AUDIT-005) | One derived function for the case (DEC-248); the full-separation path tested unchanged (AC-TEAM-03); a state audit before the Gate 2 candidate | Calendar risk, Stephen's; moving D-045 after 1.0.0 needs his word, since DEC-308 says 1.0.0 |

## 8. Not changed

The two gates, their subjects, order and conditions; who must be a different person changes only as D-045 says. On a
project of three or more people with the organization's setting off: D-006, U-06 A, the evidence-reviewer rules and
every permission, exactly as before. Attribution (U-06 A) in every case. The GOD role and its integrity limits (D-026):
a one- or two-person label is not an override, and the override list is the same. The permission matrix except the
review, assessment and member-removal rows D-045 qualifies; D-014, J-01 and AC-03 as qualified above. Every existing record and stored value; v0.5 adds D-040's
per-person email setting, sent-notice record and mail-provider configuration, and D-045's label on new verdicts,
independent-review record and organization setting. Spec-as-Source staging, distribution (D-027 with its §6 "Does not
change" paragraph as qualified above, D-028, D-031, D-032 and D-034; D-029, D-030, D-033, D-035, AC-DIST-04 and AC-DIST-07 except their clauses above), sign-in (D-015), member
keys (D-036), the applications as shells with no push notifications (D-037), D-033's "nothing to CyberSkill", and the non-goal "any change to the gates, GOD integrity
limits, Spec-as-Source staging or the kit-only path" except the part its clause above lifts. The last UX round's
results stand (DEC-291, DEC-297, DEC-298).

## 9. Remains open, and after acceptance

1. U-23 to U-30 are answered (DEC-308, DEC-309). The merged text `baseline-v0.5.md` is made next and accepted by a
   statement naming its SHA-256.
2. Plan choices: SMTP or one provider's interface for the email (U-23 B); the exact collapse per screen; a notice
   interval longer than hourly; where the independent-review form and the organization's setting sit.
3. A specification, plan and task revision stating D-038 to D-045, AC-DAY-01 to AC-DAY-10, AC-VER-01 and -02 and
   AC-TEAM-01 to -06, after revision v0.22 (DEC-301), then its Gate 1. Nothing here authorizes implementation.
4. Stephen names the people for the first-session walk (U-27 A) before that revision's Gate 2.
5. For D-044 that revision also restates the specification's version sentences (REQ-DIST-06, REQ-DIST-10), and its
   tasks change the release tools and their tests and the version wording in the licence drafts under `docs/legal`.
6. For D-045 that revision restates, in the specification: §2 actors RV and E and the matrix rows for exact-subject
   review, assessment, member removal, Gate 1 and Gate 2; REQ-ACC-07; REQ-J01-05 (whose queue lists assessments and
   proofs: the approver's on a one-person project); REQ-J05-03; REQ-J05-08 (a proof by the run's creator: the approver
   on a one-person project, the other person on a two-person one); REQ-J05-09 (list unchanged; a missing independent
   review is a C-11 condition at both gates); the §6 Gate 1 approve and Gate 2 accept rows; AC-10, AC-41 and AC-61. Its
   tasks change, in the schema, `gate1_approve` and `gate2_accept` (their C-11 checks), `acceptance_blockers_unscoped`
   (the approver's-assessment blocker), `assessment_refusal` and `record_assessment`, `record_proof` (its refusal of
   the run's creator), `remove_member` (the removal rule), `declare_contribution` (declared humans count),
   `generation_proof_assessor_ok` and the delivery view's proof control (`can_prove`), the verdict
   table (the label), a new independent-review record and an effective-time history for the setting (`org_policy` keeps
   no history today), and the archive, task bundle, trace and journal; in the screens, the People tab, stage line,
   history and My work.
7. The constitution also needs that revision. C-11 and C-12 derive from D-006 and D-009 and are the rule ids the
   product enforces and overrides; C-35, C-36, C-40 and C-34 restate the reviewer and assessor rules; C-32's one-person
   mode (DEC-283) is CyberOS's own form of the workaround D-045 replaces. Once v0.5 qualifies D-006 they disagree with the accepted
   baseline, which governs, so they are restated and Stephen adopts the text (C-31). Whether CyberOS's own project then
   keeps its one-person mode or follows D-045 is his choice at that adoption.
8. Stephen confirms at acceptance four proposals that go beyond his recorded words: the removal rule (proposal 23),
   the release name set at the first candidate (proposal 12), the independent review as a record of its own, not an
   evidence item (proposal 18), and the counting rule, wider than U-30 A's option text (proposal 14).
9. After acceptance, not in v0.5 (DEC-310): CyberOS will later have an internal assistant that guides the user, not
   part of 1.0.0; the help of D-041 is generated from the screens' declarations so that the assistant can later read the
   same source.
