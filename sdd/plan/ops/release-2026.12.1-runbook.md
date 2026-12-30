---
id: OPS-RELEASE-2026.12.1
kind: operational-plan
status: draft; part A is done (PRG-5677, PRG-5678, PRG-5689); parts B and C have not run
date: 2026-12-27
authority: DEC-671, DEC-673, DEC-674, DEC-676, DEC-677, DEC-679, DEC-680, DEC-685, DEC-683, DEC-686, DEC-687, DEC-692, DEC-695, DEC-696, DEC-697, DEC-699, DEC-702, DEC-704, DEC-707, DEC-709, DEC-711, DEC-712, DEC-713, DEC-714, DEC-715, DEC-727, DEC-728, DEC-735, DEC-736, DEC-737, DEC-738, DEC-741, DEC-742, DEC-744, DEC-746, DEC-747, DEC-748, DEC-749, DEC-751, DEC-752, DEC-753, DEC-754, DEC-755, DEC-756, DEC-757, DEC-758, DEC-759, DEC-760, DEC-761, DEC-763, DEC-665, DEC-770, DEC-731, DEC-733, DEC-660, DEC-663, DEC-641, DEC-305, DEC-242, C-15
---

# Runbook for release 2026.12.1: candidate 1, the proof run and the release tag

This file gives the steps from candidate 1 to the tag of release 2026.12.1. It authorizes nothing. Each tag, each approval, each paid service and each verdict is Stephen's own act (DEC-641, DEC-675). An agent guides Stephen one step at a time and reads the result back.

Part A was read against main at `900c72c03`, the commit of candidate 1. Part B was read against `74e891fe3`, the head of pull request 752, which is now merged. If the release workflow or `sdd/tools/release_names.py` changes before a tag, compare this file with the new code first.

## The choices behind this runbook

The plan of the release has the choices K1 to K13. This is their state on 2026-12-27.

| Choice | State | What this runbook does |
|---|---|---|
| K1: for whom is 2026.12.1 | DEC-673: CyberSkill's own and test installations. The first customer gets a later build with licence terms | No customer step is here. The archive keeps the placeholder notice |
| K2: candidate 1 or the change of all document numbers first | DEC-674: candidate 1 in December, on the code as it is. DEC-686 replaces its second part: the document numbers change with the canonical text, before the first release (DEC-683) | The change of numbers is part of the canonical text in step 6 of part C |
| K3: do SDD and CHAT need a signed entitlement file | No change of the approved text: each module needs one (D-070). The real key exists before the first release | A step of part C, and steps 6 to 8 of part B |
| K4: one Gate 2 verdict or one for each package | DEC-676: each package gets its own verdict when its evidence is ready | Step 14 of part C |
| K5: which GOD changes are in the release | DEC-677: the four changes of questions 14 to 17 come in the next build. DEC-647 (question 13) keeps its own due point, before the grant row of DEC-635 | A rule for the installations in part B |
| K7: the form for a draft | DEC-679: Stephen redoes the whole interface before the first release. Our reading: this includes the form | Steps 5 and 7 of part C |
| K9: one start schema in place of the migrations | DEC-660: yes, before the first release | Step 10 of part C |
| The canonical text and the cut of the old records | DEC-683: before the first release. The release waits for the later of the new interface and the canonical text | Step 6 of part C |
| K10: one proof run for the installation, the restore and the drill | Open | Written for the recommended option: one run by a person of CyberSkill. Marked "waits for K10". The second person at the timing is an agent with a stored report (DEC-692) |
| K6, K8, K11, K12, K13 | Open | They can add work before the frozen candidate. Step 3 of part C |

## Part A. Candidate 1

### A1. Which commit

Candidate 1 goes on `900c72c037c7d10f726c620da99ee2d9a8fbc87e` of main (DEC-674). It is a merge commit (pull request 751), and its release workflow has the six jobs. Main is now newer: pull request 752 is merged (`f92fc9463`). It is not in candidate 1. It changes no file under `.github/`. It adds 35 migrations, puts `cli/` in the archive, and makes the name tool more strict.

A run in December fixes the name 2026.12.1, and an early run leaves time for a repair. Candidate 1 is not the candidate for Gate 2. SDD stays off on an installation of it, because it holds no entitlement key.

### A2. The rules of the name

