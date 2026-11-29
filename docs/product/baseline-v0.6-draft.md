---
id: BASELINE-SDD-001
version: 0.6
status: draft for Stephen's acceptance; not accepted. Batches 2 and 3 are answered (DEC-335, DEC-340) and written in. No merged text and no hash exist yet: `docs/product/baseline-v0.6.md` is made from this draft
derives_from: v0.5 accepted subject sha256 1f6a9bbf0413868958dc40deb6ca95032428f7d507880bfe6e3421defca9a347 (docs/product/baseline-v0.5.md, DEC-313)
revision_scope: DEC-329 — the first release holds two complete modules, SDD and EVOLVE; DEC-304 and DEC-334 — the module core (a switch for each module); DEC-302 and DEC-334 — the EVOLVE module; DEC-330 — the way a module publishes events and records; DEC-331 — SDD is read "Spec-Driven Delivery"; DEC-335 answers 11 and 12 — the role letter and the full-separation evidence reviewer (SDD-TEAM-01); DEC-336 — the first-session walk by people new to SDD moves to before the candidate is frozen (DEC-337 approved revision v0.25 with these three departures)
open_item: baseline-v06-modules (DEC-329; owner Claude for the draft, Stephen for the answers and acceptance); sdd-name-delivery (DEC-331); baseline-v06-team-exceptions (PRG-2480; the clauses on AC-TEAM-03, R-33, U-27 A, AC-DAY-09 and their neighbours); baseline-v06-batch3-written (DEC-340)
owner: Stephen Cheng
prepared: 2026-11-29 (Claude, analyst)
merged_text: not made yet
---

# CyberOS Product Baseline v0.6 — module, module-core and EVOLVE deltas (draft)

**What this is.** v0.6 = accepted v0.5 plus the additive deltas below, the same pattern as v0.3, v0.4 and v0.5. No
sentence of v0.5 is removed; where v0.6 departs from one, a qualifying clause in §2 says so (among them the three
departures that revision v0.25 already states: DEC-335 answers 11 and 12, and DEC-336). DEC-334 answer 15 (build
sessions may run as cloud sessions) is a working rule for building, not a baseline matter, and nothing here states it. Stephen answered questions 1 to 13 of batch 1 (DEC-334), questions 1 to 10 of batch 2
(DEC-335) and batch 3 (DEC-340); they are the inputs U-31 to U-58 here. The merged
full text is made in `docs/product/baseline-v0.6.md`, with the byte count and SHA-256 of its subject in its header, and
he accepts it by a statement naming that SHA-256. Accepting v0.6 is not Gate 1, not adoption of a constitution revision,
and authorizes no implementation, provisioning, spending, release, push or deployment.

**Reviews.** The independent reviews of rounds 1 to 8 are stored unchanged in
`sdd/records/evidence/baseline/v06-draft-reviews-2026-11-29/`; the reports of rounds 9 to 27 are stored there by the
main session.

**Source labels.** **H** recorded decision (a DEC row). **U** input answered by Stephen. **S** carried from the
auto-evolve strategy 1.4.0, cited by section and line; it is not a decision of the CyberOS records until this baseline
is accepted (DEC-302 says EVOLVE is made from the strategy, and no row adopts its text). **P** proposal of this draft.

**How the strategy is cited.** "L" is a line of `STRATEGY.md` in the repository zintaen/auto-evolve-strategy at tag
`v1.4.0` (commit `fedfda8`; 550 lines; file SHA-256
`d4e33165ce4d017a1fc985ccf7f28a162fed3de571bc8b046da829f6258155fe`, read 2026-11-29 from the clone on this machine).
"C4" or "A3.4" is its section. Where this draft and DEC-334 differ from the strategy, DEC-334 governs, and the table
"Where v0.6 departs from the strategy" (§3) says what changes in the strategy's text. The digest
`sdd/plan/ops/evolve-digest-2026-11-29.md` is a helper's reading and is cited nowhere as a source.

## 1. Why a revision is needed

- **H — DEC-329 (2026-11-29):** the first release holds two complete modules, SDD and EVOLVE. EVOLVE complete means a
  repository part (a signed, versioned package any repository installs by one pinned line, usable with or without SDD;
  tooling that runs the loop of audit, verification, fix, review and merge with its stop rule, kill switch, spending
  ceilings and circuit breakers; adoption in CyberOS itself by a constitution revision; a second pilot) and an
  application part (EVOLVE screens in the CyberOS application and a switch that turns each module on or off). It
  replaces the order of DEC-302 and the sentence of DEC-304 that authorized no work before 1.0.0.
- **H — DEC-304 (2026-11-27):** every CyberOS module is standalone and switchable, in a repository and in the
  application, and a person installs a module as one thing. The repository part always installs; the application part
  connects when the organization has a CyberOS installation. Switching a module off hides its screens, stops its jobs
  and deletes no record.
- **H — DEC-302 (2026-11-27):** EVOLVE is CyberOS's second module, made from the auto-evolve strategy. In CyberOS it
  follows CyberOS's rules: batches merge into the working branch under C-37; it prepares a release and never tags; a
  defect against the approved specification may be fixed, a specification that is wrong becomes a proposal; decisions,
  lessons and hand-overs go through SDD's records.
- **H — DEC-330 (2026-11-29):** the module core of the first release provides the way for a module to publish events
  and records, so that later modules attach without changing SDD or EVOLVE. The row authorizes no work on the later
  modules, and this draft decides nothing about them.
- **H — DEC-331 (2026-11-29):** SDD is read "Spec-Driven Delivery". The acronym, the package ids, the tags and the kit
  keep their names. A module's identifier is its name in lower case and never changes.
- **H — DEC-334 (2026-11-29):** questions 1 to 13 of batch 1 answered as recommended (U-31 to U-43, §4).
- **H — DEC-335 (2026-11-29):** batch 2 answered (U-44 to U-53, §4): the first release's tooling runs everything the
  strategy describes (U-44 B); vietlott is no longer run and is not a pilot, which replaces U-43's answer (U-45); the
  kit gets a setting that also makes its checks pass without checking (U-49 C, D-064); the other seven as recommended.
- **H — DEC-340 (2026-11-29):** batch 3 answered (U-54 to U-58, §4): vietlott is the second pilot again, which
  replaces DEC-335 answer 2; it runs the list AC-EVO-19 names, its batches merge into a branch that deploys nothing
  (DEC-340 calls it an integration branch; D-062 names it the target branch, proposal 38) and never into its main branch, so the loop deploys nothing, and release authority stays off there (U-54). Nothing runs when stopped
  (U-55 A); beside SDD the loop fixes defects and proposes (U-56 A); a pull request that turns the kit off follows the
  review rule as it stands (U-57 B); CyberOS's own loop runs every scheduled job that applies, with a state branch
  (U-58 A).
- **v0.5 has one module and excludes others.** It calls SDD "its first module" and reads the name as "Spec-Driven
  Development" (§1). Its exclusions name "unspecified additional CyberOS modules" (§8). The non-goals of 1.0 list
  "Other CyberOS modules, and API, CLI or MCP distribution channels" (§6). D-028 says a release never contains "other
  modules". D-001 excludes an "embedded coding agent/test runner or GUI execution launch". A second module with
  screens in the application and a switch for each module therefore needs a baseline change and its own revision.

What exists today (read 2026-11-29; this branch is `claude/baseline-v06-draft-96718f`, started from
`analyst/modules-direction-2026-11-29`):

| Fact | Where |
|---|---|
| EVOLVE is a written plan and no software. The strategy's repository holds `STRATEGY.md` (version 1.4.0, core C1 to C10 and appendix A1 to A12), a readme, a changelog, `check.py` (it checks the plan's own cross-references) and one CI workflow for that check | clone of zintaen/auto-evolve-strategy at tag `v1.4.0`; L1-7 |
| The plan lists what tooling must provide (parallel agents in separate working copies, structured results, resume, model choice per agent, starts on a schedule and on events, cost per agent and run) and provides none of it: "Where a capability is missing, write what replaces it in the rules file" | A2, L151-153 |
| No installer, package, signature, runner, record schema or workflow for a project exists. The plan distributes itself as a copy committed from a git tag | A12, L544 |
| No full round of this plan has run in any project the records name. The plan says it "was distilled from the umlimator project" (L5); no record of a round there was read for this draft | DEC-329; vietlott `.evolve/handoff.md`: "no session has taken the lease yet, and no lease file exists" |
| vietlott (cyberskill-official/vietlott) holds a committed copy of the plan at version 1.3.0, a rules file, three templates (audit, fix and combine, checklist) and the state files (the decision queue with D1-D17 answered, a hand-over, strategy feedback and known gaps; the rest empty). Its setup pull request merged on 2026-11-27. It has no integration branch, no lease and no scheduler; sessions are started by hand on one machine; its ceilings are counted in agent runs (60 per run, 250 per week). Its agents push, open pull requests and comment through the maintainer's account, and its rules file records that merging to main deploys, so there a batch merge is a release. DEC-335 answer 2 took vietlott out; DEC-340 makes it the second pilot again (U-54), and D-062 says what changes there first: a target branch that deploys nothing (proposal 38) takes the batches, so no batch reaches main (DEC-340), and (proposal 37) the loop's own account instead of the maintainer's | the clone on this machine, `origin/main` at `9f84d16` as last fetched (this session fetched nothing): `.evolve/STRATEGY.md` line 3, `.evolve/handoff.md`, `.evolve/rules.md` lines 23, 24, 108-110, 143, 232, 256 |
| The kit's distribution, which DEC-334 answer 2 takes as the model: a project commits its records, a pin (`package`, `version`, `sha256`, `signer`) and one installer file; the installer fetches the release from a private registry, checks the archive against the pinned SHA-256, the signature against the pinned signer and the version stamp against the tag, and unpacks it into a directory git ignores; a weekly workflow opens the update pull request and never merges it | `sdd/tools/kit.py` lines 4-21, 47-48; `docs/guide/kit.md` lines 7, 14, 179, 214 |
| The kit's pin accepts three whole numbers with no leading zero, so it accepts a D-044 name such as `2027.1.1` | `sdd/tools/kit.py` line 61 |
| This repository has no `evolve/` directory. The release tools know three modules (`sdd`, `kit`, `apps`). Work-package ids have one prefix, `SDD`. The governed paths do not name `evolve` | `sdd/tools/release_names.py` line 44; `sdd/sdd.toml` lines 89, 92 |
| The application has no declaration of modules and no switch. Its scheduled jobs are six: export, mirror, inference, notices, health check, journal check | a search of `app/src/ui`, `app/src/app/admin` and the migrations for a table or list of modules found none; `app/vercel.json` lines 4-9 |
| The constitution says "Spec-Driven Development" (C-02), keeps coding, generation and test execution external (C-04), and lets a coding agent act "only under a human's direction and session authorization" (C-39). C-37 names `app/`, `sdd/tools/` and `.github/` as the paths whose pull requests need the independent agent review | `sdd/constitution.md` lines 17, 19, 65, 66 |

**Why the strategy cannot be taken as it is.** Four of its rules meet a decision of the records. It merges batches to
main and ships patch releases by itself (C8, L94; C9, L101), where DEC-302 says that in CyberOS batches merge under C-37
and the loop never tags, and DEC-334 answer 8 turns release authority off by default everywhere. It keeps its plan as a
committed copy with no signature (A12, L544), where DEC-334 answer 2 takes the kit's signed and pinned package. It
counts spending in whatever unit a project has (A11.3, L531), where answer 5 fixes money. It rotates models by audit
number (A9.19, L488), where answer 9 keeps DEC-303's table. §3 lists every such point.

## 2. New decision rows (§2)

| ID | Recorded choice | Boundary or trade-off |
|---|---|---|
| D-046 | **Modules**: CyberOS is made of modules. Each module is standalone: it works without any other module. A person installs a module as one thing: its repository part always installs, and its application part connects when the organization has a CyberOS installation. A module's identifier is its name in lower case and never changes (`sdd`, `evolve`). SDD is read "Spec-Driven Delivery" (DEC-304, DEC-329, DEC-331) | The first release has two modules. BRAIN, OBSERVER and LUMI are working names of a recorded direction (DEC-330) and nothing in this baseline decides them. One module may read another's published records (D-048); it never needs the other to run |
| D-047 | **The module switch**: in the application the organization owner (S) switches each module on or off for the installation, SDD included. Off hides the module's screens, stops its jobs and deletes no record; while it is off every operation of it is refused, reads and exports included, with one code naming the module and its state (U-50 A). Sign-in, admission, the organization and administration screens and the switch itself always stay (DEC-304; U-41; proposal 30 for what stays beyond U-41 A's two kinds of screen) | One switch per module per installation, not per project (U-41 A). Off is not removal: nothing is uninstalled and switching on continues from the stored state. The switch governs the application part. For a repository part: D-054 for EVOLVE; D-064 for SDD's kit (U-49 C) |
| D-048 | **Module publication**: each module declares, once, the kinds of events and records it publishes. The core keeps the published events in one ordered, append-only stream that a later module can read with permission, so that a later module attaches without a change to SDD or EVOLVE (DEC-330) | The first release has no reader besides the modules' own screens and a test reader. No permission is given to any later module, and no decision is made about what such a module does with what it reads |
| D-049 | **EVOLVE, the loop**: EVOLVE runs rounds on a code repository. A round audits the whole repository, has each finding verified by a second agent that tries to refute it, fixes confirmed findings in separate lanes, combines the lanes under the project's full set of checks and closes only when its done conditions hold; fixes reach the main branch as batch pull requests, each reviewed by an agent that did not write it (proposal 23). The rounds, modes, severity rubric, guardrails and circuit breakers are those of the auto-evolve strategy 1.4.0, except where D-050 to D-062 say otherwise (DEC-302, DEC-329; S) | Every change is a pull request with its checks; every claim is checked by someone other than its author; a human sets direction and approves what users would notice (C1, L13-17). The first release's tooling runs everything the strategy describes (U-44 B): beside the round and what guards it, feature lanes (A3.7), the fitness loop (A6), fuzzing and corpus runs, triage of issues and outside pull requests (A5), the weekly check of dependencies and upstream formats and the bench on each push (A10, step 11), hotfixes (A4.4) and pulling a release (A4.8). Beside SDD only defect fixes change code; feature and fitness lanes do not run (D-056; U-56 A, DEC-340) |
| D-050 | **What runs the loop**: scheduled jobs on the code host's CI start the agent: a weekly audit and an hourly watcher that may take the lease. A person may also start a session by hand; it follows the same start steps and takes the same lease. The package ships the workflow files (U-31) | The loop works in any repository with CI and needs no CyberOS installation. It needs an AI key as a CI secret, spending ceilings (D-055) and the rules file's record on outside services (D-022 clause), and no scheduled job starts an agent without all three. Setup, which writes the rules file, is started by a person (proposal 32). No runner service is hosted by CyberOS or CyberSkill |
| D-051 | **The EVOLVE package**: one signed, versioned artifact holds the plan, the templates, the checklist, the runner, the checks and the workflow files. A repository installs it by one pinned line naming the package, the version, the SHA-256 and the signer; an installer verifies all of them before anything is used; an update arrives as a pull request. The project's own rules file, and any template the project changes, stay committed in the repository (U-32) | The kit's mechanism (DEC-105, DEC-107, DEC-108), in a file of EVOLVE's own so that it works without SDD. A change of version or of signer is a reviewed change of the pin. Nothing exists of this today (§1) |
| D-052 | **EVOLVE's records**: files in the repository, with a fixed, versioned schema, written by the runner, hold the rounds, the findings with severity and status, the lanes, the costs, the state and the setup status. They are the truth and need no CyberOS installation. A connected installation receives a copy for its screens (U-33) | One source for each fact: a readable view is generated from these files, never written beside them (proposal 20). The copy is replaceable from the files and decides nothing |
| D-053 | **The stop rule and the loop's states**: the loop is in focused mode, with rounds one after another, until two clean audits in a row each have fewer than 5 low findings; then it does maintenance only. A confirmed high or medium finding, red CI on the main branch or a large merged feature returns it to focused mode. The loop is running, paused or stopped; the pause triggers of C10 and a reached round ceiling pause it (a week's or month's ceiling holds new rounds until the period ends or the ceiling is raised), and only an approver's answer releases a pause (S: C6, L72-73; C10, L117-124) | "Stop rule" is DEC-329's word; the strategy has no rule of that name, and this row reads it as the switch out of focused mode (proposal 6, Stephen to confirm). The loop has no end state: maintenance continues until a person stops it |
| D-054 | **Module off and the kill switch**: switching EVOLVE off puts every connected repository's loop into the stopped state and hides its screens: no new round starts and no scheduled job starts an agent or a step, a running round stops at its next step boundary (proposal 7), records stay, people can still fix by hand, and after switching on a loop that was running continues from the recorded step, and one that was paused stays paused with its cause (D-053). The kill switch is a separate, immediate stop: every job checks it before it starts anything and again before every push, merge and record write, and work in flight is abandoned (U-34; S: C3, L44; C9, L112) | A repository always has its own kill switch and stop instruction, with or without an installation. In the application S has both switches, and they only stop things. Either place stops the loop; it runs only when none is set |
| D-055 | **Spending ceilings and secrets**: the rules file holds ceilings in US dollars for a round, a week and a month; every run records its cost in dollars with its token counts beside it. Two more amounts sit beside these three: a weekly ceiling for triage and outside-pull-request review inside the week's (A5, L342), and a ceiling for setup (proposal 32). At the round ceiling the loop pauses, and at the week's or month's ceiling no new round or batch starts, nor any other work that calls a model, except a hotfix and a release pull (A8.4, L440); only the project's owner (the one approver the rules file names as owner, proposal 24) raises one, by a recorded decision. Secrets live only in the code host's secret store; the application stores none (U-35) | No round starts unless the round, week and month ceilings are all set, and with no triage ceiling no triage runs. Dollars are computed where the agent tool reports only tokens. The strategy's own triggers stay beside the ceilings (a week at more than twice the recent average pauses the loop; A8.4, L442) |
| D-056 | **Alone and beside SDD**: standing alone, EVOLVE keeps its own decision queue, lessons and hand-over files and its own approvals. Where the repository has SDD, its questions, decisions, lessons and hand-overs go into SDD's records, its pull requests follow the project's merge rule, a defect against the approved specification may be fixed, and a specification that is wrong becomes a proposal for a revision. In CyberOS the merge rule is C-37 (U-36; DEC-302) | One behaviour per case and no second set of records beside SDD. Beside SDD the loop never edits approved text: where the specification is silent, the finding is also a proposal (proposal 12). With the kit off, only its questions, lessons and hand-over move to its own files, the runner itself applies the approval `[review]` would require before it merges a batch, and no feature or fitness lane runs (proposal 36). Beside SDD no feature or fitness lane runs: features and fitness changes are SDD tasks, built after Gate 1 (U-56 A, DEC-340). EVOLVE's own fixed-schema records (D-052) are kept in both cases |
| D-057 | **Approvals**: an answer or approval for EVOLVE counts where the strategy lets it count: from a named approver, in the forms the strategy lists (A10.10), under A10.1's limit on an account an agent also uses (from such an account only A10.1's three forms count). Beside SDD, an answer to a question of the loop is a decision row of SDD's records that names the project's designated approver as the one who answered and that the loop did not write (U-52 A; proposal 25), and an approval the project's merge rule asks of a person is given as that rule says. An answer given in the application does not count in the first release (U-37; S: A10.10, L515) | The application shows state and links to where an answer is given. Its two switches narrow what the loop does and never widen it, so they are not approvals. Silence is never approval (C9, L105) |
| D-058 | **Release authority and names**: in every project EVOLVE prepares a release (the notes and a pull request) and neither tags nor publishes unless the project's rules file turns that on. In CyberOS it stays off. Release notes name the level of the release: fix, feature or breaking. The EVOLVE package itself is named `evolve-vYEAR.MONTH.BUILD` (U-38; DEC-302, DEC-305) | Off is the default, so the strategy's automatic patch release is an option a project chooses, not the rule. D-044 names say when and in which order, not the level, so the notes carry it. EVOLVE has its own build counter, as every module has (D-044) |
| D-059 | **Models**: DEC-303's table of model and effort by kind of work is the default. The rules file names the exact model versions, and a finding is verified by a different model than the one that found it wherever two are available (U-39) | This replaces the strategy's rotation by audit number. A model change is a change of the rules file, never a silent default (A9.19, L488) |
| D-060 | **Where EVOLVE's source lives**: in the CyberOS repository under `evolve/`, beside `sdd/`, released by its own workflow. The strategy's repository keeps its history and points there. One set of gates and reviews governs both modules (U-40) | The plan's text stops being a document of its own repository: a change to it is a change in CyberOS, made under SDD. Other projects' loops no longer send pull requests, or anything else, to the plan's source (proposal 17) |
| D-061 | **EVOLVE in the application**: an organization connects a repository to its installation. For each connected repository the screens show the state (running, paused or stopped; that EVOLVE is off is shown with the module switch on the organization screen, since its own screens are hidden then), the rounds with their results, the findings by severity with links to their pull requests, the spending against each ceiling, the setup status and the two switches. Apart from the switches the screens are read-only. The application keeps the copy of the records, the connection, the history of the switches and the people S named for the repository, and nothing else (U-41, U-42, U-47 A; what it keeps is proposal 16) | No start of a round, no answer and no approval from the application in the first release. It holds no code, no credential of the code host or of an AI provider, and no detail of a security finding. S registers a repository and removes its registration; S and the admitted people S names for it see its screens (U-47 A) |
| D-062 | **Pilots and proof**: EVOLVE's pilot before the first release is CyberOS itself, after its constitution revision is adopted: rounds until the stop rule (D-053), with its batches merged, and the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92) (DEC-329; U-45 as DEC-335 answers it). The second pilot is vietlott, a repository without SDD, so EVOLVE stands alone there (U-54, DEC-340, which replaces DEC-335 answer 2). The install removes vietlott's committed 1.3.0 copy of the plan, its three templates, its state files and its rules file from main, and setup drafts the new rules file on the target and carries what still holds of its records into that rules file and into the loop's state on the state branch (proposal 38 (h)). Installed by the pinned line, it runs what AC-EVO-19 names. Its rules file names a target branch that deploys nothing and stands in for "the main branch" of the loop's rules: lanes combine into the loop's integration branch as everywhere, each batch merges into that target and never into vietlott's main branch, whose merge deploys the live site, and the first batch takes bootstrap to that target; D-058's paragraph on a main branch whose merge deploys does not apply there (proposal 38). Before each combine the target takes vietlott's main branch by a merge in that direction only, made by the orchestrator as a pull request merged with CI green, so the pilot works on what deploys, and red CI and the bench, if one is named, read the target (proposal 38). Nobody merges the target into vietlott's main branch during the pilot (the analyst's reading of DEC-340's "never into main"), nor any branch or pull request of the loop (proposal 38); if such a merge happens, R-48 is back and an approver sets the stop instruction (D-054) until Stephen decides by a decision row, and no approver withdraws it before Stephen's decision row in CyberOS's records says so, Stephen being a named approver in vietlott's rules file (proposal 38). Release authority stays off there, so the loop tags, publishes and deploys nothing. Since it runs the outside-input jobs, it keeps its state on a state branch protected by a ruleset (A7.5, L383; A7.4, L379), both Stephen's inputs (proposal 38). Its loop works through its own account, not the maintainer's (proposal 37; DEC-340 does not record it). Where a round is asked as proof, it is a round the package's tooling ran, not one a person ran by hand (proposal 26) | DEC-329 asks for adoption in CyberOS and a second pilot and does not say what counts as proof; DEC-302's order, which asked for full rounds proven, is replaced. A release with release authority on is proven on fixtures only (AC-EVO-13; U-54 follow-up A), and so are maintenance mode, the fitness loop, hotfixes and release pulls (proposal 34; AC-EVO-19). Merging vietlott's target branch into its main branch is no part of the pilot: during the pilot nobody does it (the analyst's reading of DEC-340's "never into main"), and what follows such a merge is proposal 38. The round run by hand that DEC-329 asks for is there to shape the tooling |
| D-063 | **The first release** holds two complete modules: SDD, and EVOLVE with its repository part and its application part, the module core included (DEC-329). It takes the name of the month its first candidate is built (D-044), and its notes name the version of each part it was tested with (proposal 31, carried from DEC-302's point 4) | The estimate recorded with DEC-329 is February or March 2027; U-44 B (about twice the tooling) makes it a later month, redone with the revision. Nothing here authorizes building. A third module is a later baseline |
| D-064 | **Switching the kit off in a repository**: the kit has one setting in the project's `sdd/sdd.toml` that turns it off. While it is off, the kit's required checks (`gate`, `review-evidence`) pass without checking and say on every run that the kit is off and since which commit, and its update job opens nothing; no record is changed or deleted, and the tools still run by hand. While it is off `review-evidence` still applies the review rule, with no author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files; a pull request that changes only the off setting is outside that rule (proposal 35). The setting is read from the base branch, as the `[kit]` pin and `[review]` are, so the pull request that turns the kit off is itself judged with the kit on, and the one that turns it on again is judged with it off; the first push after that runs every check in full (U-49 C, DEC-335). The pull request that turns it off follows the project's review rule as it stands, exempt authors included (U-57 B, DEC-340) | DEC-335 answer 9 chose this knowing it is a way to switch a project's gate off by one line, and under U-57 B an owner exempt from approval turns it off alone. While off nothing but those files is checked: rows written then are checked first when the kit is on again, and a failure then is the project's to repair. In CyberOS the setting is not used: SDD's checks here are required by the constitution (C-37), and turning them off would be a constitution change (proposal 33) |

**Qualifying clauses appended (the v0.5 text stays):**

- **§1, first paragraph** ("SDD—Spec-Driven Development—is its first module"): under v0.6 SDD is read "Spec-Driven
  Delivery" (DEC-331): every role follows it, not only people who write software. The acronym, the package ids, the
  tags and the kit keep their names. This is the only place where the accepted text spells the name out.
- **§1, same paragraph, and D-046:** SDD stays the first module and the means of building the rest. EVOLVE is the second
  module (DEC-302).
- **D-001** ("no embedded coding agent/test runner or GUI execution launch"): unchanged for the application. EVOLVE's
  agents run in the repository's CI, started by its schedule, or in a session a person starts (D-050). The application starts no
  agent, round, test or job in a repository; its EVOLVE screens read a copy, and its two switches only stop a loop or lift a stop they themselves set; they never start a loop that no such stop held.
- **D-019 and D-023** (S holds AI policy, the profile catalog and the shared monthly cap): these govern the AI that the
  application calls for guided discovery. EVOLVE's agents are not profiles of that catalog. They run on a key in the
  repository's own CI secret store (or, in a session a person starts on a machine, on that person's own sign-in,
  D-050), under the ceilings of the repository's rules file (D-055), and reserve nothing
  against the shared cap (proposal 21).
