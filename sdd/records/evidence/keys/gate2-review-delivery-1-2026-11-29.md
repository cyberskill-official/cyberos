# Agent review — not a human review, not an approval, on delivery digest 8065d63031779c18bface7a8a45fcef91ac75b4ab4f4045ef845c65d541047c7

Round 3 (final confirmation) of the independent agent review of the SDD-KEYS-01 delivery. Same session and rules: read-only, git with
GIT_OPTIONAL_LOCKS=0, nothing heavy run. I hold no verdict. Rounds 1 and 2 stay below as written.

## Subject

- `sdd/records/gate2-keys01-delivery.md` at HEAD cf8d41276 (analyst/gate2-deliveries-2026-11-29), committed; the working tree holds no
  change to it.
- Digest of `git show HEAD:sdd/records/gate2-keys01-delivery.md` with the §1 rule: `8065d63031779c18bface7a8a45fcef91ac75b4ab4f4045ef845c65d541047c7 8770`.
  This is the coordinator's value.
- Only the open-findings line changed: putting round 2's open-findings line back into the HEAD file gives digest
  `c1626e4fc85a37cf7809dab8a673ddbd82a3a0336f29ebbd4cbfceafee358845 8693`, which is the digest round 2 reviewed, so no other byte between the markers changed.
  The new line adds "keys01-delivery-lows (PRG-2456: EV1-08 to EV1-14 of this delivery's review)".
- Delivered commit unchanged: ec2f1fea5e4b4131f8bf27531706c5a31a548642.

## Rows checked against the manifest

| Row | Result |
|---|---|
| PRG-2453 | matches the CI line: commit ec2f1fea5, run 46178406897, report-sha256 d7071106…e7fe, 2330/2302/0, 28 skipped |
| PRG-2454 | `resolves:audit-keys-cap-fix`, citing 955889e23 with 0121 (PRG-2308) and 4b30b0a0e, b9e475887 with 0134 (PRG-2363). `python3 sdd/tools/status.py`: audit-keys-cap-fix is no longer listed open; 0 failure(s) |
| PRG-2456 | names this manifest, digest 8065d630…47c7, 8770 bytes, commit ec2f1fea5, and opens `keys01-delivery-lows` for EV1-08 to EV1-14 (status.py lists it open since PRG-2456), as the open-findings line says. But it also says this review "is stored unchanged as sdd/records/evidence/keys/gate2-review-delivery-1-2026-11-29.md", and that file is not in HEAD or the working tree (EV3-01) |

`python3 sdd/tools/archive_evidence.py verify` → `98 stored report(s) verified; 0 problem(s)`.

## Findings: final state

| Id | Severity | State |
|---|---|---|
| EV1-01 | medium | closed (PRG-2454; status.py no longer lists it) |
| EV1-02 | medium | closed |
| EV1-03 | medium | closed (remote suite at ec2f1fea5, PRG-2451) |
| EV1-04 to EV1-07 | low | closed |
| EV1-08 to EV1-14 | low | open, carried in keys01-delivery-lows (PRG-2456) to the 2026-12 monthly review |
| EV2-01 | low | closed (the item is named in the open-findings line) |

- **EV3-01** — non-blocking; agent severity **medium** (a record that states something the files do not show; C-17). The place is
  `sdd/records/progress.md` PRG-2456 (row 1074): it says this review "is stored unchanged as
  sdd/records/evidence/keys/gate2-review-delivery-1-2026-11-29.md", but `ls` and `git ls-tree HEAD` find no such file. The
  delivery itself is not affected. To resolve, commit this review's final text, unchanged, at that path on this branch before the
  verdict and before the branch's pull request merges, so the row becomes true. PRG-2455 makes the same kind of claim for
  `sdd/records/evidence/ver/gate2-review-delivery-2-2026-11-29.md`, which is also absent. That belongs to SDD-VER-01's review and is
  named here only because it is the same fault.

Findings at high: none. Findings at medium: EV3-01 only, a records fault that one commit of the file resolves; the manifest and the
code need no change.

## Per-criterion assessments the owner can adopt (final)

"Passed at": CI is the stored CI report at ec2f1fea5 (d7071106…, PRG-2453). Remote is the stored remote suite at ec2f1fea5 (bd8e736e…,
PRG-2451), against the guarded database at 0138.

| Criterion | Deciding check | Tests (file) | Passed at | Assessment |
|---|---|---|---|---|
| AC-KEY-01 | plan KEY-01 (T-KEYS01-02, -03) | provider_keys, api/keys, api/keys_authority, ui/keys_admin; e2e keys smoke | ec2f1fea5: CI, remote, e2e (PRG-2448) | satisfied |
| AC-KEY-02 | plan KEY-02 (T-KEYS01-05) | api/cloud_requests, inference_keys | ec2f1fea5: CI and remote | satisfied (stub provider) |
| AC-KEY-03 | plan KEY-03 (T-KEYS01-01, -06, -07) | api/keys_never_returned, keys_scan, keys_export_denylist, installer/restore_keys, installer/backup, provider_keys, api/admission_end; test_sdd_release.py | ec2f1fea5: CI and remote (Python in sdd gate run 46178406897) | satisfied |
| AC-KEY-04 | plan KEY-04 (T-KEYS01-05) | api/cloud_requests | ec2f1fea5: CI and remote | satisfied (EV1-09 low) |
| AC-73 | plan 73 (T-KEYS01-01, -03) | value_sets, ui/keys, ui/keys_admin, api/keys, keys_crypto, api/keys_authority, installer/keys, provider_keys, inference_keys; e2e keys smoke | ec2f1fea5: CI, remote, e2e | satisfied |
| AC-74 | plan 74 (T-KEYS01-02, -05, -06) | api/keys_authority, api/admission_end, inference_keys, api/cloud_requests, ui/keys_admin, audit4_races | ec2f1fea5: CI and remote (audit4_races 20/20 remote only) | satisfied (EV1-08 low) |
| AC-75 | plan 75 (T-KEYS01-04) | api/admin_profiles, cloud_jobs, provider_adapter, api/cloud_requests | ec2f1fea5: CI and remote | satisfied (stub provider) |
| AC-07 (v0.16 sent-request part) | plan 07 | api/cloud_spend, cloud_jobs, context_allowance | ec2f1fea5: CI and remote (cloud_spend 13/13 both) | satisfied |
| AC-57 (v0.16 restatement) | plan 57; T-KEYS01-04/-05 "still pass" | cloud_jobs, ui/ai_paused, connector pause tests | ec2f1fea5: CI and remote | satisfied (EV1-10 text) |
| AC-03 (T-KEYS01-06 part) | plan 03 | api/admission_end, ui/first_arrival; e2e walk-first-arrival | ec2f1fea5: CI, remote, e2e | satisfied |
| REQ-KEY-08 / REQ-DIST-13 guide part | T-KEYS01-08 | guide_operator, guide_org_admin; round 1's read | ec2f1fea5: CI and remote | satisfied (EV1-12 to EV1-14 low) |

