# Guide — the SDD kit: starting a new SDD repository

The records conventions and the tools that check them (`status.py`, `sdd_docs.py`) are reusable outside CyberOS (PLAN-RW-001 KIT-01; REC-AUDIT-002 F-13). Everything that ties them to one repository lives in `sdd/sdd.toml`; the tools themselves are copied unmodified.

## 1. Start a repository

```sh
python3 sdd/tools/sdd_init.py ~/Projects/acme-portal --name "Acme Portal" --owner "Jane Doe" [--branch main]
cd ~/Projects/acme-portal
git init && git add -A && git commit -m "sdd: scaffold"
python3 sdd/tools/status.py --check      # passes on the scaffold
```

The target must be new, empty, or hold only `.git`. Python 3.10 or later, standard library only: `sdd/sdd.toml` is read with `tomllib` on 3.11+ and otherwise with a built-in parser for the TOML subset the kit uses (comments, `[table]`, `[[array.of.tables]]`, bare keys, `"basic strings"`, integers, booleans, arrays of strings or integers); anything outside it fails the check with the line named. `SDD_FORCE_TOML_FALLBACK=1` forces that parser. The scaffold contains:

| Path | What it is |
|---|---|
| `sdd/sdd.toml` | the configuration below, with every key set for the new repository |
| `sdd/constitution.md`, `sdd/specs/<slug>/spec.md`, `sdd/plan/plan.md`, `sdd/plan/adr/README.md`, `sdd/tasks/tasks.md` | templates with the header fields and section skeletons the tools read (approval is never written in a header; the spec ends with a `Still open:` paragraph; tasks use `T-<KEY><nn>-<nn>` under a `SDD-<KEY>-<nn>` heading) |
| `sdd/records/decisions.md`, `progress.md`, `standing.md` | the append-only logs and the standing register; `progress.md` starts with a `session:start` / `session:end` pair |
| `AGENTS.md`, `README.md`, `CLAUDE.md` | arrival protocol and conventions; `AGENTS.md` and `README.md` carry the generated status block |
| `sdd/tools/` | `status.py`, `sdd_docs.py`, `sdd_config.py`, `sdd_init.py`, `test_kit.py`, `archive_evidence.py` and `templates/`, byte-identical to the kit |
| `.github/workflows/sdd-gate.yml` | CI template: records check, generated-docs check, tool tests (no application job — add one with the implementation) |

Then follow the scaffold's `AGENTS.md`: draft the constitution and record its adoption (`CONSTITUTION v0.1 — ADOPTED` in a decision row, inside an analyst session, registered in `standing.md`), write the specification, plan and tasks, and record Gate 1 as `gate:1 verdict:approve subject:<commit> scope:SDD-<KEY>-nn,…`. Run `python3 sdd/tools/sdd_docs.py --write` after each decision that changes the generated block.

## 2. What `sdd/sdd.toml` holds

A key the file does not set keeps the tool default, and the defaults are CyberOS's values — so this repository behaves the same with or without its file, and a new repository must set every key (the scaffold does). `python3 sdd/tools/sdd_config.py` prints the effective values; `… get <section.key>` prints one. An unknown section or key, or a value of the wrong type, fails `status.py --check`.

