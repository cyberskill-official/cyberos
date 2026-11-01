# Evidence Review — T-DIST01-09 (AC-DIST-01), T-DIST01-05 (AC-DIST-02), and T-DIST01-08 (operator guide)

Reviewer: Demo (demo@cyberskill.world), evidence reviewer (DEC-067)
Date: 2026-11-01

I personally examined the evidence bundle in `/Users/demo/sdd-dist01-09-evidence`, ran the SHA-256, release-signature, and secret-scan checks myself, read `guide/operator.md` from `sdd-1.0.1.tar.gz`, and stand behind this assessment.

## 1. Hashes verified (`shasum -a 256 -c SHA256SUMS` and `sdd_release.py verify`)

```text
3e2870575dc6732e1e81447ceed84e57cce8d0b1ac5e9c46828b3796ad12c296  run1/for-jay.md
aaa61a4b1691a222e97be2c04de143ce8ea90bd57712c64073d838a1b4275a89  run1/install-report.json
e365b22dce09683bbd0c677eb8b53611cb4dc4307c7ef0955f032e6b1ce941b2  run1/jay-note.md
5c814bab1c5bca7eccad9edbaf8593907547448fddedf6eca06f1c1cf87512e2  run1/question-log.md
976bda3413f8f76508107741fee71f89bced89fe6e3bfab5aa7f5326cad3256f  run1/sdd-1.0.0.tar.gz
5024657874b44b19cf38077c2ff78ac6f3a08a8b07a5c5ac6c9ef8ad59dc5e45  run1/sdd-1.0.0.tar.gz.sig
47dc8837b53beb0849eccffeb58e8e1c015424746e1a294a09e0972f31024e94  run1/step-log.md
fe87f279b884eb44d80e6a68c140940a2c1338dfd79f3293bb264676ae7d228e  run2/for-jay.md
d2fc29ff11328b4f3473c61a70e7faf9079e5e67b3becca4570119e00da4f2f6  run2/install-report.json
83964f2178e84920cbcea95f6c52749a348c745bbd9d04edf8a76551a2ab37ba  run2/jay-note.md
114704a993fb250927df24a5122383f68f17f365eee476214715007b42587ca0  run2/question-log.md
8e5865fdbe6edef18b83a58830de5886dad948ef5d2d32b20319945214ce4f76  run2/sdd-1.0.1.tar.gz
e544a8079952b7938e2117cbfd2f581b677c58612cf0b901f22370719e8c096b  run2/sdd-1.0.1.tar.gz.sig
aa73868968a0668b0fa9255a54890c51b30e5348eea59185fd0502727adbec71  run2/step-log.md
```

- `python3 sdd/tools/sdd_release.py verify --archive run2/sdd-1.0.1.tar.gz --signature run2/sdd-1.0.1.tar.gz.sig --signer app/installer/signer.pub`: `verified sdd 1.0.1 release candidate (schema 0096, 660 files)`.
- `python3 sdd/tools/archive_evidence.py verify`: `68 stored report(s) verified; 0 problem(s)` (including `report-sha256:91dbd1056d4eae7cdc2c6fd01121dc6cca6f642f7763238bb6f255b84442cdad` on `ff761fc1` for `T-DIST01-05` and `report-sha256:bfc2767db7d4322facd3b6a835810e5578e89b732643dba622e2c2a6c32dbbe9` on `b3c2e3bf` for `T-DIST01-08`).

## 2. Per-criterion assessment

- **AC-DIST-02 (spec §15; plan §6 DIST-02; T-DIST01-05): SATISFIED.**
  Both `run1/install-report.json` (`aaa61a4b...275a89`) and `run2/install-report.json` (`d2fc29ff...f2f6`) list the release version (`1.0.0` at `832c69b7`, `1.0.1` at `5d36a27d`), archive SHA-256, all file digests (`287` and `660` entries, matching `release.json` in each archive), schema version (`0096`), configuration digest (`1d996ed2...` and `d0620bf8...`), the 14 configuration field names (no values), steps, verify checks, and operator (`"Jay"`). Both pass `gitleaks dir` (`0 leaks found`) and `secretFindings()` (`[]`), and `app/tests/installer/report.test.ts` (14/14) passes with seeded-secret refusal checks.