A real provider and the hosting cron are unverified in practice only. T-KEYS01-09 is outside this Gate 2.

Checked: the manifest at HEAD cf8d41276 (digest 8065d630…47c7, 8770 bytes) and that only its open-findings line differs from the
round-2 digest c1626e4f…8845; PRG-2453 to PRG-2460, chiefly PRG-2453, PRG-2454 and PRG-2456, against the manifest; `status.py`
(the audit's cap-fix item is not open; the lows item of this delivery, keys01-delivery-lows, is open; 0 failures); archive_evidence
verify; whether the review file that PRG-2456 cites exists (`ls`, `git ls-tree HEAD`). Not re-examined: everything rounds 1 and 2
checked that did not change.

evidence review — blocking findings: 0

Note: one sentence of the "Checked:" line above was reworded so that the repository's secret scanner does not flag it (a false
positive of its generic-api-key rule). No finding, assessment or digest changed.

---

# Round 2 (kept as written)

# Agent review — not a human review, not an approval, on delivery digest c1626e4fc85a37cf7809dab8a673ddbd82a3a0336f29ebbd4cbfceafee358845

Round 2 of the independent agent review (C-37; C-32 one-person mode; DEC-327) of the Gate 2 delivery of SDD-KEYS-01. Same
reviewer session as round 1, same rules: read-only, git with GIT_OPTIONAL_LOCKS=0, no vitest, precheck, e2e or database run. I
hold no verdict. Round 1 stays below, unchanged.

## Subject

