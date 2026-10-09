# Guide — the SDD kit: new and existing repositories

The records conventions and the tools that check them (`status.py`, `sdd_docs.py`) are reusable outside CyberOS (PLAN-RW-001 KIT-01; REC-AUDIT-002 F-13). Everything that ties them to one repository lives in `sdd/sdd.toml`; the tools themselves are copied unmodified.

## 1. Start a repository, or add the kit to one

```sh
# a new project: a new or empty directory (it may hold only .git)
python3 sdd/tools/sdd_init.py init ~/Projects/acme-portal
# an existing project: nothing that exists is changed
python3 sdd/tools/sdd_init.py adopt ~/Projects/legacy-app
# a repository set up with an older kit: asks only for the values its sdd/sdd.toml lacks
python3 sdd/tools/sdd_init.py configure
# any time: the project values and every problem with them (exit 1 on a problem)
python3 sdd/tools/sdd_init.py verify [--github OWNER/REPO]
```

`init` and `adopt` ask for the **project values** — the ones no repository can inherit from another:

| Asked | Key | Answer |
|---|---|---|
| Project name | `project.name` | text (the directory name is offered) |
| Owner | `project.owner` | the person who adopts the constitution |
| Designated approver | `roles.approver` | signs every Gate 1 and Gate 2 verdict; the records check fails a verdict row that does not name them |
| Evidence reviewer | `roles.evidence_reviewer` | the second person at the gates (C-11); the same person as the approver draws a note |
| GOD role holders | `roles.god` | names, or `none`; an `override:` row not recorded by a holder fails the check |
| Approvers | `review.approvers` | GitHub logins whose approval counts for `review-evidence`, or `any` (any account other than the author) |
| Exempt authors | `review.approval_optional_authors` | GitHub logins whose pull requests pass without an approval, or `none`; one outside a non-empty approver list draws a note (they cannot approve others) |
| Working branch | `implementation.branch` | the current branch when the directory is a git repository; otherwise no default |
| Implementation, migrations | `implementation.dir`, `.migrations` | directories inside the repository (no leading `/`, no `..`, normalised so `./src/` is `src`, and not a link that leads outside), or `none`; `adopt` and `configure` need them to exist, `init` creates them with a `.gitkeep` |
| Last commit before SDD (`adopt` only) | `repository.legacy_tip` | the secret scan starts after it; the current `HEAD` is offered |

With a terminal each value is asked for, with a default only where it comes from the repository itself (its directory name, current branch or last commit; the output names the source); an invalid answer (a malformed login, a missing directory, `none` for approvers) is asked again. Without a terminal, or with `--no-input`, the values come from flags (`--name --owner --approver --evidence-reviewer --god --approvers --exempt-authors --branch --impl-dir --migrations --legacy-tip`, and for `configure` also `--schema-snapshot --package-prefix`; lists comma-separated) and a missing one is an error naming its flag — nothing is filled in from another project. Every command ends by verifying the values. Then commit and run the records check:

```sh
git add -A && git commit -m "sdd: kit"
python3 sdd/tools/status.py --check      # passes on the scaffold
```

`adopt` refuses a repository that already has `sdd/sdd.toml` (use `configure`). It never changes an existing file: when `README.md` or `AGENTS.md` exists, the kit's version is written as `sdd/README.md` or `sdd/AGENTS.md` (link it from yours) and carries the generated status block; an existing `CLAUDE.md`, `.gitignore`, workflow or SDD file is kept and listed.

The target must be new, empty, or hold only `.git`. Python 3.10 or later, standard library only: `sdd/sdd.toml` is read with `tomllib` on 3.11+ and otherwise with a built-in parser for the TOML subset the kit uses (comments, `[table]`, `[[array.of.tables]]`, bare keys, `"basic strings"`, integers, booleans, arrays of strings or integers); anything outside it fails the check with the line named. `SDD_FORCE_TOML_FALLBACK=1` forces that parser. The scaffold contains:

| Path | What it is |
|---|---|
| `sdd/sdd.toml` | the configuration below, with every key set for the new repository |
| `sdd/constitution.md`, `sdd/specs/<slug>/spec.md`, `sdd/plan/plan.md`, `sdd/plan/adr/README.md`, `sdd/tasks/tasks.md` | templates with the header fields and section skeletons the tools read (approval is never written in a header; the spec ends with a `Still open:` paragraph; tasks use `T-<KEY><nn>-<nn>` under a `SDD-<KEY>-<nn>` heading) |
| `sdd/records/decisions.md`, `progress.md`, `standing.md` | the append-only logs and the standing register; `progress.md` starts with a `session:start` / `session:end` pair |
| `AGENTS.md`, `README.md`, `CLAUDE.md` | arrival protocol and conventions; `AGENTS.md` and `README.md` carry the generated status block |
| `sdd/tools/` | `status.py`, `sdd_docs.py`, `sdd_config.py`, `sdd_init.py`, `test_kit.py`, `archive_evidence.py`, `review_evidence.py`, `sdd_view.py` and `templates/`, byte-identical to the kit |
| `.github/workflows/sdd-gate.yml` | CI template: records check, generated-docs check, tool tests (no application job — add one with the implementation) |
| `.github/workflows/review-evidence.yml`, `review-evidence-rerun.yml` | the approval check: reads `[review]` from the base branch, so a pull request cannot change the rule that judges it short of editing the workflow itself (protect `/.github/` with CODEOWNERS); it runs only for pull requests into the working branch, and again when the base changes; make `gate` and `review-evidence` required checks of the working branch on GitHub |

Then follow the scaffold's `AGENTS.md`: draft the constitution and record its adoption (`CONSTITUTION v0.1 — ADOPTED` in a decision row, inside an analyst session, registered in `standing.md`), write the specification, plan and tasks, and record Gate 1 as `gate:1 verdict:approve subject:<commit> scope:SDD-<KEY>-nn,…`. Run `python3 sdd/tools/sdd_docs.py --write` after each decision that changes the generated block.

### The read-only view (DEC-102)

`python3 sdd/tools/sdd_view.py [--out PATH]` writes one self-contained HTML page (default `.sdd-view/index.html`, ignored by git):
- the check summary, task board, open items, gates and sessions first;
- then the decision log (newest first), the standing register and every other section of `status.py`.

It needs no server, sign-in or database, carries no script, loads nothing from the network, and escapes everything taken from the records. It shows the records; it changes nothing. The kit's CI template generates it on every run and uploads it as the artifact `sdd-view-<commit>`, so people without the tools can read a project's state.

## 2. What `sdd/sdd.toml` holds

The tools hold **no project's values**. Each key is either a *project value* — required: a missing one is a configuration problem that fails `status.py --check`, `sdd_docs.py --check` and `sdd_init.py verify`, and the tools run meanwhile on a strict placeholder (enforcement from row 1, nobody exempt from approval), never on CyberOS's value — or a *kit default*: the SDD method's own layout and tuning, the same in every repository, which a file may still set. Besides presence and type, the values are checked for sense: names not empty, GitHub logins well-formed, `CONST-<KEY>-nnn`, a commit id or `""` for `legacy_tip`, a valid branch name, the named files and directories present, no approver whose own pull requests could never be approved, and `[[roles.former]]` tables well-formed (an exempt author outside a non-empty approver list is a note). `--github OWNER/REPO` on `verify` also asks GitHub whether each login exists and has access. An unknown section or key, or a value of the wrong type, fails as before. `python3 sdd/tools/sdd_config.py` prints the effective values; `… get <section.key>` prints one.