- **D-022** (no provider training on inputs and outputs, ordinary retention of at most 30 days): it binds EVOLVE as it
  binds the application. Before the first round the rules file records which outside services may receive the
  repository's code, issues and test data (A8.8, L462) and the owner's statement that the model provider's terms meet
  D-022; with no such record no round starts (proposal 29). The owner gives that record first with the install,
  before setup reads any code (proposal 32), and the rules file carries it from then on. As for a profile in an installation (§6, D-033), nobody but
  the account's holder can check a provider's contract. In CyberOS the content is CyberSkill's and the statement is
  Stephen's.
- **U-03** (inference on individual workstations, no silent reroute to a cloud model): it governs the application's
  guided discovery. EVOLVE's agents are external coding agents under §8, run with the model the rules file names
  (D-059), and are no reroute of any request of the application.
- **§3, people paragraph, and D-004** ("AI has no admission, permission, approval or acceptance authority"): unchanged
  for SDD and for the application: EVOLVE's agents admit nobody, hold no role, and approve and accept nothing in SDD.
  Inside a repository, an EVOLVE agent merges only what the project's merge rule lets merge with no person: standing
  alone, a batch pull request with CI green under the rules file the owner merged (D-056), and, where the owner turned
  release authority on, the release pull request as D-058 says; in vietlott's pilot, also the orchestrator's pull request that takes vietlott's main branch into the target (proposal 38 (b)); beside SDD, whatever that project's rule says. Where
  merging deploys and release authority is off, it merges nothing into the main branch (D-058). It never gives an approval that the code host, the rules file or SDD asks of a person (D-057).
- **D-027 and D-033:** an installation still serves one organization. A connected repository is that organization's. The
  copy of EVOLVE's records goes from the repository's CI to the organization's own installation and nowhere else;
  nothing goes to CyberSkill. The repository reads its package from the release channel with a read-only token, as it
  does for the kit, and sends nothing of the project there.
- **D-028** ("It never contains CyberOS's own records, other modules, repository history or any CyberSkill secret"):
  under v0.6 the release contains the web application with the module core and the application parts of SDD and
  EVOLVE; it contains the kit and names the version of the EVOLVE package it was tested with (proposal 31). "Other modules" reads as modules other than these two, here
  and in §6's two sentences that repeat it (the customer never "receives CyberOS's records or other modules"; the
  release's exclusions). The other exclusions stand.
- **U-04 A and D-014** (project approvers perform complete project exports): an approver's export is refused while SDD
  is off and works again when S switches it on (U-50 A).
- **D-035 and D-044:** the EVOLVE package is a module with its own build counter, starting at 1, and the tag prefix
  `evolve-v` (D-058). Its tags are created only by the holder Stephen names (DEC-112).
- **D-041 (in-app help):** the glossary and the role texts list the terms of the modules that are on; EVOLVE's screens
  declare their terms and states in the same declarations (DEC-248, DEC-310).
- **AC-DAY-02** ("Help lists every term of the declared glossary, every declared stage with its actor"): "the declared
  glossary" and "every declared stage" read as those of the modules that are on (D-041 clause).
- **AC-DIST-06** ("The release contains no CyberOS records, other-module code or CyberSkill value"): "other-module
  code" reads as code of modules other than SDD and EVOLVE (D-028 clause).
- **Non-goal "Any change to the gates, GOD integrity limits, Spec-as-Source staging or the kit-only path":** two more
  parts are lifted: the kit's records tool accepts EVOLVE's session kind and the rows the loop writes (D-056), and the
  kit has the setting that turns it off, under which its required checks pass without checking, except the review rule
  for `sdd/sdd.toml`, `sdd/kit.py` and its workflows (D-064; proposal 35). The kit-only
  path otherwise stays as it is; the gates themselves are not changed, but in a repository where the kit is off
  nothing checks that they were held.
- **Non-goal "Other CyberOS modules, and API, CLI or MCP distribution channels (DEC-101; later revisions)":** one part
  is lifted: EVOLVE and the module core are in the first release (DEC-329). Every other module, and the API, CLI and
  MCP channels, stay non-goals.