- Manifest: `sdd/records/gate2-keys01-delivery.md`, working tree, still uncommitted; branch analyst/gate2-deliveries-2026-11-29 at
  15cff6ffb (merge of impl/first-wave 18235ae38, PR #605).
- Digest, same command as §1:

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-keys01-delivery.md
c1626e4fc85a37cf7809dab8a673ddbd82a3a0336f29ebbd4cbfceafee358845 8693
```

  This is the coordinator's value. Delivered commit unchanged: ec2f1fea5e4b4131f8bf27531706c5a31a548642.

## Changed lines checked

| Line | Result | Evidence |
|---|---|---|
| preamble | correct | "Every test set cited as this delivery's evidence ran at the delivered commit (DEC-328, rule 2)": the unit suite (CI), the e2e set (PRG-2448) and the remote suite (PRG-2451) all ran at ec2f1fea5; the three earlier staging lines are labelled as push history |
| tasks, T-KEYS01-03 | correct | the parenthesis matches 0115 and PRG-2262 |
| follow-up commits | correct | #580 now names f1706dfa6, 37cc2e884 and 9b3f92047; #587 names 2706f1558 with what it tests (PRG-2320); the rest is as in round 1 |
| CI reports | correct, row to come | report and digest as in round 1; the MANIFEST row is now committed (418cf02cb); `grep d7071106 sdd/records/progress.md` finds no row yet, so PRG-2453 is still to be written (same commit as the manifest, as stated; not counted) |
| e2e evidence | correct | `shasum -a 256 sdd/records/evidence/e2e/ec2f1fea5…/SHA256SUMS` = 6007b4c4…f086; the file has 219 entries and `shasum -a 256 -c SHA256SUMS` passes all 219; run.json: commit ec2f1fea5, dirty [], mode local, status passed, 41 specs all passed (the keys smoke, walk-first-arrival and walk-main among them); 108 `*.a11y.json` files; PRG-2448 says the same |
| staging reports, new first line | correct | `shasum -a 256 sdd/records/evidence/staging/ec2f1fea5…/vitest.json` = bd8e736e…cb22; numTotalTests 2330, passed 2315, failed 0, pending 15, success true; tests/audit4_races.test.ts 20 passed, cloud_spend 13, and every keys file of round 1's table passed; evidence MANIFEST row (line 109) with PRG-2451; PRG-2451: commit ec2f1fea5, report-sha256 the same, staging at 0138 with no push |
| staging reports, c06111f1f | correct | the "after its push" note matches PRG-2416/PRG-2417 |
| generated scope | correct | EV1-02's corrected line, word for word |
| agent reviews | correct | EV1-06's corrected clause, word for word |
| open findings | true once PRG-2454 exists; incomplete once the new item exists | `python3 sdd/tools/status.py` today still lists `audit-keys-cap-fix open since PRG-2313`; with PRG-2454's `resolves:` after it, the item closes and "none medium or higher" holds. The lows list does not name the item the coordinator will open for EV1-08 to EV1-14 (EV2-01) |
| all other lines | unchanged from round 1 | — |

`python3 sdd/tools/archive_evidence.py verify` → `98 stored report(s) verified; 0 problem(s)`. status.py: 0 failure(s).

## State of the round-1 findings

| Id | Severity | State | How |
|---|---|---|---|
| EV1-01 | medium | partly closed | the manifest line is right; closed when PRG-2454 (resolves:audit-keys-cap-fix) is committed with the manifest. Until then status.py shows it open |
| EV1-02 | medium | closed | corrected line in |
| EV1-03 | medium | closed | option (b): the remote suite ran at ec2f1fea5 (PRG-2451, report bd8e736e…), preamble corrected |
| EV1-04 | low | closed | corrected text in |
| EV1-05 | low | closed | corrected text in |
| EV1-06 | low | closed | corrected clause in |
| EV1-07 | low | closed | parenthesis in |
| EV1-08 to EV1-14 | low | open | to the 2026-12 monthly review under one item, as the coordinator says (not yet written) |

### New finding

- **EV2-01** — non-blocking; low. Manifest line "open findings". It lists the lows open to the monthly review by item, but not the
  item that will hold EV1-08 to EV1-14 from this review. Resolve: add that item's id and row to the list before the commit, e.g.
  "…, audit-hardening-notes, <item> (PRG-2454 or the row that opens it); profile-add-guide-line is due before the freeze".

Findings at high or medium: none, provided PRG-2454 is in the manifest's commit (EV1-01).

## Per-criterion assessments the owner can adopt (round 2)

"Passed at": CI = the stored CI report at ec2f1fea5 (d7071106…); remote = the stored remote suite at ec2f1fea5 (bd8e736e…, PRG-2451),
which ran every listed file against the guarded database at migration 0138, tests/audit4_races.test.ts included.

| Criterion | Deciding check | Tests (file) | Passed at | Assessment |
|---|---|---|---|---|
| AC-KEY-01 | plan KEY-01 (T-KEYS01-02, -03) | provider_keys, api/keys, api/keys_authority, ui/keys_admin | ec2f1fea5: CI and remote | satisfied |
| AC-KEY-02 | plan KEY-02 (T-KEYS01-05) | api/cloud_requests, inference_keys | ec2f1fea5: CI and remote | satisfied (stub provider) |
| AC-KEY-03 | plan KEY-03 (T-KEYS01-01, -06, -07) | api/keys_never_returned, keys_scan, keys_export_denylist, installer/restore_keys, installer/backup, provider_keys, api/admission_end; test_sdd_release.py | ec2f1fea5: CI and remote (Python in sdd gate run 46178406897) | satisfied |
| AC-KEY-04 | plan KEY-04 (T-KEYS01-05) | api/cloud_requests | ec2f1fea5: CI and remote | satisfied (EV1-09 low) |
| AC-73 | plan 73 (T-KEYS01-01, -03) | value_sets, ui/keys, ui/keys_admin, api/keys, keys_crypto, api/keys_authority, installer/keys, provider_keys, inference_keys | ec2f1fea5: CI and remote | satisfied |
| AC-74 | plan 74 (T-KEYS01-02, -05, -06) | api/keys_authority, api/admission_end, inference_keys, api/cloud_requests, ui/keys_admin, audit4_races | ec2f1fea5: CI and remote (audit4_races 20/20 remote only) | satisfied (EV1-08 low) |
| AC-75 | plan 75 (T-KEYS01-04) | api/admin_profiles, cloud_jobs, provider_adapter, api/cloud_requests | ec2f1fea5: CI and remote | satisfied (stub provider) |
| AC-07 (v0.16 sent-request part) | plan 07 | api/cloud_spend, cloud_jobs, context_allowance | ec2f1fea5: CI and remote (cloud_spend 13/13 both) | satisfied |
| AC-57 (v0.16 restatement) | plan 57; T-KEYS01-04/-05 "still pass" | cloud_jobs, ui/ai_paused, connector pause tests | ec2f1fea5: CI and remote | satisfied (EV1-10 text) |
| AC-03 (T-KEYS01-06 part) | plan 03 | api/admission_end, ui/first_arrival | ec2f1fea5: CI and remote | satisfied |
| REQ-KEY-08 / REQ-DIST-13 guide part | T-KEYS01-08 | guide_operator, guide_org_admin; round 1's read | ec2f1fea5: CI and remote | satisfied (EV1-12 to EV1-14 low) |

The e2e set at ec2f1fea5 (41/41, PRG-2448) adds the keys smoke (frame link, screen structure and wording, save and remove one's own
key) to AC-KEY-01, AC-73 and the T-KEYS01-03 check. A real provider and the hosting cron remain unverified in practice only
(T-KEYS01-09 is outside this Gate 2).

Checked: the manifest at digest c1626e4f… (8693 bytes), every line against round 1 and the changed lines against git and the
records; the stored remote report at ec2f1fea5 (SHA-256, totals, per-file status, audit4_races), its evidence MANIFEST row and
PRG-2451; the e2e folder at ec2f1fea5 (SHA256SUMS digest, `shasum -c` over its 219 entries, run.json, 108 accessibility reports)
and PRG-2448 to PRG-2452; the CI MANIFEST row in 418cf02cb; archive_evidence verify; status.py open items. Not examined: PRG-2453
and PRG-2454, which are not written yet.

evidence review — blocking findings: 0

---

# Round 1 (kept as written)

# Agent review — not a human review, not an approval

Independent agent review (C-37; C-32 one-person mode; DEC-327) of the Gate 2 delivery of SDD-KEYS-01, in the form of
`sdd/records/gate2-record-and-review.md` §2. Reviewer: a Claude agent session (Opus) that did not write or deliver this work.
I hold no verdict: this review accepts nothing (C-10, C-15). The owner's verdict and criterion assessments are his.
Read-only: no file in the repository was changed, no branch switched, nothing pushed; no vitest, precheck, e2e or database run.
Git was run with GIT_OPTIONAL_LOCKS=0; code and tests were read with `git show ec2f1fea5:<path>`.

## Subject

- Manifest: `sdd/records/gate2-keys01-delivery.md` (working tree, not committed), 8488 bytes.
- Delivery digest, computed with the one-line command of gate2-record-and-review.md §1:

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-keys01-delivery.md
9e3fb2984dd50ca54e55169cb60162ce230cc85c140e47d591fe00e4d9cf2aa0 7718
```

  Equal to the expected digest and length. Any correction below changes the bytes and so the digest; the verdict must then
  name the new digest.
- Delivered commit: `ec2f1fea5e4b4131f8bf27531706c5a31a548642` (merge of PR #602 on impl/first-wave; `git rev-parse ec2f1fea5:app`
  = `23e589775a5aed6b07b3b1a4e16b647b660867df`, as the manifest says).

### Manifest line by line

| Line | Result | Evidence |
|---|---|---|
| package | correct | tasks v0.21 §27 at ec2f1fea5; phase close excludes T-KEYS01-09 |
| approved revision | correct | DEC-306 subject bc929d91…; DEC-326 subject 31bee1e3…, scope includes SDD-KEYS-01; both commits are ancestors of ec2f1fea5 |
| delivered commit | correct | merge of #602; app tree as stated; CI run 46178406897 head_branch impl/first-wave, head_sha ec2f1fea5 (GitHub API) |
| tasks (8 lines) | correct | each commit exists, `git merge-base --is-ancestor <c> ec2f1fea5` true for all; subjects carry the task id; completion rows PRG-2260/62/70/66/68/64/72/74 and binding rows PRG-2261/63/71/67/69/65/73/75 name these commits. Files compared with §27: T-KEYS01-03's planned migration (tasks v0.21 restatement) is in 0115, committed by T-KEYS01-02 (deviation recorded in PRG-2262; see EV1-07); other deviations are recorded in PRG-2264, -2266, -2268, -2270, -2272 |
| follow-up commits | partly wrong | PR #580: three app commits follow the tasks, not two (EV1-04); PR #587: its one commit is not "the race tests of the security audit" (EV1-05). PR #585, #590, #596, #600: commits, migrations and rows correct (`git log $m^1..$m^2`); #590 also holds f9cb863a1 (schema snapshot), not named, harmless |
| CI reports | correct | `shasum -a 256 …/ci/ec2f1fea5…/vitest.json` = d7071106…e7fe; numTotalTests 2330, passed 2302, failed 0, pending 28, success true; run 46178406897 conclusion success (API). PRG-2451 absent (not counted, as instructed) |
| e2e evidence | not verifiable here | the evidence folder for ec2f1fea5 is not on this branch (`ls sdd/records/evidence/e2e` has no such folder); PRG-2448 is in an unmerged pull request |
| staging reports (3) | correct | SHA-256 of each stored file equals the line; totals 2325/2310/0 (15 pending), 2185/2170/0 (15), 1983/1968/0 (15), success true; PRG-2417 (0138, commit c06111f1f), PRG-2403 (0135, 7809e8dd0, after PRG-2402's push), PRG-2351 (0121, b4c28f0ec, after PRG-2350's push). PRG-2449's fact holds: `git diff --stat c06111f1f ec2f1fea5 -- app/supabase app/src/app/api app/src/domain app/installer` prints nothing |
| migrations | correct | each file's SHA-256 at ec2f1fea5 equals the line; each file's last change is an ancestor of the commit its staging push ran from (0113–0119 ≤ f4371d06e, PRG-2318; 0121 ≤ 11d88a87a, PRG-2350; 0134, 0135 ≤ 7809e8dd0, PRG-2402; 0138 ≤ c06111f1f, PRG-2416); 0138 is the last migration at ec2f1fea5. "pilot not pushed · main not pushed": from the records only |
| generated scope | wrong (incomplete) | no inventory version, no conclusion, unit list misses units the delivery changed (EV1-02) |
| security audit | correct as far as the records go | PRG-2313 (run-1, report outside the repository, not examined), DEC-315, DEC-318, DEC-323, PRG-2364 (0135); audit-hardening-notes open (PRG-2314), audit-shell-address-lead open (PRG-2313, SDD-APPS-01). But the audit medium's item still reads open (EV1-01) |
| agent reviews | ids correct; last clause inexact | each id is an issue comment on the named PR, by zintaen (API: issue_url, created_at, body length 7754 to 24541). #580's was posted on Stephen's per-PR word that DEC-319 records; the others under DEC-319/DEC-322. At #585's merged head a pre-existing medium of this package was open (EV1-06) |
| decided exceptions | correct | PRG-2409; DEC-311 and the push rows |
| not verified | correct | no test calls a real provider (stub on 127.0.0.1, synthetic keys) |
| open findings | wrong as to the records | status.py lists audit-keys-cap-fix (the audit medium) open (EV1-01); the low items listed are open in status.py |
| outside this verdict, GOD overrides | correct | C-32 one-person mode names C-11 and the evidence reviewer's parts of C-12, C-35, C-36, C-40 |

Preamble (outside the digest): "for the remote suite, at a commit from which no database, route, domain or installer file
differs (DEC-328, rule 2)" — DEC-328 rule 2 does not allow that substitution (EV1-03).

### Findings (subject)

- **EV1-01** — non-blocking; agent severity **medium**. `sdd/records/progress.md` PRG-2308 (row 926) and PRG-2313 (row 931);
  manifest line "open findings". PRG-2308 carries `resolves:audit-keys-cap-fix`, but the item is opened later, by PRG-2313's
  `pending:audit-keys-cap-fix`; status.py processes tokens in row order, so `python3 sdd/tools/status.py` lists
  `audit-keys-cap-fix open 0d since PRG-2313`. The audit's medium finding is fixed in the code (0121; with 0134 and 0138), and
  standing.md says done, but the records show it open, so "none medium or higher" is not what the records say. Resolve: an
  analyst row with `resolves:audit-keys-cap-fix` citing 955889e23 (0121, PRG-2308) and 4b30b0a0e/b9e475887 (0134, PRG-2363),
  committed before the verdict.
- **EV1-02** — non-blocking; agent severity **medium**. Manifest line "generated scope". The §1 format requires the changed
  units, the coverage-inventory version checked and the proof or "not applicable"; the line has neither version nor conclusion,
  and its unit list omits app/src/domain/{export.ts,membership.ts}, app/src/app/api/v1/admin/users, app/src/app/page.tsx,
  app/src/app/projects/[projectId]/discovery, app/src/ui, app/src/config, app/e2e, the rest of app/installer (backup, restore-export,
  cli, config, diagnostics), sdd/tools (sdd_release.py, test_sdd_release.py), app/vercel.json, app/.env.example and
  sdd/plan/ops/runbook.md (from `git show --name-only` of every commit the manifest lists). The inventory is
  `sdd/records/coverage-inventory-v3.md` (sha256 4ee2f01d…a2a1); its only generated or transitional unit is the draft slice
  (drafts.ts, the drafts routes and pages, 0001's draft tables), which no commit of this delivery touches. Corrected line:

  ```
  generated scope:    not applicable · coverage inventory v3 (sdd/records/coverage-inventory-v3.md, sha256:4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1) checked · changed units app/supabase (migrations 0113-0119, 0121, 0134, 0135, 0138; schema.snapshot.sql), app/src/domain (keys.ts, inference.ts, providers/, export.ts, membership.ts), app/src/app (admin, keys, page.tsx, projects/[projectId]/discovery, api/v1/{keys,admin/profiles,admin/users,inference,cron/inference}), app/src/ui, app/src/config, app/installer, app/tests, app/e2e, sdd/tools, docs/guide, and outside v3's units app/vercel.json, app/.env.example, sdd/plan/ops/runbook.md · none is demonstrated or transitional generated scope (the draft slice is untouched), so no regeneration proof applies
  ```
- **EV1-03** — non-blocking; agent severity **medium**. Manifest preamble (line 3), against DEC-328 (2) and
  `docs/guide/agent.md` line 24: "Before a package is offered to Gate 2 its full test sets pass on the final head: the unit
  suite, the whole end-to-end set in one run, and the remote suite where it has migrations." The remote suite ran at
  c06111f1f, not at ec2f1fea5; the manifest cites DEC-328 rule 2 for an equivalence the rule does not contain. In substance the
  equivalence holds for this package (no file under app/supabase, app/src/app/api, app/src/domain or app/installer differs; the
  19 app files that differ are UI, e2e and non-key tests). Resolve either way: (a) reword before commit — "Every test set cited
  ran at the delivered commit except the remote suite, which ran at c06111f1f, from which no file under app/supabase,
  app/src/app/api, app/src/domain or app/installer differs (PRG-2449); DEC-328 rule 2 asks for it on the final head, a deviation
  the verdict names" — and the owner accepts the deviation in the verdict; or (b) run the remote suite at ec2f1fea5 and cite it.
- **EV1-04** — non-blocking; low. "follow-up commits", PR #580. `git log f4371d06e^1..f4371d06e^2` shows f1706dfa6, 37cc2e884
  and 9b3f92047 after the task commits; 9b3f92047 pins the AES-GCM tag length in keys.ts and installer/keys.mjs (reviewed in
  comment 7225748202). Corrected text: "PR #580 merge f4371d06e93a34032e90ed41727271bec92b0180 (head 36760cff5032abb8cbbe162c2d15b0a00e760a2b;
  the eight task commits, the review-fix commits f1706dfa6 (migration 0119) and 37cc2e884, and 9b3f92047 (AES-GCM tag length
  pinned); PRG-2276, PRG-2278)".
- **EV1-05** — non-blocking; low. "follow-up commits", PR #587. Its only code commit 2706f1558 adds real-database races for
  0119's locks (the #580 review's H1), per its subject, PRG-2320 and comment 7233212567; the security audit's race (a grant
  against an admission end) is 5c8996884 in #590. Corrected text: "PR #587 merge b4c28f0ec83864555971ee600a2d7a58eebd11d6:
  2706f15583fd2142dbe096a56da92b8077f71f57 (real-database races for 0119's locks: a member key save against an admission end
  and a withdrawal, both orders; PRG-2320)".
