---
id: REV-SDD-042
title: Revision v0.42 - change manifest (the constitution moves to a common folder)
date: 2026-12-24
status: approved at Gate 1 (DEC-565, package a5f7a0e81, scope SDD-CONST-01, in one-person mode with the overrides of DEC-283); the texts of candidate 5. Tasks v0.56 and ADR-006 govern from DEC-565, and the constitution is docs/constitution.md; candidate 5 was reviewed at e9371c583 to 0 high, 0 medium and 0 low, as the coordinator reports it. Next: T-CONST01-02. The PRG and DEC numbers of this branch are provisional until it merges.
derives_from: Stephen's answers DEC-563 and DEC-564; open item constitution-common-folder (DEC-563); approved texts of DEC-562 (package 4458ad526)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v042-2026-12-24 (from 7161132e4, the head of the records of DEC-563)
---

# Revision v0.42 - the constitution moves to a common folder

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-042. Proposed versions: tasks v0.56 (one new package section, its tasks, one line of the definitions, header and changelog row); ADR-006 gets one paragraph and loses one word of its list; plan v0.52 and spec v0.50 are unchanged (the plan names no path of the constitution, and an ADR change has not changed the plan's version before, for example ADR-015 in revision v0.38). The constitution stays v0.16: its bytes do not change, only its path (section 2 A). Proposed scope for the Gate 1 verdict: a new package SDD-CONST-01, "The constitution in the common folder". The package is five commits: 8745710b9 (the rename alone), 278616371 (the texts and the configuration), e75d34ed1 (candidate 3), dfcde55ff (candidate 4) and the commit of candidate 5 (the fix of review 3). "The package commit" in this manifest is the commit that the Gate 1 verdict names, the last commit of the package; a commit cannot name its own hash, so the Gate 1 question names it. Until a Gate 1 verdict names the package commit, the texts of DEC-562 govern, and the constitution stays at `sdd/constitution.md`.

Each "Old" text in section 2 is quoted from the approved texts of DEC-562 (package 4458ad526). The code named is the code at 7161132e4.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | The constitution moves, byte for byte, from `sdd/constitution.md` to the common folder (`docs/constitution.md`, DEC-564); `[approved] paths` of sdd/sdd.toml names the new path | Yes: ADR-006, tasks.md (definitions), AGENTS.md, README.md | T-CONST01-01 (the move and the configuration, in two commits of the package: the rename alone in 8745710b9, the configuration in 278616371), T-CONST01-02 (the readers of this repository) |
| B | The readers of the present path: each one either names this repository's constitution and changes, or names the constitution of a project that the kit or the application manages and does not change (section 3) | No approved text | T-CONST01-02 |
| C | The Gate 1 history and the frozen subjects stay valid (section 2 C) | No | None |
| D | The clauses of the constitution that are SDD's own rules: listed, not moved now (section 2 D) | No | None in this revision |
| V | Versions and headers | Yes | None |

## 2. The change

### A. The new place

DEC-563: rules that apply to every module belong to CyberOS; the rules of one module belong to that module; the constitution moves out of the SDD folder now. The constitution's own title is already "CyberOS Constitution", and its clauses name CyberOS, SDD and EVOLVE. Only its path says SDD.

The path: `docs/constitution.md`, as Stephen chose (DEC-564, Q1 option 1). The reasons:
- `docs/` already holds the texts that bind every module: the accepted product baselines (`docs/product/`, frozen, with their hashes in `[[custody.baselines]]`), the legal texts and the release notes. The constitution derives from those baselines.
- `docs` is in `[repository] governed` of sdd/sdd.toml at the base. The gate reads that list from the base commit (governed_paths.py), so a new top-level folder needs a pull request of its own first, which changes `[repository]`: a config change of sdd/sdd.toml for the approver (DEC-503). `docs/` needs no such pull request.
- No file under `.github/` names the path (section 3), so no change needs Stephen's own commit (DEC-440).
- `docs/constitution.md`, not `docs/product/constitution.md`: ADR-006 says that `docs/product/` holds the frozen accepted record, never edited; the constitution changes by revisions (C-31).

The move is `git mv` with no change of bytes, so `git log --follow` shows the history of the file across the move, and the SHA-256 of the file is the same before and after.

The id stays `CONST-SDD-001` (`[docs] constitution_id`). The analyst's choice: DEC-307 keeps ids and does not rename them, the adoption rows, the generated blocks and test fixtures of the application name the id, and the id is a key, not a description. The constitution's version stays 0.16: the constitution has no text that names its own path (a search of the file for `constitution.md` finds nothing), so no clause changes. C-31 asks for a new version when the text changes; the text does not change.

Text:
- ADR-006, Decision. Old: "Working artifacts follow the SDD lifecycle in a toolkit-neutral `sdd/` tree: `constitution.md`, `specs/<feature>/spec.md`, ..." New: "Working artifacts follow the SDD lifecycle in a toolkit-neutral `sdd/` tree: `specs/<feature>/spec.md`, ..." and one new paragraph after the Decision: "(Revision v0.42, DEC-563, DEC-564) The constitution holds the rules for every module of CyberOS, so it is `docs/constitution.md`, outside the folder of one module. Before revision v0.42 it was `sdd/constitution.md`; the Gate 1 verdicts before the Gate 1 of revision v0.42 name commits that hold it at that path."
- tasks.md, the definition of a Gate 1 package. Old: "one exact revision of `sdd/constitution.md` (adopted version), ..." New: "one exact revision of the constitution (`docs/constitution.md` from revision v0.42, `sdd/constitution.md` before; adopted version), ...".
- AGENTS.md (a discipline file, not an approved text; in the package so that no reader finds a path that does not exist): the line of the layout and the line "Approved subject" name `docs/constitution.md`.
- README.md: the line of the layout.

### B. The readers of the present path

Section 3 gives each reader. Only the readers of this repository's constitution change. The kit (sdd/tools/sdd_init.py, the templates, sdd_config.py's defaults, docs/guide/kit.md), the installer's install contract and the application's approval inbox name the constitution of a project that they manage, which keeps `sdd/constitution.md` in the kit's layout. DEC-563 is about CyberOS's own rules and does not change the layout of a project.