- The tag is `sdd-v2026.12.1-candidate.1`. It must be annotated. The first line of its message starts with `Operator action:` and says more after the colon. The workflow does not ask for a signed tag.
- The commit must be on the first-parent line of the default branch, main. A commit inside the branch of a pull request is refused.
- The month is the UTC month of the clock that the job `names` reads. It must be December 2026. The limit is 2027-01-01 00:00 UTC, which is 07:00 on 1 January in Vietnam. `names` starts only after `test` passes, and `test` can use 15 minutes. The push must come before the limit by more than that. The script of act 2 stops one hour before the limit.
- After the limit the tool refuses candidate 1 with `[release:wrong_month]`. The name is then `2027.1.1`, and that is a question for Stephen.
- After one published candidate of 2026.12.1, all later candidates and the release keep the name, also in January. "Published" means that the newest attempt of the run ended in success.
- The approval of the signature can come after the limit, because `names` has read the clock before. But GitHub keeps the unsigned archive for one day only.

### A3. The six jobs

| Job | What it does | Time limit |
|---|---|---|
| `sdd release tests` | Release tests and `status.py --check` on the tagged commit | 15 minutes |
| `sdd release names` | Tag form, first-parent check, clock, tag message, name check | 10 minutes |
| `sdd release build` | `npm ci` and `vercel build`. Nothing is deployed | 30 minutes |
| `sdd release archive` | Builds the archive and gives its SHA-256 | 30 minutes |
| `sdd release sign` | Waits for the approval of the environment `release`, then signs | 5 minutes after the approval |
| `sdd release verify` | Checks the signature against `app/installer/signer.pub` and keeps the archive and its signature for 30 days (2027-01-26 for candidate 1) | 10 minutes |

### A4. What must be true first

These stop the push or the run if they are missing:

1. The person who pushes is in the team `sdd-release`. Stephen is its only member (DEC-242).
2. The tag, the commit, the message and the month obey A2.
3. The release tests and `status.py --check` pass on the commit.
4. The reviewer of the environment `release` approves. This is Stephen, who can approve a run that Stephen started (PRG-4503).
5. The secret `SDD_RELEASE_SIGNING_KEY` is in that environment. Candidate 3 used it on 2026-11-13.

These are rules that the workflow does not check. The script of act 2 checks the second and the third one:

1. The decision row for the tag is DEC-674. The tag itself is Stephen's act (DEC-641).
2. The admin bypass of `release` and `kit-release` is off (DEC-663). It is off since 2026-12-27 (PRG-5678).
3. Stephen can delete a failed tag. Stephen read this on 2026-12-27: the right of `zintaen` on the ruleset `lock-tags` is `always`.
4. Stephen has read each change under `.github/workflows/` and `sdd/tools/` since the last signed candidate. The workflow file asks for this, because a merged change there can reach the key.

A code owner approval, a signature on the tag and a signing key on the Mac are not necessary.

### A5. What becomes public

- The tag, its message, and the name and address of the person who made it. A global git setting can put a private address in the tag. So the script sets Stephen's noreply address of GitHub.
- The run, its logs and the SHA-256 of the archive.
- The artifacts. The repository is public, so we expect that each person with a GitHub account can download them. The signed archive stays for 30 days (2027-01-26 for candidate 1). The unsigned archive, the application build and the inputs stay for one day.
- The archive has a real release signature, so the installer accepts it. It says that it is a candidate, and it holds a placeholder notice in place of licence terms. No code limits a candidate to the installations of CyberSkill (DEC-245 is a rule).
- There is no GitHub release, no package, no deployment and no transparency log. The workflow has no step for them.
- If the repository becomes private later, copies that people made stay with them.

### A6. The acts of Stephen

Use a normal Terminal window, not a session of an agent. An agent session has git settings and a token of the agent account, which cannot push the tag. `gh` is logged in as `zintaen`. Python 3.10 or later is installed.

**Act 1. Turn the admin bypass off.** In GitHub, open cyberos, Settings, Environments, `release`. Turn off the setting that lets administrators bypass the protection rules, and save. Do the same for `kit-release`. The script of act 2 reads both settings back and stops if one is still on.

**Act 2. Run the script `w8-candidate1.sh`.** The agent gives its path on the Mac. The script is not in the repository. An independent review found no fault in the version with this SHA-256:

```bash
shasum -a 256 w8-candidate1.sh
bash w8-candidate1.sh
```

Expected SHA-256: `e46926e43313a512c4e6a8c190f1ae1833cd7cfb41e90b1eb124cb2a5ae4cff6`. If it is different, do not run the script.

What the script does, in this order:

1. It removes `GH_TOKEN` and `GITHUB_TOKEN` from its own environment. It stops if the window has the git settings of an agent.
2. It checks that the login is `zintaen`.
3. It checks that the admin bypass is off for both environments. It checks that `zintaen` is the only reviewer of `release` and can approve a run that this account started.
4. It checks that Stephen can delete a failed tag, that it is not too late, and that the tag is not on GitHub.
5. It makes the new folder `cyberos-release-2026.12.1-candidate.1` in the home folder of Stephen, with a clone in `repo`. It stops if the folder exists.
6. It checks that the commit is on the first-parent line of main, writes the message, and asks the name tool.
7. It shows the files of the workflows and the release tools that changed since `sdd-v1.0.0-candidate.3`.
8. It waits for the word `PUSH`. Only then does it make the tag and push it over HTTPS with the login of `gh`.

This is the message. Its first line goes into the release notes:

```text
Operator action: none for a new installation. Before an upgrade from a release with no entitlement, be ready to use --installation-id and --entitlement core, because this candidate has no entitlement key.

SDD 2026.12.1 candidate 1. For CyberSkill test installations only. It is not a release.
```

Expected at the end: `PUSHED sdd-v2026.12.1-candidate.1`. For a line that starts with `STOP`, give the line to the agent.

**Act 3. Approve the signature.** Do it within one day of the build. In GitHub, open Actions, the run of the tag, "Review deployments", mark `release` and approve. First check the tag and the commit on the page. Then read the result:

```bash
unset GH_TOKEN GITHUB_TOKEN
cd "$HOME/cyberos-release-2026.12.1-candidate.1/repo"
RUN=$(gh run list -R cyberskill-official/cyberos --workflow sdd-release.yml --branch sdd-v2026.12.1-candidate.1 --limit 1 --json databaseId --jq '.[0].databaseId'); echo "$RUN"
gh run view "$RUN" -R cyberskill-official/cyberos --json headBranch,headSha,event,attempt,status,conclusion,jobs --jq '{headBranch, headSha, event, attempt, status, conclusion, jobs: [.jobs[] | .name + ": " + (.conclusion // "-")]}'
```

Expected: `conclusion` is `success`, `event` is `push`, `headBranch` is the tag, `headSha` is the commit, and all six jobs say `success`. Only now is candidate 1 published and the name fixed.

**Act 4. Download, verify and keep the signed archive.** Use the same window, or do the first three lines of act 3 again.

```bash
gh run download "$RUN" -R cyberskill-official/cyberos -n sdd-v2026.12.1-candidate.1 -D ../archive
A=../archive/sdd-2026.12.1-candidate.1.tar.gz
python3 sdd/tools/sdd_release.py verify --archive "$A" --signature "$A.sig" --signer app/installer/signer.pub && shasum -a 256 "$A"
```

Expected: a line that starts with `verified`, then the SHA-256 that the log of the job `verify` prints. Copy both files to a second safe place. GitHub deletes the artifact after 30 days (2027-01-26 for candidate 1), and until the release channel exists it is the only signed copy.

The agent then writes one progress row: the tag object, the commit, the run, the attempt, the six jobs, the SHA-256 and the end of the artifact. The row closes `candidate1-tag` and `release-splits-candidate-run`.

### A7. If a job fails

A failed run uses no number.

| What failed | What to do |
|---|---|
| A job stopped for a cause outside the commit: network, runner or GitHub | "Re-run failed jobs" on the same run. The tag stays. The clock of `names` stays, if `names` had passed |
| `sign`, because the approval came late and the archive is gone | "Re-run all jobs", only while it is December in UTC, because `names` reads the clock again |
| `test`, `build`, `archive` or `verify`, because of the code or the records | An agent repairs it in a pull request. Then make the same tag again on the new merge commit |
| `names`, because of the tag type, the commit or the message | Make the same tag again, corrected |
| `names` with `[release:wrong_month]` | The name is lost if no candidate of 2026.12.1 was published. Ask Stephen. Do not change the clock or the tool |
| `sign` with `secret SDD_RELEASE_SIGNING_KEY is not set`, or `verify` with a signature that is not good | Stop. Make no new tag. The item is about the key and goes to Stephen |

**The same tag again.** REQ-VER-04 asks for the same number after a run that did not succeed. The old tag must go first. The rulesets `protect-sdd-release-tags` and `lock-tags` forbid this to other people. Stephen can pass both of them. First read that the run did not succeed. Never delete the tag of a run that succeeded.

