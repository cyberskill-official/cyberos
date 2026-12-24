---
id: REV-SDD-042
title: Revision v0.42 - change manifest (the constitution moves to a common folder)
date: 2026-12-24
status: candidate 1, not yet reviewed; Q1 (the folder) is for Stephen before the package. This candidate is the manifest only; the package commit comes after Q1. The PRG and DEC numbers of this branch are provisional until it merges.
derives_from: Stephen's answer DEC-563; open item constitution-common-folder (DEC-563); approved texts of DEC-562 (package 4458ad526)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v042-2026-12-24 (from 7161132e4, the head of the records of DEC-563)
---

# Revision v0.42 - the constitution moves to a common folder

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-042. Proposed versions: tasks v0.56 (one new package section, its tasks, one line of the definitions, header and changelog row); plan v0.53 (header and changelog row, for the change of ADR-006); spec v0.50 is unchanged. The constitution stays v0.16: its bytes do not change, only its path (section 2 A). Proposed scope for the Gate 1 verdict: a new package SDD-CONST-01, "The constitution in the common folder". Until a Gate 1 verdict names the package commit, the texts of DEC-562 govern, and the constitution stays at `sdd/constitution.md`.

Each "Old" text in section 2 is quoted from the approved texts of DEC-562 (package 4458ad526). The code named is the code at 7161132e4.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | The constitution moves, byte for byte, from `sdd/constitution.md` to the common folder (proposed: `docs/constitution.md`, Q1); `[approved] paths` of sdd/sdd.toml names the new path | Yes: ADR-006, tasks.md (definitions), AGENTS.md, README.md | T-CONST01-01 (the move and the configuration, in the package commit), T-CONST01-02 (the readers of this repository) |
| B | The readers of the present path: each one either names this repository's constitution and changes, or names the constitution of a project that the kit or the application manages and does not change (section 3) | No approved text | T-CONST01-02 |
| C | The Gate 1 history and the frozen subjects stay valid (section 4) | No | None |
| D | The clauses of the constitution that are SDD's own rules: listed, not moved now (section 5) | No | None in this revision |
| V | Versions and headers | Yes | None |

## 2. The change

### A. The new place

DEC-563: rules that apply to every module belong to CyberOS; the rules of one module belong to that module; the constitution moves out of the SDD folder now. The constitution's own title is already "CyberOS Constitution", and its clauses name CyberOS, SDD and EVOLVE. Only its path says SDD.

Proposed path: `docs/constitution.md` (Q1, option 1). The reasons:
- `docs/` already holds the texts that bind every module: the accepted product baselines (`docs/product/`, frozen, with their hashes in `[[custody.baselines]]`), the legal texts and the release notes. The constitution derives from those baselines.
- `docs` is in `[repository] governed` of sdd/sdd.toml at the base. The gate reads that list from the base commit (governed_paths.py), so a new top-level folder needs a pull request of its own first, which changes `[repository]`: a kept change of sdd/sdd.toml for the approver (DEC-503). `docs/` needs no such pull request.
- No file under `.github/` names the path (section 3), so no change needs Stephen's own commit (DEC-440).
- `docs/constitution.md`, not `docs/product/constitution.md`: ADR-006 says that `docs/product/` holds the frozen accepted record, never edited; the constitution changes by revisions (C-31).

The move is `git mv` with no change of bytes, so `git log --follow` shows the history of the file across the move, and the SHA-256 of the file is the same before and after.

The id stays `CONST-SDD-001` (`[docs] constitution_id`). The analyst's choice: DEC-307 keeps ids and does not rename them, the adoption rows, the generated blocks and test fixtures of the application name the id, and the id is a key, not a description. The constitution's version stays 0.16: the constitution has no text that names its own path (a search of the file for `constitution.md` finds nothing), so no clause changes. C-31 asks for a new version when the text changes; the text does not change.

