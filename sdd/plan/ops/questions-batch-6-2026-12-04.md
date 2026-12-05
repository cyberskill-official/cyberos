# Questions batch 6: moving every version number to `yyyy.m.n` (DEC-372), 2026-12-04

Analyst session of 2026-12-04, branch `analyst/settle-god02-questions-2026-12-04`. DEC-372 records Stephen's decision; nothing changes until a revision passes Gate 1. This file gives the inventory and asks how today's numbers map. Answer "as recommended" or name the exceptions (DEC-333).

## 1. What already follows the form, and what does not (inventory at 3779f9308)

Already `YEAR.MONTH.BUILD`: release names. D-044 (baseline v0.5) and DEC-305 set it, `sdd/tools/release_names.py` enforces it for `sdd-v`, `kit-v` and `apps-v`, `app/apple/scripts/set_version.sh` writes it into the shells, and `docs/guide/operator.md` describes it. EVOLVE's `evolve-v` prefix is in D-058.

Still in the old form:
- Document versions. The `version:` headers of the constitution (0.11), spec (0.21), plan (0.26), architecture (0.4) and tasks (0.26), the revision numbers (v0.26.3, REV-SDD-026-3), and the baselines (v0.1 to v0.7, with their `sdd.toml` custody entries, file names and `baseline-v0.N-accepted` tags). About 960 references by version inside the approved files, more counting bare "(v0.18)".
- The kit's version: `sdd/tools/kit-version` is `0.2.0`; `kit.py` (`VERSION_RE`), `kit_release.py`, `sdd_release.py`, `sdd_config.py` and `app/installer/cli.mjs` check "X.Y.Z". A `YEAR.MONTH.BUILD` name already passes those three-number checks, so they need new wording and tests, not new logic.
- The workflows `sdd-release.yml` and `kit-release.yml`: the same three-number form, then `release_names.py check`; error texts say "X.Y.Z".
- The milestone: baseline v0.5 line 731 and item 11, DEC-220, DEC-305 and DEC-307 keep "1.0.0" as the milestone's name; the standing register and 33 progress rows name `sdd-v1.0.0` (candidate tags `sdd-v1.0.0-candidate.1` to `.3` exist).
- `app/package.json` `0.0.1`; the shells' project file `MARKETING_VERSION = 0.1.0` until `set_version.sh` runs.
- Tests pinning versions: `test_kit_install.py`, `test_kit_release.py`, `test_release_names.py`, `test_sdd_release.py`, `test_audit_exception.py` and a few others in `sdd/tools`; in `app/tests`, `guide_operator.test.ts` and the installer tests.
- `status.py` and `sdd_docs.py` hold no version pattern; they read baseline tags from `sdd.toml`.

Cannot change: the frozen baselines' text, every approved file at its Gate 1 commit, the custody tags (`baseline-v0.N-accepted`, `gate1-*`, `kit-v0.*`, `sdd-v1.0.0-candidate.*`) and the append-only records. Their old numbers stay as history.

## 2. Questions

### V1. How today's numbers continue

- A (recommended): forward only, each counter continuing from where it is. The next version of each thing takes the new form with its own counter carried on, so order stays readable and no counter goes back: the spec after 0.21 is `2026.12.22` (or the month it is written), the plan after 0.26 `2026.12.27`, the tasks after 0.26 `2026.12.27`, the constitution after 0.11 `yyyy.m.12`, the architecture after 0.4 `yyyy.m.5`, the next baseline (v0.8) `yyyy.m.8`, the next revision (v0.27) `yyyy.m.27`, and the kit's next release build 5 (four releases so far). SDD's first release is `yyyy.m.1` by D-044, the candidates `sdd-v1.0.0-candidate.1` to `.3` staying as history. A table in the standing register maps each old number to the first new one. Frozen files, tags and rows keep their numbers.
- B: forward only, every counter starting again at 1 under the new form (spec `2026.12.1`). Simpler to read, but a counter goes back to 1, against "Không bao giờ quay về 1", and a new spec version would sort before old revision numbers.
- C: rename everything, tags and files included. Not possible without breaking custody: the frozen texts and tags are pinned by digest.

### V2. Which month a document's version names

- A (recommended): the month the version is written, the header being fixed before hashing (C-13), so it never waits for the gate's month. A version drafted in December and approved in January keeps its December name.
- B: the month of its Gate 1. The header would be written after the hash, which C-13 forbids, so it would live only in the gate row.

### V3. Which month a release names (open since baseline v0.5)

D-044 says the month of the release's first candidate build, DEC-305 the month it is published, and the baseline marks it "Stephen to confirm". `release_names.py` uses the first candidate's build month, in UTC.

- A (recommended): the month of the first candidate's build, as built and as D-044 says. The name is known when the candidate is tagged and does not change if publication slips into the next month.
- B: the month of publication. The final name is known only at release, so a candidate's name and its release's name can differ.

## 3. What the revision then carries

A baseline v0.8 delta (D-035, D-044 and the "1.0.0 stays the milestone's name" sentences; one version form for documents too), constitution and approved-text headers from their next version on, a mapping table, and one task for the tools (the kit's version file and checks, `sdd_config.py`, the installer, both release workflows, their tests and the guides' wording, under C-37's review), with no rename of an existing tag. It is drafted after the answers and goes to Gate 1 on its own or with revision v0.27.