```bash
cd "$HOME/cyberos-release-2026.12.1-candidate.1/repo"
gh auth status
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push https://github.com/cyberskill-official/cyberos.git :refs/tags/sdd-v2026.12.1-candidate.1
git ls-remote --tags https://github.com/cyberskill-official/cyberos.git 'refs/tags/sdd-v2026.12.1*'
```

Expected: the last command prints nothing. The agent records the deletion in a progress row. Then move the old folder away. The agent makes a new version of the script with the new merge commit, and an independent agent reviews it. A repair on main holds pull request 752 too. So the message must then also say what an operator does with GOD acts that wait.

If `lock-tags` ever stops Stephen, a failed tag stays. After pull request 752 the name tool refuses candidate 2 with no published candidate 1, so the name could be lost. This case does not apply now.

**When candidate 2 is correct.** Candidate 2 is for a change after candidate 1 was published. It keeps the name, in December and in January. Do not use candidate 2 to go past a failure of candidate 1. REQ-VER-04 refuses that gap.

**Never run a successful run of candidate 1 again after December in UTC.** The new attempt fails with `[release:wrong_month]`. Candidate 1 then leaves the published list (our reading), and the name is lost if it was the only one.

Push one tag at a time. The workflow runs one tag, holds one more, and cancels the one that waits when a third comes.

## Part B. The proof run on new real accounts

Waits for K10 (one run). The run uses the frozen candidate, not candidate 1. It also covers the simple CHAT: one conversation of a task, one room, one direct message between two persons, one push notification on a Mac and one on an iPhone (DEC-712), one area with an area lead, one restricted space and one role made by copy with one right switched off (DEC-728; our proposal), and a restore that keeps the messages (DEC-697, DEC-702). It can start only when the frozen candidate holds the new interface and the public entitlement key, and when the signing tool exists. None of these exists at `74e891fe3`. The operator guide in the archive is the instruction. The table below adds the order, the evidence and the points that the guide does not cover. Names of screens can change with the new interface (DEC-679), so compare this part with the guide of the frozen candidate first.

On the installations of the first release, Stephen grants no GOD to an automatic job or an AI (DEC-677).

### B1. Persons

- **The installer:** a person of CyberSkill whom Stephen names (waits for K10). The person follows only the guide in the archive.
- **The first owner and the second member:** two work accounts in the Google Workspace domain. Two persons are necessary to check that one person cannot see a project of the other.
- **The issuer of the entitlement file:** Stephen, on the machine that holds the entitlement key.
- **The agent** reads the reports and writes the records. It gets no secret.

### B2. Accounts

A paid plan, a trial or a new account is a separate decision of Stephen before somebody makes it. We found no spending decision for this run.

| Account | Needed for |
|---|---|
| Google Workspace domain with two work accounts | Sign-in |
| New Google Cloud project with a consent screen of the type Internal | OAuth client |
| Supabase project 1, new and empty | The installation |
| Supabase project 2, new and empty | The restore |
| Vercel team on a plan that runs a job each minute and functions up to 800 seconds | Both deployments |
| Vercel project 1 with a private Blob store | The installation, the exports and the mirror of the files |
| Vercel project 2 with its own private Blob store | The restore onto a spare installation, its receipt and its exports. The drill of class (b) can use project 1 in its place |

### B3. Secrets and values, names only

Write no value of this list in a chat, an issue, a pull request, a record or a picture.

