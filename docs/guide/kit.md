# Guide: the SDD kit in a project

This guide is for a project that uses the SDD kit: how to set it up in a new or an existing repository, which values the project must give and how to check them, what CI and the approval check do, and what to do when something fails. It ships with every release, so in a project it reads at `.sdd/kit/docs/guide/kit.md`. Section 12 lists what the kit does not support yet.

## 1. What a project commits and what it installs

A project commits its records under `sdd/`, its configuration `sdd/sdd.toml`, one small installer `sdd/kit.py`, and the workflows under `.github/workflows/`. It never commits the kit's tools. `python3 sdd/kit.py install` fetches the release pinned under `[kit]` in `sdd/sdd.toml` from the registry, checks it, and unpacks it into `.sdd/kit/`, which git ignores. Every tool then runs from there:

```sh
python3 sdd/kit.py install                      # after a clone, and after any pull that changes [kit]
python3 .sdd/kit/sdd/tools/status.py --check   # the records check
```

The installer (`sdd/kit.py`) holds no kit logic: it reads the pin, downloads the release, checks the archive against the pin's SHA-256 and the signature against the pinned signer, checks that the release's version stamp matches the tag, and unpacks it. It refuses everything else.

## 2. Prerequisites

- Python 3.10 or later and git. The tools use the standard library only; on 3.11 and later `sdd/sdd.toml` is read with `tomllib`, on 3.10 with a built-in parser for the TOML subset the kit writes. The shipped workflows need no more than 3.10 either, so they also run on a self-hosted runner with 3.10.
- A read-only token for the kit's package (`ghcr.io/cyberskill-official/sdd-kit`, private), used for nothing else. Make it a classic personal access token with only the `read:packages` scope and an expiry date: GitHub Packages, ghcr.io included, accepts only classic tokens, and a fine-grained token has no packages permission to give (GitHub's documentation, "Working with the Container registry", read 2026-10-13). A classic token reads every package its owner can read, so create it on an account that can read the kit package and nothing more (a machine account, never an organization owner's own account). Record the expiry date with the project's open items and renew the token before it lapses. Put it in `SDD_KIT_TOKEN` on your machine and as the repository secret `SDD_KIT_TOKEN` (section 7).
- From the kit's maintainers: the installer file `kit.py` and the release signer's public key line (`kit-signer.pub`). Both are small text files; the signer line is what makes every later check meaningful, so take it from the maintainers, not from a copy someone sent you. First contact works like this:
  - Who: the kit is maintained by CyberSkill; Stephen Cheng holds the release key and hands the files over. Ask for them at `info@cyberskill.world`, naming your repository.
  - How: the maintainer sends `kit.py`, `kit-signer.pub` and the pin of the current release (`version` and `sha256`) through one channel (an email, or a file in a repository you were given access to).
  - Check: run `ssh-keygen -lf kit-signer.pub` and compare the fingerprint with the one the maintainer reads or writes to you over a second channel (a call, or a message from a different account than the one that carried the files). For the current key it is `SHA256:niAsJxsMTSH8hCUiTmcfNBus8fD7utr7kuk+kNSYWdg` (ED25519, comment `sdd-kit release`). If they differ, stop and do not install.
- For `sdd_init.py verify --github`: the GitHub CLI `gh`, signed in. Without it the GitHub checks become notes and verify still passes.

## 3. Bootstrap: the first install

`sdd_init.py`, which writes the scaffold, is part of the kit, so you need one installed copy of the kit before your project has its own. Do it once, in a scratch directory:

```sh
mkdir -p ~/sdd-boot/sdd && cp /path/to/kit.py ~/sdd-boot/kit.py
cat > ~/sdd-boot/sdd/sdd.toml <<'EOF'
[kit]
package = "ghcr.io/cyberskill-official/sdd-kit"
version = "0.0.0"
sha256 = "0000000000000000000000000000000000000000000000000000000000000000"
signer = "PASTE THE SIGNER LINE HERE"
EOF
export SDD_KIT_TOKEN=...                                   # the read-only kit token (section 2)
python3 ~/sdd-boot/kit.py update --root ~/sdd-boot         # pins the newest release that verifies with the signer
python3 ~/sdd-boot/kit.py install --root ~/sdd-boot
```

`update` lists the registry's releases from the highest down, downloads each, and takes the first whose signature verifies with the signer line and whose version stamp matches its tag; it then writes that release's `version` and `sha256` into the scratch pin and prints both. The zero pin is never installed: it only names the package and the signer. If you already know the release's `sha256` (the maintainers publish it with each release), write it straight into the pin and skip `update`. Keep the printed pin: section 4 writes the same one into your project.

## 4. Set up a project

Run `sdd_init.py` from the installed copy. `init` scaffolds a new or empty directory (it may hold only `.git`); `adopt` adds the kit to an existing repository and never changes a file that exists. Neither runs git: for a new project, create the repository first, or its first commit fails (the `next:` line `init` prints starts with `git init` when the directory is no repository yet).

```sh
git init -b main ~/Projects/acme-portal                                                         # new: the repository first
python3 ~/sdd-boot/.sdd/kit/sdd/tools/sdd_init.py init ~/Projects/acme-portal --branch main    # new
python3 ~/sdd-boot/.sdd/kit/sdd/tools/sdd_init.py adopt ~/Projects/legacy-app                  # existing
```

Both pin the release they run from, write `sdd/kit.py`, and ask for the project values below. With a terminal, each value is asked for, with a default only where it comes from the repository itself (its directory name, current branch or last commit), and an invalid answer is asked again. Without a terminal, or with `--no-input`, the values come from flags and a missing one is an error naming its flag, with four exceptions that come from the target itself: the project name (the directory name), the working branch (the current branch), for `init` no implementation or migrations directory, and for `adopt` `repository.legacy_tip` (the current `HEAD`). Pass those explicitly in scripts. Flags: `--name --owner --approver --evidence-reviewer --god --approvers --exempt-authors --branch --impl-dir --migrations --legacy-tip`; lists are comma-separated, `none` is an empty list, and `--approvers any` means any account other than the author.

| Asked | Key | Answer |
|---|---|---|
| Project name | `project.name` | text (the directory name is offered) |
| Owner | `project.owner` | the person who adopts the constitution |
| Designated approver | `roles.approver` | signs every Gate 1 and Gate 2 verdict; the records check fails a verdict row that does not name them |
| Evidence reviewer | `roles.evidence_reviewer` | the second person at the gates; the same person as the approver draws a note |
| GOD role holders | `roles.god` | names, or `none`; an `override:` row not recorded by a holder fails the check |
| Approvers | `review.approvers` | GitHub logins whose approval counts for `review-evidence`, or `any` |
| Exempt authors | `review.approval_optional_authors` | GitHub logins whose pull requests pass without an approval, or `none` |
| Working branch | `implementation.branch` | the branch work merges into; the CI templates run for pull requests into it only |
| Implementation, migrations | `implementation.dir`, `.migrations` | directories inside the repository, or `none`; `implementation.dir` may also be `.` for the whole repository. Paths are normalised (`./src/` is `src`), may not start with `/`, hold `..` or lead outside through a link; `adopt` needs them to exist, `init` creates them |
| Last commit before SDD (`adopt` only) | `repository.legacy_tip` | the current `HEAD` is offered |

`adopt` writes the kit's `README.md` and `AGENTS.md` as `sdd/README.md` and `sdd/AGENTS.md` when the repository has its own (link them from yours), and keeps an existing `CLAUDE.md`, `.gitignore` or workflow file and lists it. If it kept your `.gitignore` (it says so: `kept your .gitignore; the kit's version was not written (add .sdd/ to it before you commit …)`), add these lines before you commit, or `git add -A` stages the installed kit:

```
.sdd/
.sdd-view/
__pycache__/
*.pyc
```

Then install the project's own copy, commit, and check:

```sh
cd ~/Projects/acme-portal
python3 sdd/kit.py install
git add -A && git commit -m "sdd: kit"
python3 .sdd/kit/sdd/tools/status.py --check            # passes on the scaffold
```

What the scaffold holds:

| Path | What it is |
|---|---|
| `sdd/sdd.toml` | the configuration (section 6), every project value set, and the `[kit]` pin |
| `sdd/kit.py` | the installer |
| `sdd/constitution.md`, `sdd/specs/<slug>/spec.md`, `sdd/plan/plan.md`, `sdd/plan/adr/README.md`, `sdd/tasks/tasks.md` | templates with the header fields and section skeletons the tools read |
| `sdd/records/decisions.md`, `progress.md`, `standing.md` | the append-only logs and the standing register; `progress.md` starts with a `session:start` / `session:end` pair |
| `AGENTS.md`, `README.md`, `CLAUDE.md` | the arrival protocol and conventions; `AGENTS.md` and `README.md` carry the generated status block |
| `.github/workflows/sdd-gate.yml` | the `gate` check (section 8) |
| `.github/workflows/review-evidence.yml`, `review-evidence-rerun.yml` | the `review-evidence` check and its re-run on reviews (section 9) |
| `.github/workflows/kit-update.yml` | the weekly update pull request (section 10) |
| `.gitignore` | ignores `.sdd/`, the view and Python bytecode |

Next, follow the scaffold's `AGENTS.md`: draft the constitution and record its adoption (`CONSTITUTION v0.1 — ADOPTED` in a decision row, inside an analyst session, registered in `standing.md`), write the specification, plan and tasks, and record Gate 1 as `gate:1 verdict:approve subject:<commit> scope:SDD-<KEY>-nn,…`.

## 5. Check the project values

Run these after setup and after any change to `sdd/sdd.toml`:

```sh
python3 .sdd/kit/sdd/tools/sdd_init.py verify                             # every value, every problem, exit 1 on a problem
python3 .sdd/kit/sdd/tools/sdd_init.py verify --github OWNER/REPO         # also: each login exists and has access (needs gh)
python3 .sdd/kit/sdd/tools/sdd_config.py                                  # the effective configuration, defaults included
python3 .sdd/kit/sdd/tools/sdd_config.py get review.approvers             # one value
python3 .sdd/kit/sdd/tools/status.py --check                              # runs the same verification, and every records check
```

`verify` checks presence and type, then sense: names not empty, GitHub logins well formed, `CONST-<KEY>-nnn`, `legacy_tip` a full commit id or `""`, a valid branch name, the named files and directories present, `[kit]` complete and well formed, `roles.agents` one word each, `[[roles.former]]` tables well formed, and no approver whose own pull requests could never be approved. A repository set up with an older kit can fill the values its file lacks with `python3 .sdd/kit/sdd/tools/sdd_init.py configure`, which asks only for those.

## 6. Configuration reference: `sdd/sdd.toml`

The tools hold no project's values. Each key is either a *project value*, required, with no default: a missing one fails `status.py --check`, `sdd_docs.py --check` and `verify`, and the tools run meanwhile on a strict placeholder (enforcement from row 1, nobody exempt from approval); or a *kit default*, the SDD method's own layout and tuning, which a file may still set. An unknown section or key, or a value of the wrong type, fails the check.

| Section.key | Meaning | Required or default |
|---|---|---|
| `project.name`, `project.owner` | names used by the kit | required |
| `roles.approver`, `roles.evidence_reviewer` | the designated approver (every `gate:` verdict row from `enforcement.from_dec` on must name them in its author cell) and the second person at the gates | required |
| `roles.god` | holders of the GOD role (a recorded override authority; `[]` when nobody holds it); an `override:<rule>` row whose author cell names none of them fails the check. Names are compared whole: the author cell is split at `;`, `,`, `/` and ` and `, text in parentheses (nested too) is the part's role label and is dropped, whitespace is collapsed; only names whose label says verdict, approver, decision, override or GOD, or that carry no label, count as signers, so a recorder such as `Claude (record, analyst)` never does | required |
| `[[roles.former]]` | earlier holders of a role: `role` (`approver`, `evidence_reviewer` or `god`), `name`, `until` (`YYYY-MM-DD HH:MM +hh`, the time of the last row they held it at); their verdicts and overrides up to `until` stay valid after the role changes hands. `until` must be a real date and time (no offset means +07); `evidence_reviewer` entries are recorded only, nothing checks them. Add the tables after the `[roles]` keys: keys written below a `[[roles.former]]` header belong to that table | kit default `[]` |
| `roles.agents` | names an agent may sign a records row with, one word each starting with a capital; on a main-push row every name is a person of `[roles]` or one of these | kit default `["Claude", "Codex", "Cursor"]` |
| `paths.decisions` / `progress` / `standing` / `tasks` | the logs, the register, the tasks file | kit default |
| `paths.spec` | specification whose `Still open:` paragraph is shown with the open items; must exist | required |
| `approved.paths` | approved subject; drift since the latest Gate 1 commit is checked across exactly these paths | kit default |
| `living.paths` | living records and annexes (first entry = records directory) | kit default |
| `custody.baselines` | frozen accepted records: `version`, `path`, `tag`, `marker_id`, `required`, and pins `sha256`, `bytes`; the subject between `<!-- BEGIN/END ACCEPTED SUBJECT: <marker_id> <version> -->` must match both the record's frontmatter and the pins | required (`[]` for none) |
| `implementation.dir`, `.migrations`, `.branch`, `.schema_snapshot` | implementation directory (a directory inside the repository, or `.` for the whole repository, or `""` for none; it drives the status line and the generated block, not what CI tests); its `*.sql` migrations (`""` for none; counted in the status and the block); the working branch (the CI templates' trigger and the only base a pull request may target); a schema dump to compare between releases (`""` for none; the comparing tool is not shipped yet, see section 12) | required |
| `repository.default_branch_note` | text added to the "origin's default branch is …" warning | required (`""` for none) |
| `repository.legacy_tip` | the last commit before the repository adopted SDD (`""` for a new repository). It must be a full 40-digit commit id that HEAD descends from: `status.py --check` fails any other value (a warning only in a shallow clone, which cannot see it). `adopt` sets it to the repository's HEAD unless `--legacy-tip` says otherwise. The kit ships no secret scan (section 12); a scan you add can use it as the start of its range | required (`""` for none) |
| `repository.governed` | the paths SDD governs besides `implementation.dir`: directories (`sdd`, `docs`, `.github`) or files at the root. `governed_paths.py --base <commit>` fails a change that adds or modifies a file anywhere else (deleting one is allowed), reading this list and `implementation.dir` from the base commit, so a pull request's own edit of the list does not judge it; a change to the `[repository]`, `[implementation]`, `[kit]`, `[roles]`, `[review]` or `[enforcement]` table (as parsed), the checker, `sdd_config.py` or the gate step fails unless the pull request title or head commit message carries `[gate-change]` (visible, not prevented: a pull request runs its own workflow copy, so who may push and merge is the real control); `implementation.dir = "."` allows every path. CyberOS runs it in its gate (DEC-116); the kit's CI template does not yet | kit default `["sdd", ".sdd", "docs", ".github", "AGENTS.md", "CLAUDE.md", "CODEOWNERS", "README.md", ".gitignore"]` |
| `ids.package_prefix` | work-package ids `<prefix>-<KEY>[-<KEY>…]-nn`, KEY = `[A-Z][A-Z0-9]*` (so `SDD-GATE2-01` parses) | required |
| `enforcement.from_prg`, `.from_dec` | rows from these numbers on are held to the ledger conventions (`files:`/`deviations:`/`docs:`, commit binding, analyst-only decisions, …). Every `enforcement.*_from_prg` and `*_from_dec` value may lie at most one past the last row of its log: `status.py --check` fails a later one, which would switch its rule off | required |
| `enforcement.live_session_hours`, `.long_row` | possibly-live session window (also applied to remote branches: an open `session:start`, or, from `session_row_from_prg`, rows after the branch's last session row, on a branch committed within the window are reported, so a cloud session on its own branch is visible); long-row warning | kit default |
| `enforcement.session_row_from_prg` | from this row on a session is one row written at its end, no `session:start`: its subject cell begins `session:end - <analyst\|implementer\|other> session, started YYYY-MM-DD HH:MM +07: <what was done>`, its notes carry `next:`, its actor label names the kind (`(analyst`, `(implementer`), and sessions do not overlap. While it runs, the git-ignored `.sdd/session.lock` holds one line `kind=<kind> started=<time> branch=<name> what=<text>` (written after reading the status, deleted after the session row); `status.py` reports a young lock as possibly live. `0` keeps the `session:start` / `session:end` pair | kit default `0` (off) |
| `enforcement.row_chars_from_prg`, `.row_chars_warn`, `.row_chars_fail` | from this row on `status.py` warns on a progress row longer than `row_chars_warn` characters and fails one longer than `row_chars_fail`; detail belongs in the deliveries, reports and annexes the row cites. `0` keeps only the `long_row` warning | kit default `0` (off), 400, 800 |
| `enforcement.readback_from_prg` | from this row on, a `resolves:` of an item its opening row marked `readback:<id>` must carry `readback-source:screenshot`, `api` or `cli` and cite that output (decision rows from that row's time on); `0` is off | kit default 0 |
| `enforcement.main_push_from_prg` | from this row on, a row carrying `main-schema:<migration>` must name who authorized it in its author cell: the approver or a GOD holder at the row's time, with an authorizing label: its first item is `authorization` or `authorized` (or `push authorization`) and every item, nested ones included, is one of those or `push`, `in session`, `in chat`, `by chat`, `via screenshot`, `per <ID>` (`Name (authorization, push)`); `per <ID>` must name a DEC or PRG row that exists and is not the row itself; every part of the author cell is `Name (label) [(label) …]`, a name and no text outside its labels, no withholding word (`withheld`, `withdrawn`, `pending`, `not`, `none`, `revoked`, `deferred` and the like) appears anywhere in the cell, no invisible or format character (Unicode category Cf, such as U+200B) appears anywhere in the cell, and the person's other labels may only say `record`; every name in the cell is a person `[roles]` knows (the approver, the evidence reviewer, a GOD or former holder) or one of `roles.agents`, compared without case and with spaces collapsed, and written as NFKC leaves it (no long s or full-width letter), so withholding cannot hide in a name (`Retracted by … (record)`, or a look-alike letter); every other label in the cell, anyone's, is either an authorizing label as above or holds only the items `record`, `push`, `guard`, `dry run`, `verification`, `verification via Remote Control` and `dry run and verification via Remote Control`, nested ones included (`Claude (dry run and verification via Remote Control, record)`; `Claude (push voided)` refuses); carry the SHA-256 of each migration since the previous `main-schema:` row as the file reads in `implementation.migrations` (one further SHA-256 for each file the tree does not hold; two files sharing a number fail), and give the configuration digest's SHA-256 right after "digest" and its label words (`configuration digest SHA-256 of <file> [at <commit>]: <sha256>`, backticks or `(SHA-256)` allowed; "no …", "not …" or "without …" just before "digest" is none) | kit default 1 |
| `enforcement.quoted_time_from_prg`, `.quoted_time_from_dec` | quoted times later than their row fail from these rows on; earlier ones are reported as historical | kit default 1, 1 |
| `enforcement.checks_from_prg` | from this row on, a task row reported complete leaves none of `files:`, `deviations:` and `docs:` empty (write `none`), and its row or a binding row of the task before its session ends names the checks run: `checks:<suite: files/tests passed>` | kit default 1 |
| `enforcement.staging_report_from_prg` | from this row on, a staging-check row (one carrying `resolves:<id>-staging` or the words `remote suite`) must cite its report as `report-sha256:<digest>`, and the digest must be stored under `evidence.dir` (`archive_evidence.py archive --kind staging`); a SHA-256 in prose does not count. Applies when `evidence.manifest` is set | kit default 1 |
| `enforcement.files_at_commit_from_prg` | from this row on, every `files:` path of a task row reported complete must be in a commit that its row or a binding row before its session ended names (`commit:<sha> for:<T-ID>`), or be changed by that commit (a deleted file); before it, a path passes when it existed in any commit on any ref. It may lie up to 50 rows past the last progress row, with a warning, so that the rows recording the change that sets it pass | kit default 1 |
| `enforcement.standing_open_from` | a date `YYYY-MM-DD`. The standing register may not call an item open that the ledger has resolved and not re-opened: an id in `(open: <id>, <id>)` anywhere in the register, or in the first cell of a section 6 row (open decisions). Before the register's last change-log row reaches this date a mention draws a warning; from it on, a failure. `""` enforces it always | kit default `""` |
| `evidence.dir`, `.manifest` | stored test reports (`<dir>/{ci,staging}/<commit>/`) and the manifest holding each one's SHA-256 (`archive_evidence.py` stores and verifies them); an empty manifest disables the evidence checks | `dir` kit default, `manifest` required (`""` for none) |
| `review.approval_optional_authors` | GitHub logins whose pull requests pass `review-evidence` without an approval; every other author needs one (section 9). A missing or invalid configuration on the base branch exempts nobody; a problem outside `[review]` keeps `review.approvers` in force, and only a missing or unreadable file or a wrong `[review]` value counts an approval by any account other than the author: keep the base branch's file valid | required |
| `review.approvers` | GitHub logins whose approval counts for `review-evidence`; `[]` means any account other than the author. With a non-empty list, `verify` fails an approver who is not exempt and has no other approver to approve their own pull requests; an exempt author outside the list is only a note (they cannot approve others). Read from the base branch | required |
| `evidence.from_prg`, `.packages` | from this row on, a task of these packages reported complete must cite a stored report (`report-sha256:<digest>`) on its row or binding row; any row from `enforcement.from_prg` on that cites a digest must cite a stored one | required |
| `[evidence.package_from_prg]` | per package, the row from which its completions need a stored report, overriding `evidence.from_prg` for a package added to the list later (a report can only be cited before the completing session ended); every key must be in `evidence.packages` | kit default `{}` |
| `evidence.tasks`, `.tasks_from_prg` | single tasks outside the listed packages whose completions also need a stored report, from this row on | kit default `[]`, 1 |
| (rule) | a cited report counts only if its manifest row shows a passing run of the commit it is named after (CI: `head = name` yes, 0 failed, success True; staging: 0 failed), that commit is in the history of the checked commit (a pull-request run is named after GitHub's test-merge commit, which is never in a later checked commit's history, so it is refused; the rule reads history, not refs, and gives the same answer in any full-history clone; a shallow clone cannot see the report commits), and every commit the completion is bound to (`commit:<sha>` on the task or binding row) is that commit or one it contains, such as the pull request's merge commit; an id the tasks file does not know, or a start past the last progress row, fails the check |  |
| (what to cite) | the completing session must cite a report before it ends, and CI runs only after the push, so a new completion cites a staging report of its task commit (remote suite, `archive_evidence.py archive --kind staging`); a CI report of the pull request's merge commit exists only after the merge, so only a later session can cite it, and a citation after the completing session ended does not count for that completion (the check would accept such a report inside the session; it is stored and cited afterwards as custody) |  |
| (limits) | the check proves that a passing report is stored for a commit that holds the bound code, not that the bound code was what ran: the link from report to commit is the manifest row and the directory name, which `archive_evidence.py` writes as told and a hand edit could change (a reviewer sees it in the diff); and removing a package or task from `[evidence]`, or the whole list, narrows enforcement without a message, so review changes to `sdd/sdd.toml` as you review code |  |
| `kit.package`, `.version`, `.sha256`, `.signer` | the installed kit release: registry package, version `X.Y.Z` (also the package tag), SHA-256 of the release archive, and the release signer's OpenSSH ed25519 public key line. Set together or not at all; `verify` and `status.py --check` fail a malformed value. See section 3 | set by `init` and `adopt` from the running release |
| `kit.off` | the kit's off setting: exactly the line `off = true` under `[kit]`, beside the pin and never one of its keys; a missing key is on, and any other value or form is refused and leaves the kit on. See section 10, "Switching the kit off and on" | kit default: absent (on) |
| `docs.targets` | files carrying the generated status block | required |
| `docs.constitution_id` | id shown in the block's constitution line | required |
| `docs.database_label`, `.database_note` | the block's database line (from `main-schema:` tokens); empty label omits it | required (`""` omits the line) |

### Checks on the records (all fail `status.py --check` from `enforcement.from_prg` / `.from_dec` on)

- **Untracked strong caveats:** a row saying something is not in scope, has no page, returns 404, is a TODO or needs a follow-up fails unless it opens a `pending:<id>` itself or a later row takes it over (`caveat:<PRG-id> pending:<id>`) or states it closed (`caveat:<PRG-id>`). The words match anywhere in the row, ordinary prose included ("deviations: … not in scope of T-X"); reword, or close the row with a `caveat:` row. Weaker caveats are listed, not failed.
- **Quoted times:** a time quoted inside a row (`2026-10-08 02:23 +07`, a time without a date such as `≈ 13:58 +07`, which takes the row's date, or a read-back `2026-10-07T18:50:40Z` or `…T18:50:40.5+07:00`) may not be later than the row's own time, unless the words just before it announce a future point (expiring, until, due, deadline, valid, lapse, renew, scheduled, planned, set for, before the) or it is marked `future:` before it or ` (future)` after it. A time with no date needs a zone (`+07` after a space, `+07` attached before a word boundary, `Z`, `UTC` or `GMT` in any case, `UTC+7`, `UTC +7`; an attached `-` is a range, never an offset) and takes the day that puts it in the 24 hours from 18 hours before the row to 6 hours after it; a bare `12:30` is not read. A full stop or a colon may follow the zone. Write a range `09:40-10:20` or `09:40 - 10:20`: a `-hh:mm` that is not attached is an offset only when its minutes are 00, 30 or 45 (a failure on one such time says how to write it as a range). Both ends of a range (`13:40–14:20 +07`, `13:40-14:20 +07`, `13:40 to 14:20 +07`) are read: a start takes the end's zone, an end without a zone the start's, and an end without a date the start's date, a day later when it would otherwise come before the start. A failure on a time without a date says to write its date when it is from another day. The future marker must sit within two words before the time (or before its range) and in the same clause (not across `;`, `,` or a sentence end); "due to" and "expired" are not markers. A quoted date that does not exist (`2026-02-30`) fails with its row.
- **Main-database pushes:** see `enforcement.main_push_from_prg` above.
- **Signers:** gate verdicts must be signed by `roles.approver` (or a `[[roles.former]]` approver at that time), overrides by a `roles.god` holder.

## 7. GitHub setup

Do this once per repository, on GitHub:

1. **Secret.** Store the read-only token from section 2 as the repository secret `SDD_KIT_TOKEN` (`gh secret set SDD_KIT_TOKEN --repo OWNER/REPO`, which reads it hidden). A private repository in the package's organization can instead be given read access in the package's settings ("Manage Actions access"); a public repository must use the secret and must never get the package grant, because a fork's pull request runs its own workflow file with a token issued for your repository. The token expires; renew it before it does, and keep its expiry date with the project's open items.
2. **Required checks.** In a branch ruleset or branch protection on the working branch, require the checks `gate` and `review-evidence`. Do not require `re-evaluate review evidence`, `kit update check` or `kit update pull request`.
3. **The adopting pull request.** While the working branch has no `sdd/kit.py`, any pull request into it is judged by the `sdd/kit.py` and pin that pull request brings: both checks install from it and say so in a notice. The `[review]` lists still come from the working branch's `sdd/sdd.toml` when it has one, so no pull request can widen its own exemptions; only when the working branch has no `sdd/sdd.toml` either do the pull request's own lists decide. For the pull request that adopts the kit that is the only way; for any other pull request open at the same time it means its own code decides its checks. So adopt with no other pull request open, or, after the adoption merges, re-run both checks on every other open pull request into the working branch (or require branches to be up to date before merging, which forces a new run). From then on every pull request installs the base branch's pin. Check the first run of both checks before you make them required.
4. **Update pull requests.** The weekly `kit-update` workflow opens its pull request with the job's own token only. Do not give it a personal access token: a repository secret reaches every workflow any writer pushes on any branch. The repository setting "Allow GitHub Actions to create and approve pull requests" must be on for the job to open the pull request; with it off, the job deletes the branch it pushed and fails with `could not open the pull request for kit <version>: allow GitHub Actions to create pull requests …`, and the next run tries again. A pull request the job's token opens starts no checks: a person closes and reopens it (or pushes to it) to run them. Its author, `github-actions[bot]`, can never be exempt from approval (section 9), so a person approves every new installer before it merges. The scaffold's `AGENTS.md` records the workflow's standing authorization: push its own `sdd-kit/…` branch, open the pull request, delete that branch when the pull request cannot be opened, and never merge.
5. **Protect the workflows.** A pull request that edits `.github/workflows/` can change what judges it. The kit does not scaffold a CODEOWNERS file; add one that names reviewers for `/.github/`, and require code owner review.
6. **Workflow permissions.** Each shipped workflow declares the permissions it needs (`gate`: contents and packages read; `review-evidence`: contents, pull requests and packages read; its re-run: actions write; `kit-update`: packages read to check, contents and pull requests write to propose), so the repository's default token can stay read-only.

## 8. What CI runs

`gate` (`sdd-gate.yml`), on pushes to the working branch and on pull requests into it (again when a pull request is edited, so a changed base is judged again):
1. on a pull request, it fails when the base is not the working branch;
2. it installs the kit with the **base branch's** `sdd/kit.py` and `[kit]` pin, so a pull request cannot change the tools that judge it (the adopting pull request, whose base has none, uses its own);
3. the records check (`status.py --check`) and the generated-docs check (`sdd_docs.py --check`);
4. the read-only view (`sdd_view.py`), uploaded as the artifact `sdd-view-<commit>`.

It runs no tests of the kit, no build or tests of your code and no secret scan: add those jobs yourself. A pull request that bumps the pin is checked with the old release; the new one runs first after the merge, so before merging an update pull request, check it on its branch with `python3 sdd/kit.py install && python3 .sdd/kit/sdd/tools/status.py --check`.

`review-evidence` (`review-evidence.yml`) installs the base branch's pin too, and decides from the base branch's `[review]` (section 9). `review-evidence-rerun.yml` re-runs it when a review is submitted, edited or dismissed, so the required check updates in place.

While the base branch sets `[kit] off = true`, both checks still install the kit but pass without checking, except that `review-evidence` exempts no author for a change of `sdd/kit.py`, of the three workflows the kit writes, or of `sdd/sdd.toml` beyond its off line, and fails a pull request that would merge an `sdd/sdd.toml` that `kit.py` or `review-evidence` refuses or that is not a regular file (section 10, "Switching the kit off and on").

## 9. Review evidence: when `review-evidence` passes

- A pull request by an author in `review.approval_optional_authors` passes without an approval.
- Any other pull request needs an approval by someone other than its author, on its **current head commit**: a later push needs a new approval. Only each reviewer's latest decisive review counts (an approval, a request for changes, or a dismissal).
- With `review.approvers` set, only those logins' approvals count.
- Reviews by bots (`type: Bot`, or a login ending in `[bot]`) never count, so no workflow or agent can approve a pull request.
- An approval whose text still holds a template slot such as `<what you checked>` is refused; a `Checked:` line in the approval is printed in the log.
- `review-evidence` reads `sdd/sdd.toml` as committed on the base branch (`git cat-file blob HEAD:sdd/sdd.toml`, strict UTF-8), never the checked-out file, so a `.gitattributes` line cannot change the approvers or the exempt authors it reads. Whenever the base commit has `sdd/sdd.toml`, its lists decide, on the pull request that adopts the kit too; only when the base has no `sdd/sdd.toml` at all does the check read the copy the pull request brings. When that file is missing, not UTF-8 or not TOML, git cannot read it, or the configuration check reports a problem in its `[review]` (such as a missing key, a wrong type such as `approvers = "zintaen"`, a bot listed as exempt, or an only approver who is not exempt, whose own pull requests nobody could approve), the check fails, whatever the approvals, and the log names the problem. That holds for the pull request that repairs the file too, so only a merge that bypasses the required checks (by someone allowed to) can repair it. With a problem elsewhere in the file nobody is exempt, and `review.approvers` still applies.
- The decision is read from the base branch, so a pull request cannot change the rule that judges it, short of editing the workflow itself (section 7, item 5). The one exception is a base with no `sdd/kit.py` yet, before the kit is adopted: then the pull request's own installer and pin decide, and its own `[review]` lists too only when the base has no `sdd/sdd.toml` (section 7, item 3). The records check fails a symbolic link at `sdd/kit.py`, since CI reads the installer from git and a link there would reopen that exception.
- While the kit is off on the base branch, a pull request passes without an approval unless it changes `sdd/kit.py`, one of the three workflows the kit writes, or `sdd/sdd.toml` beyond its off line: then it needs the approval above whoever its author is, `review.approval_optional_authors` included, and one that would merge an `sdd/sdd.toml` that `kit.py` refuses, or whose `[review]` this check refuses, fails even approved (section 10, "Switching the kit off and on").
- The update pull request's author is `github-actions[bot]`, and a bot can never be listed in `review.approval_optional_authors` (`verify` and `status.py --check` fail it), so every update pull request, and the new `sdd/kit.py` in it, needs a person's approval before it merges.

The log says why: `review-evidence: waiting for an approval on the head commit, by someone other than the author`, `not counted: <login>: approval is on <commit>, not on the head commit … approve again`, and `review-evidence: passed`.

## 10. Daily use and updates

- After a clone, and after any pull that changes `[kit]`: `python3 sdd/kit.py install`. The records check warns when `.sdd/kit` is missing or does not match the pin.
- After a decision that changes the generated block: `python3 .sdd/kit/sdd/tools/sdd_docs.py --write`.
- Optional, after a month ends: `python3 .sdd/kit/sdd/tools/records_archive.py progress --month YYYY-MM --actor "<actor cell>"` moves that month's progress rows verbatim to `sdd/records/archive/progress-YYYY-MM.md`, records its SHA-256 in `sdd/records/archive/MANIFEST.md` and appends a carry row with the open items; `status.py` verifies the hash and reads archived rows as part of the log. `records_archive.py standing-changelog --month YYYY-MM` moves the standing register's change log the same way. `--dry-run` prints the plan; an archived row is never edited.
- `python3 .sdd/kit/sdd/tools/sdd_view.py [--out PATH]` writes one self-contained HTML page (default `.sdd-view/index.html`) with the check summary, task board, open items, gates, sessions, the decision log and the standing register. It needs no server, carries no script and loads nothing from the network. CI uploads it on every run.
- `python3 sdd/kit.py check-update` prints the newest release that verifies with the pinned signer, as `{"version": …, "sha256": …}`, or `up to date`. `python3 sdd/kit.py update` writes it into `[kit]` and replaces `sdd/kit.py` with the release's installer, which is what the weekly `kit-update` workflow does on a fresh branch `sdd-kit/<version>-<first 12 hex of sha256>-<run>-<attempt>`, with one commit holding only those two files. Newer releases are tried from the highest down; each refused one is reported with its reason, and the first 20 are listed in the update pull request as plain text. A run proposes nothing new when the workflow's own account already has an open pull request with exactly those verified files, or when it opened one for that release and it was closed (closing it declines the release). Branches and pull requests of anyone without write access are ignored, so they can neither stand in for the update nor stop it, and a branch that already exists under the run's name is never reused. A writer can act as the workflow's account (a workflow on their own branch opens pull requests as it), so a writer can decline a release in advance, as closing its pull request would. A second commit pushed onto the update pull request makes it not the workflow's, and the next run proposes the release again. The newest 1000 pull requests into the working branch are read.
- `sdd/kit.py` commands: `install`, `check-update`, `update`, `state` (prints `on`, or `off since <commit>`; with `--ref REF` it reads `sdd/sdd.toml` as committed at REF and searches REF's history), each with `[--root DIR]` (the project root; without it, the nearest directory above holding `sdd/sdd.toml`) and `[--config PATH]` (read the pin from another file); and `verify ARCHIVE SIGNATURE --signer LINE`, which checks a downloaded archive offline. Every command exits 0 on success and 1 with one `kit: …` line on a refusal.
- The token: `SDD_KIT_TOKEN`, else `GITHUB_TOKEN` when the package is on `ghcr.io`. The installer sends it only to the registry's own host, follows redirects without it, and uses https only.
- A changed signer is a reviewed edit of `kit.signer`; no update changes it. The maintainers announce a new key, or a key that must no longer be trusted, through the same two channels as the first contact (section 2), with its fingerprint and the releases that stay trusted; until you change `kit.signer`, `update` refuses releases signed with the new key and says why. Do not merge a kit update pull request while such a notice is open.
- Every workflow the kit writes (`sdd-gate.yml`, `review-evidence.yml`, `review-evidence-rerun.yml`, `kit-update.yml`) starts with a stamp naming the release it was written from: `# sdd-kit-scaffold: X.Y.Z (…)`. An update moves `[kit]` but leaves the workflows as they are, so after an update `sdd_init.py verify` fails and `status.py --check` warns for each workflow whose stamp names another release than the pin (or that carries no stamp), naming the templates to compare it with. Compare the workflow with the new release's template in `.sdd/kit/sdd/tools/templates/` (after `python3 sdd/kit.py install`), apply what changed, and set its first line to the new version; then both checks are quiet again. Check this on the update pull request's branch before you approve it (section 8).

### Switching the kit off and on

A project can switch the kit off with one line in `sdd/sdd.toml`, under the `[kit]` header beside the pin:

```toml
[kit]
package = "ghcr.io/cyberskill-official/sdd-kit"
version = "X.Y.Z"
sha256 = "..."
signer = "ssh-ed25519 ..."
off = true
```

The setting is exactly that bare line, `off = true` (a comment after it is allowed). A missing key is on. It is not one of the pin's keys: the pin stays set together or not at all, and `kit.py update` never writes the line. Only one bare `off = true` line under `[kit]` is accepted; spacing around `=` and a comment after it are allowed. A quoted key (`"off" = true`), a dotted `kit.off`, an inline `kit = {...}` table, a second off line, a multi-line string anywhere in the file, or any value but `true` (`off = false`, `off = "true"`, `off = 1`) is refused by `kit.py` and by the configuration check (`sdd_init.py verify`, `status.py --check`), on every Python. Such a file is never read as off, but it does not leave a working kit either: `python3 sdd/kit.py install` refuses it, so on a branch that holds it every run of `gate` and `review-evidence` stops at the install step, on every pull request, the one that repairs the file included, until someone with the right to bypass the required checks merges the repair. Do not let it merge: while the kit is on, the gate's configuration check fails the pull request that brings it; while the kit is off, `review-evidence` fails it whatever its approvals (below). A file that is not valid UTF-8 is refused the same way. With `tomllib` (Python 3.11 and later), `tomllib` judges every character, and every line reader in the kit splits lines as TOML does, on `\n` alone, so a U+2028 in a string or a comment is accepted. On Python 3.10, which has no `tomllib`, `kit.py` reads `[kit]` with its own line reader: it also refuses a `[kit]` header or an off key after a multi-line string, and, anywhere in the file, a character it cannot judge as `tomllib` would: a control character other than a tab or a `\r\n` line end (a NUL, a DEL, a carriage return alone, a vertical tab, a form feed, U+001C to U+001E), a byte order mark, U+0085, U+2028 or U+2029. The configuration check refuses the same characters there. So a file with U+0085, U+2028, U+2029 or a byte order mark in a string or a comment reads on Python 3.11 and is refused on 3.10.

Update the kit first when your committed `sdd/kit.py` predates the setting. An older installer refuses the key with `kit: ...: unknown key in [kit]: off`, so `install` fails, locally and in every CI run. Merge the kit's update pull request (above) to a release that knows the setting, compare the three workflows with that release's templates and take what changed (they fetch the base branch's whole history and read the kit's state; section 12 says why this is done by hand), and only then open the pull request that sets `off = true`.

Turning it off is a pull request that adds the line. The setting is read from the base branch, as the pin and `[review]` are, so that pull request is judged with the kit on: `gate` checks in full, and `review-evidence` applies the project's review rule as it stands, exempt authors included. Nothing is added for it, so an owner listed in `review.approval_optional_authors` can turn the kit off alone.

While it is off, `gate` and `review-evidence` pass without checking, and each run says `kit off since <commit>`, naming the newest commit on the base branch's first-parent history whose change of `sdd/sdd.toml` set the key (the merge of the pull request that turned it off). On a push, `gate` reads the pushed commit. `status.py --check` prints the same line and passes; `gate` skips the generated-docs check and the tool tests. The weekly `kit-update` job asks no registry and opens no pull request. `python3 sdd/kit.py state` prints the state at any time.

Some changes still need review while the kit is off. `review-evidence` applies the project's review rule, with no author exempt, to a pull request that changes `sdd/kit.py`, one of the three workflow files the kit writes (`.github/workflows/sdd-gate.yml`, `review-evidence.yml`, `kit-update.yml`), or `sdd/sdd.toml` in anything other than adding or removing the off line alone (a pin key, a `[review]`, `[roles]` or `[enforcement]` value, `custody.baselines`, `approved.paths` or any other key), its file mode included (setting or clearing the executable bit with the same text is a change). Such a pull request needs an approval on its head commit by someone other than its author (by a login in `review.approvers` when that list is set), whoever its author is, and the log says `kit off since <commit>, but this pull request changes <paths>: the project's review rule applies, with no author exempt`. A pull request is judged on what its merge would land: the merge of its head into the base branch's tip, compared with that tip. So a guarded file changed and then rolled back through merge history still counts as changed when the merge would change it, and a pull request whose merge conflicts, whose head git cannot fetch or read, or for which `git merge-tree` fails in any other way, gets the rule (the log says `git cannot tell what this pull request changes`): the rule then applies, and the refusals below are not judged, so the approver checks `sdd/sdd.toml`. A git before 2.38 has no `git merge-tree --write-tree` and exits 129 with a usage error; on that exit alone the check takes the fallback: a guarded file counts as changed when the head's copy differs from its copy at any merge base, and the refusals below judge the head's `sdd/sdd.toml`. This binds exempt authors too, but it protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone.

A pull request that would merge an `sdd/sdd.toml` that `kit.py` refuses fails `review-evidence` outright while the kit is off, whatever its approvals: the off line changed to another value or form, a second off line, a pin key broken or removed, an unknown `[kit]` key, or the file deleted. After such a merge every later run of both checks would install the kit from that file with the base branch's `sdd/kit.py` and stop at `kit.py install`, on every pull request, the one that repairs it included. `kit.py`'s own reader decides, on the file the merge would land, and the log says `kit off since <commit>, but kit.py refuses sdd/sdd.toml as this pull request would merge it: <reason>`; fix the file in the pull request. `gate` does not look at the file while the kit is off, so `review-evidence` must stay a required check. A base whose `[kit]` holds no pin that `kit.py` accepts installs nothing, and is judged by the paragraph above alone.

In the same way, while the kit is off a pull request that would merge an `sdd/sdd.toml` whose `[review]` `review-evidence` refuses (section 9), such as `approvers = "zintaen"`, or one it cannot read (not UTF-8, not TOML, or, where the check runs on a Python without `tomllib`, outside the TOML subset it reads), or one that deletes `sdd/sdd.toml`, is refused whatever its approvals, on any base whose own `sdd/sdd.toml` the check reads. After such a merge every later run of `review-evidence` would fail on the base branch's `[review]`, the repairing pull request's included. The log says `kit off since <commit>, but review-evidence refuses sdd/sdd.toml as this pull request would merge it: <problem>`; fix the file in the pull request. When git reads the pull request's head and the merge but cannot read `sdd/sdd.toml` in a revision it compares (the merge, or the head on the fallback; the base tip; on the fallback, a merge base) (in CI, a failed fetch of the file in the partial clone), neither refusal can be judged, so the check fails, whatever the approvals, and says `cannot read sdd/sdd.toml to judge this pull request: <reason>; re-run`; re-run it.

A pull request that would put anything but a regular file at `sdd/sdd.toml` is refused the same way, whatever its approvals: a symlink (whatever its target), a directory or a submodule. `git show` reads a symlink as its target string and the checkout reads the file it points to, so the two disagree: a symlink whose target is the file's text breaks what reads the checkout (the gate on a push, the weekly `kit-update` job, local tools), and one that points at a copy breaks what reads with `git show` (`review-evidence`, and the gate's install and kit-state steps). For a directory or a submodule there is no file to read (`git show` prints a tree listing or fails). The check reads the type from the tree of the merge before it reads any content, and the log says `kit off since <commit>, but review-evidence refuses sdd/sdd.toml as this pull request would merge it: sdd/sdd.toml is not a regular file (mode <mode> <type>)`; make it a regular file in the pull request.

Only `sdd/sdd.toml` is refused outright. A change to `sdd/kit.py` needs the approval above and nothing more, so checking it is the approver's job: the base branch's `sdd/kit.py` installs the kit for every later run of both checks, and an installer that does not run, or refuses the pin, stops them all at `kit.py install` in the same way. On a pull request both checks install from copies of the base commit's `sdd/kit.py` and `sdd/sdd.toml` (`git show`), never from the checked-out files, so a `.gitattributes` line (which needs no approval while the kit is off) cannot change the bytes they install with. `gate` on a push and the weekly `kit-update` job still run the checked-out `sdd/kit.py` on the checked-out `sdd/sdd.toml`, so a `.gitattributes` line that re-encodes `sdd/kit.py` or `sdd/sdd.toml` stops them; review such a line as you would a change to either.

What stays: nothing in the repository is changed or deleted while the kit is off. Every record stays as it is, and no tracked file is written: `sdd/kit.py` and the `[kit]` pin stay byte for byte, since `kit.py update` returns without asking the registry. `python3 sdd/kit.py install` still fetches and unpacks the pinned release into the git-ignored `.sdd/kit/`, so `status.py` and the other tools still run when a person starts them, and `status.py` without `--check` reports everything as usual. The gates, the records' rules and the pin do not change: off is not removal.

Turning it on again is a pull request that removes only the off line. The base branch still has the kit off, so that pull request passes with the kit off and needs nothing more, whoever its author is. The push of its merge is read with the kit on: `gate` runs every check in full, rows written while the kit was off included. A break made while it was off fails then, and it is the project's to repair (or record) before further work merges.

A run made while the kit was off stays green until it runs again: after the pull request that turns the kit on again merges, re-run `review-evidence` and the gate on every open pull request into the working branch. A re-run reads the base branch's tip as it stands when it starts (`gate` fetches the base branch by name, `review-evidence` checks it out), so it checks in full; the branch ruleset option "Require branches to be up to date before merging", which section 7 does not ask for, forces the same. A project that uses a merge queue re-runs the same way: `review-evidence` does not re-check in a merge queue (see section 12, "Merge queues").

CI needs the base branch's whole history to find the commit that turned the kit off. The kit's workflows check out with `fetch-depth: 0`, and `review-evidence` also fetches the pull request's head commit; keep both if you edit the workflows. The whole history costs time on a long-lived repository, so the `review-evidence` job's timeout is 10 minutes (it was 3 before the kit could be switched off). A shallow clone is refused (`the clone is shallow: finding the commit that turned the kit off needs the base branch's whole history ...`), and any doubt (a shallow clone, an unreadable history, a problem in the configuration, an installer that cannot be loaded) leaves the kit on: the checks run in full and the log says why, in a line that starts `kit: [kit] off = true on <ref>, but ...`.

## 11. Troubleshooting

| You see | Cause and fix |
|---|---|
| `kit: registry token request failed: HTTP 401 (no token: set SDD_KIT_TOKEN or GITHUB_TOKEN)` | no token: set `SDD_KIT_TOKEN` (locally) or the secret (CI) |
| `kit: registry token request failed: HTTP 403` | the token cannot read the package: wrong scope, expired, or the repository has no access; make a new read-only token as in section 2 |
| `kit: cannot reach ghcr.io: …` | network; retry |
| `kit: GET /v2/<repo>/manifests/<version>: HTTP 404` | the pinned version does not exist, or the token cannot see the package |
| `archive descriptor sha256:… does not match the pin sha256:…` | the pin's `sha256` is wrong, or the registry serves other bytes; check the pin against the maintainers' release note, and when the pin is right tell the maintainers (section 2): the registry may have been altered. Do not change the pin to match |
| `signature was made with a different key than the pinned signer` | the archive was not signed by the pinned signer; do not install it, and ask the maintainers |
| `release tagged X carries sdd/tools/kit-version 'Y'; refusing a mislabelled release` | the registry tags an archive under another version; do not use it |
| `no newer release verifies (N refused); keeping X` | every newer release was refused; the lines above it say why |
| `no sdd/sdd.toml in <dir> or any parent; pass --root` | run from inside the project, or pass `--root` |
| `<path> has no [kit] table`, `[kit] version must be strict X.Y.Z`, `[kit] sha256 must be 64 lowercase hex digits`, `unknown key in [kit]: …` | fix the pin in `sdd/sdd.toml` |
| `can't open file '…/.sdd/kit/sdd/tools/status.py': [Errno 2] …` | the kit is not installed: `python3 sdd/kit.py install` |
| `could not open the pull request for kit <version>: …` (in `kit-update`) | allow GitHub Actions to create pull requests (section 7, item 4) |
| `WARNING: the installed kit (.sdd/kit) is <missing \| X>, the pin is Y …: run python3 sdd/kit.py install` | the kit is not installed, or not the pinned release: run the command it names |
| `FAIL — configuration: sdd.toml: missing <key> — a project value with no default; set it (python3 … sdd_init.py configure)` | set it, or run the command it names |
| `review.approvers: '<x>' is not a GitHub login` | fix the login |
| `review.approvers: <x>'s own pull requests can never be approved` | add another approver, or make `<x>` exempt |
| `kit.sha256 is empty — [kit] is set together or not at all` | complete the pin, or remove the whole table |
| `generated status block is stale — run python3 … sdd_docs.py --write` | run the command it names and commit |
| a decision is not in the standing register, or was written outside an analyst session | add it to `sdd/records/standing.md`, or open an analyst session before writing decisions (`AGENTS.md`) |
| `note: could not check <login> on GitHub (… 'gh')` | install and sign in to `gh`, or drop `--github` |
| the update pull request starts no checks | it was opened with the job's token: close and reopen it, or push to it |
| `kit: ...: unknown key in [kit]: off` | the committed `sdd/kit.py` predates the off setting: remove the line, update the kit, then set it again (section 10, "Switching the kit off and on") |
| `[kit] off must be true (remove the key to turn the kit on)`, `kit.off must be true ...`, `[kit] off is written only as ...`, `kit.off is written only as ...` | write one bare `off = true` line under `[kit]` in a file with no multi-line string, or remove the line. The kit is never read as off meanwhile, and `kit.py install` refuses the file, so every CI run on a branch that holds it stops at the install step; repair it there (on the working branch, merging the repair needs someone who may bypass the required checks) |
| `kit off since <commit>, but kit.py refuses sdd/sdd.toml as this pull request would merge it: ...` (in `review-evidence`) | the pull request would leave an `sdd/sdd.toml` that stops every later CI run at `kit.py install`; fix the file as the reason says. An approval does not change this |
| `kit off since <commit>, but review-evidence refuses sdd/sdd.toml as this pull request would merge it: sdd/sdd.toml is not a regular file (mode ...)` (in `review-evidence`) | the pull request would leave a symlink, a directory or a submodule at `sdd/sdd.toml`; make it a regular file in the pull request (section 10). An approval does not change this |
| `kit off since <commit>, but review-evidence refuses sdd/sdd.toml as this pull request would merge it: ...` (in `review-evidence`) | the pull request would leave an `sdd/sdd.toml` whose `[review]` this check refuses, or no `sdd/sdd.toml` at all, so every later run of `review-evidence` would fail; fix the file as the reason says (section 10). An approval does not change this |
| `kit off since <commit>, but review-evidence cannot read sdd/sdd.toml to judge this pull request: ...; re-run` (in `review-evidence`) | git could not read `sdd/sdd.toml` in a revision it compares (the merge, or the head on the fallback; the base tip; on the fallback, a merge base); the fallback is taken on git before 2.38 (in CI, usually a failed fetch of the file in the partial clone); re-run the check. An approval does not change this |
| `kit: [kit] off = true on <ref>, but ...: the kit is on` | the kit could not be read as off (a shallow clone, a configuration problem, no installer beside the tools); the line names the cause, and the checks run in full meanwhile |
| `review-evidence` stays failed after an approval | the approval is on an older commit (approve the head), the reviewer is not in `review.approvers`, or the re-run failed; re-run the check from the pull request's Checks tab |

A changed or extra file in `.sdd/kit/` is not an error: the next `install` replaces the whole directory.

## 12. Not supported yet

- **Licence and terms.** The kit has no licence or terms yet: no release carries a licence, terms or notice file, and no kit file carries a copyright header. Terms for projects that use the kit are pending with CyberSkill (open item `kit-licence`), to be settled before the kit pilot and before any project outside CyberSkill receives it. Until they are, ask the maintainers (section 2) before you commit `sdd/kit.py`, the kit's workflows or its rendered templates into a public repository, or into one whose own licence would then cover them.
- **Re-rendering scaffolded files on update.** An update changes `sdd/sdd.toml` and `sdd/kit.py` only. Workflows (`sdd-gate.yml`, `review-evidence*.yml`, `kit-update.yml`), `AGENTS.md` and the other scaffolded files keep the release they were written from; no command updates them from a newer release's templates. The workflows' stamp makes the difference visible (section 10), but merging the template changes is done by hand.
- **Pinning a chosen older release without its `sha256`.** `update` always takes the newest release that verifies; for another one you need its `sha256` from the maintainers.
- **A public channel for the installer, the signer line or the pin.** The package is private and refuses anonymous reads; `kit.py` and `kit-signer.pub` come from the maintainers by the hand-over in section 2, checked against the fingerprint over a second channel.
- **Contributions from forks to a public repository.** A fork's pull request gets no secrets, so `gate` and `review-evidence` cannot install the kit and fail for it; a review on such a pull request cannot re-run the check either.
- **Agent reviews as approvals.** Bot and agent reviews never count for `review-evidence`; an agent may post a review comment as evidence, but a person must approve.
- **Checking the GitHub side.** `verify --github` checks only that logins exist and have access. Nothing checks the required checks, the secrets, the Actions setting or the package access; check them by hand (section 7).
- **A secret scan, code tests or a dependency audit.** The gate runs the records checks only.
- **Merge queues.** `gate` runs on pushes and pull requests and `review-evidence` on pull requests only; neither runs on `merge_group`, so in a repository with a merge queue the required checks never report on the queue's commit. In particular `review-evidence` does not re-check a pull request in the queue after the kit is turned on again; re-run it on every open pull request as section 10 says.
- **The off setting in a project that copied the tools.** `[kit] off` works in the installed form, where `sdd/kit.py` is committed. A project that copied the tools into `sdd/tools/` has no `kit.py` beside them, so the commit that turned the kit off is never found and the kit reads as on: its checks run in full.
- **Comparing schema snapshots between releases.** `implementation.schema_snapshot` is read, but the tool that compares it is not shipped.

## 13. What stays convention, not configuration

Row formats (5-cell DEC, 6-cell PRG, `\|` escapes), the tokens (`gate:`, `task:`, `pending:`/`resolves:`, `session:start`/`end` (at the start of the subject cell only; a change of session kind needs a `session:end`), `next:`, `commit:… for:…`, `override:`, `main-schema:`, `readback:`/`readback-source:`), `T-` task ids and the generated-block markers are the SDD method itself and are the same in every repository. The records diet is opt-in: one row per session with a lock (`enforcement.session_row_from_prg`) and rows of about 400 characters (`enforcement.row_chars_from_prg`), both in section 6, and the monthly archive (section 10); without them a project keeps the earlier behaviour.

## 14. Release notes

### 0.2.0

A MINOR release: it changes workflow templates and the scaffold templates, and the records check enforces four new rules on existing rows. After `python3 sdd/kit.py update` and `install`, do the following before you merge the update.

Checks that can newly fail on an existing project, and what to set:
- `[enforcement]` gained four keys, each enforced from row 1 by default: `checks_from_prg` (a task reported complete leaves no completion field empty and names `checks:` on its row or its binding row), `files_at_commit_from_prg` (each `files:` path of a completion is in the commit its binding row names), `staging_report_from_prg` (a staging-check row cites its stored report as `report-sha256:`) and `standing_open_from` (the standing register may not call an item open that the ledger resolved; `""` = always). Rows written before 0.2.0 were not held to them: set the three `*_from_prg` keys to your next PRG number and `standing_open_from` to today's date (`YYYY-MM-DD`), so the rules apply from here on.
- `[review] approval_optional_authors` may no longer name a `[bot]` account (an update pull request would merge with nobody approving it), and with a non-empty list an approver who is not exempt needs another approver. `verify` and `status.py --check` fail until the lists comply.
- Workflow stamps: every workflow the kit writes now starts with `# sdd-kit-scaffold: X.Y.Z`, and `verify` compares it with the `[kit]` pin. Workflows written by 0.1.2 carry none. Compare each workflow with the new templates in `.sdd/kit/sdd/tools/templates/`, apply what changed, and set its first line to `# sdd-kit-scaffold: 0.2.0 …` (section 10).

Workflow templates:
- `kit-update.yml`: opens its pull request with the workflow's own token only and reads no personal token any more; reads `[kit]` without `tomllib`, so it runs on Python 3.10; commits the verified `sdd/sdd.toml` and `sdd/kit.py` on a new branch `sdd-kit/<version>-<first 12 hex of sha256>-<run>-<attempt>` every time, never reusing a branch it finds; skips a release only for its own account's one-commit pull request (open with exactly these files, or closed); refuses any other changed or new path; and when the pull request cannot be opened, deletes its branch and fails naming the repository setting.
- `review-evidence-installed.yml`: the pull request that adopts the kit (its base has no `sdd/kit.py` yet) is judged by its own installer and pin, with a notice saying so; every later pull request by the base branch's. Its header no longer claims a code-owner control that a CODEOWNERS file alone does not give.
- `sdd-gate.yml`: the header names both required checks, `gate` and `review-evidence`.

Scaffold templates (they only matter for files you have not edited; compare and take what applies):
- `AGENTS.md`: a step 0 (`python3 sdd/kit.py install` when `sdd/kit.py` exists), the one standing authorization the kit brings (the `kit-update` workflow may push its `sdd-kit/…` branch and open its pull request, nothing else), and `sdd/tools/**` no longer listed among the living records.
- `sdd.toml`, `plan.md`, `spec.md`, `tasks.md`: tool paths are written for the installed form (`.sdd/kit/sdd/tools/…`), and the `sdd.toml` comments say which tools the kit does not ship.

Other changes:
- `implementation.dir` may be `.` (the repository root) (DEC-115).
- The installer refuses a release whose archive names another version than its tag, and a release is never pushed over an existing tag.
- Section 2: the package token is a classic personal access token with only `read:packages` (GitHub Packages accepts no fine-grained token); the first-contact address `info@cyberskill.world` is confirmed.