- **EV1-06** — non-blocking; low. "agent reviews", last clause. Comment 7228715623 ends: no finding of medium or higher open
  "against this pull request on cef7e37b9. Finding 1 remains a pre-existing medium finding, recorded as cloud-failed-job-spend".
  Corrected clause: "nothing of medium or higher open against any merged head; at #585's merge one pre-existing medium of this
  package was open as cloud-failed-job-spend (PRG-2309), fixed by DEC-323 in #590 (PRG-2363)".
- **EV1-07** — non-blocking; low. "tasks", T-KEYS01-03. The task's file list (tasks v0.21) names "one migration, the screen's
  read function"; it is `my_provider_keys_view` and `member_keys_offered` in 0115, committed by 0ed950638 (T-KEYS01-02), not by
  b04ac4ae1. Recorded as a deviation in PRG-2262; the line is not wrong. Resolve (optional): append "(its read functions in 0115,
  PRG-2262)".

## Sections cited and per-criterion assessment

Governing text at ec2f1fea5: spec v0.16 §15 and §19, plan v0.21 §6, tasks v0.21 §27, ADR-010 (amended by v0.24),
`sdd/plan/ops/revision-v0.24.md`. Stored reports: CI `sdd/records/evidence/ci/ec2f1fea5…/vitest.json` (every file below passed
there, 0 failed, unless noted) and staging `sdd/records/evidence/staging/c06111f1f…/vitest.json` (same files passed;
`tests/audit4_races.test.ts` 20/20 runs only there, skipped in CI). Code and SQL read: migrations 0113–0119, 0121, 0134, 0135,
0138 and the final function bodies in `app/supabase/schema.snapshot.sql`; `app/src/domain/keys.ts`, `providers/{index,anthropic,registry}.ts`;
`app/installer/keys.mjs`, `config.mjs`; the key, profile, admission, inference and cron routes; `app/src/app/keys/*`,
`AdminActions.tsx`.