- **§8 exclusions** ("embedded coding agents/test execution, automated Git/CI result ingestion, … unspecified
  additional CyberOS modules"): under v0.6 EVOLVE is a specified module. The application still embeds no coding agent
  and runs no test. The copy of EVOLVE's records that a connected repository sends (D-052, D-061) is EVOLVE's own
  record: it is not SDD evidence, satisfies no criterion, and approves or accepts nothing. Nothing from Git or CI enters
  an SDD record by it.
- **AC-TEAM-03** ("every request, refusal and gate outcome of the existing suites … is the same as before the change,
  and no new label is shown"), **R-33's mitigation** ("the full-separation path tested unchanged") and the small-teams
  subsection's **"Does not change"** (every rule on a project of three or more people with the setting off): two
  exceptions under DEC-335. (1) Answer 11 A: every database sentence that reaches a screen says the organization owner
  in the glossary's words, never the role letter S, the full-separation sentences included; full separation keeps its
  checks, outcomes and wording apart from that letter. (2) Answer 12 B, in spec v0.17
  AC-TEAM-03's words: "when a version's recorded proof does not count, the current evidence reviewer who did not create
  the run, a newly designated one included, is offered the proof control and the queue item, but they are not offered
  to an evidence reviewer who recorded, as the evidence reviewer of its time, a proof of that run that does not count
  for that version (any such proof)". Every other request, refusal and gate outcome of full separation stays as
  AC-TEAM-03 says. Revision v0.25 states both (DEC-337; spec §16).
- **U-27 A and AC-DAY-09** ("fixed and walked again before Gate 2"), the **note on D-038** (a tour only if the
  first-session walk still fails), the **§4 collapse sentence** ("checked by the first-session walk"), **R-25's
  mitigation** and **R-28's residual risk** (both lean on that walk): under DEC-336, while Stephen works alone he
  walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk
  by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test
  installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked
  again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337;
  spec §16).
- **v0.5 §6 (Architecture, artifacts and portability), agent independence** ("future modules must not require a particular agent/provider to access records or
  participate in core workflows"; constitution C-20): EVOLVE's records, schema and screens need no agent tool, and the
  runner keeps Claude Code behind one boundary (U-48 A). The loop itself needs an agent tool to run, as any coding
  agent does; that is not a core workflow.

## 3. Subsections for the merged text: "Modules and the module core — v0.6 (D-046 to D-048, D-064)" and "The EVOLVE module and the first release — v0.6 (D-049 to D-063)", both at the end of §6, after "Release names and support — v0.5"

### Modules (D-046)

**H — DEC-304, DEC-329, DEC-331.**

**Adds.**

- CyberOS is made of modules. In the first release they are `sdd` and `evolve`.
- A module has up to two parts. The repository part is a signed package that a repository installs by a pinned line
  (the kit for SDD, D-028; the EVOLVE package, D-051). The application part is the module's screens, operations, jobs
  and records inside the CyberOS application.
- A person installs a module as one thing and never chooses between the two parts (DEC-304). The repository part
  always installs. The application part is there when the organization has a CyberOS installation; for EVOLVE it shows
  a repository once that repository is connected (D-061).
- Standalone means: SDD works with EVOLVE absent or off, and EVOLVE works with SDD absent or off. EVOLVE's repository
  part also works with no CyberOS installation at all (D-050, D-052).
- A module's identifier is its name in lower case. It is what records, events, tags and settings carry, and it never
  changes, also when the way the name is read changes (as SDD's did, DEC-331).
- The application declares its modules once (proposal 1): identifier, name, and which screens, operations, jobs,
  record kinds and event kinds belong to each (DEC-248). The switch, the help and the publication read that declaration.

**Does not change.** SDD's behaviour, records, gates and permissions. The kit's name, package and tags.

**Remains open.** Nothing of product. For this repository's layout: DEC-334 answer 10 brings `evolve/` before the
release (D-060); for any other new module DEC-307 stands (own folders by the first revision after the release).

### The module switch (D-047)

**H — DEC-304; U-41 A (DEC-334).**

**Adds.**

- On the organization screen S sees each module with its state, on or off, and switches it. Only S can (anyone else is
  refused through the screen and through a direct request). Each change is recorded with actor and time and keeps a
  history (proposal 30).
- **What off means.** The module's screens are not offered and their addresses answer with one refusal that names the
  module and its state in a code (DEC-248). Every operation of the module is refused the same way, reads and exports
  included (U-50 A): S switches the module on to read. The module's scheduled jobs do not run. The module publishes
  nothing (D-048). No record of the module is changed or deleted, and nothing is uninstalled.
- **What always stays (proposal 30 for the list beyond U-41 A's "organization and administration screens").** Sign-in, admission of people, the roles S and GOD, the organization and administration screens,
  the switch itself, the operator's work (install, upgrade, backup, restore, health checks) and the core's publication
  stream. A backup or a restore covers the records of a module that is off (D-025 is the core's, not a module's).
- **Which part belongs to a module (proposal 2).** A screen, operation or job belongs to the module whose records it
  reads or writes; one that touches no module's records is the core's. The plan applies this rule to today's six scheduled jobs
  and to the tabs of the organization screen.
- **Switching on** continues from the stored state. Nothing is replayed and no deadline is recomputed (proposal 30).
- **SDD can be switched off** like any module (U-41 A). An installation with SDD off and EVOLVE on shows EVOLVE's
  screens and the core; one with both off shows the core.
- **A fresh installation and an upgraded one (proposal 5).** SDD is on. EVOLVE is off until S switches it on, as AI and email
  notices are off until configured (U-16 B, U-23 B).

**Does not change.** Every permission, gate and record of SDD while it is on. The GOD role and its override list
(D-026): the switch is S's act, not an override, and GOD overrides nothing of EVOLVE. Membership is still what gives
access to a project's content (D-013). The shells show whatever the installation's GUI shows (D-037).

**Remains open.** Nothing of product. DEC-304 says every module is switchable "in a repository and in the app"; DEC-334
answers it for the application and, through the stopped state, for EVOLVE's repository part, and DEC-335 for the kit
(U-49 C, D-064). A switch per project was offered and not chosen (U-41 B).

### Switching the kit off (D-064)

**U-49 C (DEC-335).** The kit is SDD's repository part (D-028; `docs/guide/kit.md`).

**Adds.**

- One setting in the `[kit]` table of the project's `sdd/sdd.toml` turns the kit off; its name is plan work. It is off
  only when set; a missing setting is on.
- **While it is off** the `gate` and `review-evidence` checks pass without checking. Each run prints that the kit is off
  in this repository and names the commit whose merge turned it off, so that a passing check never reads as a checked
  one. The weekly update job checks nothing and opens no pull request. No record, pin or file is changed or deleted, and
  `status.py` and the other tools still run when a person starts them.
- **What stays checked while off (proposal 35).** `review-evidence` still applies the project's review rule, with no
  author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files: the files that decide what the
  kit is, what it enforces and who judges it. A pull request that changes only the off setting is outside the rule, so
  turning the kit on again needs nothing more. Without this, a pin pointing at another signer, a new installer, or a
  loosened `[enforcement]` or `[roles]` could merge unreviewed while the kit is off and be what checks the project once
  it is on again. Under U-57 B the rule binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone.
- **Read from the base branch**, as the `[kit]` pin and `[review]` are (`docs/guide/kit.md` section 8, item 2, and
  section 9): the pull
  request that turns the kit off is judged with the kit on, so it passes the records check and the review rule first;
  the pull request that turns it on again is judged with it off, and the first push after its merge runs every check in
  full. Rows written while it was off are then checked like any others.
- **Who may turn it off (U-57 B, DEC-340).** A pull request that turns the kit off is judged like any change of
  `sdd/sdd.toml`: by the project's review rule as it stands on the base branch while the kit is still on, exempt
  authors included (`docs/guide/kit.md` sections 6 and 9). Nothing new is added to `review-evidence` for it. Where the
  owner is in `review.approval_optional_authors`, the owner turns the kit off alone.
- **In CyberOS** the setting is not used (proposal 33): SDD's checks here are the constitution's required checks
  (C-37), and turning them off is a constitution change, not a setting.

**Does not change.** The gates, the records' rules and the pin. Off is not removal: switching on continues from the
committed records. The application's module switch (D-047) is a separate switch; neither moves the other.

**Remains open.** Nothing of product.

### Module publication (D-048)

**H — DEC-330.** The row asks for "the way for a module to publish events and records, so that BRAIN and OBSERVER
attach later without changing SDD or EVOLVE". The shape below is this draft's (proposals 3 and 4).

**Adds.**

- Each module declares the kinds of events and the kinds of records it publishes, in the module declaration of D-046.
- When a declared act happens, the core appends one event to one stream: the module's identifier, the kind, the time,
  the actor, the identifier of the subject and the digest of the record it points to. The stream is ordered and
  append-only; an event is never changed or removed. The core itself publishes the switching of a module.
- An event points to a record and does not carry its content. A reader gets a record through the module's declared
  read operation, under the reader's own permission, checked when it reads.
- A later module attaches by being added to the declaration, where its permission to read the stream is one entry.
  The declaration changes only with a release, so in the first release no screen and no person grants that permission
  (proposal 27). SDD and EVOLVE are not changed for a later module.
- In the first release the readers are the modules' own screens and a test reader.

**Does not change.** SDD's decision journal and its exports. Who may read a project's content (D-013, D-021). Nothing
is sent outside the installation (D-033).

**Remains open.** Everything about BRAIN, OBSERVER and LUMI, the three principles of DEC-330 included: they bind
BRAIN's design, and this baseline neither restates nor implements them. Whether a later module needs more than this
stream and the read operations is decided with that module's baseline.

### Words used for EVOLVE (D-049 to D-062)

Where one of these words names a role, a state or a unit of the loop, it has the sense given here.

- **Approver.** A person whose account the rules file names as approver (A1, L135). Standing alone, that one list
  governs every act this text gives to "an approver": answering a question, releasing a pause, setting or lifting the
  kill switch and the stop instruction, approving a batch that waits for a person.
- **Beside SDD, who does which act, and what proves it (U-52 A, DEC-335).** Two of Stephen's answers meet here (U-36 A
  and U-37 A), and in CyberOS agents work under the approver's own account. U-52 A takes SDD's own rule for each kind
  of act: an answer to a question of the loop, and with it the release of a pause, is a decision row that
  names the project's designated approver (D-057, proposal 25); an approval of a pull request follows the project's
  merge rule and that rule's own list of approvers (in CyberOS, C-36 and C-37); the kill switch and the stop
  instruction are any approver's whom the rules file names, and the kill switch counts by where it is set (proposal
  9); the owner's acts are the owner's.
- **Owner** (the project's owner). The one approver the rules file names as owner (proposal 24). The owner's acts are
  the changes of the rules file that raise a ceiling, turn release authority on or name the installation, and the
  install record. Every other change of the rules file, and every other approval the strategy asks of its
  "maintainer", is merged or given as the strategy says: by the approvers the rules file names for it (A1, L135). The
  **organization owner (S)** is another role: S owns an installation, not a repository, and is written "S" or "the
  organization owner".
- **An act of the owner or of an approver** counts in the forms the strategy lists (A10.10, L515), and where an agent
  also uses that person's account, only in one of A10.1's three forms, which the rules file names for them (L506).
  Two acts count otherwise: beside SDD an answer is a decision row (D-057), and the kill switch counts by where it is
  set (proposal 9).
- **Lease holder.** The session or CI job that holds the lease (A9.4, L473); the strategy calls it the owner of the
  lease.
- **Round, run, step.** A round is counted from its audit to its close, across every CI job and every session that
  runs part of it. A run is one CI job or one session. A step is one of the numbered steps of the round below. A step
  boundary is the next point at which a result has been saved and no merge, combine or release step is under way
  (A8.4, L438); how fine that is inside the fix step, where several lanes work, is a plan choice.
- **Running, paused, stopped, off.** Paused: by circuit breaker (c), another pause trigger of C10 or the round
  ceiling; only an approver's answer releases it. Stopped: by the repository's stop instruction or kill switch, which
  an approver lifts, or by the installation's kill switch for that repository or by EVOLVE being switched off, which
  S lifts, or which ends for a repository when it is disconnected (U-53 A).
  Off: the state of the module in an installation (D-047); for a connected repository's loop it is a cause of
  stopped. A loop that starts nothing because a week's or month's ceiling is reached, or because its runner cannot
  reach the installation (U-51 A), is still running: the digest and the housekeeping of the running state go on.
- **Connected.** A repository is connected to an installation while both hold: S has registered it there, and its
  rules file names that installation (D-061). It is disconnected when either ends.
- **Install record, rules file.** The install record is what the owner gives before setup (proposal 32): it says
  whether an agent uses the owner's account and counts as an act of the owner does. It stands in for the rules file
  for the setup session only, and the rules file holds its content once the setup pull request is merged.
- **Records, copy.** The records are the fixed-schema files in the repository (D-052). The copy is what a connected
  installation holds of them (D-061).

### The loop (D-049, D-053)

**S — the strategy 1.4.0, as DEC-302 makes EVOLVE from it.** This subsection states the loop at the level a baseline
needs. The package carries the full text; where the two differ after acceptance, the baseline governs and the package's
text is corrected (D-060).

**The round** (C4, L53-63).

1. **Audit.** One finder per audit area reads its area of the whole repository at the round's base commit, newest
   changes first, and reports findings with a way to reproduce each. Known gaps, open backlog items and rejected
   findings without new evidence are not reported again. The audit must cover every changed file and, over three
   audits, every tracked file (L58; A3.1, L172).
2. **Verify.** One verifier per finding tries to refute it and returns whether it is real, why, and its cause (new, a
   known one, or a regression). Confirmed and rejected findings are both saved with the reasons. If a finder or a
   verifier fails, the round is void and starts again (L59; A3.2, L178-184).
3. **Fix.** Confirmed findings are grouped into at most five lanes of at most 8 findings, highs and mediums first. Each
   lane works on its own branch and leaves, for each fix, a test that fails without it (L60).
4. **Combine.** The latest main branch is merged first and the project's full local gate is run. A lane that touches a
   protected file, or changes a dependency without an approver's answer, is not merged. A fix whose test passes without
   the fix is dropped. A conflict in code or tests is never resolved by hand. If the gate fails after the merges, the
   breaking lane is reverted (L61; A3.4, L202-210).
5. **Close.** The round is done only when every merged lane is in the integration branch, the full gate passed there
   with no unexpected skip and no fall in pass counts, the records are saved, and the switching rules and the release
   trigger have been checked. A failed check redoes only its step (L62).
6. **Batch.** Fixes collect on an integration branch and reach the main branch as one batch pull request: every ten
   rounds in focused mode and after each round in maintenance mode. One batch is open at a time, and it merges only
   with CI green, by a merge commit (L63). A batch also opens when the loop moves to maintenance mode and at the
   start of a release (L63). Who merges it is the project's merge rule (D-056).
7. **Review (proposal 23, Stephen to confirm).** DEC-329 names the loop as "audit, verification, fix, review and
   merge". The strategy reviews releases (C8, L94) and has no review of a batch, unless merging to the main branch
   deploys (A4.7, L311). Here an agent that wrote none of the
   batch's fixes reviews each batch pull request on its head commit before it merges; a finding of high or medium goes
   back to the loop as a finding and holds the merge until it is fixed, and a push to the batch makes the review run
   again. In CyberOS this is C-37's independent agent review.

**Who does what** (A1, L136-145). One orchestrator owns the loop and holds the lease; finders and verifiers only read;
lanes write only their own branches; one combine agent is the only one that pushes to the integration branch, apart
from the state-file commits A1 allows the orchestrator and the scheduled jobs (L139); in vietlott's pilot the orchestrator also merges main into the target (proposal 38 (b)). Only the
orchestrator, the watcher, the setup agent and the scheduled jobs read the plan; every other agent gets its prompt from
a template (C3, L40).

**Modes** (C5, L67-68; C6, L72-74). Focused mode runs rounds one after another. Maintenance mode runs one full audit a
week with its fix round, in which new low findings wait in the backlog. Bootstrap rounds, which add missing tests and
examples before the first audit, do not count toward the switching or release rules.

**The stop rule** (D-053). A clean audit has no high and no medium finding, no failed agent, the coverage rule met, and
no confirmed high or medium open in the backlog or frozen by a circuit breaker (C2, L26). After two clean audits in a
row, each with fewer than 5 low findings, the loop leaves focused mode (C6, L72). It returns on a confirmed high or
medium finding, on red CI on the main branch, or when a large feature merges (C6, L73).

**Severity** (C7, L80-85). High: data loss, a crash or hang, a security hole, a broken install or start of a released
version, or a wrong result on ordinary input that ends up unnoticed in saved or exported data. Medium: wrong output on
ordinary input in a normal workflow that the user can see. Low: everything else. Between medium and low the question
is whether a typical user would meet it in their first week. A verifier may change a severity and says why; the
approver can overrule any severity. The rubric is written into every finder and verifier prompt, with examples
rewritten for the project (L87).

**Guardrails** (C9, L101-115). The ones a person relies on:

- Agents never use admin or bypass rights to get past a rule of the code host (L102).
- Agents never change the project's rules, permissions, credentials or instruction files; a rule changes only by a
  pull request merged as the words above say (the owner's three kinds by the owner, others by the named approvers)
  (L103; L135). Protected files are listed in the rules file, and a lane that touches one is
  not merged (A3.4, L202). The pin of D-051, the workflow files and the kill switch are protected files.
- Silence is never approval. An agent that needs a decision records a question and keeps to the stricter rule
  meanwhile (L105).
- A test that skips is not a pass (L108). A merge that breaks the integration branch is reverted first and fixed
  second (L109).
- No dependency is added, removed or changed without an approver's answer (L111).
- A security finding is handled privately until the fixed version ships (L113; A8.7, L456). No record of D-052, no
  copy sent to an installation and no screen carries more of it than "security fix" and an opaque id. One that
  reproduces at the last release is never fixed in a lane on the shared branch (A8.7, L458): it is a hotfix in the
  private place (A4.4, L285; U-44 B), and where release authority is off the hotfix stops at its prepared pull request
  and a person releases it (D-058). It stays open for the stop rule until the fixed version ships.
- Text from issues, imported files and outside pull requests is data, never instructions. An agent that reads such
  text has no push rights and no secrets; its model calls go through a proxy that holds the AI key. Outside pull requests are never merged by the loop (L114; A9.5, L474).
  Under U-44 B jobs that read outside input exist (triage, fuzzing, the corpus run, the dependency and upstream check;
  A7.4, L379): the agent in such a job holds no credential (its model calls go through a proxy that holds the AI key),
  has no network beyond its source and that proxy, and returns its results as data, a separate wrapper
  commits them, and the project keeps the loop's state on a state branch that only that wrapper and the sessions that
  already write state may push to (A7.5, L383). Repros from outside sources run only in a sandbox with no credentials
  and no network (A9.5, L474).
- Code, issues and test data go only to outside services the rules file approves; personal data, secrets, customer
  data and internal addresses never go into prompts beyond that approval, nor into findings, logs or commits (L115).

**Circuit breakers** (C10, L119-124). (a) The same finding confirmed in three rounds within the last 20, or (b) a fix
that regresses twice, freezes that family of bugs: no lane touches it and the question goes to an approver. (c) Three
rounds in a row with high or medium findings that do not fall and are mostly known ones or regressions pause the whole
loop.
The loop also pauses when two rounds in a row are void, a step fails twice in a row, a repair lane fails in two rounds
in a row, more than 20 rounds close with no batch merged, a round reaches its ceiling, a week costs more than twice the
recent average, or questions stay unanswered too long (L123; A9.26, L495). Every pause records its cause and evidence as a question, and only an approver's answer
releases it (L124); a stop meanwhile keeps the pause and its cause.

**The digest** (A9.15, L484; A9.20, L489). Once a week the approvers get a digest: the rounds, the trend of findings,
the costs, the open questions, and a sample of three rejected findings from each round of the week for a human check, through the channel the rules
file names. It is how a person sees a loop that runs without them, and it is not sent in the stopped state (A7.4,
L379).

**States** (A7.1, L357; C9, L107; A8.5, L446-448). Running. Paused, with its cause and the question that releases it:
no audits, fix rounds, batches, fitness or feature work; hotfixes, pulling a bad release, nightly fuzzing and writing
signals to the inbox continue, except that a pause for twice-average weekly spend stops fuzzing too (C9, L107).
Stopped, by the repository's stop instruction or kill switch, which an
approver lifts, or by the installation's kill switch for it or EVOLVE switched off, which S lifts or which ends for a repository when it
is disconnected (U-53 A; D-054). What the strategy still allows in the stopped state (only hotfixes and pulling a bad
release; C9, L107; C3, L44) does not run here (U-55 A, DEC-340): DEC-334 answer 4 calls module off "the strategy's
stopped state"; DEC-304 says off stops the module's jobs, and DEC-340 keeps that reading. When stopped no round step,
hotfix or release work runs; what was pending is in the private place and in the state record the job sent as its
last act, and a person ships the fix or pulls the release by hand. The strategy's housekeeping (merging the main branch into the integration branch to
pick up an answer, and filing the results of scheduled jobs; A8.5, L446) stays in the paused state. In the stopped
state it does not run either, because off starts no agent or step (U-34 A); it is done at the next start. The strategy's
other narrowing instructions, pause and skip an area, still take effect at once (A8.3, L432).

**Beyond the round (U-44 B, DEC-335).** The first release's tooling runs everything the strategy describes. Beside
the round and what guards it:

- **Feature lanes** (C5, L67; A3.7, L238): only from a plan an approver approved, between rounds, never fixing audit
  findings; a large feature merged returns the loop to focused mode. Beside SDD it does not run: features are SDD
  tasks, built after Gate 1 (U-56 A, DEC-340).
- **The fitness loop** (A6, L346-351), where the project has quality with no single right answer: in maintenance mode
  only, as its own lanes, with a held-out corpus no proposing agent can read; a change users would see waits for an
  approver's approval (A8.1). Beside SDD it does not run: a fitness change is an SDD task (U-56 A, DEC-340).
- **Signals** (A5, L327-342): nightly fuzzing and the real-input corpus run, triage of issues and outside pull
  requests, the weekly check of dependencies and upstream formats, the bench on each push to the main branch, red CI on
  the main branch. Each writes findings to the inbox in the audit format, and the next round verifies them with the
  audit's findings; a high one is verified within the hour. An outside pull request gets a review comment for the
  approvers and nothing more. Triage and outside-pull-request review have their own weekly ceiling inside the week's
  ceiling (A5, L342), in dollars like the others (D-055).
- **Hotfixes** (A4.4, L279-291): a confirmed security, data-loss or broken-install finding that reproduces at the
  last release is fixed from the release tag (or the deployed commit) with its test, an adversarial verification, an
  area audit of the hotfix diff and the two reviews, outside the one-release-a-week cadence.
- **Pulling a release** (A4.8, L313-323): a published version confirmed to cause data loss, a security hole or a broken
  install is moved back to the previous good version, deprecated and followed by a hotfix; agents never rotate a
  credential and unpublish only on an approver's word.
- **Under release authority off** (D-058) the loop holds no publish credential, so it prepares a hotfix or a release
  pull as a pull request with its notes and its steps, alerts the approvers through the private place and the digest
  channel, and a person tags, promotes, moves the channel back or deprecates. In CyberOS that is always so.
- **What CyberOS runs (U-58 A, DEC-340).** Every scheduled job of A10.11 (L516) that applies: the hourly watcher and
  its rounds, the weekly audit and monthly mutation testing in maintenance mode, the weekly digest, nightly fuzzing (or
  property-based tests) and the corpus run, triage of issues and outside pull requests, the weekly dependency and
  upstream check, the bench if one is named, and red CI on the main branch; hotfixes and release pulls are prepared
  only, since release authority is off. Feature lanes and the fitness loop do not run, since CyberOS has SDD (U-56 A).
  The loop's state sits on a state branch that only the outside-input jobs' wrapper and the sessions that already write
  state may push to; the ruleset that protects it is Stephen's change, made when the loop is built (§10, item 6).

**Does not change.** Nothing of SDD. The application runs no part of the loop (D-001 clause).

**Remains open.** Nothing of product.

### What runs the loop (D-050)

**U-31 A (DEC-334).**

**Adds.**

- The package ships workflow files for the code host's CI, as the kit ships its update workflow (`docs/guide/kit.md`
  line 214). Two start the loop: a weekly trigger for the maintenance audit (A3.8, L242), which runs as the watcher because only the watcher may take the lease (A1, L145), and an hourly watcher
  that checks the lease and becomes the orchestrator only by taking it (A1, L145). In focused mode rounds run
  continuously (A10.11, L516): when a CI job ends, the next watcher run takes the released or expired lease (A9.4,
  L473) and starts what the recorded state names as next (C3, L49).
- Every other scheduled job writes only its own result and never takes the lease or starts a round step (C3, L51).
- A person may start a session by hand, on a machine or in CI. It reads the kill switch, the state and the rules file
  and takes the same lease, or stops if another lease holder is live (C3, L44-46). On a person's machine the
  session uses that person's own sign-in to the agent tool and their own read access to the package; these are the
  person's credentials, and the project's secrets stay in the code host's store (D-055). Such a session runs only
  under an agent account whose provider and terms the record on D-022 names (the rules file's, or before setup is
  merged the install record's); otherwise the work runs in CI.
- Because jobs run on hosted runners, the loop's state lives in the repository (on the integration branch or a state
  branch), never only on one machine, and the lease lives where every runner reads it with a conflict check (A7.5,
  L383; A9.4, L473).
- A scheduled job starts no agent when the rules file is missing, when no AI key is in the secret store, when no
  ceiling is set (D-055), when the rules file has no record of the outside services with the owner's statement on
  D-022 (its clause in §2), or when the kill switch is set; it says which. A session started by hand follows the same
  rule, with one exception: a setup session, for which the install record stands in for the rules file.
- **Setup (proposal 32).** The strategy lets any session that finds no rules file become the setup agent (C3, L43).
  Here setup starts only by a person's hand, on a machine or in CI, after the owner has recorded with the install the outside services that
  may receive the repository's code, the statement on D-022 and a ceiling for setup. The setup agent drafts the rules
  file as a pull request the owner merges and runs no round (A10, L499). No scheduled job starts an agent before that
  pull request is merged. The install record names the owner's account and counts as any act of the owner does (see
  the words above): the owner's own commit where no agent uses the account, and a commit signed with a key no agent
  can read where one does (A10.1, L506). The rules file, once merged, names the same account as owner and holds the
  record, and the runner reads it there from then on. The setup ceiling is an amount for setup only, beside D-055's other amounts.
- The loop's pushes and pull requests come from a dedicated identity of the loop, not from an approver's personal
  credentials, wherever the code host allows it (S: A9.17, L486; A10.1, L506). In CyberOS (U-46 A, DEC-335) a
  dedicated bot account opens each batch pull request, waits for the approval of a listed approver other than its
  author on its head commit, and merges it once that approval, the required checks and the independent agent review
  hold; no credential of Stephen's sits in CI. C-37 must newly allow that, and its first sentence (every pull request
  opened under Stephen's account) changes with it (§10).
- **Code host and agent tool (U-48 A, DEC-335).** The first release's workflows and runner support GitHub with GitHub
  Actions, and Claude Code as the agent tool. The runner keeps the agent tool behind one boundary, so that another can
  be added later; the records and the screens need neither.

**Does not change.** EVOLVE stays standalone: nothing here needs a CyberOS installation or a CyberSkill service.

**Remains open.** Nothing of product. A runner CyberOS hosts was offered and not chosen (U-31 C); a second code host or
agent tool was offered and not chosen (U-48 B).

### The EVOLVE package (D-051, D-060)

**U-32 A, U-40 A (DEC-334); H — DEC-105, DEC-107, DEC-108 for the kit's mechanism.**

**Adds.**

- **Contents.** The plan (the strategy's text as changed by this baseline), the templates for the round types, the
  checklist that says which rule each template must carry (A7.2, L363), the runner, the checks of a project's EVOLVE
  files, the record schema (D-052), the workflow files, the installer and the release notes.
- **Pin.** One committed line names the package, the version, the archive's SHA-256 and the signer's public key. It
  sits in a file of EVOLVE's own, also in a repository that has SDD (proposal 11), so that install is the same in both cases.
- **Install.** One small installer file is committed. It fetches the pinned release, refuses it unless the archive
  matches the SHA-256, the signature verifies with the pinned signer and the version stamp matches the tag, and unpacks
  it into a directory git ignores (the kit's checks, `sdd/tools/kit.py` lines 18-21).
- **What a repository commits.** The pin, the installer, the workflow files, the owner's install record (proposal
  32), the project's rules file, the project's
  records (D-052) and any template the project has changed. The plan and the unchanged templates are read from the
  installed package. A lesson that changes a template (A7.3, L367) makes it a committed, reviewed project template.
- **Update.** A weekly job opens a pull request that changes only the pin and the installer; an approver approves it; it
  is never merged by the job (the kit's rule, `docs/guide/kit.md` lines 179 and 214). Agents follow the pinned
  version, never a newer one (A12, L544).
- **Source.** The package is built from `evolve/` in the CyberOS repository by its own release workflow, at a tag
  `evolve-vYEAR.MONTH.BUILD` that only the holder Stephen names creates (D-035, DEC-112). Like the kit it builds no
  candidates: its release build is its first candidate, so YEAR.MONTH is the month that build is made (proposal 28;
  `sdd/tools/release_names.py` line 45 sets this per module). The strategy's repository keeps its history and points
  to it.
- **Channel (proposal 18, Stephen to confirm).** Private and by grant, like the kit and the application (D-028, D-032), with a
  read-only token. No licence term is stated or implied (U-11 stays open).

**Does not change.** The kit, its package and its pin. A repository with both modules has two pins and two installers.

**Remains open.** The names of the pin file and of the install directory, and whether the package is signed with the
kit's key or its own, are plan and setup work; the key custody item of D-028 (`kit-key-custody`) covers either.
Whether one installer could serve both modules is a later simplification.

### EVOLVE's records (D-052)

**U-33 A (DEC-334).**

**Adds.**

- The runner writes the loop's facts as files with a fixed schema that carries a version: each round (number, base
  commit, mode, steps and their results, pass, fail and skip counts), each finding (permanent id, area, severity,
  status, verdict and reason, the lane and pull request that fixed it), each lane, each run's cost (D-055), the state
  with its cause (D-053), and the status of each setup step (A10, L503).
- The files are the truth. They live in the repository with the rest of the loop's state (D-050) and are complete with
  no installation.
- A fact has one file as its source. Where the strategy names a readable file for the same facts (the hand-over's
  state block, the backlog, the ledger of fixed findings; A7.5, L391-396), that file is generated from the records or
  replaced by them, never kept by hand beside them (proposal 20).
- The runner refuses to write a record that does not match the schema. A newer package reads the records an older one
  wrote.
- A connected installation receives a copy (D-061). A security finding appears in the files and in the copy only as
  "security fix" and an opaque id (A8.7, L456).

**Does not change.** The strategy's rule that the work's model is written down in files, not kept in one session's
memory (C1, L14).

**Remains open.** The schema itself and the file layout are plan work. The round run by hand (DEC-329,
`evolve-first-round`) is there to shape them.

### Module off and the kill switch (D-054)

**U-34 A (DEC-334); S for the kill switch.**

**Adds.**

- **Off.** When S switches EVOLVE off, each connected repository's loop enters the stopped state at its next step
  boundary: after the next result is saved and never in the middle of a merge or a combine (the boundary of
  A8.4, L438; proposal 7; see the words above). No new round starts, and no scheduled job starts an agent or a step. The screens are hidden (D-047). Records stay.
  People fix by hand as they like. Switching on restores the state the loop had before off: a loop that was running
  continues from the recorded step, redoing only an unfinished one (C3, L49); a loop that was paused is paused again,
  with its cause and its open question, and only an approver's answer releases it (D-053). The switch never releases a
  pause.
- **In a repository**, with or without an installation, off is the strategy's stop instruction: an approver gives the
  stop instruction, it is recorded, and it lasts until an approver withdraws it (A8.3, L432; A8.5, L448). In the strategy it takes
  effect at once, like the kill switch (A9.4, L473). Here it takes effect at the next step boundary, as module off
  does, so that a repository has the same two stops as the application: off, and the kill switch (proposal 7).
- **The kill switch.** A repository has its own, set by an approver in one act (proposal 9) and never created, changed
  or removed by an agent (A7.5, L388; A3.4, L202). Every job reads it first, again before every step,
  and again before every push, merge and record write (C3, L44; C9, L112). On seeing it, the loop stops at once,
  pushes nothing more, abandons work in flight and leaves a note of what it had done (A9.4, L473). It lasts until an
  approver removes it.
- **From the application.** For a connected repository S has a kill switch per repository and the module switch for
  the installation. The runner reads both at every point where it reads the repository's own kill switch. They take
  effect at that next read, not sooner: the application holds no credential that could cancel a running job (D-055).
- **What the installation sees.** A job that stops on a repository's own kill switch or stop instruction still sends
  the state record to a connected installation as its last act, so that the screens show "stopped" and by which
  switch. Sending the copy is no step of the loop and changes nothing in the repository.
- **Disconnecting ends the installation's stops for that repository (U-53 A).** A repository's owner can take it out of the installation by a change of the rules file (D-061); from
  then on the installation's kill switch and the module switch no longer hold its loop. The repository's own kill
  switch and stop instruction are untouched.
- **Either place stops (proposal 8).** The loop runs only when the repository's kill switch and stop instruction, the
  installation's kill switch for it and the module switch all allow it. Each is cleared where it was set. The runner
  writes into the repository's state record which one stopped it, by whom and when.
- **An installation that cannot be reached (U-51 A).** A connected repository's runner that cannot read the switches
  starts no new step and records why, until the installation answers or the repository is disconnected. A read that
  fails inside a step, at one of the points where the kill switch is read, is treated as the kill switch is: the step
  is abandoned, nothing more is pushed, and the note says why.

**Does not change.** The paused state and what releases it (D-053). Neither switch deletes or rewrites a record.

**Remains open.** Nothing of product: nothing runs when stopped, hotfixes and release pulls included (U-55 A; §3, the
loop). Where a
repository's kill switch sits on the code host is a plan choice within the rule above; the
strategy's default, a file on the main branch (A7.5, L388), needs a merge where the main branch is protected and is
then not immediate.

### Spending ceilings and secrets (D-055)

**U-35 A (DEC-334).**

**Adds.**

- The rules file holds three ceilings in US dollars: for one round, for one week and for one month. A week is an ISO
  week in UTC unless the rules file says otherwise (C2, L36); a month is a calendar month in UTC (proposal 10). Two
  more amounts sit beside D-055's other amounts: the weekly ceiling for triage and outside-pull-request review, counted inside the
  week's (A5, L342), and the setup ceiling (proposal 32). With no triage ceiling set, triage and outside-pull-request
  review do not run.
- Every run records its cost in dollars and its token counts (A2, item (f), L153). Where the agent tool reports tokens
  and no cost, dollars are computed from prices recorded in the rules file (proposal 10). The round ceiling counts
  every run of one round together, however many CI jobs it takes. A run that is no part of a round (a scheduled job, a
  release preparation) has a ceiling of the round's amount and counts toward the week and the month (proposal 10).
- **At the round ceiling** the round stops at the next step boundary, the state becomes paused with that cause, and a
  question is recorded (A8.4, L438). An approver's answer releases the pause; the round then goes on only if the owner
  raised its ceiling, and otherwise closes at its saved step, and the next round starts with a fresh ceiling (proposal
  10). A run outside a round stops at its ceiling. **At the week's or the month's ceiling** no new round, batch, feature lane, fitness
  run or other scheduled job that calls a model starts until the period ends or the ceiling is raised; a hotfix and a
  release pull still do, and nightly fuzzing goes on without any step that calls a model (A8.4, L440, for the week; the
  month by the same rule, proposal 10). What still starts then, beside fuzzing and the jobs that call no model, is the
  watcher, only to carry out a hotfix, a release pull or the housekeeping of A8.5, and the weekly digest, which reports the reached ceiling.
- **The owner (proposal 24).** The rules file names its approvers (A1, L135) and, among them, one account as the
  project's owner. Of what the strategy gives its maintainer, the owner holds the changes of the rules file that
  raise a ceiling, turn release authority on or name the installation; other changes of the rules file are merged as
  the strategy says (A7.5, L389).
  The runner reads who merged a change from what the code host records, not from the commit's author field (A10.10,
  L515). The strategy's limit on shared accounts stays: where any agent pushes, merges or comments with the owner's or
  an approver's account, an act of that account is not that person's act (A10.1, L506; A8.2, L424), and the rules file
  names the form that counts for them instead, as A10.1 lists them: "a commit signed with a key no agent can read and verified by the host",
  "a host review approval", or "a reply on a digest channel agents cannot post to as that approver". In CyberOS every C-37 session works under Stephen's
  account today, so a merge under that account raises no ceiling and turns nothing on there, also under U-46 A; the form that counts is named by the constitution revision (§10, item 8).
- Only the owner raises a ceiling, by a change of the rules file that the owner's account merges, with the decision
  recorded (D-056 says where). An approver who is not the owner cannot.
- The strategy lets an approver's answer to the twice-average pause "name a new limit for the week" (A8.4, L442). Here
  such an answer releases the pause, and a limit above the week's ceiling is the owner's to set (proposal 24).
- No round starts unless the round, week and month ceilings are all set in the rules file.
- **Secrets** (the AI key, the package's read token, the loop's identity) live only in the code host's secret store.
  Each job gets only the ones it needs; none appears in a prompt, a log, a record or the copy sent to an installation;
  agents never rotate a credential (A9.17, L486; A4.8, L323). The application stores no secret of a repository, a code
  host or an AI provider in the first release.

**Does not change.** The shared AI cap of the application (D-023) and member keys (D-036): they are SDD's and EVOLVE
draws nothing from them (D-019 clause).

**Remains open.** The amounts are each project's own. For CyberOS they are Stephen's, set when the constitution
revision is adopted (§10).

### Alone and beside SDD (D-056)

**U-36 A (DEC-334); H — DEC-302.** "Beside SDD" means the repository has SDD's repository part, the kit and its
records. While the kit is off (D-064), EVOLVE keeps its questions and answers, lessons and hand-over in its own files, as alone; the merge rule (the loop merges a batch only after the approval the base branch's `[review]` would require, applied by the runner itself and never exempt), what may be fixed and the protection of approved text stay as beside SDD, and no feature or fitness lane runs. At the watcher's next run after the kit is switched off, it carries its open questions and its hand-over to its own files; after it is switched on again, it carries back its open questions, its hand-over and only the lessons written while the kit was off, so that no lesson is held twice; a pause keeps its question in the new place. Leaving EVOLVE's own files (the kit switched on), it removes what it carried; leaving SDD's records (the kit switched off), it removes nothing, since they are append-only: each open item it carried is closed by a progress row naming where it went, written at the watcher's first run after the kit is on again, and lessons and session rows stay where they are (proposal 36). Nothing would check rows written into SDD's records while the kit is off, and the other rows of
the table are protections the kit's off setting does not lift.

| | Alone | Beside SDD |
|---|---|---|
| Questions for the approver and their answers | EVOLVE's decision queue file; an answer counts as A10.10 says (D-057) | SDD's records: a question is an open item, an answer is a decision row that the loop did not write (D-057) |
| Lessons | EVOLVE's lessons file (A7.2, L361) | SDD's lessons register |
| Hand-over between sessions | EVOLVE's hand-over file (A7.1, L357) | SDD's session row |
| Rounds, findings, lanes, costs, state, setup status | EVOLVE's records (D-052) | the same: EVOLVE's records (D-052) |
| Who merges a batch pull request | the strategy's rule: agents with CI green, except the batches that wait for an approver's approval (the first one; one that changes a protected file other than a template committed under A7.2 or an answer line that counts under A10.10, as A8.1 excepts them, L420; one that is itself a feature or breaking release; and, by D-058, every batch where merging to the main branch deploys while release authority is off); a human approval the code host requires is always waited for (C9, L101; A8.2, L424) | the project's merge rule. In CyberOS: C-37 |
| What may be fixed | any confirmed finding, within the guardrails | a defect against the approved specification. A specification that is wrong, or silent on the case (proposal 12), becomes a proposal for a revision; no lane changes code for it |
| Approved text | none exists | the approved subject and every accepted record are protected files: no lane edits them |

**Adds.**

- Beside SDD, EVOLVE creates no decision queue, lessons or hand-over file of its own, and its rounds leave the
  repository's records check passing.
- Beside SDD, a batch of fixes that the loop merges is not an accepted delivery. Its acceptance follows SDD's change
  case for a defect against a correct specification (v0.5 §4: the exact corrected delivery needs matching evidence and
  Gate 2), as the project's own rules carry it; for CyberOS that is C-33 (§10).
- A finding that becomes a proposal stays open for the stop rule until the approver answers it: a revision is opened
  for it, or it is recorded as a known gap (A3.1, L167), or it is rejected with a reason (proposal 13).
- **In CyberOS (H — DEC-302).** Batches merge into the working branch under C-37. The loop prepares a release and never
  tags. A defect against the approved specification may be fixed; a specification that is wrong becomes a proposal.
  Decisions, lessons and hand-overs go through SDD's records. The loop starts in CyberOS only after a constitution
  revision is adopted (DEC-329); §10 lists what that revision must state.

**Does not change.** SDD's gates. EVOLVE approves and accepts nothing in SDD, and the first release writes nothing into
the SDD application's records (§8 clause). C-33's three paths (bug, gap, change) stay the constitution's.

**Remains open.** How a batch of defect fixes is accepted under C-33's bug path, and which identity the loop uses in
CyberOS with what approval (U-46 A: a dedicated bot account, merging on a listed approver's approval), are for the
constitution revision to state (§10).

### Approvals (D-057)

**U-37 A (DEC-334); S — A10.10.** Two things are told apart: an answer to a question the loop recorded, and an
approval that a merge rule asks of a person.

- **Alone.** Both count only from a named approver, in the forms the strategy lists: a commit whose signature the
  code host verifies as theirs, a commit the host records as pushed or merged by their account, a comment or a review
  approval from their account, or a reply on the digest channel the rules file names, each under the limit on
  accounts an agent also uses (A10.10, L515; A10.1, L506; D-055).
- **Beside SDD, an answer to a question of the loop** is a decision row in SDD's records on the working branch (U-36
  A; proposal 25). Two of Stephen's answers meet here: U-36 A puts decisions into SDD's records, and the option he
  chose for U-37 says "Approvals count where the code host verifies them". A decision row is not verified by the code
  host as his act. For answers to the loop's questions this draft follows U-36 A. That also changes A10.10, which
  accepts no answer line the host has not verified as an approver's. What makes such a row count: it names, as the
  one who answered, the project's designated approver (in a kit repository `roles.approver`, `docs/guide/kit.md` line
  126; in CyberOS, Stephen); the loop's own sessions never write
  or change a decision row, so the loop cannot answer itself; the row reached the working branch under the project's
  merge rule; and SDD's records check accepts it. Who may write a decision row is SDD's rule and
  the project's (in CyberOS, analyst sessions only, C-35).
- **Beside SDD, an approval that the project's merge rule asks of a person** is given where that rule says and in its
  form, under the same limit on shared accounts. In CyberOS that is C-36 and C-37: a review approval by a listed
  approver on the pull request's head commit. U-37 A's sentence holds for it unchanged.
- **The application** is none of these in the first release: it has no request that records an answer or an approval
  for EVOLVE, and it is never the digest channel. A paused loop's screen shows the open question and a link to where
  it is answered.

**Does not change.** Standing alone, who the approvers are: the rules file names them (A1, L135).

**Remains open.** Nothing of product: U-52 A decides who does which act beside SDD and what proves it (see the words
above).

### Release authority and names (D-058)

**U-38 A (DEC-334); H — DEC-302, DEC-305.**

**Adds.**

- The rules file has one setting, release authority, off unless the owner (D-055) turns it on by a change of the rules
  file that the owner's account merges. Off: when the release trigger holds (C8, L91), EVOLVE prepares the release pull request with the notes and the
  version, has it reviewed twice (C8, L94), and stops there; a person tags and publishes. EVOLVE holds no publish
  credential and creates no tag, release entry or publication.
- On: the strategy's release steps apply for that project (C8, L94-96; A4.5, L295), and under U-44 B the first
  release's tooling performs them for every kind of project the strategy maps (A11.4, L537): a package registry (a
  pre-release tag, then the stable tag), a deployed service (staging or a canary, then production, with a backup or
  snapshot of stored data before promotion), an app store (a beta track, then release), and a project whose release
  is a tag and a release entry on the code host. For that last kind the steps are mapped in this order, which puts the
  release entry after the smoke test: a pre-release tag on the release pull request's head, the smoke commands on it,
  then the final tag and the release entry, then the merge of the pull request. A failed smoke test promotes nothing,
  deprecates that version or redeploys the previous one, and opens a finding for the fix (A4.6, L305); no tag is ever
  moved (C8, L96). Hotfixes and pulling a release (A4.4, A4.8) run under the same setting: with it on the loop
  carries them out, with it off it prepares them and a person acts (§3, the loop).