### C. The Gate 1 history and the frozen subjects

- A Gate 1 verdict names a commit (`subject:<sha>`), not a path. Each earlier commit still holds `sdd/constitution.md`, so `git show <sha>:sdd/constitution.md` reads the approved text of each earlier verdict, as today.
- C-13 (status.py, section 5) compares the newest approved package with the working tree across `[approved] paths` of the working tree. The package commit of v0.42 holds both the move and the new `[approved] paths`, so after the Gate 1 verdict of v0.42 the difference is empty. Before that verdict, C-13 fails, as for each revision.
- The frozen baselines (`[[custody.baselines]]`, docs/product, their SHA-256 and byte pins) and the custody tags do not name the constitution, and do not change.
- The adoption rows ("CONSTITUTION vX.Y - ADOPTED") and sdd_docs.py read the version from decisions.md, not from the file. They do not change.
- The gate classifies a changed path as an approved text by `[approved] paths` of the base branch (governed_paths.py, path_kinds). In the pull request of the move, the deletion of `sdd/constitution.md` is an approved-text change and the change of sdd/sdd.toml is a config change (and also a kept change while `[roles] god` lists a GOD holder; today it lists only the approver), so the pull request is dangerous and needs Stephen's approval. After the merge, the base names `docs/constitution.md`, and each later change of it is an approved-text change.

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
| sdd/sdd.toml `[approved] paths` | This | `docs/constitution.md` in place of `sdd/constitution.md` (T-CONST01-01, 278616371) |
| sdd/tools/status.py C-13 and the repository map | This, through `[approved] paths` | Nothing in the code |
| sdd/tools/governed_paths.py (approved-text kind, `base_lists`) | This, through `[approved] paths` of the base | Nothing in the code; section 2 C |
| sdd/tools/sdd_docs.py | Neither: reads the id from `[docs]` and the version from decisions.md | Nothing |
| sdd/tools/sdd_release.py `APPROVED` (paths refused in a release archive) | This | Add `docs/constitution.md`; keep `sdd/constitution.md` (T-CONST01-02) |
| app/installer/preflight.mjs `APPROVED` (the same list for the installer) | This | The same as sdd_release.py (T-CONST01-02) |
| sdd/tools/test_sdd_release.py (seeds `sdd/constitution.md`) | This | Add a seed at the new path (T-CONST01-02) |
| app/generation/slice-proof/contract.mjs (`ref("sdd/constitution.md")`, reads the file in the working tree) | This | The new path; else contract.mjs fails after the move, and app/tests/slice_proof_harness.test.ts runs it (T-CONST01-02) |
| app/generation/slice-proof/manifest.mjs (`git show <commit>:sdd/constitution.md`) | This, at a named commit | Read `docs/constitution.md`, and `sdd/constitution.md` when the commit does not hold the new path, so a manifest of an earlier commit still builds; the harness test runs it at HEAD (T-CONST01-02) |
| app/generation/gen-draft-v1.md, gen-draft-v2.md, slice-proof/contract-gen-draft-v1.json and -v2.json | This, at earlier commits (frozen recipes and contracts of the slice proof runs) | Nothing in this revision: they name the path at the commits they record. contract.mjs hashes each recipe for a new contract, and prepare.mjs copies each input to `inputs/<ref>`. So a new run after the build needs a new recipe version that names `docs/constitution.md`, and with it a new contract and a new approval (prepare.mjs asks for them when an input changes). The open item slice-image-build (PRG-1605) still stands before any new run, and the new recipe version is part of that preparation |
| AGENTS.md (layout line, "Approved subject" line) | This | The new path (278616371) |
| README.md (layout tree) | This | The new path (278616371) |
| .claude/agents/sdd-implementer.md ("never edit an approved file (`sdd/constitution.md`, ...") | This | The new path (T-CONST01-02; a discipline file, so the pull request needs approval) |
| sdd/plan/adr/ADR-006 | This | Section 2 A |
| sdd/tasks/tasks.md (definition of a Gate 1 package) | This | Section 2 A |
| sdd/tools/sdd_config.py defaults (`approved.paths`) | Project: the kit's default for a project with no `[approved]` | Nothing; this repository sets its own list |
| sdd/tools/sdd_init.py, sdd/tools/templates (sdd.toml, AGENTS.md, progress.md, constitution.md) | Project | Nothing |
| sdd/tools/test_kit.py, test_install_contract.py | Project (temporary project trees) | Nothing |
| docs/guide/kit.md | Project | Nothing |
| app/src/adapters/speckit.ts and its tests (`.specify/memory/constitution.md`) | Project (the Spec Kit export of a project) | Nothing |
| app/supabase/migrations/0166_approval_inbox.sql and the schema snapshot (`approved_text_change` of `sdd/constitution.md` carries `constitution: true`, so only S grants it; DEC-456 Q3) and app/tests/api/approval_requests.test.ts | Project (the approval inbox of a project in the application) | Nothing in this revision; see the risk in section 7 |
| .github/CODEOWNERS | Neither: it names `/.github/` and `/sdd/required-workflows/` only | Nothing |
| .github/workflows/*.yml, sdd/required-workflows/*.yml | Neither: comments name the constitution's clauses, not its path | Nothing |
| The other hits (ADR-007, ADR-008, ADR-016, ADR-019, plan.md, architecture.md, spec.md, docs/guide/*.md, docs/visual, migrations before 0166, app/src/domain/god.ts, app/src/ui/refusal.tsx, records_grammar.py, status.py texts, .claude/agents/sdd-reviewer.md) | Neither: they name the constitution or a clause, not the path | Nothing |

So no file under `.github/` changes, and DEC-440 does not apply.

More checks for candidate 2, with the file really moved (from 8745710b9 on):
- Prose that means the path without the word "constitution": a `git grep` of path prefixes built in code (`startswith("sdd/")`, `"sdd/**"`, `sdd/*.md`) and of phrases ("the sdd/ folder", "root of sdd", "sdd/ tree") finds nothing outside the records. A `git grep` of "governing constraints", `CONST-SDD-001` and `constitution_id` finds the generated status blocks and test fixtures of the application that name the id as a policy version (`policy_version: "CONST-SDD-001 v0.3"`), not the path. ADR-006 was the one prose text, and section 2 A changes it.
- docs/visual: build_model.py and the two files it builds name "constitution v0.9" in one caption, not the path. `shortcut_paths` of sdd/sdd.toml lists the whole repository, so the move changes nothing there.
- The settings of the organization, read only: settings.yml of the `.github` repository is marked "legacy / reference only" and names no path. The effective rules of the branch impl/first-wave (`gh api repos/.../rules/branches/impl/first-wave`) are deletion, non_fast_forward, pull_request, the required workflow commit-identity.yml, required_signatures and the required checks gate and review-evidence; none names a file path. The list of rulesets of the repository holds no file-path rule. The organization's own rulesets could not be read (HTTP 403 for this token). The repository's list names five organization rulesets that apply (baseline-default-branch, lock-tags, org-commit-identity, org-require-signed-commits, protect-long-lived-branches), each with target branch or tag. The analyst did not read their rules one by one. So the analyst cannot exclude an organization rule that names a path.
- The tests, run in this worktree under S/py.lock with the move in place and before T-CONST01-02 (results below in "Tests with the file moved").

Tests with the file moved:

| Test | Result | Why |
|---|---|---|
| sdd/tools/test_governed_paths.py, test_install_contract.py, test_kit_off.py, test_release_notes.py, test_review_evidence.py, test_sdd_config.py, test_sdd_release.py | Pass | They build their own project trees, or they name `sdd/constitution.md` as the kit's layout. test_sdd_release.py passes, but it does not test the new path: T-CONST01-02 adds the seed |
| sdd/tools/test_kit.py: test_kit_with_the_subset_parser and test_records_check_with_the_subset_parser (2 of 162) | Fail | Each runs status.py on this repository. It fails on C-13 (approved content edited since 4458ad52: the expected state of a package before its Gate 1), on the C-32 base line of this branch, and on "DEC-564 written outside any analyst session" (the session row of this session was not yet written when the test ran). No failure comes from a reader of the path. They pass after the Gate 1 verdict of v0.42 and the merge of impl/first-wave |
| sdd/tools/test_status.py (24 slices, 258 tests) | 89 failures, 0 errors; 2 of the 24 slices pass | 87 failures run status.py on this repository or on a copy of it, and fail only on the three causes of the row of test_kit.py above. One failure comes from the path: AlwaysReadText.test_each_quoted_path_exists finds `sdd/constitution.md` quoted in .claude/agents/sdd-implementer.md, a path that does not exist after the move; T-CONST01-02 fixes it. One failure came from the first text of this candidate: AlwaysReadText.test_the_size_stays_under_the_limit (63,296 bytes against 63,225), because the new line of AGENTS.md was longer; the line now keeps its old words with the new path, and the total is 63,217 bytes. In candidate 3, `test_status.py AlwaysReadText` runs 4 tests: 3 pass (the size test among them) and test_each_quoted_path_exists fails on the path, as above |
| app/tests/slice_proof_harness.test.ts: "prepare.mjs takes the contract of this commit ..." and "manifest.mjs builds the run manifest ..." (2 of 93 in the run) | Fail | contract.mjs reads `sdd/constitution.md` in the working tree (ENOENT). The second test fails at contract.mjs before it runs manifest.mjs, so the test does not reach manifest.mjs's own read (`git show HEAD:sdd/constitution.md`). That read fails too when only contract.mjs changes. T-CONST01-02 changes both |
| app/tests/installer/preflight.test.ts | Pass | It does not test `sdd/constitution.md`; T-CONST01-02 adds a test for the new path |

The full list for the implementer: the two tests of slice_proof_harness.test.ts and AlwaysReadText.test_each_quoted_path_exists of test_status.py fail because of the path, and T-CONST01-02 fixes them; the other failures of test_kit.py and test_status.py stop after the Gate 1 verdict of v0.42, the session row of this session and the merge of impl/first-wave.

## 4. Changes to the approved subject (applied in the package; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/constitution.md to docs/constitution.md (`git mv`, no byte changed) | A |
| sdd/plan/adr/ADR-006-repository-layout-and-custody.md | A |
| sdd/tasks/tasks.md | A, V, and the package SDD-CONST-01 |

Also in the package, not approved texts: sdd/sdd.toml `[approved] paths`, AGENTS.md and README.md.

## 5. The build (ordered, no dates; DEC-359)

The package SDD-CONST-01, a new section of tasks.md after section 43:
1. T-CONST01-01, the move and the configuration. In two commits of the package: 8745710b9 holds the rename alone (`git mv sdd/constitution.md docs/constitution.md`), so that `git log --follow` finds it; 278616371 holds `[approved] paths`, AGENTS.md and README.md. Test: C-13 passes after the Gate 1 verdict of v0.42, and after a one-line edit of docs/constitution.md in the working tree (not committed, then undone) C-13 fails and names docs/constitution.md (without the new `[approved] paths`, C-13 does not read the file and passes); `git diff -M --stat 7161132e4 <the commit that the Gate 1 verdict names>` shows a rename with 100 percent similarity; `sha256sum` of the file is the same before and after; sdd_docs.py --check passes; AlwaysReadText.test_each_quoted_path_exists and the grep check of tasks.md section 44 find no `sdd/constitution.md` in AGENTS.md or README.md.
2. T-CONST01-02, the readers of this repository (an implementer session, after the Gate 1 verdict, on the same branch, so that one pull request holds the package and the build and the gate runs once on the final state): sdd_release.py and preflight.mjs `APPROVED`, test_sdd_release.py, contract.mjs, manifest.mjs, .claude/agents/sdd-implementer.md. Tests: python3 -m unittest of sdd/tools, with sdd/tools/test_sdd_release.py: a seed at `app/static/docs/constitution.md` (inside the allowed folder app/static) that the build refuses with the reason "is an approved-subject file", and the implementer shows that the case fails when the `APPROVED` entry is absent; app/tests/slice_proof_harness.test.ts (contract.mjs and manifest.mjs at HEAD; manifest.mjs at a commit before the move still reads `sdd/constitution.md`); app/tests/installer/preflight.test.ts: two cases with paths inside an allowed folder, `installer/docs/constitution.md` and `installer/sdd/constitution.md`, each asserting the reason "is an approved-subject file" (at the top level the allow-list refuses both paths without `APPROVED`, so a case there cannot fail); the implementer shows that each case fails when its `APPROVED` entry is absent; and the grep check of tasks.md section 44, "The grep check of T-CONST01-02": one `git grep -l` command and the exact list of the 23 files that it prints after the build, each with its reason. This manifest does not repeat the list.

Rollback: before the merge, the branch is not merged and nothing changes. After the merge, a revert of the build and of the package commits puts the file back at `sdd/constitution.md`, but C-13 then compares with the v0.42 package and fails, so a rollback is a new revision with its own Gate 1 that names the revert commit.

## 6. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A to D | None: a file path and the lists that name it; no record, no state of the application | none | Same: no screen changes | Better: the path says that the constitution is for every module | Better: an agent finds the common rules outside the folder of one module |

## 7. What text cannot settle, and the analyst's choices

- The folder: Stephen chose `docs/constitution.md` (DEC-564).
- The id stays CONST-SDD-001 and the version stays 0.16 (section 2 A).
- The clauses of SDD's own stay in the constitution in this revision (section 2 D). DEC-563 decides where rules belong; it does not ask for the split now, and a split changes words of an adopted constitution, which needs a new version and Stephen's adoption (C-31).
- The approval inbox (migration 0166, `raise_request` and `who_grants`, current in the schema snapshot). An `approved_text_change` request goes to S only when its subject carries `constitution: true`. `raise_request` refuses a subject with the path `sdd/constitution.md` (compared in lower case, in its one spelling) without that mark, so for that path a raiser cannot send a change of the constitution to the project's approver. For any other path the mark is optional: a raiser who leaves it out sends the request to the project's approver, and nothing in the application knows where a project keeps its constitution. So a project that keeps its constitution in another place, this repository after the move among them, is not protected: a change of its constitution can go to the project's approver in place of S. This is a real gap, though not a new one (it was true before for a project with another layout). It does not change today's work in this repository: the approver here is S (one-person mode, DEC-283) and no project of an installation is known to manage this repository. The analyst opens the item inbox-constitution-path (owner analyst; due the next revision of the approval inbox, or before an installation manages a project whose constitution is not at `sdd/constitution.md`) and does not solve it here.

## 8. Questions for Stephen

Q1, header "Chỗ hiến chương", answered: "Thư mục docs có sẵn (Recommended)" (DEC-564). The coordinator changed some words of the draft below before it asked; the question as asked is word for word in sdd/records/evidence/stephen-questions-2026-12-23.md. The draft:

Hiến chương sẽ chuyển ra khỏi thư mục của SDD, như bạn đã chọn. Cần chọn thư mục mới. Nội dung hiến chương không đổi, chỉ đổi chỗ để. Không có thay đổi nào trong .github, nên bạn không phải tự commit.

- Thư mục docs, nơi đã có các bản baseline của sản phẩm (Recommended): Lợi: chỉ một pull request; docs đã là nơi giữ các văn bản ràng buộc mọi module; công cụ kiểm tra đã cho phép thay đổi ở đó. Hại: tên "docs" không nói rõ đây là quy tắc; về sau, các quy tắc chung khác cũng phải để trong docs, hoặc phải chuyển thêm một lần.
- Một thư mục mới chỉ cho quy tắc chung của CyberOS, ở gốc repo: Lợi: tên thư mục nói rõ đây là quy tắc chung; về sau các module có thư mục riêng ngang hàng với nó. Hại: thêm một pull request trước, để công cụ kiểm tra cho phép thư mục mới; pull request đó đổi cấu hình kiểm tra nên bạn phải duyệt; SDD chậm thêm một bước.

## 9. Path to governing (ordered, no dates; DEC-359)

1. Q1 to Stephen: answered (DEC-564).
2. The package (candidates 2 to 5): done.
3. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
4. The Gate 1 question to Stephen, naming the package commit.
5. T-CONST01-02 of section 5, on the same branch; then one pull request with the package and the build, which Stephen approves (approved-text, config and discipline changes).
6. The merge of that pull request closes the open item constitution-common-folder (DEC-563, due at the Gate 1 and the build of revision v0.42): the first analyst row after the merge writes `resolves:constitution-common-folder` and names the merge commit (tasks.md section 44, "Phase close").

## 10. Review history

- Candidate 1 (manifest efad51f41, the manifest only): not reviewed; Q1 was asked from it (DEC-564).
- Candidate 2 (commits 8745710b9 and 278616371, records af0a718fe): review 1, 0 high, 2 medium, 8 low. M-1: the package is more than one commit, so the check of the rename names the base 7161132e4 and the commit that the Gate 1 verdict names. M-2: constitution-common-folder closes with the merge of the pull request of the package and the build, not with Gate 2. L-1: "kept" removed, or given its condition. L-2: the quoted ADR-006 paragraph is the text of the ADR. L-3: test_sdd_config.py removed from the readers. L-4: the Gate 1 question names three failing tests. L-5: the slice proof recipes are frozen inputs; a new run needs a new recipe version. L-6: T-CONST01-01 names its commits. L-7: active voice, one idea in each sentence. L-8: no blank line at the end of tasks.md. The review confirmed: a byte-identical move, and a later edit of docs/constitution.md is an approved-text change (a throwaway commit on the head).
- Candidate 3 (commit e75d34ed1): the fixes of review 1. Review 2: the ten findings of review 1 are closed; 0 high, 1 medium, 0 low. M-1: the grep check of T-CONST01-02 failed on correct work, and tasks.md and this manifest did not say the same. Fix: one `git grep -l` command with its exclusions and the exact list of the files that it prints, in tasks.md section 44; section 5 of this manifest points to it.
- Candidate 4 (commit dfcde55ff): the fix of review 2. Review 3: the grep check is proved on a simulated build; 0 high, 1 medium, 0 low. M-1: the preflight cases could not fail, because at the top level the allow-list refuses both paths without `APPROVED`. Fix: cases inside an allowed folder that assert the reason "is an approved-subject file", and a proof that each fails without its `APPROVED` entry. The analyst read each other deciding check of T-CONST01-01 and -02 for the same fault and made two more of them able to fail: C-13 with an edit of docs/constitution.md, and the reason of the seed of test_sdd_release.py.
- Candidate 5 (package a5f7a0e81): the fix of review 3. Review 4 of the records head e9371c583: 0 high, 0 medium, 0 low, as the coordinator reports it. Gate 1 approved it (DEC-565).

## 11. The Gate 1 question (Vietnamese, as Stephen saw it)

Header: Gate 1 v0.42. Asked by AskUserQuestion toolu_01LK74rLYi6xY1gmdS2fL962, shown 13:44:53 +07 on 2026-12-24 and answered before 13:52 +07 (the log gives no exact time); the answer: Duyệt (Recommended) (DEC-565). The text below is the text as asked; the coordinator filled in the package commit and the review, and added the second sentence of item (1).

Gate 1 cho bản sửa đổi v0.42 (gói tại commit a5f7a0e8174be2698355bf34537200ee5a9f36ef; review độc lập: 0 lỗi nặng, 0 trung bình, 0 nhẹ). Bản này chuyển hiến chương CyberOS từ thư mục của SDD sang docs/constitution.md, như bạn đã chọn.

(1) Nội dung hiến chương không đổi một ký tự; mã CONST-SDD-001 và phiên bản 0.16 giữ nguyên. Sau khi chuyển, mọi thay đổi trong hiến chương vẫn cần bạn duyệt.

(2) Các lần duyệt Gate 1 trước vẫn đúng: mỗi lần duyệt gắn với một commit, và các commit cũ vẫn giữ hiến chương ở chỗ cũ.

(3) Không có thay đổi trong .github.

(4) Việc xây sau khi duyệt: sửa bốn chỗ còn đọc chỗ cũ (công cụ đóng gói bản phát hành, bộ cài, công cụ của lần sinh mã thử, và hướng dẫn cho agent), cùng phép thử; không đổi cơ sở dữ liệu. Gói và việc xây đi chung một PR, vì ba phép thử (hai của lần sinh mã thử, một của hướng dẫn cho agent) hỏng cho tới khi xây xong.

(5) Các quy tắc chỉ của SDD, của EVOLVE và của mọi repo vẫn nằm trong hiến chương; một bản sửa đổi sau sẽ tách chúng.

(6) Một rủi ro cũ, nay ghi thành mục mở: hộp duyệt của ứng dụng chỉ nhận ra hiến chương ở chỗ cũ. Với một dự án để hiến chương ở chỗ khác, một yêu cầu đổi hiến chương có thể đến người duyệt của dự án thay vì bạn. Ở repo này người duyệt là bạn, nên hôm nay chưa ảnh hưởng.

Bạn có duyệt không?

Options:

- Duyệt (Recommended): Lợi: hiến chương ở đúng chỗ chung trước khi EVOLVE và CHAT bắt đầu; nội dung không đổi; việc xây nhỏ.

Hại: SDD chậm thêm một PR; PR đó cần bạn duyệt vì nó đổi văn bản đã duyệt và cấu hình kiểm tra.

- Yêu cầu sửa: Lợi: bạn có thể đổi một điểm trước khi chuyển, ví dụ tách luôn quy tắc riêng của SDD.

Hại: thêm một vòng soạn và review; tách quy tắc thì phải đổi lời hiến chương, và bạn phải thông qua một phiên bản mới.

- Từ chối: Lợi: không phải chuyển gì.

Hại: trái với quyết định của bạn; hiến chương vẫn ở thư mục SDD.