**AC-KEY-01** — "While member keys are not allowed for a profile, a member's attempt to save or use a key for it is refused and
stores nothing; allowing them is recorded as S's decision naming the profile and the unchecked provider settings." Deciding
check: plan row KEY-01 (with v0.21's note that a request cannot meet the refusal). Tests: tests/provider_keys.test.ts "while
member keys are not allowed for a profile, a member's save is refused member_keys_not_allowed and nothing is stored";
tests/api/keys.test.ts "where member keys are not allowed, saving is refused member_keys_not_allowed (403) and nothing is
stored"; tests/api/keys_authority.test.ts "allowing is S's installation decision naming the profile, actor, time and the
statement's SHA-256; a member may then save", "allowing without the statement's current SHA-256 is refused 422";
tests/ui/keys_admin.test.ts "allowing shows the statement first, then the confirmation…", "the AI tab shows S the server's
statement before the Allow control". Real check: save_provider_key (0119) reads member_keys_allowed under the profile lock and
returns before any insert; set_member_keys records method, profile, actor, statement_sha256; cloud_key_choice reads member keys
only while allowed. Passed. **Satisfied.**

**AC-KEY-02** — member key used, reserves nothing, source and usage recorded; no member key → organization key under the cap;
neither → refused unavailable, manual work continues. Deciding check: row KEY-02. Tests: tests/api/cloud_requests.test.ts "member
keys allowed and saved: the member's request goes with that member's key, reserves nothing, records source and usage", "a member
without a key uses the organization's key under the cap…refused cap when the cap cannot cover it", "neither key: refused
key_unavailable at creation, and manual work continues (the draft saves)"; tests/inference_keys.test.ts "unchanged, the result is
stored and a member key's reported usage kept for reporting". Real check: stub headers captured (`x-api-key`), allowance rows read;
create_inference_request reserves only when the source is not member. Passed. **Satisfied** (stub provider; real provider unverified, T-KEYS01-09).

**AC-KEY-03** — never returned by any screen or API answer; absent from exports, bundles, archives, diagnostics and logs
(scanned); a member's key gone after their admission ends. Deciding check: row KEY-03; T-KEYS01-01/-06/-07. Tests:
tests/api/keys_never_returned.test.ts (3 tests, member, S and GOD holder); tests/keys_scan.test.ts "no answer, copy, report,
diagnostics, journal, table or log line holds either key in any form", "none holds a stored ciphertext or the key-encryption key",
"the key routes' request_log responses hold only the slot's state and time"; tests/keys_export_denylist.test.ts (16: six builders,
seeded-leak self-tests, source check); tests/installer/restore_keys.test.ts (4); tests/installer/backup.test.ts "seeded keys: no
provider_keys file or fingerprint entry; the restore's key table is empty"; tests/provider_keys.test.ts custody tests;
tests/api/admission_end.test.ts "records the decision; … ends memberships, GOD, devices, requests and keys" and the four refusal
cases. The release build part is sdd/tools/test_sdd_release.py, run by the sdd gate workflow (sdd-gate.yml line 352) in run
46178406897 (success), not in a stored report. Real check: the scan captures console output for the file and searches plain,
base64, base64url, hex and URL forms; export_excluded_tables() is the one list read by export_snapshot, backup and restore.
Passed. **Satisfied.**

**AC-KEY-04** — a request never uses another member's key; a key never makes available a provider or model that is not an
enabled catalog profile. Deciding check: row KEY-04. Tests: tests/api/cloud_requests.test.ts "member B never uses member A's key…",
"a request names a profile, never a key, provider, model or endpoint: extra fields are ignored; a disabled or unselected profile
is refused whatever keys exist". Real check: cloud_key_choice filters `owner_user = p_user`; the job's key_id is fixed at creation;
the route takes no key, provider, model or endpoint. Passed. **Satisfied** (see EV1-09 on "seeded both").

**AC-73** — each key state loaded from the server on both screens; each event recorded with actor, profile, time, source, no key
material; a refused key action names its state in a code. Deciding check: row 73 (with KEY-03). Tests: tests/value_sets.test.ts
(keys declarations equal the check constraints); tests/ui/keys.test.ts "none, saved, invalid and removed (with its cause, in the
history), each read again after the change; never a key"; tests/ui/keys_admin.test.ts "none, saved, invalid and removed (with its
cause), never a key or a ciphertext"; tests/api/keys.test.ts "each event writes one entry naming actor, profile, time and source";
tests/keys_crypto.test.ts "without CURRENT there are none, and every key action answers key_unavailable…", "the application keeps
serving with a malformed one"; tests/api/keys_authority.test.ts "without a key-encryption key every key action answers
key_unavailable (503)…; the rest serves"; tests/installer/keys.test.ts (rotate, reset with both causes); tests/provider_keys.test.ts
"a ciphertext moved to another row fails to decrypt; a row under an unconfigured version answers key_unavailable; neither is
removed"; tests/inference_keys.test.ts "the routes' resolver answers key_unavailable: the job ends refused key_unavailable and the key
row is not removed". Passed. **Satisfied.**