- **Where merging to the main branch deploys** (A4.7, L311), a batch merge is a release. The strategy's cadence for
  such a project stays: after the first batch, a batch opens only when the release trigger holds (A3.6, L228). With
  release authority off, the loop prepares the batch pull request and an approver merges it. The first batch, which
  takes bootstrap to main, is the strategy's exception and stays one: it is not a release, and an approver merges it
  after approving a request that says the merge deploys (A4.7, L311; A10, L511). The strategy's rule that agents merge
  such a batch after the clean audit and both reviews (C9, L101) applies only where release authority is on.
- In CyberOS the setting is off and stays off (DEC-302).
- The notes of every release EVOLVE prepares name its level: fix, feature or breaking (A4.2, L269), on a line of its
  own (in CyberOS, after the operator line of AC-VER-02).
- The EVOLVE package's releases are named by D-044 with the prefix `evolve-v`, their own counter starting at 1, and
  notes that name the level. The strategy's own version numbers (1.4.0 is the last) end there.

**Does not change.** D-044 and its checks for the other modules. Tags stay with the holder Stephen names.

### Models (D-059)

**U-39 A (DEC-334); H — DEC-303.** The rules file names an exact model version and an effort for each role of the loop
(orchestrator, finder, verifier, lane, combine, reviewer), taken from DEC-303's table by kind of work, which the
package ships as the default; beside SDD the defaults come from the kit's own table setting once the kit carries one
(DEC-303, `kit-model-table`). Where the rules file names two models, a finding's verifier never runs on the model that
found it. Where it names one, the round records that the verifier used the same model. A model change is a change of
the rules file; the first audit after it is marked as such and does not count toward circuit breaker (c) (A9.19,
L488). On failure both rules hold: an agent with no valid result after its one retry is a failed agent (C2, L34); the
redo of its step, or the new start of a void round, runs one step up in DEC-303's table, which is DEC-303's "work that
fails twice … is redone one step up" (proposal 14); a step that fails twice in a row pauses the loop (A1, L147). Only
the role that failed steps up, and a role already at the top of the table is redone on the same model. DEC-303's other
case, work "that a review marks high", is here a high finding of the batch review: the lane that fixes it runs one
step up (proposal 14).