| Section.key | Meaning | CyberOS value |
|---|---|---|
| `project.name`, `project.owner` | names used by the kit | CyberOS, Stephen Cheng |
| `paths.decisions` / `progress` / `standing` / `tasks` | the logs, the register, the tasks file | `sdd/records/…`, `sdd/tasks/tasks.md` |
| `paths.spec` | specification whose `Still open:` paragraph is shown with the open items | `sdd/specs/sdd-first-gui/spec.md` |
| `approved.paths` | approved subject; drift since the latest Gate 1 commit is checked across exactly these paths | constitution, specs, plan, architecture, adr, tasks |
| `living.paths` | living records and annexes (first entry = records directory) | `sdd/records`, `sdd/plan/ops`, `sdd/plan/eval`, `sdd/tools` |
| `custody.baselines` | frozen accepted records: `version`, `path`, `tag`, `marker_id`, `required`, and pins `sha256`, `bytes`; the subject between `<!-- BEGIN/END ACCEPTED SUBJECT: <marker_id> <version> -->` must match both the record's frontmatter and the pins | baseline v0.1 (required) and v0.2 |
| `implementation.dir`, `.migrations`, `.branch` | implementation directory, its `*.sql` migrations (counted in the status and the block), working branch (CI template trigger) | `app`, `app/supabase/migrations`, `impl/first-wave` |
| `repository.default_branch_note` | text added to the "origin's default branch is …" warning | `legacy main — T-BOOT-06` |
| `repository.legacy_tip` | secret scan covers `legacy_tip..HEAD` (`precheck.sh`; CI mirrors it in `LEGACY_TIP`) | `8ea47c62…` |
| `ids.package_prefix` | work-package ids `<prefix>-<KEY>[-<KEY>…]-nn`, KEY = `[A-Z][A-Z0-9]*` (so `SDD-GATE2-01` parses) | `SDD` |
| `enforcement.from_prg`, `.from_dec` | rows from these numbers on are held to the ledger conventions (`files:`/`deviations:`/`docs:`, commit binding, analyst-only decisions, …) | 178, 66 |
| `enforcement.live_session_hours`, `.long_row` | possibly-live session window; long-row warning | 6, 2500 |
| `evidence.dir`, `.manifest` | stored test reports (`<dir>/{ci,staging}/<commit>/`) and the manifest holding each one's SHA-256 (`sdd/tools/archive_evidence.py` stores and verifies them); an empty manifest disables the evidence checks | `sdd/records/evidence`, `sdd/records/evidence/ci/MANIFEST.md` |
| `review.approval_optional_authors` | GitHub accounts whose pull requests pass `review-evidence` without an approval (`sdd/tools/review_evidence.py`); everyone else needs a non-author approval | `[]` — fails closed: a missing or invalid file exempts nobody (RV6-F3); this repository sets `["zintaen"]` (DEC-086); the scaffold writes `[]` |
| `evidence.from_prg`, `.packages` | from this row on, a task of these packages reported complete must cite a stored report (`report-sha256:<digest>`) on its row or binding row; any row from `enforcement.from_prg` on that cites a digest must cite a stored one | 251; the v0.4 packages SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 and the first Gate 2's packages |
| `[evidence.package_from_prg]` | per package, the row from which its completions need a stored report, overriding `evidence.from_prg` for a package added to the list later (a report can only be cited before the completing session ended); every key must be in `evidence.packages` | the nine packages of the first Gate 2 added by evidence-scope: 522 |
| `evidence.tasks`, `.tasks_from_prg` | single tasks outside the listed packages whose completions also need a stored report, from this row on | `T-PLAN03-06`, `T-PLAN03-08` (connector code and connector tests), 529 |
| (rule) | a cited report counts only if its manifest row shows a passing run of the commit it is named after (CI: `head = name` yes, 0 failed, success True; staging: 0 failed), that commit is in the history of the checked commit (a pull-request run is named after GitHub's test-merge commit, which is never in a later checked commit's history, so it is refused; the rule reads history, not refs, and gives the same answer in any clone), and every commit the completion is bound to (`commit:<sha>` on the task or binding row) is that commit or one it contains, such as the pull request's merge commit; an id the tasks file does not know, or a start past the last progress row, fails the check | |
| (what to cite) | the completing session must cite a report before it ends, and CI runs only after the push, so a new completion cites a staging report of its task commit (remote suite, `archive_evidence.py archive --kind staging`); a CI report of the pull request's merge commit exists only after the merge, so only a later session can cite it, and a citation after the completing session ended does not count for that completion (the check would accept such a report inside the session; it is stored and cited afterwards as custody) | |
| (limits) | the check proves that a passing report is stored for a commit that holds the bound code, not that the bound code was what ran: the link from report to commit is the manifest row and the directory name, which `archive_evidence.py` writes as told and a hand edit could change (a reviewer sees it in the diff); and removing a package or task from `[evidence]`, or the whole list, narrows enforcement without a message, while `sdd/sdd.toml` lies outside C-37's agent-review paths, so a pull request changing it is reviewed only when Stephen asks | |
| `docs.targets` | files carrying the generated status block | README.md, AGENTS.md, app/README.md |
| `docs.constitution_id` | id shown in the block's constitution line | `CONST-SDD-001` |
| `docs.database_label`, `.database_note` | the block's database line (from `main-schema:` tokens); empty label omits it | Main Supabase project schema, … |

## 3. What stays convention, not configuration

Row formats (5-cell DEC, 6-cell PRG, `\|` escapes), the tokens (`gate:`, `task:`, `pending:`/`resolves:`, `session:start`/`end`, `next:`, `commit:… for:…`, `override:`, `main-schema:`), `T-` task ids and the generated-block markers are the SDD method itself and are the same in every repository. Some messages printed by the tools cite CyberOS clause and decision ids (C-13, C-15, DEC-041, F-07) as their rationale.

## 4. Checking the kit

`python3 -m unittest sdd/tools/test_kit.py` scaffolds a repository in a temporary directory, commits it with a throw-away identity, and runs the unmodified tools against it: the clean scaffold passes; a decision missing from the register, a stale generated block, an unknown config key, an approved file edited after a Gate 1 and a tampered frozen baseline each fail. It also compares the subset parser with `tomllib` on this repository's and the template's `sdd.toml`, and re-runs itself and the records check with the subset parser forced. It runs in the `gate` job and in `sdd/tools/precheck.sh`.