**AC-74** — only S manages the organization key, the permission and one member's removal; member, approver, GOD holder,
unadmitted refused through GUI and direct request, nothing stored; withdrawal removes every member key in the same change; a
request whose chosen key is removed, replaced, withdrawn or invalid ends refused (or failed on a provider's rejection) with its code,
never moved. Deciding check: row 74 (with the v0.21 settlement clause). Tests: tests/api/keys_authority.test.ts (15: four roles ×
organization key and permission; withdrawal in one change); tests/api/admission_end.test.ts "S removes one member's key … anyone else
is refused not_owner"; tests/inference_keys.test.ts (18: requester_not_member, removed, replaced, withdrawn, invalid, at send, at
result and at failure); tests/api/cloud_requests.test.ts "401 marks the member's chosen key invalid … no other source is tried",
"403 is not a key failure"; tests/ui/keys_admin.test.ts "a member is refused the AI tab's key view"; tests/audit4_races.test.ts (staging
only, 20/20: saves against an admission end and a withdrawal). Real check: cloud_job_refusal's order (requester, REQ-AI-13, row,
permission, invalid) is read at cloud_claim, cloud_result and cloud_fail; replacement deletes the old row so the job's key_id is gone.
Passed. **Satisfied** (S's removal of one member key is tested for a member, the key's owner and an unadmitted user, not for an
approver or a GOD holder: EV1-08).

**AC-75** — S adds a cloud profile with evaluation record and estimate above zero, refused without one, disabled, stored paid with
it (DEC-318); non-HTTPS or off-host endpoint refused; sent by the server to the profile's endpoint with the chosen key, never to a
workstation; request, key source and usage recorded. Deciding check: row 75 with the stub. Tests: tests/api/admin_profiles.test.ts (8,
including "a cloud entry without an estimated cost per request above zero is refused estimate_required (DEC-318)" and the row read
back `paid: true, est_cost_usd: "0.0500"`); tests/cloud_jobs.test.ts (12: never offered to a connector, device_id null, lease 180 s,
result validated as a workstation's); tests/provider_adapter.test.ts (12, including "without a test endpoint the profile's endpoint is
the destination, checked again", fetch spy URL https://api.anthropic.com/v1/messages, redirect "error"); tests/api/cloud_requests.test.ts
DEC-318 case. Passed. **Satisfied** (stub; a real provider and the hosting cron untested: below).

**AC-07, as restated by v0.16 for a request the server sent on the organization's key** — counts at its estimate unless the provider
refused it with an error or it never reached the provider; a request sent again reserves again. Deciding check: row 07 (tests/api/cloud_spend,
tests/cloud_jobs). Tests: tests/api/cloud_spend.test.ts (13: always-invalid answers stopped by the cap; provider error releases, tool
call and timeout settle; stored and refused-at-result settle; lapsed lease settles and the resend reserves or is refused cap; cancel and
admission end settle a held job; member keys reserve nothing; charged reasons pinned to the sender's list; connection refused, name not
resolved, TLS check failed release; timeout, reset after the request arrived and a refused redirect settle; AggregateError rule);
tests/context_allowance.test.ts (AC-07 base cases). Real check: cloud_failure_charged lists exactly invalid_output, tool_call_output,
provider_timeout, provider_unreachable; settle_job_reservation keeps amount_usd (the estimate) for a paid profile; NOT_SENT_CODES and
notSent() in providers/index.ts. The TLS case ran in CI (13 passed, 0 skipped). Passed. **Satisfied.**

**AC-57, as restated by v0.16** — a result for a handed-out request after a pause is refused, stores nothing, ends refused paused,
and its reservation, for a server-sent organization-key request, follows AC-07. Deciding check: row 57 and the "AC-57's tests still
pass" clauses of T-KEYS01-04/-05. Tests: tests/cloud_jobs.test.ts "REQ-AI-13 at the result: paused after the claim, the result stores
nothing and ends refused; the provider answered, so its reservation is settled (DEC-323)", "REQ-AI-13 at hand-out: a disabled profile's
queued job is ended, never claimed"; tests/ui/ai_paused.test.ts (6); the connector pause tests in the CI report (all passed). Passed.
**Satisfied** (see EV1-10 on a failure report).

**AC-03 (T-KEYS01-06's part: removal changes future access, attribution intact)** — tests/api/admission_end.test.ts (drafts.created_by
unchanged; listed again as waiting; admitted again only by admit_user); tests/ui/first_arrival.test.ts (waiting statement). Passed.
**Satisfied.**

**REQ-KEY-08 and REQ-DIST-13, guide part (T-KEYS01-08)** — tests/guide_operator.test.ts "the operator guide covers the configuration value,
rotation, a lost key or a restore, cloud profiles and member keys", "each control the organization owner's guide names for keys and
admission is on the administration screen", "the member guide's My AI keys screen and its controls exist, and the frame links it";
tests/guide_org_admin.test.ts (2). Passed; and the read of DEC-327 below. **Satisfied**, with the low guide findings below.

### What no test covers

- A real provider: every send goes to the stub on 127.0.0.1 or a fetch spy (Anthropic's live answer shape, live 401/403/429 bodies,
  real TLS to api.anthropic.com). T-KEYS01-09 is outside this Gate 2. This leaves AC-75 and AC-KEY-02 unverified in practice only;
  the criteria as written are shown with the stub.
- The hosting wrappers: Next.js `after` is mocked and the Vercel cron is not invoked (the sweep is run directly; CRON auth is the
  shared check). Unverified in practice only.
- 0121's stop for an unestimated cloud row (the #585 review's finding 4 / L2) has no test; staging had no cloud profile before 0121
  (PRG-2350). Not an AC-75 clause (REQ-KEY-11 "as built" only). See EV1-11.