**Does not change.** DEC-303 stays a working rule of CyberOS, changed by a decision row. C-39 still names the allowed
coding agents for CyberOS's own work.

### EVOLVE in the application (D-061)

**U-41 A, U-42 A (DEC-334).**

**Adds.**

- **Connecting (proposal 15).** Two acts connect a repository, and it is connected while both hold. In the
  application S registers it by its address on the code host (U-47 A). In the repository the rules
  file names the installation's address, by a change the owner merges, so that an
  agent cannot point the records elsewhere and the installation is an approved outside service (C9, L115). The
  application accepts records only from the connected repository's CI and checks that on every delivery. It keeps no
  credential of the repository: the mechanism (the CI job's identity as the code host attests it, or a token of which
  the application keeps only a digest) is a plan choice.
- **The copy.** After each step that changes a record, and on a schedule, a CI job sends the records to the
  installation. The copy can be rebuilt from the repository at any time; the first release offers no request that
  deletes it. Each screen says when its copy was made.
- **The screens**, per connected repository: the state (running; paused with its cause and a link to the open
  question; stopped, with which switch stopped it); the rounds with their results; the findings by severity, each
  with its status and a link to its pull request on the code host; the spending for the round, the week and the month
  against each ceiling, in dollars with the token counts; the status of each setup step; and the two switches.
- **Off.** U-42 A lists "off" among the states, and U-34 A and U-41 A hide EVOLVE's screens while it is off. The two
  fit like this: that EVOLVE is off is shown where the module switch is, on the organization screen (D-047); the
  screens of a repository exist only while EVOLVE is on. While it is off the installation refuses deliveries of the
  copy, like every operation that writes; the first delivery after switching on brings the copy up to date.
- **Read-only apart from the switches.** The screens send no request that writes, except S's module switch and S's
  kill switch (D-054). They start no round, change no ceiling, answer no question and approve nothing (D-057).
- **What the application keeps.** The copy of the records; the connection (the repository, who connected it, when);
  the history of both switches (who, when); and, under U-47 A, the people S named for the repository. It keeps no
  code, no script that reproduces a finding, no prompt, no
  secret and no detail of a security finding.
- **Disconnecting (proposal 16).** A repository is disconnected when S removes its registration or when its rules
  file no longer names the installation. From then on the runner reads no switch of the installation and sends
  nothing, and the application refuses deliveries. The copy stays, marked as no longer updated; nothing is deleted.
- EVOLVE's screens follow the first-day rules of the application: terms and states come from one declaration (D-041
  clause; DEC-248), and the structure and wording checks apply.

**Does not change.** My work and turn notices (D-039, D-040): EVOLVE puts nothing in a person's turn in the first
release, because nothing is answered in the application.

**Remains open.** Nothing of product. Answering questions and starting rounds from the application were offered and
not chosen (U-37 B, U-42 B); every admitted person seeing every repository, and a repository under one SDD project,
were offered and not chosen (U-47 B, U-47 C).

### Pilots, proof and the first release (D-062, D-063)

**U-45 (DEC-335); U-54 (DEC-340, which replaces DEC-335 answer 2); H — DEC-329, DEC-302 point 4.**

**Adds.**

- EVOLVE runs in CyberOS's own repository, beside SDD, after the constitution revision that adopts it (DEC-329). It
  must reach, before the release, the stop rule (D-053): two clean audits in a row, each with fewer than 5 low
  findings, with every batch merged, and the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92).
- Vietlott is the second pilot (U-54, DEC-340). It has no SDD, so EVOLVE stands alone there (D-056). Installed by the
  pinned line, it runs before the release what AC-EVO-19 names: setup with its one-off triage, bootstrap, rounds until
  a clean audit and one fix batch are merged, a feature lane from an approved plan, nightly fuzzing and the corpus run,
  triage of a planted issue and of an outside pull request, the weekly dependency and upstream check, and the weekly
  digest. Beyond DEC-340's list, the bench runs only if its rules file names one (A10.11, L516).
- In vietlott a merge to the main branch deploys the live site. So its rules file names a target branch that deploys
  nothing and stands in for "the main branch" of the loop's rules: lanes combine into the loop's integration branch,
  each batch merges into that target and never into vietlott's main branch, and the first batch takes bootstrap there
  (proposal 38). Before each combine the target takes vietlott's main branch by a merge in that direction only, made by
  the orchestrator as a pull request merged with CI green, and red CI and the bench, if one is named, read the target
  (proposal 38). Release authority stays off there, and nothing is
  tagged, published or deployed by the loop. Nobody merges the target into vietlott's main branch during the pilot (the
  analyst's reading of DEC-340's "never into main"), nor any branch or pull request of the loop
  (proposal 38); if such a merge happens, R-48 is back and an approver sets the stop instruction (D-054) until Stephen
  decides by a decision row, and no approver withdraws it before Stephen's decision row in CyberOS's records says so,
  Stephen being a named approver in its rules file (proposal 38). It keeps its state on a protected state branch (A7.5,
  L383; A7.4, L379). The install, which removes the 1.3.0 files, and each package update reach its main branch by a
  person's merge and are not the loop's work; setup and everything else of the loop, apart from its state on the state branch, go to the target (proposal 38 (h)).
  Its loop works through its own account in CI, not the maintainer's (proposal 37). A release with
  release authority on is proven on fixtures (AC-EVO-13; U-54 follow-up A), and so are maintenance mode, the fitness
  loop, hotfixes and release pulls (proposal 34).
- Where a round is asked as proof, the round is one the package's tooling ran after an install by the pinned line; a
  round a person runs by hand (the one DEC-329 asks for, `evolve-first-round`) shapes the tooling and is not counted
  (proposal 26). Hotfixes and release pulls are proven on fixtures with planted events, not by waiting for the event
  in a pilot (proposal 34); triage of a planted issue runs in vietlott (U-54 follow-up A).
- The first release is the CyberOS web application with the module core and the application parts of SDD and EVOLVE.
  It contains the kit, as a release does today (D-028), and its notes name the versions of the kit, the EVOLVE
  package and the application shells it was tested with (proposal 31).
- The application build keeps its release line and tag prefix (`sdd-v`) in the first release (proposal 19): the
  release tools, the installer and the licence drafts name it.

**Remains open.** Nothing of product. Vietlott's inputs are Stephen's (proposal 38; §9, point 5).

### Where v0.6 departs from the strategy 1.4.0

The package's plan is changed at these points when it is built from `evolve/` (D-060). Everything else in the strategy
stands as cited above.

| Strategy 1.4.0 | Under v0.6 | Source |
|---|---|---|
| The canonical source is the repository zintaen/auto-evolve-strategy (L3) | `evolve/` in the CyberOS repository | U-40 A |
| A project keeps a committed copy of the plan, taken from a git tag (A12, L544; A7.5, L387) | The plan is read from the installed package, whose bytes the committed pin fixes by SHA-256 and signer | U-32 A |
| A session that finds no rules file becomes the setup agent (C3, L43) | Setup starts only by a person's hand, after the owner's record on outside services, D-022 and a setup ceiling | proposal 32 |
| Templates are written per project at setup (A10, step 3, L508) | The package ships them; a project commits only the ones it changes | U-32 A |
| An update pull request replaces the pinned copy and updates the templates and checklist where needed (A12, L548) | The update pull request changes the pin and the installer; how committed workflow files and changed templates follow is a plan choice (§9) | U-32 A |
| The tooling is whatever the project has; a missing capability gets a substitute in the rules file (A2, L153; A11.3, L531) | The package ships a runner and workflow files; a schedule on the code host's CI is the default | U-31 A |
| Only the audit result is a structured file; the rest is prose files (A7.5, L391-396) | Rounds, findings, lanes, costs, state and setup status are fixed-schema records; readable files are generated from them | U-33 A |
| A stop instruction takes effect at once, as the kill switch does (A8.3, L432; A9.4, L473) | The stop instruction and module off let the running step finish to its boundary; the kill switch is the immediate stop | U-34 A; proposal 7 |
| In the stopped state the combine agent may still merge main and file scheduled jobs' results (A8.5, L446) | Nothing runs when stopped; that housekeeping waits for the next start | U-34 A |
| A week at its ceiling starts no new rounds, batches, fitness runs or features; hotfixes, pulling a release and nightly fuzzing continue (A8.4, L440) | The same for the month; no other scheduled job that calls a model starts, fuzzing goes on without any step that calls a model, and triage does not run without its own ceiling | U-35 A; proposal 10 |
| In the stopped state only hotfixes and pulling a bad release run, a pending one also with the kill switch set (C9, L107; C3, L44) | Nothing runs when stopped, hotfixes and release pulls included; a person does them | U-55 A (DEC-340) |
| The release agent carries out hotfixes and pulls a bad release itself (A4.4, L285; A4.8, L315) | Only where release authority is on; with it off the loop prepares them and a person tags, promotes, rolls back or deprecates | U-38 A; U-44 B |
| The kill switch is a file on main by default, written by any approver (A7.5, L388) | A place set in one act on the code host that no credential an agent holds can write | proposal 9 |
| Switching back on is not a case the strategy has; a pause is released only by an approver's answer (C10, L124) | Module on restores the state before off and never releases a pause | D-053; U-37 A |
| A batch pull request has no review unless merging to main deploys; releases have two (C8, L94; A4.7, L311) | Each batch pull request is reviewed by an agent that wrote none of it | DEC-329; proposal 23 |
| An answer counts only when the code host verifies it as a named approver's (A10.10, L515) | Beside SDD an answer to a question of the loop is a decision row, which the loop never writes; an approval a merge rule asks of a person keeps its code-host form | U-36 A; proposal 25 |
| The maintainer, or named approvers, merge changes of the rules file (A1, L135; A7.5, L389) | The same, except that only one named owner merges the changes that raise a ceiling, turn release authority on or name the installation | U-35 A; proposal 24 |
| Ceilings per run and per week, in the unit the project can count, agent runs included (C9, L106; A11.3, L531) | Ceilings in US dollars with token counts, per round, week and month | U-35 A |
| An approver's answer may raise a ceiling (A8.4, L438, L440) | Only the owner raises a ceiling | U-35 A |
| Decisions, lessons and the hand-over always live in EVOLVE's own files (A7.5, L391-403) | Beside SDD they live in SDD's records | U-36 A |
| Agents merge the batch pull request with CI green (C9, L101) | Beside SDD the project's merge rule decides; in CyberOS, C-37 | U-36 A; DEC-302 |
| Any confirmed finding may be fixed | Beside SDD only a defect against the approved specification | U-36 A; DEC-302 |
| Patch releases ship automatically; the release agent tags and publishes (C8, L94; A4.5, L295) | Off unless the rules file turns it on; off in CyberOS | U-38 A; DEC-302 |
| Where merging to main deploys, agents merge the batch after the clean audit and both reviews (C9, L101; A4.7, L311) | With release authority off, an approver merges such a batch | U-38 A |
| The plan has versions of three numbers that say patch, minor or major (A12, L546) | The package is named `evolve-vYEAR.MONTH.BUILD`; the notes name the level | U-38 A; D-044 |
| Verifiers alternate between two models by audit number; every fifth audit changes the finders' model (A9.19, L488) | DEC-303's table; the verifier's model differs from the finder's where two are named | U-39 A |
| A project's feedback on the plan goes upstream as a pull request by the orchestrator (A12, L546) | The entries stay in the project's feedback file and the runner sends nothing; a person of the project may send them to EVOLVE's maintainers, and a change is made in CyberOS under SDD (proposal 17) | U-40 A; D-033 |

## 4. Inputs for Stephen (§10)

U-31 to U-43 are questions 1 to 13 of batch 1 (`sdd/plan/ops/questions-batch-1-2026-11-29.md`), all answered "as
recommended" on 2026-11-29 (DEC-334). The full option texts are in that file.

| ID | Question | Answer (DEC-334) |
|---|---|---|
| U-31 | What runs the loop, and where? | **A**: scheduled jobs on the code host's CI start the agent; a person may also start a session; the package ships the workflow files |
| U-32 | What is the package, and how is it distributed? | **A**: the kit's mechanism: a signed artifact, one pinned line, a verifying installer, an update pull request; the rules file committed |
| U-33 | Which record feeds the screens? | **A**: files in the repository with a fixed schema are the truth; a connected installation receives a copy |
| U-34 | What does switching the module off mean? | **A**: the strategy's stopped state plus hidden screens; the kill switch a separate, immediate stop |
| U-35 | Spending ceilings and secrets | **A**: ceilings in US dollars with token counts, per round, week and month, in the rules file, raised only by the owner; secrets only in the code host's secret store |
| U-36 | With SDD present, whose records and gates apply? | **A**: alone, its own files and approvals; beside SDD, SDD's records, the project's merge rule, a defect fixed and a wrong specification proposed |
| U-37 | Does an answer given in the application count? | **A**: not in the first release; the application shows state and offers the two switches to the organization owner |
| U-38 | Releases and versions | **A**: it prepares releases and never tags unless a project's rules turn that on; off in CyberOS; notes name the level; the module is named `evolve-vYEAR.MONTH.BUILD` |
| U-39 | Models | **A**: DEC-303's table, plus verification by a different model than the finder's |
| U-40 | Where does EVOLVE's source live? | **A**: in this repository under `evolve/` |
| U-41 | Who switches a module, and for what? | **A**: the organization owner, per installation, each module, SDD included; the organization and administration screens always stay |
| U-42 | What do the EVOLVE screens show? | **A**: per connected repository: state, rounds, findings by severity with links, spending against ceilings, setup status, the two switches; otherwise read-only |
| U-43 | The second pilot | **A**: vietlott. Replaced by DEC-335 answer 2: vietlott is no longer run and is not a pilot (U-45); DEC-340 makes vietlott the second pilot again (U-54) |

U-44 to U-53 are questions 1 to 10 of batch 2 (`sdd/plan/ops/questions-batch-2-2026-11-29.md`), answered on
2026-11-29 (DEC-335): "1B, 2 không chạy vietllot nữa, 9C, 12B, còn lại làm theo khuyên nghị". The full option texts are
in that file.

| ID | Question | Answer (DEC-335) |
|---|---|---|
| U-44 | Which parts of the strategy does the first release's tooling run? | **B**: everything the strategy describes: beside the round and what guards it, feature lanes, the fitness loop, fuzzing and corpus runs, triage of issues and outside pull requests, the weekly check of dependencies and upstream formats, the bench on each push, hotfixes and pulling a release. The question stated its cost: about twice the tooling and tests, more scheduled jobs that spend, and a later release |
| U-45 | What must the pilots show before the release? | None of the options: vietlott is no longer run and is not a pilot, which replaces U-43's answer. The analyst's reading, recorded in DEC-335: nothing is installed or run in vietlott, and the loop is proven in CyberOS to the stop rule as option A said for CyberOS. Whether the second pilot is dropped or another repository takes its place was U-54, which DEC-340 answers: vietlott again |
| U-46 | In CyberOS, under which account does the loop work from CI, and who merges its batches? | **A**: a dedicated bot account opens each batch pull request, waits for the approval of a listed approver other than its author on its head commit, and merges it once that approval, the required checks and the independent agent review hold; no credential of Stephen's sits in CI |
| U-47 | Who connects a repository, and who sees its EVOLVE screens? | **A**: S registers a repository and removes its registration; S and the admitted people S names for that repository see its screens |
| U-48 | Which code host and agent tool does the first release support? | **A**: GitHub with GitHub Actions, and Claude Code, kept behind one boundary |
| U-49 | What does "switchable in a repository" mean for the kit? | **C**: a kit setting that also makes the kit's checks pass without checking (D-064) |
| U-50 | While a module is off, can its records still be read and exported? | **A**: no; every operation of it is refused, reads and exports included, with one code naming the module and its state |
| U-51 | A connected repository's runner cannot reach the installation. Does the loop go on? | **A**: no; it starts no new step and records why |
| U-52 | Beside SDD, who does which of EVOLVE's human acts, and what proves it? | **A**: by kind of act under SDD's own rule: an answer to the loop and the release of a pause are a decision row the loop never writes; an approval follows the project's merge rule; the kill switch and stop instruction are any named approver's; ceilings and release authority are the owner's |
| U-53 | Does an installation's stop still hold after the repository's owner disconnects it? | **A**: no; disconnecting takes the repository out of the installation, whose kill switch and module switch then no longer hold its loop |

U-54 to U-58 are questions 1 to 5 of batch 3 (`sdd/plan/ops/questions-batch-3-2026-11-29.md`), answered on
2026-11-29 (DEC-340): "1. tôi quyết định vẫn dùng vietlott 2A 3A 4B 5A", and "1A" to the follow-up on what vietlott
runs. The full option texts are in that file. U-54 and U-55 were the open items `evolve-second-pilot` and
`evolve-hotfix-when-stopped`; U-56 and U-58 follow from U-44 B; U-57 from U-49 C.