- **Secrets in the configuration file (`install.env`, mode 600):** `SUPABASE_SERVICE_ROLE_KEY`, `SDD_DATABASE_URL`, `GOOGLE_OAUTH_CLIENT_SECRET`, `VERCEL_TOKEN`.
- **Other values in that file:** `APP_ORIGIN`, `GOOGLE_WORKSPACE_DOMAIN`, `ORGANIZATION_NAME`, `FIRST_OWNER_EMAIL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SDD_DATABASE_CA_FILE`, `GOOGLE_OAUTH_CLIENT_ID`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
- **Secrets in the Vercel project:** `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`, and `ALERT_WEBHOOK_URL` if the run uses alerts.
- **Other values in the Vercel project:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_ORIGIN`, `GOOGLE_WORKSPACE_DOMAIN`, `ORGANIZATION_NAME`, `FIRST_OWNER_EMAIL`.
- **Leave out for this run:** the `NOTICE_` values, the `PROVIDER_KEY_ENCRYPTION_KEY_` values, `ENTITLEMENT_ENDPOINT`, `RELEASE_FEED`, `RELEASE_FEED_TOKEN`, `MODULE_ORIGIN` and `MODULE_NOTE_ADDRESS`. All of them are optional.
- **Only on Stephen's offline machine:** the private entitlement key.
- **A second file `restore.env`** with the values of Supabase project 2 and Vercel project 2.
- **For the restore only, in the environment of the window:** `BLOB_READ_WRITE_TOKEN` of the store of Vercel project 2.

### B4. The steps

In the commands, `R` is the name with its candidate number, for example `R=2026.12.1-candidate.4`. Run them in the installation directory.

| # | Step | Command or place | Evidence to keep |
|---|---|---|---|
| 1 | Check the tools: Node 22 or later, Supabase CLI 2.119.0, Vercel CLI 58.5.1 | `node --version; supabase --version; vercel --version` | The output |
| 2 | Prepare the accounts | Guide section 2 | A list of the settings, with no value |
| 3 | Check the archive before anything runs from it. The installer gets the fingerprint by voice | "Check the archive" below | SHA-256 of the archive, the fingerprint, the line `Good "sdd-release" signature` |
| 4 | Install | "Install" below | `install-report.json` and its SHA-256, the last line of the output, the exit code |
| 5 | The first owner signs in. The second member signs in and is admitted | Guide section 5 | A picture of the People tab with names and addresses covered |
| 6 | Read the installation id | "Entitlement" below | The output. SDD and CHAT must read `off` before the file |
| 7 | Stephen signs one file for this id that names `sdd` and the module id of CHAT (`chat-spec` sets the id) | The signing tool (it does not exist yet) | The serial, the end and the SHA-256 of the file. Not the file |
| 8 | Install the file | "Entitlement" below | The output, with the lines for SDD and CHAT on |
| 9 | Diagnostics | "Diagnostics" below | The JSON output and exit code 0 |
| 10 | First project through both gates, with test text only | "The first project" below | The complete project archive, its SHA-256, and a picture of each verdict |
| 11 | Backup: wait for one automatic export that started after step 10 | Vercel, Storage, Blob, `exports/` | The name of the export and the SHA-256 of its `manifest.json` |
| 12 | Download the export and the folder `objects/` | Guide section 7, the script for the export | The list of the files with their SHA-256 |
| 13 | Restore onto Supabase project 2 | "Restore" below | `restore-report.json` and its SHA-256, the last line, the state of the receipt |
| 14 | Install a second entitlement file. The restore gives a new installation id, and only the core is on | As steps 6 to 8, with `restore.env` | As steps 6 to 8 |
| 15 | Compare the restored project with the first one | "Checks after a restore" below | The table of checks with each result |
| 16 | The recovery drill | B5 | The timing sheet |
| 17 | The packet capture, if the evidence of AC-DIST-07 is taken again | `sdd/plan/ops/dist01-run3.md`, "The packet capture" | The summary of the hosts and the SHA-256 of the capture |
| 18 | Remove the accounts, only after Stephen has read the evidence | Guide section 11 | One line for each thing removed, read back |

**Check the archive.**

```bash
shasum -a 256 "sdd-$R.tar.gz"
tar -xzf "sdd-$R.tar.gz" installer/signer.pub
ssh-keygen -lf installer/signer.pub
grep -v '^#' installer/signer.pub | sed 's/^/sdd-release /' > allowed_signers
ssh-keygen -Y verify -f allowed_signers -I sdd-release -n sdd-release -s "sdd-$R.tar.gz.sig" < "sdd-$R.tar.gz"
```

**Install.**

```bash
tar -xzf "sdd-$R.tar.gz" installer
(cd installer && npm ci --omit=dev --ignore-scripts)
node installer/cli.mjs install --archive "sdd-$R.tar.gz" --signature "sdd-$R.tar.gz.sig" --operator "Your Name" --config install.env
```

The last line must start with `installed: database verified and application deployed`, with exit code 0.

**Entitlement.**

```bash
node installer/cli.mjs entitlement id --config install.env
node installer/cli.mjs entitlement entitlement.json --config install.env
```

**Diagnostics.**

```bash
node installer/cli.mjs diagnostics --archive "sdd-$R.tar.gz" --signature "sdd-$R.tar.gz.sig" --config install.env
```

**The first project.** The first owner creates the project on the Projects tab of the Organization screen, names its approver, and adds the second member. A member writes a draft and makes a package. The person declares the contribution and marks the revision ready. The second member reviews it. The approver approves the plan (Gate 1). A member submits a delivery with one small attached file, whose SHA-256 is written down first. The evidence reviewer assesses each criterion. The approver accepts the delivery (Gate 2) and exports the complete project archive.

**Restore.** First set the variables of Vercel project 2 to Supabase project 2, because the restore deploys the application. Vercel project 2 needs all the Vercel values of B3, its own Blob store included. The first command reads the token of that store and does not show it. With the token set, the restore confirms its receipt at once.

```bash
read -rs BLOB_READ_WRITE_TOKEN && export BLOB_READ_WRITE_TOKEN
node installer/cli.mjs restore --archive "sdd-$R.tar.gz" --signature "sdd-$R.tar.gz.sig" --operator "Your Name" --backup export --manifest-sha256 "$(shasum -a 256 export/manifest.json | cut -d' ' -f1)" --objects objects --config restore.env
unset BLOB_READ_WRITE_TOKEN
```

The report has a step "GOD record receipt" that says if the receipt is confirmed. If it is not, keep the file `god-restore-pending-...json` and follow "Restore receipts" in section 7 of the guide. If the file is lost, the critical break in the journal stays.

**There is no separate backup command.** The backup of a running installation is the automatic export, each 30 minutes. The installer makes a backup only as a part of `upgrade`. So this run proves the export and the restore. It does not prove the backup of an upgrade.

**Checks after a restore.** Both persons sign in. The second member cannot open a project where they are not a member, in the browser and by a direct request. The project shows its package, revision, review, delivery, assessment and both verdicts. The attached file downloads with the SHA-256 that was written down. The journal check reports no break. A new task bundle opens. `/api/v1/health` answers 200 after the first export of the restored installation. Before that export it can answer 503. With no Blob store on Vercel project 2, no export runs and the answer stays 503.

### B5. The recovery drill

Waits for K10. The drill follows plan section 3.5, `sdd/plan/ops/runbook.md` and the method of `sdd/plan/ops/drill-script-2026-11-13.md`. Test data only. The targets are at most 1 hour of lost data and at most 4 hours to a usable application. The second person at the timing is an agent with a stored report (DEC-692).

1. **Canaries.** A person creates a project with the time in its name every 5 minutes, across at least one export. One attached file is stored before the last export and one after it.
2. **Class (a), a bad release.** The incident is an Instant Rollback in Vercel to an earlier deployment. A new installation has only one deployment, so make a second production deployment first. After the rollback, promote the correct deployment again.
3. **Class (b), damaged data.** An agent writes the statement that damages the test data, for the tables of the frozen candidate. Stephen runs it. Then start recovery mode, restore the newest export from before the incident, install an entitlement file for the new id, and switch SDD and CHAT on. The time for that file is part of the recovery time. The drill of 2026-11-13 did not have this step.
4. **Class (c), a lost file.** Delete one stored file. Upload the copy from `objects/` again, and check its SHA-256.
5. **The timing sheet**, for each class: the incident, the detection, the decision, the export used, the end of the restore and the end of the last check. Also name the canaries that are present and the ones that are lost.

### B6. Where the evidence goes

Put the files in a new folder under `sdd/records/evidence/dist/`, with a `SHA256SUMS` file. The repository is public. So first read each file, and cover names, work addresses, project references and domains. Never store `install.env`, `restore.env`, an entitlement file, an export or a capture there. The full files stay with Stephen, and the record holds their SHA-256.

## Part C. The order of Stephen's acts, from candidate 1 to the release tag

1. The admin bypass off for both release environments (DEC-663). Done (PRG-5678).
2. Tag and approval of candidate 1 (part A, DEC-674), before the UTC limit of December. Done (PRG-5677, PRG-5689).
3. Answers to the open choices K6, K8 and K10 to K13.
4. The entitlement key, made on an offline machine, with one safe copy. Only the public line and its fingerprint go to the agent. Also the private repository of the signing tool (DEC-572).
5. The design direction is chosen: the task in the middle, form D (DEC-704, DEC-707, DEC-709). Gate 1 of the revision for it, which shows how it meets the criteria of DEC-685.
6. The order inside this step: (a) answers to all open questions and the Gate 1 of the revision below; (b) the build and the merges of step 7; (c) a short stop of work by the agents, so that no work is open at the cut (DEC-658 says that work in progress merges before the cut; our reading of DEC-658 with DEC-683: the canonical text is written and reviewed earlier, and its approval comes at this stop); (d) Stephen's approval of the canonical text, then the cut of the old records (DEC-650, DEC-658, DEC-683). Before the cut, an implementer changes the release-notes tool, because it reads today's records between two commits (`release-notes-after-cut`); each package without its Gate 2 is compared with the canonical text. Gate 1 of the revision that states SDD, a simple CHAT, and the project state, brief and overview by rule, and the access mechanism (areas, the area lead, the restricted space and the role editor, with the reading of leaders, no notice and the numbers about each person; DEC-714, DEC-727, DEC-728, DEC-735 to DEC-738, DEC-742, DEC-744, DEC-746 to DEC-749, DEC-755 to DEC-760; `access-revision`, `person-numbers`) as the scope (DEC-671, DEC-697, DEC-699), with the CHAT text (`chat-spec`), and carries the answers that change approved text. The access mechanism is the largest part of the first release (DEC-728). The revision also holds a separate limit for the AI in SDD and one for the evaluation, under the total ceiling (DEC-731, DEC-733; `ai-kind-limits`). The canonical text also settles two lines (our reading): the questions for the first customer build come before that build, not before the first release; and the code owners who approve changes under `.github` are named in a decision row, as DEC-668 asks for each person with write access (DEC-362, DEC-554; confirmed in one row, DEC-770). The two staging rules keep their own ends: no backup of staging until the last Gate 2 of SDD (DEC-681), and the advance permission for staging pushes until the last Gate 2 of the first release (DEC-724).
7. Inside step 6, after its Gate 1 and before its cut: approval of each dangerous pull request that must be in the frozen candidate: the repairs, the entitlement key with its migration, the parts of the new interface that are dangerous, the change of the functions and policies for the roles (DEC-728; our proposal: the membership checks are security tests, DEC-717), and what the open choices bring in.
8. The two old standing GOD statements on staging: revoke and grant again (PRG-5232). Step 10 builds the staging database again, so a GOD grant on staging must be made again after it, if it is still necessary. Also the query on the main database that is due before the next verdict question (`s1-main-alias-query`, PRG-4205).
9. The word that no more dependency or product update goes in before the freeze (`pre-1-0-updates`, PRG-2239).
10. Approval of the start schema that replaces the migrations (DEC-660). It comes after candidate 1 and before the frozen candidate, and it is the last change of the database. The installer refuses an upgrade of a database whose migrations are not the first part of the list in the release. So an installation of candidate 1 cannot be upgraded past this step. The restore also refuses a backup from before the start schema, because the backup was made at another migration than the last one of the release. So the commands `upgrade` and `restore` move no records to the new databases. This is true for an installation of candidate 1 and for the two CyberSkill databases. The two CyberSkill databases are built again, and Stephen pushes the main one. Before this step, Stephen decides if old records must be kept (`start-schema-old-records`). If they must, an agent first tests if `installer/restore-export.mjs` can load an export of the last old migration into the start schema. An installation of candidate 1 needs its own work.
11. Before it, the archive, the signature and the installer texts take the name CyberOS (`release-file-rename`, DEC-687). Also before it (our reading): Stephen makes the sealed envelope (`succession-envelope`, DEC-754). The AI evaluation has its Gate 2 (DEC-695) after the constitution revision for cloud AI (DEC-696), paid inside the 200 USD a month (DEC-715). A lawyer also reads the five points of staff data and the use of stored text (`staff-data-lawyer`, DEC-741) and the rule never deleted (`never-deleted-lawyer`, DEC-711, DEC-713); the release does not wait on them (DEC-741; for never deleted, our reading); the first lesson from stored text does not wait, and it can be switched off if the lawyer asks (DEC-761); an AI that opens or reads messages for any use other than drawing lessons waits for the lawyer (DEC-734, DEC-739; our reading). Before the frozen candidate (our reading), Stephen's key sits in the secure chip (`owner-key-touch`, DEC-665); the tag steps of this runbook change first (`runbook-tag-commands`). The tag and the approval of the frozen candidate N. The month is not a limit any more, if candidate 1 was published.
12. Accounts, secrets, the names of the persons and the signed entitlement files for the proof run (part B).
13. The reading of the evidence of the proof run.
14. The Gate 2 verdict of each package, one by one (DEC-676). A verdict can come as soon as the evidence of that package is ready, also before step 11. Code that merges after a verdict makes its evidence old. So the tests of all packages run again on the frozen candidate before step 15. If a fault needs a change of the code, go back to step 7 and make a new candidate; that return does not repeat the cut of step 6.
15. The decision row that authorizes release 2026.12.1 for CyberSkill's own and test installations (C-15). It names the commit and the candidate.
16. The release tag `sdd-v2026.12.1` and the approval of its signature.
17. When Stephen decides (DEC-750): the repository becomes private (DEC-672), then the alert starts, and only then, and after the first release, can the GOD grant to an AI come (DEC-675; our reading of DEC-750: both conditions hold). Before the grant: the bypass lists of the three rulesets of cyberos name persons only (`repo-bypass-by-name`, DEC-752), the tag rulesets move to the organization and the AI account stays a member (`tag-rulesets-to-org`, DEC-753); after it, the guards still wait for Stephen (DEC-751); C-37, REQ-MERGE-05 and REQ-MERGE-06, AGENTS.md, plan section 31, T-MERGE01-22, the `review-evidence` and `governed_paths` tools with their tests, and the agent texts that repeat the rule follow these rows before the grant (`grant-texts-repo`). The document numbers already changed with the canonical text (DEC-686). The four GOD changes come in the next build (DEC-677).

**Steps that need a holder (our reading: each needs Stephen's account or his choice; the agent asks for each before step 7).** The export of the security alert list: Stephen or another owner of the organization. The Apple developer account, whose check takes days: Stephen. The names of the persons who do the walks, and of the person who installs from the guide: Stephen. The accounts and the spending of the proof run (step 12): Stephen. The count of the data in the main database before it is built again (step 10): Stephen, who pushes the main one. The mail address for the improvement notes when the repository is private (DEC-589): Stephen.

**Pictures and browser tests come after the new interface.** An agent makes the pictures of the guides, the pictures for the evidence and the browser tests again on the new screens. Pictures and results of the old interface are not evidence for the frozen candidate. The walk with new persons, if K8 keeps it, also uses the new screens.

**For each later tag**, the agent makes a new version of the script of part A, and an independent agent reviews it. N is one above the newest published candidate. The message must fit the code of that commit. For example, it says what an operator does with GOD acts that wait, and that no upgrade from candidate 1 and no restore of its backup is possible after step 10. Then Stephen does acts 2 to 4 of part A with the new names.

**The release tag goes on the commit of the last candidate, not on the newest main.** REQ-VER-01 says that the tested candidate is the released artifact. The workflow does not check this, so Stephen checks it. In the folder of the last candidate, put the real number in place of `N`:

```bash
git fetch origin --tags
SHA=$(git rev-parse 'sdd-v2026.12.1-candidate.N^{commit}') && git log -1 --format='%H %s' "$SHA"
```

Compare the commit with the one in the evidence of each Gate 2 verdict and in the decision row. The release has the name `2026.12.1`, the tag `sdd-v2026.12.1` and the archive `sdd-2026.12.1.tar.gz`. The workflow builds a new archive, so its SHA-256 is not the one of the candidate. The authorization is written after that commit, so the release notes in the archive do not list it.

After the run, the agent reads it back and records it. A tag under which a release was published never moves and is never deleted. Nobody gives this release to a customer (DEC-673). The next build has BUILD 2.

## What was checked and what was not

**Checked on 2026-12-27, with no network, in copies of the repository:**

- The three test files of the job `test` passed at `900c72c03` on macOS (82 tests). An independent review ran them again there with the same result. Two of them passed at `74e891fe3` (31 tests). The largest one, `test_sdd_release.py`, was not run there.
- `status.py --check` in the form of a tag push gave 0 failures on both commits. We made the event data, and the tag did not exist in the copy. The review ran it with a local tag at `900c72c03`, also with 0 failures.
- The name tool accepts candidate 1 with the message of act 2 at 23:59:59 UTC on 31 December and refuses it one second later. In January it accepts candidate 2 after a published candidate 1, and the release after a published candidate 1 or 2.
- The files that come from the repository, the release notes included, pass the checks of the archive tool on both commits. The licence state is `placeholder`.
- The installer commands of part B were compared with the options in `app/installer/cli.mjs` and with the operator guide. They were not run.

**Not checked:**

- The settings on GitHub, by us. On 2026-12-27 the coordinator read the two environments: reviewer `zintaen`, self-approval permitted, `release` only for tags `sdd-v*`. Stephen read the right of `zintaen` on `lock-tags`. For the team, the secret, the ruleset `protect-sdd-release-tags` and the default branch, the text follows the records (PRG-1776, PRG-4503, PRG-4823).
- The names of buttons and settings in the web pages of GitHub, Vercel, Supabase and Google.
- The `gh` and `git push` commands of acts 3 and 4 and of A7. They need the network. We read the script of act 2 and did not run it.
- That "Re-run failed jobs" can read the artifacts of the first attempt, and who can download an artifact.
- All of part B on real accounts.
- The prices and limits of the plans, and the form of the signing tool.
- The statement for class (b) of the drill, and a second deployment for class (a).