- tests/audit4_races.test.ts runs only on a real database: passed 20/20 in the staging run at c06111f1f, skipped in CI.
- The e2e keys smoke is part of PRG-2448's run: not verifiable here.

None of these leaves a criterion not satisfied.

### Findings (criteria)

- **EV1-08** — non-blocking; low. Plan row 74, "an approver, a member, a GOD holder and an unadmitted user are refused … one member's
  removal". tests/api/admission_end.test.ts line 115 tries U.demo (a member), the key's owner and U.pending (unadmitted) only. The code
  refuses anyone not is_org_admin (remove_provider_key, 0113 line 150-153), the same guard the tested organization-key cases exercise,
  so the behaviour holds by reading. Resolve: add the approver and GOD holder of keys_authority.test.ts to that loop.
- **EV1-09** — non-blocking; low. Plan row KEY-04 "member B's request never uses member A's key (seeded both, captured stub headers)".
  The test seeds A's key and later the organization's, never B's own beside A's. cloud_key_choice's `owner_user = p_user` makes the
  case hold. Resolve: one case with both members' keys saved, B's request carrying B's key.
- **EV1-10** — non-blocking; low (text). For a server-held job, cloud_fail (0119 review M1) runs the REQ-KEY-06 recheck first, so a
  failure arriving after a pause ends the job refused paused, not failed; REQ-AI-13's "accepted and ends it failed" names the
  workstation's report only, and AC-57 says only "accepted". The text does not say which applies to the server's own failure report.
  Resolve: one clause in REQ-AI-13 or REQ-KEY-06 at the next revision.

## Reports bound to the commit

- `report-sha256:d7071106dfe5aee37c47728dab09a1b44ac45cb74b7d21ba407826b8ee18e7fe` — CI, ec2f1fea5 (row in
  sdd/records/evidence/ci/MANIFEST.md, uncommitted in the working tree, run 46178406897, 2330/2302/0).
- `report-sha256:e1ef8fa210c136fb3e0dcd382225499b7c56262f62b3327d8a6d214d602b069b` — staging, c06111f1f (0138).
- `report-sha256:5ae3fb032b2f41e574b3236cfb09d95b862b3a19e98e2fbd4464c79c764e7121` — staging, 7809e8dd0 (0135).
- `report-sha256:ef97db8063f528a01a34964988d1aa75d77cc8ea10764712c893eb8171a1c03f` — staging, b4c28f0ec (0121).
- `python3 sdd/tools/archive_evidence.py verify` → `97 stored report(s) verified; 0 problem(s)`; each digest is in the MANIFEST row
  of its commit.
- e2e SHA256SUMS 6007b4c4…: not verifiable here.

## Generated scope (AC-42)

Inventory checked: v3, sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1. Changed units as in EV1-02. No
changed unit is demonstrated or transitional generated scope; no regeneration run applies. Findings: EV1-02 only.

## ADR-010 security rules on the delivered code

Examined: key material in logs (decryptForSend logs slot and version only, configuredKeks the variable name only, the sweep and the
request route the error code or name only, handle() logs only non-domain errors and fromPostgres keeps the message, never detail);
errors (requireKeyShape never echoes; provider bodies are cancelled unread; cloud_fail stores code and status only); exports and
backups (export_excluded_tables; restore refuses an export holding provider_keys); fixtures (synthetic "sk-test-…" and
"sk-ant-scan-…" values, KEKs from Buffer.alloc); commit messages (`git log --format=%B c725c7d2f^..ec2f1fea5` grep for key and KEK
value patterns: none); KEK handling (server-only names, never NEXT_PUBLIC_, 32-byte check in app and installer, installer output filter
holds every KEK value, .env.example empty values); AES-256-GCM with a random 96-bit nonce, 16-byte tag, AAD binding row id, profile,
owner and KEK version; who may read or change (provider_keys: RLS on, no grants; provider_key_secret service_role only; S only for the
organization key, permission and one member's removal; the member route always uses the session's actor); no other person's key and no
fallback (cloud_key_choice by requester; an invalid member key refuses key_invalid, never the organization's; a removed or replaced
chosen row ends key_unavailable, never re-chosen).

Findings: none.

## Guides the package changed (DEC-327 read)

Read against the built product: operator.md §9 (whole), §3 rows for the two KEK values, §7 "What a restore brings back";
org-admin.md (Administration screen line, "AI keys", "End an admission"); member.md "My AI keys". Checked each control name against
AdminActions.tsx and KeyActions.tsx ("Save key", "Replace key", "Remove key", "Allow member keys for …", "Withdraw member keys for …",
"Remove the key of …", "End admission of …", "Estimated cost per request (USD)"), each behaviour against the SQL and routes above, and
the commands against installer/keys.mjs. Accurate: adding a cloud profile and its refusals, the estimate and the reservation, who pays,
the statement, never shown again, rotation in one transaction and its refusal naming profile and saved time, `keys reset` with both
causes, restore bringing back no key, admission end's effects and refusals, the frame link condition, invalid keys and no fallback,
removal by others.

- **EV1-12** — non-blocking; low. operator.md §3, the sentence after the configuration table: "The application refuses to start a page
  with a missing or malformed value and names it; it has no defaults." For the two KEK rows added by c725c7d2f this is wrong: a
  malformed value leaves the application serving with key actions unavailable and the log naming the variable
  (keys.ts configuredKeks; tests/keys_crypto.test.ts "the application keeps serving with a malformed one"). Resolve: "… except the
  optional key-encryption values, whose absence or malformed value makes AI keys unavailable and changes nothing else".
- **EV1-13** — non-blocking; low. operator.md §2 line 120 (CRON_SECRET row) and §1 line 21-22 list the scheduled jobs; neither names
  the per-minute inference sweep `/api/v1/cron/inference` that T-KEYS01-04 adds to app/vercel.json (`* * * * *`), which runs in every
  installation. Resolve: add it to both lists.
- **EV1-14** — non-blocking; low. operator.md §9 "a key-encryption key that lives only in Vercel" against the next sentences (the value
  is also in the configuration file, and kept in the password manager). Resolve: "that is never in the database: it lives in Vercel and
  in your configuration file".
- Already open, not new: §9 and the §3 row say that without the KEK "every key action answers that keys are unavailable"; allowing or
  withdrawing member keys still works, and a cloud request on an existing key answers 202 and then ends key_unavailable (keys01-review-lows
  L3, PRG-2276).

## Earlier lows: is any a criterion not met?

From comment 7225748202 (keys01-review-lows, PRG-2276) and the other review comments:

- L3 (no KEK: request queued, set_member_keys proceeds) — not a criterion failure: AC-73/row 73 speak of key actions on a slot, and the
  request ends key_unavailable with its reservation released (never sent). Guide wording only.