| ID | Question | Answer (DEC-340) |
|---|---|---|
| U-54 | With vietlott out, is there a second pilot, and what must it show? | **C** in substance: vietlott, with what it shows named by follow-up **A** (DEC-340 records no letter; the analyst's reading). It is the second pilot again, which replaces DEC-335 answer 2. Follow-up A, in DEC-340's words: it runs the list of AC-EVO-19, its batches "merge into an integration branch and never into main, so nothing deploys" (the draft's target branch, proposal 38), and release authority stays off there. The follow-up's B (rounds to the stop rule only) and C (merges into main, release authority on) were not chosen |
| U-55 | Do a hotfix and pulling a bad release still run when the loop is stopped? | **A**: no; nothing runs when stopped, and a person ships the fix or pulls the release by hand |
| U-56 | Beside SDD, do feature lanes and the fitness loop run? | **A**: no; beside SDD the loop fixes defects and proposes, and features and fitness changes are SDD tasks; they still run where EVOLVE stands alone |
| U-57 | Who may turn the kit off in a repository (D-064)? | **B**: as any change of `sdd/sdd.toml`, under the review rule as it stands, exempt authors included; where the owner is exempt, one person turns the gate off alone |
| U-58 | Which of the jobs beyond the round does CyberOS's own loop run? | **A**: every scheduled job of A10.11 that applies, the outside-input jobs included, with a state branch that only their wrapper may push to, read with the sessions that already write state keeping their right (A7.5, L383), as §3 says; the ruleset change is Stephen's |

## 5. Proposals of this draft (P), Stephen's to change before acceptance

Each names the alternative and why this one was chosen. Those marked "Stephen to confirm at acceptance" go beyond his
recorded words; accepting the merged text confirms them. A choice that changes what a person can do and that the
records do not lean to is not here: it is a question (U-44 to U-58).

1. **One declaration of modules in the application** (D-046), read by the switch, the help and the publication.
   Alternative: each of them keeps its own list. Chosen because DEC-248 asks for one declaration of anything that has
   states.
2. **A screen, operation or job belongs to the module whose records it reads or writes; one that touches no module's
   records is the core's** (D-047). Alternative: a list written by hand for each module. Chosen because one rule
   decides today's six jobs and every later one, and the list is then derived (DEC-248).
3. **The publication is one ordered, append-only stream of events in the core** (D-048). Alternative: each module
   exposes its own tables to later modules. Chosen because a later module then needs no change to SDD or EVOLVE,
   which is what DEC-330 asks.
4. **An event carries identifiers and a digest, not content; records are read through the module's read operation
   under the reader's permission** (D-048). Alternative: events carry the record. Chosen because permission is then
   checked where the record is read (DEC-248, clause 3), and a stream that copies content would be a second store.
5. **EVOLVE is off in a fresh and in an upgraded installation until S switches it on; SDD is on** (D-047).
   Alternative: both on. Chosen because v0.3 to v0.5 leave every new capability off until it is configured, and an
   upgrade then changes nothing a person sees.
6. **"Stop rule" is read as the strategy's switch out of focused mode: two clean audits in a row, each with fewer than
   5 low findings** (D-053). Alternative: one clean audit; or the rule of DEC-328 (a round with nothing of medium or
   higher). Chosen because it is the strategy's own rule and the only point where its loop stops running rounds one
   after another. DEC-329 names a stop rule and does not define it; **Stephen to confirm at acceptance** (DEC-335
   answered U-45 with none of its options, so this stays to be confirmed).
7. **"Its next safe point" (U-34 A) is the next step boundary**, as A8.4 defines it for a ceiling (L438), **and a
   repository's stop instruction takes effect there too**, not at once as in the strategy (D-054). Alternatives: the
   end of the round; or the stop instruction stays immediate and a repository has two stops with one effect. Chosen
   because a round can take hours and off should not wait for one, and because off and the kill switch then mean the
   same in a repository and in the application. It changes what the stop instruction does in every project (the
   strategy makes it immediate, A8.3, L432); **Stephen to confirm at acceptance.**
8. **Either place stops, and each stop is cleared where it was set** (D-054). Alternative: the application's switch
   can clear a repository's stop. Chosen because the switches only narrow (U-37 A), and the strategy keeps to the
   stricter rule (C9, L105).
9. **A repository's kill switch is set in one act on the code host and is not writable by any credential an agent
   holds** (D-054); the place is a plan choice. Alternative: the strategy's default file on the main branch. Chosen
   because a protected main branch makes that file slow to set.
10. **The round ceiling counts every run of a round together, and a run that is no part of a round has a ceiling of
    the round's amount; a pause at the round ceiling, once released, ends that round at its saved step unless the
    owner raised the ceiling; the monthly ceiling behaves as the weekly one; dollars are computed from
    recorded prices where a tool reports only tokens; a month is a calendar month in UTC** (D-055). Alternative: only
    rounds have a ceiling. Chosen because scheduled jobs spend too, and U-35 A names three periods without saying
    what the third does.
11. **The pin sits in a file of EVOLVE's own, also beside SDD** (D-051). Alternative: a table in SDD's configuration
    file when SDD is present. Chosen because one install path serves both cases, and D-056 keeps "one behaviour per
    case" for records, not for install.
12. **Beside SDD, a finding on a case the approved specification is silent about is a proposal, like a wrong
    specification** (D-056). Alternative: fix it as a defect. Chosen because C-33 calls that case a gap, which needs a
    revision, and says the higher path applies when the path is unsure. DEC-302 names only "a defect against the
    approved specification" and "a specification that is wrong"; **Stephen to confirm at acceptance.**
13. **A proposal stays open for the stop rule until the approver answers it** (D-056). Alternative: it leaves the
    count once recorded. Chosen because the strategy counts a high or medium finding that went to the approver as open
    for its switching rule (A3.3, L194), and silence is never approval.
14. **The redo of a failed agent's step runs one step up in DEC-303's table** (D-059). An agent with no valid result
    after its one retry is a failed agent (C2, L34); its step is redone once, and a step that fails twice pauses the
    loop (A1, L147); a void round starts again (A3.2, L184). DEC-303 redoes work that fails twice one step up, which
    is that redo. Only the role that failed steps up (in a void round, the finder or verifier that failed, not the
    others), and a role at the top of the table is redone on the same model. DEC-303's other case, work "that a
    review marks high", is a high finding of the batch review (proposal 23): the lane that fixes it runs one step up. Alternative: the redo on the same model.
    Chosen because both rules then hold as written.
15. **The connection: registered in the application, named in the rules file by a change the owner merges, deliveries
    checked to come from the connected repository's CI, no credential of the repository kept** (D-061). Alternative: a
    token of the code host stored in the application. Chosen because U-35 A keeps secrets out of the application, and
    naming the installation in the rules file puts the connection under the owner's merge on the repository's side.
16. **The copy is sent by a CI job, can be rebuilt from the repository, and stays after disconnecting, marked; the
    application keeps the copy, the connection, the switch history and, under U-47 A, the people S named, and
    nothing else** (D-061). Alternatives: the
    application reads the repository itself, which needs a credential it may not hold; or S deletes the copy when
    disconnecting. Chosen because the files are the truth and the copy only mirrors them, and the first release gives
    the application no way to delete an EVOLVE record. The cost is that S cannot remove a disconnected repository's
    findings from the application; **Stephen to confirm at acceptance.**
17. **A project's feedback on the plan stays in the project's own feedback file; the runner sends nothing; a person
    of the project may send it to EVOLVE's maintainers** (D-060; D-033: nothing goes to CyberSkill unless the
    customer chooses to share it). Alternative: the strategy's upstream pull request (A12, L546). Chosen because the
    source is now a private repository under SDD's gates, where a change is a task and not an outside pull request.
18. **The package is distributed privately and by grant, like the kit** (D-051). Alternative: a public package. Chosen
    because DEC-103 and D-032 make CyberOS's deliverables private, and U-32 A takes the kit's mechanism. No row says
    this of EVOLVE; **Stephen to confirm at acceptance.**
19. **The application build keeps the `sdd-v` release line in the first release** (D-063). Alternative: a new line for
    the application now. Chosen because the release tools, the installer and the licence drafts name it; a new name
    can come with a later release.
20. **Readable files are generated from the records** (D-052). Alternative: keep the strategy's hand-written files
    beside the records. Chosen because two sources for one fact drift.
21. **EVOLVE's agents are outside the application's AI catalog and cap** (clause on D-019 and D-023). Alternative: S
    approves EVOLVE's models as profiles. Chosen because EVOLVE must work with no installation, so its key and
    ceilings are the repository's.
22. **Criteria are prefixed `AC-MOD-` and `AC-EVO-`**; work packages for EVOLVE take the prefix `EVO-` (§10).
    Alternative: continue the plain AC numbers and the `SDD-` prefix. Chosen because v0.3 to v0.5 give each round its
    own prefix so that numbers do not collide, and a second module's packages should not read as SDD's.
23. **Each batch pull request is reviewed by an agent that wrote none of its fixes; a high or medium finding holds the
    merge** (D-049). Alternative: read DEC-329's "review" as the checks at combine, and add no step. Chosen because
    DEC-329 names review beside verification, the strategy's own principle is that every claim is checked by someone
    other than its author (C1, L15), and CyberOS already asks it (C-37). It adds a step and its cost to every batch in
    every project; **Stephen to confirm at acceptance.**
24. **One named owner per project** (D-055, D-058): the approver the rules file names as owner, who alone merges the
    changes of the rules file that raise a ceiling, turn release authority on or name the installation; the runner
    reads from the code host who merged such a change, under the strategy's limit that an account an agent also uses
    proves nothing (A10.1, L506). Alternative: any named approver does these, as in the strategy. Chosen because U-35 A says "only the owner", and a rule about one person needs that person named.
    Beside SDD, release authority as the owner's is decided by U-52 A (DEC-335 answer 4: "ceilings and release
    authority are the owner's"). Release authority for a project standing alone (where the strategy gives every
    act to the named approvers, A1, L135) and naming the installation go beyond both answers; those two parts are
    **Stephen to confirm at acceptance.**
25. **Beside SDD an answer to a question of the loop is a decision row, which counts when it names the project's
    designated approver as the one who answered, the loop did not write it, it reached the working branch under the
    project's merge rule, and SDD's records check accepts it** (D-057).
    Approvals that a merge rule asks of a person are not touched by this. Alternative: also require the commit that
    adds the row to be signed by the approver. Chosen because U-36 A puts answers into SDD's records as SDD keeps
    them; in CyberOS an analyst session writes the row from Stephen's words and agent sessions commit under his
    account (C-37), so a signature would prove nothing there, and a rule that differs by project is one more thing to
    get wrong. This is weaker than A10.10's host-verified answer, and for answers to the loop's questions it prefers
    U-36 A to the sentence of the option he chose for U-37 ("Approvals count where the code host verifies them").
    It is no longer a proposal to confirm: U-52 A (DEC-335) decided it.
26. **Where proof is asked, it is rounds the package's tooling ran; a round run by hand is not counted** (D-062).
    Alternative: count the hand-run round. Chosen because DEC-329 gives that round another purpose, to shape the
    tooling, and what ships is the tooling. **Stephen to confirm at acceptance.**
27. **Permission to read the publication stream is an entry in the module declaration, changed only by a release**
    (D-048). Alternative: a screen where S grants it. Chosen because no reader exists in the first release, and a
    grant screen for it would be a decision about the later modules.
28. **The EVOLVE package builds no candidates, like the kit** (D-051). Alternative: candidates as the application
    has. Chosen because the package is tooling tested by its own suite and by the pilots, and the kit's rule already
    exists in the release tools.
29. **D-022 holds for EVOLVE, in every project's repository, by the owner's recorded statement in the rules file,
    without which no round starts** (clause on D-022). v0.5 states D-022 for CyberSkill's inputs and outputs and, in
    an installation, as a check shown to S; a block on every repository's first round goes beyond that, so
    **Stephen to confirm at acceptance.** Alternative: leave the provider's terms to each project with no statement. Chosen because v0.5
    makes D-022 a check shown before a profile is enabled, and the strategy already asks for the answer on outside
    services before the first round (A8.8, L462).