Text:
- ADR-006, Decision. Old: "Working artifacts follow the SDD lifecycle in a toolkit-neutral `sdd/` tree: `constitution.md`, `specs/<feature>/spec.md`, ..." New: "Working artifacts follow the SDD lifecycle in a toolkit-neutral `sdd/` tree: `specs/<feature>/spec.md`, ..." and one new paragraph after the Decision: "(Revision v0.42, DEC-563) The constitution holds the rules for every module of CyberOS, so it is in `docs/constitution.md`, outside the folder of one module. Before revision v0.42 it was `sdd/constitution.md`; the Gate 1 verdicts before DEC-<v0.42 Gate 1> name commits that hold it at that path."
- tasks.md, the definition of a Gate 1 package. Old: "one exact revision of `sdd/constitution.md` (adopted version), ..." New: "one exact revision of the constitution (`docs/constitution.md` from revision v0.42, `sdd/constitution.md` before; adopted version), ...".
- AGENTS.md (a discipline file, not an approved text; in the package commit so that no reader finds a path that does not exist): the line of the layout and the line "Approved subject" name `docs/constitution.md`.
- README.md: the line of the layout.

### B. The readers of the present path

Section 3 gives each reader. Only the readers of this repository's constitution change. The kit (sdd/tools/sdd_init.py, the templates, sdd_config.py's defaults, docs/guide/kit.md), the installer's install contract and the application's approval inbox name the constitution of a project that they manage, which keeps `sdd/constitution.md` in the kit's layout. DEC-563 is about CyberOS's own rules and does not change the layout of a project.

### C. The Gate 1 history and the frozen subjects

- A Gate 1 verdict names a commit (`subject:<sha>`), not a path. Each earlier commit still holds `sdd/constitution.md`, so `git show <sha>:sdd/constitution.md` reads the approved text of each earlier verdict, as today.
- C-13 (status.py, section 5) compares the newest approved package with the working tree across `[approved] paths` of the working tree. The package commit of v0.42 holds both the move and the new `[approved] paths`, so after the Gate 1 verdict of v0.42 the difference is empty. Between the package commit and that verdict, C-13 fails, as for each revision.
- The frozen baselines (`[[custody.baselines]]`, docs/product, their SHA-256 and byte pins) and the custody tags do not name the constitution, and do not change.
- The adoption rows ("CONSTITUTION vX.Y - ADOPTED") and sdd_docs.py read the version from decisions.md, not from the file. They do not change.
- The gate classifies a changed path as an approved text by `[approved] paths` of the base branch (governed_paths.py, path_kinds). In the pull request of the move, the deletion of `sdd/constitution.md` is an approved-text change and the change of sdd/sdd.toml is a config and kept change, so the pull request is dangerous and needs Stephen's approval. After the merge, the base names `docs/constitution.md`, and each later change of it is an approved-text change.

### D. The clauses that are SDD's own rules

A first reading, for a later revision; this revision moves no clause and changes no word:
- The process of a specification, from its writing to its acceptance (to SDD): C-04 (the first increment is the SDD GUI), C-06 (the project approver), C-09 (accountable contributors of a specification or plan), C-10 to C-13 (the two gates, review, acceptance, a new revision for each edit), C-15, C-16, C-33 (the three paths of a change), C-36, C-40 (a task reported complete).
- The adapters of Spec Kit and OpenSpec (to SDD): C-19.
- The roles and the sessions of this repository (to SDD, or to the delivery rules of the company): C-34 (role register), C-35 (analyst and implementer sessions), C-39 (allowed coding agents).
- The rules for every repository of the company (to the `.github` repository): C-37 (delivery controls: pull requests, required checks, code owners) and the secret scan and the dependency audit of C-38.
- The audit and repair loop (to EVOLVE): C-41 (the monthly review).
- The other clauses (C-01 to C-03, C-05, C-05a, C-07, C-08, C-14, C-17, C-18, C-20 to C-32, the rest of C-38) apply to every module and stay in the constitution.

C-02 and C-03 name SDD and EVOLVE by name and stay; a later revision can make their words general. Where the moved clauses go, and when, is for that later revision, after SDD is finished or with the first revision of EVOLVE.

## 3. The readers of the present path

The search: `git grep` of `constitution` in every tracked file except sdd/records, sdd/plan/ops and docs/product (75 files), and of `constitution.md`, then each hit read. A path built from parts does not show in that search, so the analyst also read the readers of `[approved] paths` (status.py, governed_paths.py, sdd_config.py), every workflow under .github/workflows and sdd/required-workflows (no workflow has a `paths:` filter and none names the path), and .github/CODEOWNERS. The repository has no `.sdd/kit` copy (`git ls-files .sdd` is empty); `.sdd/kit/` is the place of the kit in a project that installs it.

"This" means the reader names this repository's constitution and changes. "Project" means the reader names the constitution of a project that the kit or the application manages, and does not change.