- **AC-DIST-01 (spec §15; plan §6 DIST-01; T-DIST01-08, T-DIST01-09): SATISFIED.**
  Run 1 (`sdd 1.0.0`) rightly failed `AC-DIST-01` at `deploy` and exposed 8 guide gaps. In Run 2 (`sdd 1.0.1`, commit `5d36a27d`), all 8 guide gaps and the prebuilt `app-files/` packaging defect were fixed; Jay (IT ops, outside the development team) installed `sdd 1.0.1` onto empty Supabase project `sdd-dist01-09-run2` (`tkzbzxizfjqoeuweesim`) and Vercel project `sdd-dist01-09` from `guide/operator.md` (`sha256:7331ad2b471dedf9eaf21a79beb471dc15b2a852b1b033edbc17c81a0667074a`) with 0 observer questions and no SQL editor, database console, or hand-edited JSON, reaching a signed-in first owner (`jay@cyberskill.world` as `S`) and creating `"Jay first project"` in the GUI.
  Weighed and accepted as stated limitations of the rehearsal (`DEC-183` to `DEC-190`): (1) Stephen created the empty Supabase, Vercel, and Google Cloud projects and shared the DB password before Jay started; (2) Run 2 was Jay's second pass and reused Google Auth Platform's initial *Get started* setup, the Vercel Blob store, the Team ID, and the global CLI install from Run 1 (so those 1.0.1 guide fixes were verified by reading against the consoles rather than re-executed from scratch); and (3) Stephen observed (with 0 questions in Run 2 and `install-report.json` corroborating the run).

## 3. Findings

- **Blocking findings:** none.
- **Non-blocking findings:**
  - **EV-DIST01-01 (non-blocking, `T-DIST01-05` / `PRG-1324`):** Open item `ci-gitleaks-reports` remains open — CI's `app` job does not install `gitleaks`, so `scanReports()` in `app/tests/installer/report.test.ts` runs `gitleaks` only locally (`precheck.sh`) and runs the configured-secret check in CI. Resolve by closing `ci-gitleaks-reports` or recording its disposition before Gate 2.
  - **EV-DIST01-02 (non-blocking, `T-DIST01-08` / `docs/guide/operator.md`):** `guide/operator.md` ships inside `sdd-X.Y.Z.tar.gz`, which is only unpacked in Section 4 (`Unpack the installer`). In the rehearsal, `for-jay.md` Rule 1 told the operator how to verify the archive SHA-256 and extract `guide/operator.md` first (`tar -xzf sdd-X.Y.Z.tar.gz guide/operator.md`). Either include `guide/operator.md` alongside the archive in the release channel or state the initial extract command at the top of the release delivery instructions.
  - **EV-DIST01-03 (non-blocking, `T-DIST01-05` / `T-DIST01-09` custody):** Store the rehearsal evidence files (or their full SHA-256 manifest, along with `run1/install-report.json` and `run2/install-report.json`) under `sdd/records/evidence/dist` in the repository as `T-DIST01-09` specifies.

Checked: `/Users/demo/sdd-dist01-09-evidence/SHA256SUMS` (14/14 OK), `run1/*` and `run2/*` (`install-report.json`, `step-log.md`, `jay-note.md`, `question-log.md`, `for-jay.md`, `sdd-1.0.0.tar.gz` + `.sig`, `sdd-1.0.1.tar.gz` + `.sig`), `guide/operator.md` (`7331ad2b...74a`), `app/tests/installer/report.test.ts`, `app/tests/guide_operator.test.ts`, and stored CI reports `91dbd105...cdad` (`ff761fc1`) and `bfc2767d...bbe9` (`b3c2e3bf`).
evidence review — blocking findings: 0