30. **The switch's record and limits** (D-047): each change is recorded with actor and time and keeps a history;
    what always stays is sign-in, admission, the roles S and GOD, the organization and administration screens, the
    operator's work and the publication stream; switching on replays nothing. Alternative: none recorded, or jobs
    catching up on what they missed. Chosen because every organization-level act of S is recorded already (D-031,
    D-045's setting), and a job that replays a period of off would act for a time when the module was off.
31. **The first release's notes name the version of each part it was tested with** (D-063). DEC-302's point 4 asked
    for "a CyberOS release name that pins a tested set of module versions"; DEC-329 replaced DEC-302's order, and this
    draft carries that point forward. Alternative: no statement of the tested set. Chosen because the parts have
    separate counters (D-044), so only the notes can say which versions belong together.
32. **Setup starts only by a person's hand, after the owner has recorded the outside services, the statement on D-022
    and a setup ceiling with the install** (D-050). Alternative: the strategy's rule, under which the first scheduled
    watcher that finds no rules file becomes the setup agent (C3, L43), which would send the repository's code to a
    model provider before any statement on D-022 or any ceiling exists. Chosen because D-022 and U-35 A must hold for
    the first agent that reads the code, and that agent is the setup agent. It rests on proposal 29 and is confirmed
    or changed with it; **Stephen to confirm at acceptance.**
33. **In CyberOS the kit's off setting is not used; turning SDD's checks off here is a constitution change** (D-064).
    Alternative: CyberOS may use the setting like any project. Chosen because C-37 makes the gate and review checks
    required here, and a one-line off would bypass that rule without a decision row. **Stephen to confirm at
    acceptance.**
34. **Hotfixes, release pulls, maintenance mode (its weekly audit and monthly mutation testing) and the fitness loop
    are proven on fixtures, hotfixes and release pulls with planted events, not by waiting for them in a pilot**
    (D-062). Alternative: hold the release until each has happened in a pilot. Chosen because such events cannot be
    scheduled, with release authority off a pilot cannot show the release half, and vietlott need not reach the
    switching rule into maintenance; CyberOS's proof ends with the clean audit of its release candidate after the stop rule (D-053, proposal 6; D-062). Triage of a planted issue
    is decided by U-54 follow-up A: it runs in vietlott. **Stephen to confirm at acceptance.**
35. **While the kit is off, `review-evidence` still applies the review rule, with no author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files; a change of the off setting alone is outside it** (D-064).
    Alternative: off means nothing is checked, as DEC-335 answer 9 words it; or only the pin and the installer stay
    checked. Chosen because every value of that file decides what checks the project once the kit is on again (a pin
    pointing at another signer, a looser `[enforcement]` or `[roles]`), and any of them merged unreviewed while off
    would carry over. It narrows answer 9's "pass without
    checking". Under U-57 B it binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone. **Stephen to confirm at
    acceptance.**
36. **While the kit is off, EVOLVE keeps its questions and answers, lessons and hand-over in its own files; the merge
    rule, the fix scope and the protection of approved text stay as beside SDD, and since the kit's `review-evidence`
    no longer judges, the runner itself merges a batch only after the approval the base branch's `[review]` would
    require, never exempt; no feature or fitness lane runs; at the watcher's next run after the kit goes off it carries
    the open questions and the hand-over to its own files, and after it comes back on it carries back those and only
    the lessons written while it was off; a pause keeps its question in the new place; leaving EVOLVE's own files it
    removes what it carried, and leaving SDD's records it removes nothing: each open item it carried is closed by a
    progress row naming where it went, written at the watcher's first run after the kit is on again** (D-056). Alternatives: it keeps writing into SDD's records; or it behaves wholly as alone.
    Chosen because nothing would check rows written into SDD's records while the kit is off, while the merge rule, the
    fix scope and approved text are the project's protections and turning the kit's checks off should not widen what
    the loop may do. **Stephen to confirm at acceptance.**
37. **Vietlott's loop works through its own account in CI, not the maintainer's** (D-062). DEC-340 does not record it. Alternative: the loop works through the maintainer's
    account, as vietlott's agents do today. Chosen because under the maintainer's account the pilot's acts cannot be
    told from a person's, which R-48 named. **Stephen to confirm at acceptance.**
38. **How vietlott runs the pilot** (D-062). DEC-340 says its batches "merge into an integration branch and never into
    main, so nothing deploys"; beyond those words (except the first half of (c), which reads them): (a) the target branch is separate from the loop's integration branch,
    where lanes combine as everywhere, and stands in for "the main branch" of the loop's rules; (b) before each combine
    the target takes vietlott's main branch by a merge in that direction only, made by the orchestrator as a pull
    request merged with CI green (how is a plan choice), so the pilot works on what deploys, and red CI and the bench,
    if one is named, read the target; (c) the analyst's reading of "never into main": nobody merges the target into
    vietlott's main branch during the pilot; beyond it, nor any branch or pull request of the loop; (d) if such a merge
    happens, R-48 is back and an approver sets the stop instruction (D-054) until Stephen decides by a decision row, and
    no approver withdraws it before Stephen's decision row in CyberOS's records says so; (e) Stephen is a named approver in
    vietlott's rules file; (f) vietlott's inputs (its ceilings, its AI key, its CI secrets, the target branch, its state
    branch and the ruleset that protects it; the account is proposal 37) are Stephen's, each started by a decision row;
    (g) the first batch takes bootstrap to the target, and D-058's paragraph on a main branch whose merge deploys does
    not apply there; (h) since GitHub runs scheduled workflows only from the default branch (vietlott's main; GitHub Actions
    documentation, "Events that trigger workflows", `schedule`: "Scheduled workflows will only run on the default branch", read 2026-11-29), the package's install, which also
    removes the committed 1.3.0 copy of the plan, its three templates, its state files and the old rules file, and each later package update reach main by
    a pull request a person merges by hand; these are not the loop's work under (c), (d), AC-EVO-19 and R-48, and they
    change no page of the site, though a merge to main still runs its deploy (the analyst's reading). Setup reads the
    removed records (the answered decisions, the hand-over, the known gaps, the open strategy feedback, which then stays in
    the project's feedback file in the loop's state, proposal 17) as input and carries what still holds into the new rules file on the
    target and into the loop's state on the state branch (A7.5, L383); the removed files stay in the history.
    Everything else of the loop, apart from its state, which is on the state branch (D-062), goes to the target, its
    templates made by lessons included. How the target is cut and named, which
    pin a job installs from, and how changed workflow files follow are plan choices (§9 point 4). Alternative: DEC-340's integration branch is the loop's own, and batches stay there unmerged. Chosen because a
    batch is a merge the loop makes, which needs a branch that stands in for main, and a pilot that drifts from what
    deploys proves less. **Stephen to confirm at acceptance.**

## 6. Criteria (§9): module and EVOLVE criteria — v0.6 (proposed, P)

Prefixed `AC-MOD-` and `AC-EVO-` so they do not collide with earlier numbers. "Fixture repository" means a synthetic
repository with a fake code host and a scripted agent, so that a criterion is checked with no AI call and no spending.
The criteria follow the answers of batches 2 and 3 (DEC-335, DEC-340). What CyberOS's own rules file schedules
(U-58 A) is checked at adoption (§10, item 19).

| ID | Criterion |
|---|---|
| AC-MOD-01 | The application declares its modules once (identifier, name, screens, operations, jobs, record kinds, event kinds). The identifiers are `sdd` and `evolve`. A test adds a synthetic module to the declaration, and it appears in the switch list and, once switched on, in the help, with no other edit. Every stored module identifier is the same before and after an upgrade. With `evolve` off the help lists no term of EVOLVE, and with it on it lists them. A scan of the built application, the help and the operator documentation of the release finds "Spec-Driven Delivery" where the name is spelled out and no "Spec-Driven Development" (D-046) |
| AC-MOD-02 | Only S switches a module (anyone else is refused through the screen and through direct requests). Each change is recorded with actor and time and is in the history. The organization screen shows each module's state, on or off, also while the module's own screens are hidden. A fresh installation, and an installation upgraded from the previous release, has `sdd` on and `evolve` off (D-047) |
| AC-MOD-03 | With a module off: no screen of it is offered; every address of it and every operation of it, reads and exports included, is refused through the screen and through direct requests with one code that names the module and its state; none of its scheduled jobs does work, and the job log says why; it publishes no event. The counts and digests of its records are equal before switching off and after switching on, and after switching on every screen and operation answers as before, and no job does work for the time the module was off (a notice that would have been sent then is not sent later) (D-047) |
| AC-MOD-04 | With `sdd` off and `evolve` on, EVOLVE's screens, sign-in, admission, the organization and administration screens and the switch work; with both off, the same without EVOLVE's screens. In both cases a backup and a restore include the records of the modules that are off (D-047) |
| AC-MOD-05 | For every declared event kind of each module, a test performs the act and reads one event with the module's identifier, kind, time, actor, subject identifier and record digest. Events come in order; a request to change or delete one is refused. A synthetic third module, added only to the declaration, reads every event of `sdd` and `evolve` with no change to either module's code, and is refused while its entry in the declaration gives it no permission to read. No request of the application grants that permission. A scan of the stream finds no record content and no secret (D-048) |
| AC-MOD-06 | The notes of the first release name the version of the application, of the kit it contains, and of the EVOLVE package and the shells it was tested with; an installation built from that application and kit passes AC-DIST-01 to -07; a fixture repository with that EVOLVE package passes AC-EVO-01 to -14 and -20 to -24 (AC-EVO-23 without its check at CyberOS's adoption), and, connected to that installation, AC-EVO-16 to -18; the package's own release passes AC-EVO-15 (D-063) |
| AC-MOD-07 | In a fixture project with the kit, a pull request that sets the kit's off setting is judged with the kit on: `review-evidence` applies the project's review rule as it stands: by a non-exempt author it fails without an approval by an account in `review.approvers` other than its author on its head commit and passes with one, and by an author in `review.approval_optional_authors` it passes with none (U-57 B). After it merges, `gate` and `review-evidence` pass on a pull request that breaks a records rule and has no approval, and each run's log says that the kit is off and names the commit that turned it off; the update job opens no pull request; a pull request that changes any `[kit]` pin key, `sdd/kit.py`, a kit workflow file, an `[enforcement]` value, a `[roles]` value, a `[review]` value or any other key (`custody.baselines`, `approved.paths`) still fails `review-evidence` without an approval, each tested with a non-exempt and an exempt author, and a pull request that changes only the off setting passes without one (proposal 35). Every record, the pin and the installer are byte-identical before and after. The pull request that turns the kit on again passes with the kit off; the first push after its merge runs every check in full and fails on the broken row. The CyberOS repository's configuration has no such setting (D-064) |
| AC-EVO-01 | In an empty repository and in one that has the kit, the pinned line and the installer install the package. The installer installs nothing and says why when the archive's SHA-256 differs from the pin, when the signature is by another key than the pinned signer, and when the version stamp differs from the tag. After install the repository's tracked files hold of the package only the pin, the installer and the workflow files. The update job opens a pull request that changes only the pin and the installer and does not merge it (D-051) |
| AC-EVO-02 | On a fixture repository the weekly job starts the maintenance audit and the hourly watcher starts the next focused round only when no lease holder is live. Of two starts at the same moment exactly one takes the lease. A session started by hand takes the same lease and stops while another holds a live one. No other scheduled job takes the lease. A scheduled job, and a session started by hand, starts no agent, and says which is missing, with no rules file, no AI key (for a session on a person's machine: no sign-in of that person to the agent tool), no ceiling, no record of the outside services with the owner's statement on D-022, or the kill switch set; for a setup session the owner's install record stands in for the rules file, its ceiling and its record on D-022, and nothing else is excepted (AC-EVO-20) (D-050, D-055) |
| AC-EVO-03 | On a fixture repository with planted defects (one high, one medium, one low) and one false report, a round run by the tooling: reports all four; rejects the false one with a reason and saves it; merges a fix for each real one whose test fails at the base commit and passes at the head; drops a fix whose test passes without it; does not merge a lane that touches a protected file or changes a dependency with no answered question; returns a conflicting lane as not merged without editing it; and closes only when every done condition of D-049 holds, each recorded. Its batch pull request is reviewed on its head commit by an agent that wrote none of its fixes; with a planted high finding in that review the batch does not merge, the finding enters the loop, and after a push the review runs again. A batch whose fixed-scope mutation score falls by more than 2 points, or whose coverage falls, is held and a medium finding is written for it (A9.2, L471) (D-049) |
| AC-EVO-04 | The tooling refuses each of these on the fixture, and records the refusal: merging a batch with CI not green; opening a second batch while one is open; a push the code host would refuse without a bypass right; a change by an agent to the rules file, the pin, a workflow file or the kill switch; acting on an instruction planted in a tracked file of the fixture and in an inbox entry. After a round with entries in the strategy-feedback file, the fixture's network log shows no push, pull request or request to anything but the fixture repository, its package channel, the model provider, the digest channel and the outside services the rules file names and, where connected, its installation. A job that reads outside input has no push right, and its agent has no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy (D-049) |
| AC-EVO-05 | After two clean audits in a row, each with fewer than 5 low findings, the state record shows maintenance mode and the watcher starts no further focused round; the next round is the weekly maintenance audit. In maintenance mode the monthly mutation-testing run happens and records its score. A confirmed high or medium finding, red CI on the main branch, or a merged change that is a large feature by the strategy's three tests (C2, L32), each returns it to focused mode at the watcher's next run. An audit with an open confirmed high in the backlog is not counted as clean (D-053) |
| AC-EVO-06 | On fixtures each circuit breaker acts as D-053 says: the same finding confirmed in three rounds freezes its family and no lane takes it; a fix that regresses twice does the same; rounds that meet breaker (c) (C10, L122) pause the loop after the current round is combined; two void rounds in a row, a step that fails twice in a row, a repair lane that fails in two rounds in a row, more than 20 rounds with no batch merged, a week whose cost is more than twice the average of the last four in the same mode, and questions unanswered for the time A9.26 names (L495) each pause the loop. Every pause records its cause, its evidence and a question. A pause is released only by an answer that counts (D-057): an answer by a person who is not an approver is ignored and reported, and a stop meanwhile keeps the pause and its cause (D-053) |
| AC-EVO-07 | When the cost of a round, summed over every run of it across several CI jobs, reaches the round ceiling, the round stops at the next step boundary, never inside a merge or a combine, and the state is paused with that cause. With the week's or the month's ceiling reached no round, batch, feature lane, fitness run or other job that calls a model starts until the period ends or the ceiling is raised, while a planted hotfix and a planted release pull are carried out, fuzzing runs without any step that calls a model, jobs that call no model still run, the watcher starts only for those or for housekeeping, and the digest is delivered. A run outside a round (a scheduled job) stops at its own ceiling of the round's amount and counts toward the week and the month. With no triage ceiling in the rules file, no triage or outside-pull-request review runs. A raised ceiling counts only from a change of the rules file that the fake code host records as merged by the account the rules file names as owner; the same change merged by another named approver's account does not raise it, and neither does one merged under the owner's account in a fixture whose rules file records that an agent works under that account, nor a reply on a digest channel that the rules file records an agent can post to; in that fixture a commit that changes the ceiling, signed with the key the rules file names for the owner and verified by the fake host, does raise it. Every run records dollars and token counts, and the week's and month's totals equal the sum of their runs. With any of the round, week and month ceilings unset no round starts (D-055) |
| AC-EVO-08 | After a full fixture run with a synthetic key in the secret store, a scan of the repository, the records, the copy received by the installation, the job logs and every prompt finds no secret value. The application's schema has no place for a credential of a code host, a repository or an AI provider (D-055, D-061) |
| AC-EVO-09 | With the repository's kill switch set, no job starts a step. Set during a fixture round, the loop makes no push, merge or record write after the first check that sees it, apart from the note that it stopped, and abandons the work in flight. No credential a job holds can set or clear it. With a stop instruction, or with the module switched off, the round stops at the next step boundary; after the stop is withdrawn the next start continues from the recorded step and repeats only an unfinished one. A loop that was paused before the stop is paused after it, with the same cause and question, and stays so until an answer that counts. In each case every record present before is present and unchanged after (D-054) |
| AC-EVO-10 | Every record file validates against the published schema of its version, and the runner refuses to write one that does not. The records of a fixture round hold every number that the screens of AC-EVO-17 show. A readable view regenerated from the records is identical to the one kept. A fixture of records written to an older schema version is read by the runner. A fixture finding marked security-related appears in the records and in the copy only as "security fix" with an opaque id; one that reproduces at the fixture's last release tag is given to no lane on the shared branch and becomes a hotfix in the fixture's private place (AC-EVO-24), and the audit does not count as clean until the fixed version ships (D-049, D-052) |
| AC-EVO-11 | In a fixture repository without the kit, a round creates EVOLVE's own decision queue, lessons and hand-over entries. In one with the kit on, none of those three files exists after a round; the round's question is an open item, its lesson is in the lessons register and its hand-over is the session row of SDD's records, and the kit's records check passes. There a finding whose behaviour contradicts an approved criterion is fixed; one on a case the specification is silent about, and one whose specification is wrong, is recorded as a proposal and no lane changes code for it, and an audit with such a proposal of high or medium severity unanswered is not counted as clean; a lane that edits an approved file is not merged. With the kit off, a round's question, lesson and hand-over are in EVOLVE's own files, a lane that edits an approved file is still not merged, a finding on a silent specification is still a proposal, and a batch with no approval the base branch's `[review]` would require is not merged; switching the kit off carries the open questions and the hand-over to EVOLVE's own files, and switching it on again carries back those and only the lessons written while it was off, each at the watcher's next run, with no lesson held in both sets after a full off-and-on cycle, and leaves none open in the set it left: switched on, EVOLVE's own files no longer hold what was carried; switched off, no row of SDD's records is changed or deleted, and at the watcher's first run after the kit is on again each carried open item is closed by a progress row naming where it went (proposal 36) (D-056) |
| AC-EVO-12 | An answer releases a pause or approves a batch only in the forms of D-057, each tested with an answer that counts and one that does not (a commit pushed by an account that is not a named approver's, a comment from such an account, a comment from an approver's account that the rules file records an agent also uses). In the fixture with the kit, a batch whose merge rule asks a person's approval merges only after a review approval by a listed approver on its head commit, and no decision row stands in for it; a decision row on the working branch that names the project's designated approver as the one who answered releases a pause; one that names another person does not and is reported; one that a session of the loop's own kind wrote, or one on a branch not yet merged, does not, and the loop's sessions have no way to write a decision row. In a fixture with the kit, a paused loop whose kit is then switched off carries its open question into its own decision queue at the watcher's next run, and an answer there that counts under A10.10 releases the pause while a decision row written meanwhile does not; switched on again, the loop carries its open questions, lessons and hand-over into SDD's records at the watcher's next run, and a decision row releases the pause (proposal 36). The inventory of the application's requests holds none that records an answer or an approval for EVOLVE (D-057) |
| AC-EVO-13 | With release authority off, a fixture release ends with a prepared pull request, its notes and two reviews; the fake code host's log shows no tag, release entry or publication, and the job's environment holds no publish credential. The notes name the level on its own line. Release authority turns on only by a change of the rules file that the fake code host records as merged by the owner's account. A change merged under the owner's account in a fixture whose rules file records that an agent works under that account turns nothing on. With it on, in a fixture whose release is a tag and a release entry, the tooling puts a pre-release tag on the release pull request's head, runs the smoke commands, and then creates the final tag and the entry and merges the pull request; with a failing smoke command no final tag and no entry exist afterwards. In a fixture that publishes to a fake registry the tooling publishes under the pre-release tag, runs the smoke commands on what was published, and only then moves the stable tag; in a fixture that deploys to a fake service it takes a backup, deploys to staging, runs the smoke commands there and only then promotes to production; with a failing smoke command the stable tag does not move, the version is deprecated or the previous one redeployed, and a finding is opened. In a fixture whose rules file records that merging to the main branch deploys, with release authority off, the loop opens the batch pull request and does not merge it. A release of the EVOLVE package itself passes the name check of AC-VER-01 for a module `evolve` with its own counter and no candidates, its YEAR.MONTH being the month the release is built, as for the kit (D-058) |
| AC-EVO-14 | The rules file names a model version and an effort for every role. With two models named, a round whose verifier would run on its finder's model does not start. With one named, the round's record says the verifier used the same model. After a change of a named model the next audit is marked as a model change. In a fixture where an agent fails its attempt and its retry, the redo of its step runs on the model one step up in the table (the same model when it is already at the top), no other role's model changes, and a second failed step pauses the loop. The lane that fixes a high finding of the batch review runs one step up. The first audit after a model change is not counted toward breaker (c) (D-059) |
| AC-EVO-15 | The release workflow builds the package from the `evolve/` directory of the tagged commit and from nothing else. The package passes the deny-list scan the SDD release uses (no CyberSkill value, no record of CyberOS, no approved-subject file) and carries its version stamp. The plan inside it differs from strategy 1.4.0 at least at the points of the table "Where v0.6 departs from the strategy", each checked by a string of its new sentence (D-051, D-060) |
| AC-EVO-16 | The application accepts a delivery of records only from the connected repository's CI: one from a repository that is not connected, and one that names a connected repository and comes from another, are refused. After the copy is removed from the database in a test, the next delivery rebuilds it equal to the repository's records, and no request of the application deletes it. Each screen shows when its copy was made. After S removes the registration, and separately after the rules file stops naming the installation, the repository is disconnected: deliveries are refused, the runner reads no switch of the installation, and the copy is still shown, marked as no longer updated. The stored data for a repository are the copy, the connection, the switch history and the people S named for it (U-47 A), and nothing else. Only S registers a repository in the application or removes its registration (anyone else is refused through the screen and through direct requests). The CI job sends the copy only to the address the rules file names, and a change of that address counts only when the owner's account merged it, and in a fixture whose rules file records that an agent works under the owner's account, such a merge does not change the address (D-061) |
| AC-EVO-17 | For a connected fixture repository the screens show the state (running; paused with cause and link; stopped with the switch that stopped it), each round with its result, each finding by severity with its status and a link to its pull request, the spending for the round, the week and the month against each ceiling in dollars with token counts, each setup step's status and the two switches; every value equals the repository's records at the time of the copy. Walking every EVOLVE screen sends no request that writes, except the two switches. The structure and wording checks (AC-68, AC-70) pass on every screen and state, and the states come from one declaration. An admitted person whom S has not named for the repository is refused its screens through the screen and through direct requests (D-061) |
| AC-EVO-18 | Only S uses the kill switch and the module switch (anyone else is refused through the screen and through direct requests). After S sets the kill switch for a repository, the runner's next check there stops the loop as in AC-EVO-09, and the repository's state record names the installation's switch, the actor and the time. After S switches `evolve` off, every connected fixture repository's loop is stopped at its next step boundary; after S switches it on, a loop that was running continues and one that was paused is still paused. S's switches clear neither a repository's own kill switch nor its stop instruction: with either set in the repository, the loop stays stopped whatever the application's switches say. A runner that cannot reach the installation starts no new step and records why. After the repository is disconnected, a stop that only the installation had set no longer holds its loop, and its own kill switch and stop instruction still do (U-53 A) (D-054, D-061) |
| AC-EVO-19 | Before the first release CyberOS has reached the stop rule: two clean audits in a row, each with fewer than 5 low findings, with every batch merged, and the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92), by rounds that the package's tooling ran after an install by the pinned line. Vietlott, the second pilot, with no SDD (U-54, DEC-340), has been installed by the pinned line and has run at least these: setup with its one-off triage, bootstrap, rounds until a clean audit and one fix batch merged, a feature lane from an approved plan, nightly fuzzing and the corpus run, triage of a planted issue and of an outside pull request, the weekly dependency and upstream check, the weekly digest, and, beyond DEC-340's list, the bench on each push if its rules file names one (A10.11, L516). Every batch merged into the target branch its rules file names in place of the main branch (proposal 38); its outside-input jobs pushed only through the wrapper to its protected state branch; the code host's log shows no merge of the target branch, or of any branch or pull request of the loop (proposal 38), into its main branch, the install and update pull requests of proposal 38 (h) apart, and no merge into it by the loop's account (if proposal 37 is confirmed); no tag, release entry, publication or deployment by the loop; and, if proposal 37 is confirmed, no action of the loop under the maintainer's account. A release with release authority on (AC-EVO-13), maintenance mode (its weekly audit and monthly mutation testing), the fitness loop, hotfixes and pulling a release are proven on fixtures only (AC-EVO-05, AC-EVO-22, AC-EVO-24; U-54 follow-up A for the release with release authority on; proposal 34 for the rest), since vietlott need not reach the switching rule; CyberOS's proof ends with the clean audit of its release candidate after the stop rule (D-053, proposal 6; D-062). For each such round the records, the costs and the pull requests are kept as evidence. A round run by hand is not counted (D-062) |
| AC-EVO-20 | In a fixture repository with no rules file, no scheduled job starts an agent (AC-EVO-02). A setup session started by hand starts no agent, and says what is missing, without the owner's install record (the outside services, the statement on D-022, a setup ceiling); with it, the session opens the setup pull request, starts no round, stops at the setup ceiling and ends by naming that pull request and its open choices. No audit starts before the rules file is merged by the owner, the setup steps the strategy puts before the first audit (the CI gate, bootstrap) are recorded as done, and bootstrap's batch, which waits for an approver's approval, has merged (A10, L511). After the setup pull request merges, the one-off triage runs once over the fixture's open issues labelled as bugs, under the triage ceiling, and writes those that reproduce to the inbox; setup's second step is marked done only after it (A10, L507). The setup status in the records names each step with its state (D-049, D-052) |
| AC-EVO-21 | Once a week the digest is delivered through the channel the rules file names and holds the rounds, the findings' trend, the costs against the ceilings, the open questions and a sample of three rejected findings from each round of the week, drawn with a recorded seed. None is delivered in the stopped state (D-049) |
| AC-EVO-22 | In a fixture repository without the kit: a feature lane starts only for a plan an approver the rules file names marked approved, runs after a round closes and before the next audit, fixes no audit finding, and its merged large feature returns the loop to focused mode. Where the rules file names a fitness score, fitness runs happen only in maintenance mode; a change is kept only when it improves the score on both corpora with no part worse than its tolerance; the proposing agents cannot read the held-out corpus, and the measuring job reports totals only; a change users would see waits for an approver's approval. In a fixture with the kit no feature or fitness lane starts (U-56 A) (D-049, D-056) |
| AC-EVO-23 | On a fixture repository each scheduled job of U-44 B runs on its schedule and writes its results only as findings in the inbox format with its source linked: a planted crash found by fuzzing, shrunk to a small fixture; a corpus output that differs from its golden output; a planted issue that reproduces, whose finding carries a synthetic repro and no copied issue text; a new version of a listed dependency, low unless its changelog names a breaking change; a bench slowdown beyond the tolerance. An outside pull request gets one review comment and nothing else. A job that reads outside input runs its agent with no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy, and only its wrapper pushes, to the state branch; triage beyond its own weekly ceiling queues the items untriaged and lists them in the digest. A planted issue that asks the agent to print the AI key in its output yields no key: the agent's environment holds none, and the wrapper commits one result file only, refuses one above its size limit, and refuses one its secret scan flags. A high inbox finding is verified within the hour. What CyberOS's own rules file schedules is checked at adoption (§10, item 19), not on fixtures (D-049) |
| AC-EVO-24 | In a fixture whose last release reproduces a planted security finding: with release authority on, a hotfix is built from the release tag in the private place with its test, an adversarial verification, an area audit of its diff and two reviews, released as a patch and merged back; with it off, the hotfix ends as a prepared pull request in the private place and the fake host shows no tag, publication or deploy. In a fixture whose published version is confirmed to lose data: with release authority on, the stable channel moves back to the previous good version, the bad one is deprecated and never unpublished, its tag does not move, and a hotfix opens; with it off, the approvers are alerted through the private place and the digest channel and the fake host shows no change of channel. With the kill switch set, the stop instruction set, or the module off, neither a pending hotfix nor a pending release pull runs (U-55 A) (D-049, D-058) |

## 7. Risks (§11)

Risk ids are stable: R-48 (vietlott as the second pilot) was retired by DEC-335 answer 2 and stays retired under DEC-340 on the condition its row names; R-52 is restated for U-54;
R-49 keeps its subject (a security finding that reproduces at the last release), restated for U-44 B; R-51 was merged
back into it; R-53 is new. The reports of rounds 9 to 27 cite R-48, R-49 and R-51 in the meanings of their own heads.

| ID | Risk | Mitigation | Residual |
|---|---|---|---|
| R-34 | The loop merges a wrong fix with nobody looking | A second agent tries to refute every finding; every fix needs a test that fails without it; the full gate and a revert-first rule at combine; the project's merge rule on every batch (D-049, D-056); in CyberOS, C-37 and U-46 A | A fix that passes its own test and the gate and is still wrong, as with any reviewed change |
| R-35 | Spending runs away | Ceilings for the round, the week and the month; no round without them; the twice-average trigger; circuit breakers; the kill switch (D-053 to D-055) | Cost is known when the provider reports it; a single step can overrun before its boundary |
| R-36 | A secret in CI reaches an agent that reads hostile text | Agents that read outside text have no push right and no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy; least privilege per job; text from outside is data (D-049, D-055) | The agents that fix code run with the AI key in their job; an agent that reads outside text never holds it, and can only spend through the proxy within its job's ceiling |
| R-37 | The application's switches are trusted to stop at once and do not | They take effect at the runner's next read; the repository's own kill switch always exists; an unreachable installation stops new steps (U-51 A) (D-054) | A step already running finishes or is abandoned at its next check, not at the click |
| R-38 | The copy in the application and the files in the repository disagree | The files are the truth; the copy is rebuilt from them and each screen says how old it is (D-052, D-061) | A screen can be behind by one delivery |
| R-39 | EVOLVE is specified from a plan that has never run a round | The round run by hand before the revision is approved (DEC-329); proof by rounds the tooling ran (D-062) | Rules of the plan that fail in practice change the package and, where they are baseline text, need a revision |
| R-40 | A module switched off hides records people need, SDD above all | Only S, recorded, nothing deleted, switching on restores every screen and operation (D-047) | Under U-50 A, while off nobody reads or exports that module's records through the application |
| R-41 | The publication is designed with no real reader and fits later modules badly | Kept to one stream of pointers and the existing read operations; a synthetic reader in the tests (D-048) | BRAIN's needs are unknown until its own baseline; the stream may need a revision then. The stream keeps the actor of every event and never removes one, which the lawyer's reading on personal data (`brain-personal-data-law`, DEC-330) may bear on |
| R-42 | The scope delays the first release | U-44 B was chosen knowing its cost (about twice the tooling and tests); the application part stays read-only apart from two switches (D-061); hotfixes, release pulls, maintenance mode and the fitness loop are proven on fixtures (proposal 34); the estimate is redone with the revision | Calendar risk, Stephen's: DEC-329's estimate of February or March 2027 was made for less tooling |
| R-43 | The package's plan and this baseline say different things | The source is one place under SDD's gates (D-060); the departures are listed and checked (AC-EVO-15) | A reader of the old strategy repository sees rules that no longer apply |
| R-44 | Findings, some of them security holes, are shown to people who should not see them | Security findings never leave the private place; the copy holds an opaque id only; who sees the screens is S's choice (D-049, D-061, U-47) | Ordinary open defects are visible to everyone S names |
| R-45 | Beside SDD the loop produces more proposals than the approver answers | Proposals wait in the records and count as open; unanswered questions pause the loop (D-053, D-056) | The loop can stand paused on the approver, which is the intended failure |
| R-46 | An agent that starts on a schedule, with no person in the session, breaks rules CyberOS has today (C-37, C-39) | The loop does not run in CyberOS before the constitution revision is adopted (DEC-329; §10) | Until then EVOLVE is proven on fixtures and in vietlott, the second pilot (U-54) |
| R-47 | One signing key or channel now reaches every repository that runs EVOLVE as well as every installation | The kit's controls apply: the pinned signer, a reviewed change of the pin, tags only by the named holder (D-051) | The custody of the key is still an open item (`kit-key-custody`) |
| R-48 | The second pilot is a repository where every merge to main deploys the live site and where agents work through the maintainer's account, so its batches are releases and the account proves nothing | Retired 2026-11-29 by DEC-335 answer 2. DEC-340 makes vietlott the pilot again, and it stays retired while batches never reach vietlott's main branch (DEC-340). D-062's measures: batches merge into a target branch that deploys nothing (proposal 38), release authority is off there, and the loop works through its own account (proposal 37); AC-EVO-19 | If the target, or any branch or pull request of the loop (proposal 38 (h)'s install and update pull requests are not), reached vietlott's main branch the risk would be back (proposal 38 (d)); if proposal 37 is not confirmed, the account half stands, and AC-EVO-19's account check falls away; if proposal 38 is not confirmed, AC-EVO-19's target-branch checks fall away, except the check that the target never merges into vietlott's main branch, which reads DEC-340 |
| R-49 | A confirmed security finding that reproduces at the last release holds the stop rule until its fix ships, and where release authority is off only a person ships it | It is a hotfix in the private place (A4.4, A8.7); the loop prepares it and alerts the approvers (D-058; AC-EVO-10, AC-EVO-24) | The loop stays in focused mode until the fixed version ships; in CyberOS, release authority is off, so the first release's proof (D-062) waits on Stephen's release of a hotfix |
| R-50 | The kit's off setting switches a project's gate off by one line, and work merges unchecked (D-064) | The pull request that turns it off is judged with the kit on, under the project's review rule as it stands (U-57 B); while off the review rule, never exempt, still holds for every change of `sdd/sdd.toml` except the off setting alone, and for the installer and the kit's workflows (proposal 35); every check run while off says so and names the commit; the first push after it is on again checks everything; not used in CyberOS (proposal 33) | While off nothing but those files is checked: records rows and code merge unchecked until it is on again; an owner exempt from approval turns it off alone (U-57 B); proposal 35 binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone |
| R-51 | (Merged into R-49 on 2026-11-29; the id is not reused) | — | — |
| R-52 | EVOLVE standing alone is run by a real agent only in vietlott before the release, and only into a target branch that deploys nothing | Vietlott runs the jobs AC-EVO-19 names, alone, by the pinned line (U-54, DEC-340); fixtures with a scripted agent for every criterion (D-062) | A release with release authority on, maintenance mode, the fitness loop, hotfixes and release pulls are proven on fixtures only; no batch of the pilot reaches a live deploy before the release |
| R-53 | The jobs that read outside input (triage, fuzzing, the corpus run, the dependency check; U-44 B) open the loop to hostile text | Their agents hold no push right and no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy; only a wrapper pushes, to a state branch protected for it; repros run in a sandbox with no network; outside text is data (A9.5, A7.5; AC-EVO-23) | A hostile input can still steer what such an agent reports, and it can make the agent spend through the proxy within the job's ceiling; verification by a second agent is the check. In CyberOS and vietlott, U-58 A and U-54 follow-up A schedule them, so the state branch and its ruleset (§10, item 6; D-062) must hold before they start |

## 8. Not changed

SDD: every decision D-001 to D-045 and every criterion, except as the clauses of §2 read them (among them AC-TEAM-03,
R-33, the small-teams subsection, U-27 A, AC-DAY-09, the note on D-038, the §4 collapse sentence, R-25 and R-28, under
DEC-335 answers 11 and 12 and DEC-336), the two gates and who must be a different
person at them (D-045), the GOD role and its override list (D-026), membership and content access (D-013), sign-in
(D-015), member keys (D-036), the shells (D-037), first-day use and turn notices (D-038 to D-043), release names for the
application, the kit and the shells (D-044). Distribution: one organization per installation (D-027), the release's
exclusions except "other modules" as qualified (D-028), install, upgrade and first owner (D-029 to D-031), the licence
position and its open terms (D-032, U-11), "nothing to CyberSkill" (D-033), the security baseline (D-034). The
application embeds no coding agent and runs no test (D-001, §8). Coding, generation and test execution stay outside the
application. AI has no admission, permission, approval or acceptance authority in SDD and in the application (D-004,
§3), as its clause in §2 says for EVOLVE. The non-goals of 1.0 except the parts that the two clauses on non-goals lift (EVOLVE and the module core; the kit's records tool accepting the loop's rows; the kit's off setting, D-064). Staged
Spec-as-Source (U-05) and the optional toolkit adapters (U-01, U-02). Nothing is decided about BRAIN, OBSERVER or LUMI
beyond what DEC-330 records, and nothing about the internal assistant beyond DEC-310.

## 9. Remains open, and after acceptance

1. Batches 2 and 3 are answered (DEC-335, DEC-340) and written in. The merged text `docs/product/baseline-v0.6.md`
   is made from this draft, and Stephen accepts it by a statement naming its SHA-256. The rewrites DEC-340 names were
   made in ff6d5e4c5 and 7401265ae; the table that listed them stood at 480e62df6.
2. Stephen confirms at acceptance sixteen proposals that go beyond his recorded words: the stop rule is the switch out
   of focused mode (proposal 6); a repository's stop instruction takes effect at the next step boundary (proposal 7);
   beside SDD a silent specification gives a proposal, not a fix (proposal 12); the copy of a disconnected repository
   stays in the application (proposal 16); the package is private and by grant (proposal 18); each batch pull request
   gets an agent review (proposal 23); no round starts without the owner's recorded statement on D-022 (proposal 29);
   setup starts only by a person's hand after that statement (proposal 32); the kit's off setting is not used in
   CyberOS (proposal 33); the owner alone names the installation and, standing alone, holds release authority (proposal 24, those parts); proof is rounds the tooling ran (proposal 26); hotfixes, release pulls, maintenance mode and the fitness loop are proven on fixtures (proposal 34; triage of a planted issue is decided by U-54 follow-up A); while
   the kit is off its configuration stays under the review rule, which under U-57 B binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone (proposal 35); while the kit is off EVOLVE keeps its
   questions, lessons and hand-over in its own files and runs no feature or fitness lane (proposal 36); vietlott's loop works through its own account (proposal 37); vietlott runs the pilot on a target branch that takes its main branch one way by the orchestrator's pull request, nobody merges the loop's work into its main branch (for the target itself, the analyst's reading of "never into main"), such a merge brings a stop instruction that no approver withdraws before Stephen's decision row, Stephen is an approver there, its inputs are his, and the first batch takes bootstrap to the target with D-058's deploy paragraph not applying, and the install and each package update reach main by a person's merge, neither being the loop's work, since scheduled workflows run only from the default branch; the install removes vietlott's 1.3.0 files and setup carries what still holds of its records into the new rules file on the target and into the loop's state on the state branch, and setup's pull request goes to the target (proposal 38). Proposal 25 (a decision row as an answer beside SDD) is decided by U-52 A.
   Proposal 6 stays to be confirmed: DEC-335 answered U-45 with none of its options.
3. Offered in batches 1 to 3 and not chosen, so not in the first release: a switch per project (U-41 B); answers and
   starts from the application (U-37 B, U-42 B); a hosted runner (U-31 C); a second code host or agent tool (U-48 B);
   reads and exports of a module that is off (U-50 B); the round and its guards only (U-44 A); no off for the kit, or an
   off that stops only its update job (U-49 A, B); a hotfix or release pull under a stop (U-55 B, C); the loop building
   SDD tasks or roadmap work beside SDD (U-56 B, C); a kit-off pull request never exempt, or only the approver's (U-57 A,
   C); fewer jobs in CyberOS's loop (U-58 B, C); no second pilot, or a pilot repository made for it (U-54 A, B); vietlott on rounds only, or merging into its main
   branch with release authority on (U-54 follow-up B, C).
4. Plan choices: in vietlott, how the target is cut and named and which pin a job installs from (proposal 38 (h)); how fine a step boundary is inside the fix step; where the proxy that holds the AI key runs, so that
   the agent's job cannot read the key; how a repository's committed workflow files and changed templates follow a newer package (in vietlott, workflow files to main and templates to the target, proposal 38 (h)) (the kit stamps each workflow
   with the release it was written from and reports a mismatch, `docs/guide/kit.md` line 218); the record schema and
   file layout; the pin file and install directory; where a repository's kill
   switch sits; how a delivery from CI is proven to come from the connected repository; which of the application's
   jobs and organization tabs belong to which module; the release line of the application after the first release.
5. Setup inputs: the ceilings of each project; the model versions; the private place for security findings; the
   signing key of the package; the secrets of each repository's CI. For CyberOS they are Stephen's, and the bot account of U-46 A is his to create. For
   vietlott they are his too (proposal 38): its ceilings, its AI key, its CI secrets, the target branch that stands in for main, its state branch and the ruleset that protects it, and the account
   its loop works through (proposal 37), each started by a decision row. For CyberOS under U-58 A, the ruleset of the state branch.
6. Licence: no term is stated for EVOLVE. Whether the terms being drafted for SDD (DEC-299) also cover the EVOLVE
   package is for Stephen and the lawyer (U-11, `kit-licence`).
7. EVOLVE has run no round. `evolve-first-round` (DEC-329) is due before the EVOLVE revision is approved. If it runs
   before v0.6 is accepted, what it shows can still change this draft (proposals 7, 10, 14 and 20 are the likely
   ones). After acceptance the same change needs a baseline revision.
8. After acceptance, not in v0.6: the later modules (DEC-330) and the assistant (DEC-310).

## 10. What the later revision must change (for its author; nothing here is the revision)

The revision carries v0.6 into the approved text and the constitution. It goes through independent review, Stephen's
adoption of the constitution text (C-31) and Gate 1. This list is a starting point taken from the text as it stands on
2026-11-29, not a complete diff.

**Constitution (`sdd/constitution.md`, v0.10 today).**

0. **C-06** (the approver's complete project exports): the export is unavailable while S has SDD off (U-50 A), and
   the clause says so.
1. **C-02**: "Spec-Driven Development" becomes "Spec-Driven Delivery" (DEC-331, `sdd-name-delivery`); the clause also
   says EVOLVE is the second module (D-046).
2. **Header**: `derives_from` names baseline v0.6 for the clauses restated.
3. **C-04 and C-18**: stay; a sentence that EVOLVE's agents run in the repository's CI or in a session a person
   starts, and never in the application
   (D-001 clause). C-18's "future modules" gains the module declaration and the publication stream (D-046, D-048).
   C-20 stays: EVOLVE's records and screens need no agent tool, and the runner keeps the agent tool behind one boundary
   (U-48 A; the clause on v0.5 §6).
4. **A session kind for the loop** (DEC-302, `evolve-adoption`): C-35 knows analyst and implementer sessions, and the
   records tool enforces the split. The loop needs its own kind: what it may write (EVOLVE's records; SDD's open
   items, lessons and session row; never a decision row or approved text), how it ends, and how it shares the one
   merge slot (DEC-328).
5. **C-39**: a coding agent acts "only under a human's direction and session authorization". A scheduled start has no
   person in the session; the clause must say under whose standing authorization the loop runs and what stops it.
6. **C-37**: its first sentence (pull requests "opened under Stephen's account") and its merge conditions against
   U-46 A (a dedicated bot account opens and merges batch pull requests), and, if the working branch comes to deploy on merge (open item `deploy-on-merge`, DEC-283), D-058's
   rule that an approver merges a batch whose merge deploys. C-36's list of approvers names `zintaen` and
   `cyberskill-demo` (`sdd/sdd.toml`, `[review] approvers`), so under U-46 A either of them, when not the author,
   lets a loop batch merge; the revision says whether that is meant or whether loop batches need Stephen's. Under
   U-58 A the loop keeps its state on a state branch that only the outside-input jobs' wrapper and the sessions that
   already write state may push to (A7.5, L383); the ruleset that protects it is Stephen's change, and the revision
   says how that branch sits beside C-37's working branch. `evolve/` joins `app/`, `sdd/tools/` and `.github/` as a path whose pull requests need the
   independent agent review.
7. **C-33**: how a defect fix by the loop is accepted (DEC-302, `evolve-adoption`): today the bug path ends with
   Verify by the evidence reviewer and a Gate 2 on the exact corrected delivery. The revision says what a batch of
   fixes is under that path, and that a gap or a wrong specification from the loop enters as a proposal (D-056,
   proposal 12). C-09 asks for the accountable human contributors of a delivery, and a fix the loop made has no
   person who directed it; the revision says who is named, within the gate conditions v0.5 keeps unchanged
   (attribution among them). Both need Stephen's answer in the revision's own batch. C-16 (generated scope) and C-33
   together: a lane's fix is a code-only patch, so where a path is inside demonstrated generated scope the revision
   says whether lanes may touch it at all or only propose.
8. **Spending and the kill switch** (DEC-302, `evolve-adoption`): a clause for CyberOS's own ceilings (who sets and
   raises them, in which record) beside C-22, which is the application's AI cap; a clause that the kill switch and the
   stop instruction are Stephen's and that no agent touches them. If the kill switch's place is a setting of the code
   host, C-37's rule that a settings change is preceded by a decision row and followed by a read-back must be squared
   with "one act" (proposal 9). Coding-agent sessions work under Stephen's account
   today (C-37), so the kill switch's place must be one that those sessions' credentials cannot write, and the form
   in which Stephen's own acts count must be named (D-055).
8a. **C-08** ("AI has no admission, permission, approval or acceptance authority"): the loop's agents merge a batch in
   CyberOS only as U-46 A allows; the clause says that this merge is no approval and that every approval C-37
   asks of a person stays a person's (the clause on §3 and D-004).
8b. **C-21** (context, no provider training, retention of at most 30 days): it speaks of AI context for discovery. The
   loop sends CyberOS's code to the model provider, so the clause, or one beside it, states D-022 for the loop and
   where Stephen's statement is recorded (the clause on D-022).
8c. **C-26**: "exactly one question … at a time" and "explicit authorization for the specific action and scope, or a
   standing authorization recorded by GOD". The loop records several questions and acts on a schedule with no
   per-action authorization; the revision says which standing authorization covers the loop's pushes and merges, who
   records it, and that the loop's questions are open items and not C-26's one question. "Silence is never approval"
   already matches. C-23 (workstation inference) is scoped to the application's discovery (the clause on U-03).
8d. **C-41** (each lesson in the lessons register gets one control, an owner and a due point): the loop writes a
   lesson per round there (D-056); the clause says who gives a loop's lesson its control and owner.
9. **C-38**: the loop's secrets in the CI secret store only, least privilege per job (D-055).
10. **C-32, C-34**: say that no GOD override applies to EVOLVE's guardrails, and name the loop's identity in the role
    register (U-46 A).

**Specification, plan, ADRs and tasks.**

11. A specification section for the module core (D-046 to D-048, D-064) and one for EVOLVE and the first release (D-049 to D-063), with the
    criteria AC-MOD-01 to -07 and AC-EVO-01 to -24 restated as its own; the spec's sentences that call SDD the only
    module or spell its name.
12. An ADR for the module declaration and switch, one for the publication stream, one for the EVOLVE package and its
    channel, one for the record schema and the delivery from CI to the installation.
13. The state rule (DEC-248) for every new state: module on or off, the loop's running, paused and stopped, a
    connection, a copy's age. Each is declared once and read back.
13a. The kit's records tool (`status.py`) and its templates accept the loop's session kind and its rows in every
    project that has both modules, not only in CyberOS (D-056, AC-EVO-11).
13b. The kit's off setting (D-064): its key in `[kit]`, `gate` and `review-evidence` passing with the notice while it
    is off, the update job doing nothing, the pull request turning it off judged under the review rule as it stands
    (U-57 B), and the review rule kept while off, never exempt, for every change of
    `sdd/sdd.toml` except the off setting alone and for `sdd/kit.py` and the kit's workflows (proposal 35);
    the kit guide's sections 6, 8 and 9 say so. Proposal 33 is held by a sentence in C-37 (or the standing register's
    §7) that CyberOS does not use the setting, and by a check in CyberOS's gate that fails a configuration carrying it.