| Reader | Kind | What changes |
|---|---|---|
| sdd/sdd.toml `[approved] paths` | This | `docs/constitution.md` in place of `sdd/constitution.md` (T-CONST01-01, package commit) |
| sdd/tools/status.py C-13 and the repository map | This, through `[approved] paths` | Nothing in the code |
| sdd/tools/governed_paths.py (approved-text kind, `base_lists`) | This, through `[approved] paths` of the base | Nothing in the code; section 2 C |
| sdd/tools/sdd_docs.py | Neither: reads the id from `[docs]` and the version from decisions.md | Nothing |
| sdd/tools/sdd_release.py `APPROVED` (paths refused in a release archive) | This | Add `docs/constitution.md`; keep `sdd/constitution.md` (T-CONST01-02) |
| app/installer/preflight.mjs `APPROVED` (the same list for the installer) | This | The same as sdd_release.py (T-CONST01-02) |
| sdd/tools/test_sdd_release.py (seeds `sdd/constitution.md`) | This | Add a seed at the new path (T-CONST01-02) |
| app/generation/slice-proof/contract.mjs (`ref("sdd/constitution.md")`, reads the file in the working tree) | This | The new path; else contract.mjs fails after the move, and app/tests/slice_proof_harness.test.ts runs it (T-CONST01-02) |
| app/generation/slice-proof/manifest.mjs (`git show <commit>:sdd/constitution.md`) | This, at a named commit | Read `docs/constitution.md`, and `sdd/constitution.md` when the commit does not hold the new path, so a manifest of an earlier commit still builds; the harness test runs it at HEAD (T-CONST01-02) |
| app/generation/gen-draft-v1.md, gen-draft-v2.md, slice-proof/contract-gen-draft-v1.json and -v2.json | This, at earlier commits (records of the slice proof runs) | Nothing: they name the path at the commits they record |
| AGENTS.md (layout line, "Approved subject" line) | This | The new path (package commit) |
| README.md (layout tree) | This | The new path (package commit) |
| .claude/agents/sdd-implementer.md ("never edit an approved file (`sdd/constitution.md`, ...") | This | The new path (T-CONST01-02; a discipline file, so the pull request needs approval) |
| sdd/plan/adr/ADR-006 | This | Section 2 A |
| sdd/tasks/tasks.md (definition of a Gate 1 package) | This | Section 2 A |
| sdd/tools/sdd_config.py defaults (`approved.paths`) | Project: the kit's default for a project with no `[approved]` | Nothing; this repository sets its own list |
| sdd/tools/sdd_init.py, sdd/tools/templates (sdd.toml, AGENTS.md, progress.md, constitution.md) | Project | Nothing |
| sdd/tools/test_kit.py, test_install_contract.py, test_sdd_config.py | Project (temporary project trees) | Nothing |
| docs/guide/kit.md | Project | Nothing |
| app/src/adapters/speckit.ts and its tests (`.specify/memory/constitution.md`) | Project (the Spec Kit export of a project) | Nothing |
| app/supabase/migrations/0166_approval_inbox.sql and the schema snapshot (`approved_text_change` of `sdd/constitution.md` carries `constitution: true`, so only S grants it; DEC-456 Q3) and app/tests/api/approval_requests.test.ts | Project (the approval inbox of a project in the application) | Nothing in this revision; see the risk in section 7 |
| .github/CODEOWNERS | Neither: it names `/.github/` and `/sdd/required-workflows/` only | Nothing |
| .github/workflows/*.yml, sdd/required-workflows/*.yml | Neither: comments name the constitution's clauses, not its path | Nothing |
| The other hits (ADR-007, ADR-008, ADR-016, ADR-019, plan.md, architecture.md, spec.md, docs/guide/*.md, docs/visual, migrations before 0166, app/src/domain/god.ts, app/src/ui/refusal.tsx, records_grammar.py, status.py texts, .claude/agents/sdd-reviewer.md) | Neither: they name the constitution or a clause, not the path | Nothing |

So no file under `.github/` changes, and DEC-440 does not apply.

## 4. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/constitution.md to docs/constitution.md (`git mv`, no byte changed) | A |
| sdd/plan/adr/ADR-006-repository-layout-and-custody.md | A |
| sdd/plan/plan.md | V |
| sdd/tasks/tasks.md | A, V, and the package SDD-CONST-01 |

Also in the package commit, not approved texts: sdd/sdd.toml `[approved] paths`, AGENTS.md and README.md.

## 5. The build (ordered, no dates; DEC-359)

The package SDD-CONST-01, a new section of tasks.md after section 43:
1. T-CONST01-01, the move and the configuration. In the package commit: `git mv sdd/constitution.md docs/constitution.md`, `[approved] paths`, AGENTS.md and README.md. Test: status.py passes C-13 after the Gate 1 verdict; `git diff -M --stat` of the package commit shows a rename with 100 percent similarity; `sha256sum` of the file is the same before and after; sdd_docs.py --check passes.
2. T-CONST01-02, the readers of this repository (an implementer session, after the Gate 1 verdict, on the same branch, so that one pull request holds the package and the build and the gate runs once on the final state): sdd_release.py and preflight.mjs `APPROVED`, test_sdd_release.py, contract.mjs, manifest.mjs, .claude/agents/sdd-implementer.md. Tests: python3 -m unittest of sdd/tools (test_sdd_release.py with a seed at the new path that the release refuses); app/tests/slice_proof_harness.test.ts (contract.mjs and manifest.mjs at HEAD; manifest.mjs at a commit before the move still reads `sdd/constitution.md`); the installer's preflight test for the new path; a `git grep` of `sdd/constitution.md` that finds only the "Project" readers of section 3, the records and the slice proof records.

Rollback: before the merge, the branch is not merged and nothing changes. After the merge, a revert of the build and of the package commit puts the file back at `sdd/constitution.md`, but C-13 then compares with the v0.42 package and fails, so a rollback is a new revision with its own Gate 1 that names the revert commit.

## 6. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A to D | None: a file path and the lists that name it; no record, no state of the application | none | Same: no screen changes | Better: the path says that the constitution is for every module | Better: an agent finds the common rules outside the folder of one module |

## 7. What text cannot settle, and the analyst's choices

- The folder (Q1). The analyst proposes `docs/constitution.md` (section 2 A).
- The id stays CONST-SDD-001 and the version stays 0.16 (section 2 A).
- The clauses of SDD's own stay in the constitution in this revision (section 2 D). DEC-563 decides where rules belong; it does not ask for the split now, and a split changes words of an adopted constitution, which needs a new version and Stephen's adoption (C-31).
- Risk, not changed here: if CyberSkill's own installation of the application manages this repository as a project, the approval inbox sends a change of `docs/constitution.md` as an ordinary approved text, not as a constitution change that only S grants (migration 0166 knows only `sdd/constitution.md`). The analyst did not find that such a project exists; a later revision can read the path of a project's constitution from the project's configuration.

## 8. Questions for Stephen

Q1, header "Chỗ hiến chương" (asked before the package):

Hiến chương sẽ chuyển ra khỏi thư mục của SDD, như bạn đã chọn. Cần chọn thư mục mới. Nội dung hiến chương không đổi, chỉ đổi chỗ để. Không có thay đổi nào trong .github, nên bạn không phải tự commit.

- Thư mục docs, nơi đã có các bản baseline của sản phẩm (Recommended): Lợi: chỉ một pull request; docs đã là nơi giữ các văn bản ràng buộc mọi module; công cụ kiểm tra đã cho phép thay đổi ở đó. Hại: tên "docs" không nói rõ đây là quy tắc; về sau, các quy tắc chung khác cũng phải để trong docs, hoặc phải chuyển thêm một lần.
- Một thư mục mới chỉ cho quy tắc chung của CyberOS, ở gốc repo: Lợi: tên thư mục nói rõ đây là quy tắc chung; về sau các module có thư mục riêng ngang hàng với nó. Hại: thêm một pull request trước, để công cụ kiểm tra cho phép thư mục mới; pull request đó đổi cấu hình kiểm tra nên bạn phải duyệt; SDD chậm thêm một bước.

## 9. Path to governing (ordered, no dates; DEC-359)

1. Q1 to Stephen.
2. The package commit (candidate 2): the move, the texts of section 2 A, the configuration, the package SDD-CONST-01 in tasks.md, the versions.
3. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
4. The Gate 1 question to Stephen, naming the package commit.
5. The build of section 5, on the same branch; then one pull request with the package and the build, which Stephen approves (approved-text, config, kept and discipline changes).

## 10. Review history

- Candidate 1 (this text, the manifest only): not yet reviewed.
