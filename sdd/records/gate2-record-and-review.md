---
id: REC-GATE2-FORMAT
title: Bootstrap record format, completed — evidence review, Gate 2 verdict, handover verification
version: 0.2 (2026-12-23; the deviations line of section 1 and the deviation rulings of section 4)
derives_from: T-BOOT-05 (bootstrap record format, drafted in sdd/records/gate1-package-and-review.md) completed by T-EVID01-04; constitution C-10, C-11, C-12, C-15, C-32, C-34, C-35, C-36, C-40; spec §6 "Gate 2 accept" row, REQ-ACC-07, REQ-J05-02…04, AC-16, AC-17, AC-19, AC-41, AC-42; tasks §15 "First Gate 2" and "Gate 2 record format"; ADR-007 §8; DEC-013, DEC-051, DEC-061, DEC-067, DEC-068, DEC-070, DEC-072, DEC-073
audience: Demo (evidence reviewer and second reviewer), Stephen Cheng (approver), the analyst session that records the entries
---

# Gate 2 by hand — record format and review

`sdd/records/gate1-package-and-review.md` (T-BOOT-05, its text unchanged) defines the bootstrap records of the first Gate 1: readiness entry, the second reviewer's review, the Gate 1 verdict. This annex adds the parts T-BOOT-05 lacked, so the first Gate 2 can be recorded by hand in `sdd/records/decisions.md` with the same rules the GUI enforces (spec §6 Gate 2 row; tasks §15 "First Gate 2"), and loaded into SDD later with its true provenance (T-SETUP01-02, AC-19):

1. the **delivery manifest** — the exact subject of the Gate 2 decision;
2. the **evidence reviewer's review record** (C-35, C-36; DEC-067, DEC-068);
3. the **own-contribution review** at Gate 2 (C-11), when the approver contributed;
4. the **Gate 2 verdict entry** (C-10, C-34);
5. the **handover verification record** (T-SETUP01-02).

A rehearsal of these records is kept in a separate annex marked **dry run** and carries no gate tokens (§6).

## 1. Delivery manifest — the exact subject

The delivery is one commit on `impl/first-wave` plus the evidence that commit was tested with. It is written once, as a dated annex `sdd/records/gate2-<package>-delivery.md`, between two markers, and never edited (a changed delivery is a new manifest, as a changed output is a new submission in the GUI, AC-17):

```
<!-- BEGIN DELIVERY MANIFEST -->
package:            <SDD-XXX-nn, …> — the work package(s) the verdict accepts
approved revision:  <Gate 1 DEC id> <40-hex subject> for each task's governing revision
delivered commit:   <40-hex> — the commit accepted; every task below is an ancestor of it
tasks:              one line per task: <T-ID> · commit <40-hex> · completion row <PRG id> · binding row <PRG id | none>
CI reports:         one line per report: <commit> · report-sha256:<64-hex> · <tests>/<passed>/<failed> (stored, ADR-007 §8)
staging reports:    one line per run: <commit> · report-sha256:<64-hex> · <counts> · <PRG id> — or "not stored" with the row that has only counts
migrations:         <files> · staging <PRG id> · main <main-schema row | not pushed>
generated scope:    changed units · coverage-inventory version checked · proof (contract, run manifest, assessment) or "not applicable"
GOD overrides:      none | <override id, rule, subject digest>
deviations:         none | (1) <what differs from the approved text or this format, its rows, and the ruling it needs, if any> (2) <…>
<!-- END DELIVERY MANIFEST -->
```

The **delivery digest** is the SHA-256 of the bytes strictly between the BEGIN line (with its newline) and the END marker — the same rule as the frozen baselines. Anyone verifies it in their own clone:

```
python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-<package>-delivery.md
```

Every report the manifest cites must be stored (`python3 sdd/tools/archive_evidence.py verify`; the records check fails on a cited digest that is not stored). Evidence that does not exist is written as missing, with the row that shows why — never reconstructed (C-17).

## 2. Evidence reviewer's review record (C-35, C-36; DEC-067, DEC-068)

**Who.** The project's evidence reviewer (Demo for the first project, DEC-067; in the GUI the designation made by S, DEC-073). Never a declared contributor or the submitter of the delivery, never the approver (REQ-ACC-07). Only the reviewer writes or edits the review; an AI may assist, but the reviewer states in his own words that he examined the subject and stands behind it (C-08, C-36).

**Where.** Posted from the reviewer's own account on the pull request or issue that carries the delivery manifest, against the manifest's commit. The analyst session records it in `sdd/records/decisions.md` (implementer sessions never write decisions, C-35), quoting it verbatim or citing its URL and the SHA-256 of its text as posted.

**Content — each item is required; a review lacking one does not count:**

| Part | What it states |
|---|---|
| Subject | the delivery manifest's path, its delivery digest as the reviewer computed it in his own clone (terminal output pasted, full digest — RV4 practice, PRG-236), and the delivered commit |
| Sections cited | for each criterion of the governing revision(s): the spec criterion (AC-nn), the deciding check in tasks.md, and the test(s) that check it, by file and test name |
| Per-criterion assessment | satisfied / not satisfied, with the rationale against the evidence: does the test really check the criterion (not just share its name)? did it pass on the delivered commit? |
| Reports bound to the commit | every report relied on, as `report-sha256:<digest>` with the commit it tested; the reviewer ran `archive_evidence.py verify` and found the digest in the manifest row of that commit |
| Generated scope (AC-42) | the coverage-inventory version checked and the changed units; when a changed unit is generated scope, the regeneration run for the delivered output and the reviewer's own assessment of its checks |
| Findings | each with id `EV<n>-nn`, severity (blocking / non-blocking), the file and section, and what would resolve it — or the explicit line `Findings: none.` per criterion group |
| Checked line | one line `Checked: <what was examined>` (DEC-070 standard) |
| Verdict of the review | `evidence review — blocking findings: <n>`; the review never accepts anything and holds no verdict (C-10, C-15) |