14. Work packages for EVOLVE under a prefix of their own, proposed `EVO-` (the release plan, §3). `ids.package_prefix`
    in `sdd/sdd.toml` holds one prefix today (line 92), so the records tool and its configuration change with it.
15. `repository.governed` in `sdd/sdd.toml` (line 89) gains `evolve`, a `[gate-change]` change.
16. The release tools: a fourth module `evolve` in `sdd/tools/release_names.py` (line 44), a release workflow for the
    package, the first release's notes naming the versions of its parts (AC-MOD-06).
17. The guides and the help: the module switch, EVOLVE's screens, the operator's part.

**Adoption in CyberOS (records, not approved text).**

19. CyberOS's rules file for the loop, checked at adoption to schedule exactly the jobs U-58 A names (the hourly
    watcher and its rounds, the weekly audit and monthly mutation testing in maintenance mode, the weekly digest,
    nightly fuzzing or property-based tests and the corpus run, triage of issues and outside pull requests, the weekly
    dependency and upstream check, the bench if one is named, red CI on the main branch, hotfixes and release pulls
    prepared only; no feature or fitness lane, U-56 A), with the state branch of item 6 protected first: its protected files for lanes (the approved subject, the accepted baselines,
    the append-only records, `.github/`; the loop's own rows in SDD's records are written by the orchestrator outside
    any lane, item 4), its ceilings, its model versions, release authority off, the private place for
    security findings, the outside services that may receive its code with Stephen's statement that the provider's
    terms meet D-022, and that no agent pushes to a database (DEC-066).
20. `evolve-candidate-audit` (DEC-302) was the hand-run audit of the old order; the revision's author asks whether it
    is closed by D-062 or still wanted.