| Section.key | Meaning | Required? · CyberOS value |
|---|---|---|
| `project.name`, `project.owner` | names used by the kit | required · CyberOS, Stephen Cheng |
| `roles.approver`, `roles.evidence_reviewer` | the designated approver (every `gate:` verdict row from `enforcement.from_dec` on must name them in its author cell) and the second person at the gates | required · Stephen Cheng, Demo (DEC-010, DEC-013, DEC-067) |
| `roles.god` | holders of the GOD role (D-026); an `override:<rule>` row whose author cell names none of them fails the check. Names are compared whole: the author cell is split at `;`, `,`, `/` and ` and `, text in parentheses (nested too) is the part's role label and is dropped, whitespace is collapsed; only names whose label says verdict, approver, decision, override or GOD, or that carry no label, count as signers, so a recorder such as `Claude (record, analyst)` never does | required · `[]`: no grant before the GOD-role Gate 2 (DEC-051) |
| `[[roles.former]]` | earlier holders of a role: `role` (`approver`, `evidence_reviewer` or `god`), `name`, `until` (`YYYY-MM-DD HH:MM +hh`, the time of the last row they held it at); their verdicts and overrides up to `until` stay valid after the role changes hands. `until` must be a real date and time (no offset means +07); `evidence_reviewer` entries are recorded only, nothing checks them. Add the tables after the `[roles]` keys: keys written below a `[[roles.former]]` header belong to that table | kit default `[]` · none |
| `paths.decisions` / `progress` / `standing` / `tasks` | the logs, the register, the tasks file | kit default · `sdd/records/…`, `sdd/tasks/tasks.md` |
| `paths.spec` | specification whose `Still open:` paragraph is shown with the open items; must exist | required · `sdd/specs/sdd-first-gui/spec.md` |
| `approved.paths` | approved subject; drift since the latest Gate 1 commit is checked across exactly these paths | kit default · constitution, specs, plan, architecture, adr, tasks |
| `living.paths` | living records and annexes (first entry = records directory) | kit default · `sdd/records`, `sdd/plan/ops`, `sdd/plan/eval`, `sdd/tools` |
| `custody.baselines` | frozen accepted records: `version`, `path`, `tag`, `marker_id`, `required`, and pins `sha256`, `bytes`; the subject between `<!-- BEGIN/END ACCEPTED SUBJECT: <marker_id> <version> -->` must match both the record's frontmatter and the pins | required (`[]` for none) · baseline v0.1 (required) and v0.2 |
| `implementation.dir`, `.migrations`, `.branch`, `.schema_snapshot` | implementation directory, its `*.sql` migrations (counted in the status and the block), working branch (CI template trigger), the schema dump `release_notes.py` compares (`""` for none) | required · `app`, `app/supabase/migrations`, `impl/first-wave`, `app/supabase/schema.snapshot.sql` |
| `repository.default_branch_note` | text added to the "origin's default branch is …" warning | required (`""` for none) · `legacy main — T-BOOT-06` |
| `repository.legacy_tip` | secret scan covers `legacy_tip..HEAD` (`precheck.sh` and CyberOS's gate); `status.py --check` fails a value that is not a commit HEAD descends from (a warning in a shallow clone), and CyberOS's gate, on a pull request, requires it to be an ancestor of the base and no later than the base's own value (both read as data from the commits' trees by an isolated `python3 -I`, in the gate's first step, before any code from the pull request runs; the value must be a full 40-digit commit id, since a short one can be shadowed by a tag; gitleaks scans a bare clone with `.github/gitleaks.toml` (its default rules without the global path allow-list and without any per-rule allow-list keyed on a path, the line or the match), shows each merge commit's own diff, scans the range's commit messages, file names and author and committer identities too (after a fixed 101,000-byte prefix, so no file-type sniff skips that stream), and ignores inline `gitleaks:allow`; no gitleaks configuration comes from the pull request (`.gitleaks.toml`, `.gitleaksignore`, `.gitattributes`); a file the range adds or changes that starts with a UTF-16 byte-order mark is refused; not scanned are content Git LFS keeps outside the repository and text the rules cannot read: UTF-16 without a byte-order mark, UTF-32, compressed or encoded data), so the pull request's commits stay in the range and no pull request narrows later scans; moving the tip forward on purpose therefore needs a change to the workflow under `/.github/` | required (`""` = whole history) · `8ea47c62…` |
| `ids.package_prefix` | work-package ids `<prefix>-<KEY>[-<KEY>…]-nn`, KEY = `[A-Z][A-Z0-9]*` (so `SDD-GATE2-01` parses) | required · `SDD` |
| `enforcement.from_prg`, `.from_dec` | rows from these numbers on are held to the ledger conventions (`files:`/`deviations:`/`docs:`, commit binding, analyst-only decisions, …) | required · 178, 66 |
| `enforcement.live_session_hours`, `.long_row` | possibly-live session window (also applied to remote branches: an open `session:start` on a branch committed within the window is reported, so a cloud session on its own branch is visible); long-row warning | kit default · 6, 2500 |
| `enforcement.main_push_from_prg` | from this row on, a row carrying `main-schema:<migration>` must name who authorized it in its author cell: the approver or a GOD holder at the row's time, with an authorizing label: its first item is `authorization` or `authorized` (or `push authorization`) and every item, nested ones included, is one of those or `push`, `in session`, `in chat`, `by chat`, `via screenshot`, `per <ID>` (`Name (authorization, push)`); `per <ID>` must name a DEC or PRG row that exists; every part of the author cell is `Name (label) [(label) …]`, a name and no text outside its labels, no withholding word (`withheld`, `withdrawn`, `pending`, `not`, `none`, `revoked`, `deferred` and the like) appears anywhere in the cell, and the person's other labels may only say `record`; carry the SHA-256 of each migration since the previous `main-schema:` row as the file reads in `implementation.migrations` (one further SHA-256 for each file the tree does not hold; two files sharing a number fail), and give the configuration digest's SHA-256 right after "digest" and its label words (`configuration digest SHA-256 of <file> [at <commit>]: <sha256>`, backticks or `(SHA-256)` allowed; "no …", "not …" or "without …" just before "digest" is none) | kit default 1 · 184 (PRG-183 is a backfill pointer) |
| `enforcement.quoted_time_from_prg`, `.quoted_time_from_dec` | quoted times later than their row fail from these rows on; earlier ones are reported as historical | kit default 1, 1 · 474, 76 (PRG-473 and DEC-072..075 are the known cases) |
| `evidence.dir`, `.manifest` | stored test reports (`<dir>/{ci,staging}/<commit>/`) and the manifest holding each one's SHA-256 (`sdd/tools/archive_evidence.py` stores and verifies them); an empty manifest disables the evidence checks | `dir` kit default, `manifest` required (`""` for none) · `sdd/records/evidence`, `sdd/records/evidence/ci/MANIFEST.md` |
| `review.approval_optional_authors` | GitHub accounts whose pull requests pass `review-evidence` without an approval (`sdd/tools/review_evidence.py`); everyone else needs an approval | required · `["zintaen"]` (DEC-086); fails closed: a missing or invalid file exempts nobody (RV6-F3) |
| `review.approvers` | GitHub accounts whose approval counts for `review-evidence`; `[]` = any account other than the author. Read from the base branch with the exempt list; every exempt author must be listed when the list is not empty | required · `[]` until the revision v0.8 Gate 1, then `["zintaen", "cyberskill-demo"]` (DEC-099) |
| `evidence.from_prg`, `.packages` | from this row on, a task of these packages reported complete must cite a stored report (`report-sha256:<digest>`) on its row or binding row; any row from `enforcement.from_prg` on that cites a digest must cite a stored one | required · 251; the v0.4 packages SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 and the first Gate 2's packages |
| `[evidence.package_from_prg]` | per package, the row from which its completions need a stored report, overriding `evidence.from_prg` for a package added to the list later (a report can only be cited before the completing session ended); every key must be in `evidence.packages` | kit default `{}` · the nine packages of the first Gate 2 added by evidence-scope: 522 |
| `evidence.tasks`, `.tasks_from_prg` | single tasks outside the listed packages whose completions also need a stored report, from this row on | kit default `[]`, 1 · `T-PLAN03-06`, `T-PLAN03-08` (connector code and connector tests), 529 |
| (rule) | a cited report counts only if its manifest row shows a passing run of the commit it is named after (CI: `head = name` yes, 0 failed, success True; staging: 0 failed), that commit is in the history of the checked commit (a pull-request run is named after GitHub's test-merge commit, which is never in a later checked commit's history, so it is refused; the rule reads history, not refs, and gives the same answer in any full-history clone; a shallow clone cannot see the report commits), and every commit the completion is bound to (`commit:<sha>` on the task or binding row) is that commit or one it contains, such as the pull request's merge commit; an id the tasks file does not know, or a start past the last progress row, fails the check | |
| (what to cite) | the completing session must cite a report before it ends, and CI runs only after the push, so a new completion cites a staging report of its task commit (remote suite, `archive_evidence.py archive --kind staging`); a CI report of the pull request's merge commit exists only after the merge, so only a later session can cite it, and a citation after the completing session ended does not count for that completion (the check would accept such a report inside the session; it is stored and cited afterwards as custody) | |
| (limits) | the check proves that a passing report is stored for a commit that holds the bound code, not that the bound code was what ran: the link from report to commit is the manifest row and the directory name, which `archive_evidence.py` writes as told and a hand edit could change (a reviewer sees it in the diff); and removing a package or task from `[evidence]`, or the whole list, narrows enforcement without a message, while `sdd/sdd.toml` lies outside C-37's agent-review paths, so a pull request changing it is reviewed only when Stephen asks | |
| `docs.targets` | files carrying the generated status block | required · README.md, AGENTS.md, app/README.md |
| `docs.constitution_id` | id shown in the block's constitution line | required · `CONST-SDD-001` |
| `docs.database_label`, `.database_note` | the block's database line (from `main-schema:` tokens); empty label omits it | required (`""` omits the line) · Main Supabase project schema, … |

### Checks on the records (all fail `status.py --check` from `enforcement.from_prg` / `.from_dec` on)

- **Untracked strong caveats:** a row saying something is not in scope, has no page, returns 404, is a TODO or needs a follow-up fails unless it opens a `pending:<id>` itself or a later row takes it over (`caveat:<PRG-id> pending:<id>`) or states it closed (`caveat:<PRG-id>`). The words match anywhere in the row, ordinary prose included ("deviations: … not in scope of T-X"); reword, or close the row with a `caveat:` row. Weaker caveats are listed, not failed.
- **Quoted times:** a time quoted inside a row (`2026-10-08 02:23 +07`, a time without a date such as `≈ 13:58 +07`, which takes the row's date, or a read-back `2026-10-07T18:50:40Z` or `…T18:50:40.5+07:00`) may not be later than the row's own time, unless the words just before it announce a future point (expiring, until, due, deadline, valid, lapse, renew, scheduled, planned, set for, before the) or it is marked `future:` before it or ` (future)` after it. A time with no date needs a zone (`+07` after a space, `+07` attached before a word boundary, `Z`, `UTC` or `GMT` in any case, `UTC+7`, `UTC +7`; an attached `-` is a range, never an offset) and takes the day that puts it in the 24 hours from 18 hours before the row to 6 hours after it; a bare `12:30` is not read. A full stop or a colon may follow the zone. Write a range `09:40-10:20` or `09:40 - 10:20`: a `-hh:mm` that is not attached is an offset only when its minutes are 00, 30 or 45 (a failure on one such time says how to write it as a range). Both ends of a range (`13:40–14:20 +07`, `13:40-14:20 +07`, `13:40 to 14:20 +07`) are read: a start takes the end's zone, an end without a zone the start's, and an end without a date the start's date, a day later when it would otherwise come before the start. A failure on a time without a date says to write its date when it is from another day. The future marker must sit within two words before the time (or before its range) and in the same clause (not across `;`, `,` or a sentence end); "due to" and "expired" are not markers. A quoted date that does not exist (`2026-02-30`) fails with its row.
- **Main-database pushes:** see `enforcement.main_push_from_prg` above.
- **Signers:** gate verdicts must be signed by `roles.approver` (or a `[[roles.former]]` approver at that time), overrides by a `roles.god` holder.

## 3. What stays convention, not configuration

Row formats (5-cell DEC, 6-cell PRG, `\|` escapes), the tokens (`gate:`, `task:`, `pending:`/`resolves:`, `session:start`/`end`, `next:`, `commit:… for:…`, `override:`, `main-schema:`), `T-` task ids and the generated-block markers are the SDD method itself and are the same in every repository. The tools' messages and the files they write cite no CyberOS clause or decision id; where one is the rationale, it is a comment in the code.

## 4. Checking the kit

`python3 -m unittest sdd/tools/test_kit.py` scaffolds a repository in a temporary directory, commits it with a throw-away identity, and runs the unmodified tools against it: the clean scaffold passes and holds only the values it was given (no CyberOS name, login, branch or path); a decision missing from the register, a stale generated block, an unknown config key, a missing or invalid project value, a gate verdict not signed by the approver, an override not recorded by a GOD holder, an approved file edited after a Gate 1 and a tampered frozen baseline each fail. It also asks for values interactively (an invalid login is asked again), adopts an existing repository without changing its files, fills the keys an older file lacks with `configure`, checks logins against a stubbed GitHub, compares the subset parser with `tomllib` on this repository's and a scaffold's `sdd.toml`, and re-runs itself and the records check with the subset parser forced. It runs in the `gate` job and in `sdd/tools/precheck.sh`.

## 5. The installed kit: releases, pins and updates (DEC-105, DEC-107, DEC-108)

Projects do not commit the tools. They commit their records, `sdd/sdd.toml` and one small installer, `sdd/kit.py` (standard library only: it fetches, verifies and unpacks, and holds none of the kit's logic). The tools are fetched into `.sdd/kit/`, which git ignores, and run from there: `python3 .sdd/kit/sdd/tools/status.py --check`.

The pin lives under `[kit]` in `sdd/sdd.toml`; its four values are set together or not at all (the kit's own repository sets none and runs the tools from source):

| Key | Meaning |
|---|---|
| `kit.package` | the registry package, `ghcr.io/cyberskill-official/sdd-kit` |
| `kit.version` | the release, `X.Y.Z`; it is also the package tag |
| `kit.sha256` | SHA-256 of the release archive; the installer refuses any other bytes |
| `kit.signer` | the release signer's OpenSSH ed25519 public key line; the installer refuses an archive it did not sign |

`python3 sdd/kit.py install` reads the pin, fetches the manifest, the archive and its signature from the registry, checks the archive against the pin's SHA-256 and the signature against the pinned signer, and unpacks it into `.sdd/kit/`. A second run with the same pin and an untouched `.sdd/kit/` does nothing; a changed file there is replaced. The token is `SDD_KIT_TOKEN`, else `GITHUB_TOKEN`: a **public** repository reads the package only with a read-only token stored as its secret `SDD_KIT_TOKEN` and gets no package grant, because a fork's pull request runs its own workflow file with a token issued for the base repository and could print the kit into a public log (DEC-110); a private repository may instead use the access the package grants it, and an outside customer uses a read-only token.

What `sdd_init.py init` and `adopt` write depends on where they run. From an installed release (`.sdd/kit/sdd/tools/sdd_init.py`) they pin that same release, write `sdd/kit.py`, `.github/workflows/kit-update.yml` and the installed form of the CI template, and copy no tools. From the kit's own repository they write a vendored copy of the tools, as before; that form exists for the kit's tests.

CI in an installed project:
- `gate` installs the kit before the records check. On a pull request it first refuses a base other than the working branch (the gate also runs again when the base changes, so a pull request opened against a branch of its author's choosing and retargeted later keeps no green check), then uses the base branch's `sdd/kit.py` and `[kit]` pin, so a pull request cannot swap the tools that judge it short of editing the workflow itself (protect `/.github/` with CODEOWNERS); a pull request that bumps the pin is therefore checked with the old release, and the new one runs first on the merge. The pull request that adopts the kit, whose base has no installer, uses its own.
- `review-evidence` installs the base branch's pin as well and runs its `review_evidence.py`.
- `kit-update` runs every Monday and on demand: when the registry holds a newer `X.Y.Z` release, it downloads and verifies it with the pinned signer, bumps `version` and `sha256`, refreshes `sdd/kit.py` from the release and opens a pull request (branch `sdd-kit/<version>`). It runs as two jobs, so none holds both the registry token and write access: `check` reads the registry and the repository only and hands the two changed files on; `propose` never talks to the registry and only commits those two files and opens the pull request. A pull request opened with the workflow's own token starts no other workflow; push to it, or close and reopen it, to run the gate, or store a token allowed to open pull requests as `SDD_KIT_PR_TOKEN`. The signer key is never changed by an update: a new signer is a reviewed edit of `kit.signer`.
- A pull request from a fork gets no secrets, so without a package grant (DEC-110) it cannot read the kit; it still gets a read-only `GITHUB_TOKEN`, which is why a public repository must not be granted access to the package.

Releases are made in the kit's repository only. Stephen pushes a tag `kit-vX.Y.Z` on a commit of `impl/first-wave`, and `.github/workflows/kit-release.yml` takes it from there:
- it checks that the commit is on that branch and runs the kit's tests and the records check;
- it builds the archive with `sdd/tools/kit_release.py build` (from the tagged commit's files as git holds them, never the working tree: the same commit gives the same bytes) and signs it with `SDD_KIT_SIGNING_KEY` (`ssh-keygen -Y sign -n sdd-kit`);
- it verifies the signature against `sdd/tools/kit-signer.pub` and pushes the archive, the signature and the manifest under the tag `X.Y.Z`. A version that is already published is refused, so a pinned SHA-256 never changes meaning.

The archive holds `sdd/tools/` (tools, installer, templates, signer key), the two approval workflows and this guide, never the kit repository's records.

The signing key is a secret of the environment `kit-release`, never of the repository: a repository secret reaches any workflow a writer pushes on any branch. On a private repository under GitHub Team, an environment offers a deployment policy and its own secrets, but no required reviewers and no switch for the administrators' bypass; those need a public repository or GitHub Enterprise. So the environment is created before the key is stored, with a tag-type deployment policy `kit-v*` (a branch named `kit-v1` does not match), and the control is a tag ruleset on `refs/tags/kit-v*` that restricts creating, moving and deleting those tags, with a visible team holding only Stephen, or nobody, as bypass (rulesets take roles, teams, apps and Dependabot as bypass actors, not single users). Whoever may create a `kit-v*` tag may sign a release. The branch check inside the workflow runs from the tagged commit's own copy, so it is a guard only. Repository and organization admins can still change the ruleset and the environment (three admins on 2026-10-09, Stephen included), so the control holds only as far as the admins do.