- L4 (end_admission clears users.admitted_by) — not a criterion failure: admitted_by is current state; the admit act stays attributed in
  the immutable request_log row of admit_user, and authored records keep their names (AC-03 test).
- L5 (`keys reset` guarded, may run after serving resumes) — restated by spec v0.16 REQ-KEY-08; the gap is open item
  keys-reset-serving-interval (PRG-2413).
- L6 (prose-only refusals for a non-cloud profile save; profile codes at the start of `message`) — not a criterion failure: neither is a
  slot-state refusal of AC-73, and AC-75 asks no code field.
- L7 (retry intent for admin controls) — DEC-248 clause 5, no criterion.
- L8 (release build outside keys_scan) — covered by test_sdd_release.py in the sdd gate run at ec2f1fea5 (success); not a criterion failure.
- L9 (one generic key shape) — ADR-010 point 3, no criterion.
- M2 (a), (b) (journal, decryption failure in the function log only) — restated by v0.24 ADR-010 point 2 ("neither is a journal entry"):
  the build now matches the text.
- #596 review L1-L3 (accepted, no open item) and #590's L1 (dec323-unreachable-overcount, resolved by DEC-324) — none is a criterion failure.

- **EV1-11** — non-blocking; low. The #585 review's finding 4 / PRG-2309's "L2 (no test of 0121's stop) left" was written inside the
  pending text of cloud-failed-job-spend, which PRG-2363 resolved; the low has no open item now. Resolve: name it in keys01-review-lows or
  a new item.

## Findings summary

| Id | Group | Blocking | Agent severity |
|---|---|---|---|
| EV1-01 | subject (records) | non-blocking | medium |
| EV1-02 | subject (generated scope line) | non-blocking | medium |
| EV1-03 | subject (preamble vs DEC-328) | non-blocking | medium |
| EV1-04 | subject | non-blocking | low |
| EV1-05 | subject | non-blocking | low |
| EV1-06 | subject | non-blocking | low |
| EV1-07 | subject | non-blocking | low |
| EV1-08 | criteria (AC-74) | non-blocking | low |
| EV1-09 | criteria (AC-KEY-04) | non-blocking | low |
| EV1-10 | criteria (AC-57 text) | non-blocking | low |
| EV1-11 | earlier lows | non-blocking | low |
| EV1-12 | guides | non-blocking | low |
| EV1-13 | guides | non-blocking | low |
| EV1-14 | guides | non-blocking | low |

High: none. Security rules: none. Three mediums are open (EV1-01 to EV1-03); under C-32 the verdict needs them resolved first. Each
is resolved by text: a records row (EV1-01), a corrected manifest line (EV1-02) and a corrected preamble or a remote run at the
delivered commit (EV1-03); the code needs no change.

Checked: the manifest and its digest; every commit it names (existence, ancestry, files against tasks v0.21 §27, subjects); progress rows
PRG-2260 to -2278, -2307 to -2321, -2350, -2351, -2363, -2364, -2402 to -2409, -2413, -2416, -2417, -2419, -2429, -2432; DEC-306, -311,
-315, -318, -319, -322 to -328; the stored CI and three staging reports (SHA-256, totals, per-file status) and archive_evidence verify;
CI run 46178406897 and the seven review comments through the GitHub API; migration SHA-256 at ec2f1fea5 and their push commits;
`git diff c06111f1f ec2f1fea5`; coverage inventory v3; status.py open items; spec v0.16 §15 and §19, REQ-AI-07, REQ-AI-13; plan v0.21 §6
rows 03, 07, 57, 73-75, KEY-01 to KEY-04; ADR-010; revision-v0.24.md; constitution C-11, C-12, C-32, C-35, C-36, C-37, C-40; DEC-328 and
docs/guide/agent.md; migrations 0113-0119, 0121, 0134, 0135, 0138 and the final bodies in schema.snapshot.sql; keys.ts, providers/,
installer/keys.mjs and config.mjs, installation.ts, the key, profile, admission, inference and cron routes, the keys and admin UI; the
tests named above; docs/guide operator §1-§3, §7, §9, org-admin, member. Not examined: the e2e evidence of PRG-2448 (not on this branch),
the security audit report (outside the repository), the remote databases themselves, and Python tests beyond the CI run's conclusion.

evidence review — blocking findings: 0

## Per-criterion assessments the owner can adopt

| Criterion | Deciding check | Tests (file) | Passed at ec2f1fea5 | Assessment |
|---|---|---|---|---|
| AC-KEY-01 | plan KEY-01 (T-KEYS01-02, -03) | provider_keys, api/keys, api/keys_authority, ui/keys_admin | yes (CI) | satisfied |
| AC-KEY-02 | plan KEY-02 (T-KEYS01-05) | api/cloud_requests, inference_keys | yes (CI) | satisfied (stub provider) |
| AC-KEY-03 | plan KEY-03 (T-KEYS01-01, -06, -07) | api/keys_never_returned, keys_scan, keys_export_denylist, installer/restore_keys, installer/backup, provider_keys, api/admission_end; test_sdd_release.py | yes (CI; Python in the sdd gate run) | satisfied |
| AC-KEY-04 | plan KEY-04 (T-KEYS01-05) | api/cloud_requests | yes (CI) | satisfied (EV1-09 low) |
| AC-73 | plan 73 (T-KEYS01-01, -03) | value_sets, ui/keys, ui/keys_admin, api/keys, keys_crypto, api/keys_authority, installer/keys, provider_keys, inference_keys | yes (CI) | satisfied |
| AC-74 | plan 74 (T-KEYS01-02, -05, -06) | api/keys_authority, api/admission_end, inference_keys, api/cloud_requests, ui/keys_admin, audit4_races | yes (CI; races at c06111f1f staging 20/20) | satisfied (EV1-08 low) |
| AC-75 | plan 75 (T-KEYS01-04) | api/admin_profiles, cloud_jobs, provider_adapter, api/cloud_requests | yes (CI) | satisfied (stub provider) |
| AC-07 (v0.16 sent-request part) | plan 07 | api/cloud_spend, cloud_jobs, context_allowance | yes (CI; cloud_spend 13/13 also at staging) | satisfied |
| AC-57 (v0.16 restatement) | plan 57; T-KEYS01-04/-05 "still pass" | cloud_jobs, ui/ai_paused, connector pause tests | yes (CI) | satisfied (EV1-10 text) |
| AC-03 (T-KEYS01-06 part) | plan 03 | api/admission_end, ui/first_arrival | yes (CI) | satisfied |
| REQ-KEY-08 / REQ-DIST-13 guide part | T-KEYS01-08 | guide_operator, guide_org_admin; this read | yes (CI) | satisfied (EV1-12 to EV1-14 low) |