A review with an open blocking finding blocks Gate 2 until a corrected delivery (a new manifest) is reviewed. Resolving a finding is the approver's or the raiser's act (REQ-ACC-07), recorded with its rationale.

## 3. Own-contribution review at Gate 2 (C-11)

When the approver contributed to the delivered implementation — directing the coding agent counts (U-06 A) — another member reviews the exact delivery before the verdict, as at Gate 1 (`gate1-package-and-review.md` §4): the manifest path and digest, what was examined, findings or an explicit none. For the first project Demo holds both reviews; they may be one posted text if each part above is present and labelled. A GOD override of C-11 may stand in only once the GOD-role delivery has passed Gate 2 (DEC-051), and it is then named in the verdict.

## 4. Gate 2 verdict entry (C-10, C-34)

Only after the evidence review (and the C-11 review where required) exists for the **same** delivery digest, the approver gives the verdict in his own words; the analyst session records it as one decision-log row:

```
| DEC-nnn | <YYYY-MM-DD HH:MM +07> | **GATE 2 — <ACCEPTED\|REJECTED>. "<the approver's words>" — <approver>, designated approver of <project>.** gate:2 verdict:<accept\|reject> subject:<delivered commit, 40-hex> delivery-sha256:<64-hex> scope:<SDD-XXX-nn,…> . Delivery manifest `<path>` (<bytes> bytes between its markers). Implements: <Gate 1 DEC ids and subjects>. Evidence review: <DEC id> by <evidence reviewer>, blocking findings open: none. C-11 review: <DEC id> by <reviewer> \| not required — <why>. Generated scope (AC-42): <proof — run manifest, contract, assessment> \| not applicable against coverage inventory <version>. GOD overrides: none \| <id, rule, digest>. Deviation rulings: none \| <each deviation that the manifest or its review sends to the approver, by its number, with the approver's ruling>. Sign-off — approver: <name> (this verdict) · evidence reviewer: <name> (<review DEC id>) · second reviewer: <name> (<C-11 review DEC id> \| not required) · PM·BA: <name> · architect: <name> · designer: none separate (DEC-072) · developer: <coding agent> (tool identity, C-39; no authority). Acceptance is not deployment or a release (C-15, DEC-062). | <approver> (verdict); <analyst> (record, analyst) | <where the words were given>; <review ids> |
```

Rules:
- The tokens `gate:2 verdict:<accept|reject> subject:<40-hex>` are what `sdd/tools/status.py` reads (its fixture test fills this template and parses it). `delivery-sha256:` and `scope:` follow on the same line. Alternatives are written `\|` inside the row, as every literal pipe in a log cell is (AGENTS.md); the recorded row keeps only the alternative that applies.
- **One sign-off line per role of C-34**, each naming its holder; a role one person holds is still listed once per role. The developer line names the tool identity and carries no authority (C-08, C-39).
- The verdict is refused — not recorded — when: the subject is not the delivered commit of the manifest; the digest differs from the one the reviews cite; any criterion is unassessed or not satisfied, or a blocking finding is open (AC-16); a newer delivery manifest exists for the same scope (AC-17); the governing revision was superseded (AC-14); attribution is missing (C-09); generated scope is not stated (AC-42). The only exception is a recorded GOD override for the specific condition, named in the row (REQ-J05-04), never for actor, digest, ordering or attribution.
- Deviation rulings names each deviation that the delivery manifest or its review leaves for the approver to rule on, by its number in the manifest, and the approver's ruling in his words; `none` when no deviation waits for a ruling.
- A reject verdict uses the same row with `verdict:reject` and states what would change it.
- Every new DEC row is reflected in `sdd/records/standing.md` in the same session (status.py fails otherwise).

## 5. Handover verification record (T-SETUP01-02, AC-19)

When the bootstrap records are loaded into the SDD GUI once, the handover verifier (to be named, tasks §14) and the approver record:

| Part | What it states |
|---|---|
| Source | the ledger commit loaded (40-hex), and the SHA-256 of `decisions.md`, `progress.md`, `standing.md` and each delivery manifest at that commit |
| Loaded | counts of decisions, tasks, approvals (Gate 1 and Gate 2 verdicts), reviews, attachments and stored reports, as the GUI shows them |
| Content | for each gate verdict: subject, digest, scope, sign-offs and the reviews it cites match the log row byte for byte; for each stored report: the GUI's digest equals the manifest digest |
| Relationships | verdict → reviews → manifest → tasks → commits → reports resolve in the GUI as in the log |
| Provenance | original actors and times are kept; the loader is recorded as loader, never as author (C-09, D-018) |
| Retry | a second load of the same source changes nothing (idempotent) |
| Discrepancies | each with id `HO-nn` and resolution, or the explicit line `Discrepancies: none.` |
| Sign-off | handover verifier: <name>; approver: <name> |

Recorded as a dated annex `sdd/records/handover-verification-<date>.md` and one decision-log row by the analyst session citing the annex's SHA-256.

## 6. Dry runs

A rehearsal of §1–§4 on an existing reported-complete delivery is kept in an annex whose title and first line say **DRY RUN**. It is written from the records only (logs, git history, stored reports); evidence that does not exist is written as missing. It carries no gate tokens and no verdict, and no row in either log carries a gate token for it — `status.py` keeps reporting no Gate 2 verdict. The first rehearsal is `sdd/records/gate2-dry-run.md`; the evidence reviewer reviews it with findings or an explicit none (T-EVID01-04).
