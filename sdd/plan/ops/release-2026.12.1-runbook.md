---
id: OPS-RELEASE-2026.12.1
kind: operational-plan
status: draft; nothing here has run
date: 2026-12-27
authority: DEC-671 (first release, SDD only), DEC-305, DEC-242, DEC-247, DEC-549, DEC-641, DEC-663, C-15
---

# Runbook for release 2026.12.1: candidate 1, the proof run and the release tag

This file gives the steps from candidate 1 to the tag of release 2026.12.1. It authorizes nothing. Each tag, each approval, each paid service and each verdict is Stephen's own act (DEC-641). An agent guides him one step at a time and reads the result back.

Part A was read against main at `900c72c03`. Part B was read against `74e891fe3`, the head of pull request 752. If the release workflow or `sdd/tools/release_names.py` changes before a tag, compare this file with the new code first.

## The choices behind this runbook

The plan of the release has the choices K1 to K13. Two are answered, as the coordinator reported on 2026-12-27. Their decision rows are not on this branch.

| Choice | State | What this runbook does |
|---|---|---|
| K1: for whom is 2026.12.1 | Answered: CyberSkill's own and test installations. The first customer gets a later build with licence terms | No customer step is here. The archive keeps the placeholder notice |
| K2: candidate 1 or the change of all document numbers first | Answered: candidate 1 is built in December on the code as it is. The document numbers change after the first release | The change of numbers is the last item of part C. It needs its decision row, because DEC-372 and DEC-373 put it before the first candidate |
| K3: does SDD need a signed entitlement file | Open | Written for the recommended option: yes, with the real key. Marked "waits for K3" |
| K4: one Gate 2 verdict or one for each package | Open | Written for one verdict. Marked "waits for K4" |
| K10: one proof run for the installation, the restore and the drill | Open | Written for one run by a person of CyberSkill. Marked "waits for K10" |
| K5 to K9, K11 to K13 | Open | They decide what goes into the frozen candidate. Part C names the place of each one |

## Part A. Candidate 1

### A1. Which commit

Candidate 1 can go on main at `900c72c037c7d10f726c620da99ee2d9a8fbc87e`. It is a merge commit (pull request 751), and its release workflow has the six jobs. Pull request 752 changes no file under `.github/`. It adds 35 migrations, puts `cli/` in the archive, and makes the name tool more strict.

The recommendation is to tag `900c72c03` and not to wait for pull request 752. A run in December fixes the name, and an early run leaves time for a repair. The code of pull request 752 and the repairs that wait then go into a later candidate. Candidate 1 is not the candidate for Gate 2. SDD stays off on an installation of it, because it holds no entitlement key.

### A2. The rules of the name

- The tag is `sdd-v2026.12.1-candidate.1`. It must be annotated. The first line of its message starts with `Operator action:` and says more after the colon. The workflow does not ask for a signed tag.
- The commit must be on the first-parent line of the default branch, main. A commit inside the branch of a pull request is refused.
- The month is the UTC month of the clock that the job `names` reads. It must be December 2026. The limit is 2027-01-01 00:00 UTC, which is 07:00 on 1 January in Vietnam. `names` starts only after `test` passes, and `test` can use 15 minutes. The push must come before the limit by more than that.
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
| `sdd release verify` | Checks the signature against `app/installer/signer.pub` and keeps the archive and its signature for 90 days | 10 minutes |

### A4. What must be true first

These stop the push or the run if they are missing:

1. The person who pushes is in the team `sdd-release`. Stephen is its only member (DEC-242).
2. The tag, the commit, the message and the month obey A2.
3. The release tests and `status.py --check` pass on the commit.
4. The reviewer of the environment `release` approves. This is Stephen, and he can approve a run that he started (PRG-4503).
5. The secret `SDD_RELEASE_SIGNING_KEY` is in that environment. Candidate 3 used it on 2026-11-13.

These are rules that no code checks:

1. The answer to K2 has its decision row. The tag itself is Stephen's act (DEC-641), and an authorization is a separate fact (C-15).
2. The admin bypass of `release` and `kit-release` is off (DEC-663, due before the next release). It was still on when the coordinator read it on 2026-12-27.
3. It is known if Stephen can delete a failed tag (A7). If he cannot, the choice in A7 comes before the push.
4. Stephen has read each change under `.github/workflows/` and `sdd/tools/` since the last reviewed commit. The workflow file asks for this, because a merged change there can reach the key.

A code owner approval, a signature on the tag and a signing key on the Mac are not necessary.

### A5. What becomes public

- The tag, its message, and the name and address of the person who made it. A global git setting can put a private address in the tag, so act 4 sets the company address.
- The run, its logs and the SHA-256 of the archive.
- The artifacts. The repository is public, so we expect that each person with a GitHub account can download them: the signed archive for 90 days, and the unsigned archive, the application build and the inputs for one day.
- The archive has a real release signature, so the installer accepts it. It says that it is a candidate, and it holds a placeholder notice in place of licence terms. No code limits a candidate to the installations of CyberSkill (DEC-245 is a rule).
- There is no GitHub release, no package, no deployment and no transparency log. The workflow has no step for them.
- If the repository becomes private later, copies that people made stay with them.

### A6. The acts of Stephen

Use Stephen's own Terminal, not a session of an agent, and one window for all acts. `gh` is logged in as `zintaen`. His SSH key for GitHub works. Python 3.10 or later is installed. An agent session sets `GH_TOKEN` to the agent account, which cannot push the tag.

**Act 1. Turn the admin bypass off.** In GitHub, open cyberos, Settings, Environments, `release`. Turn off the setting that lets administrators bypass the protection rules, and save. Do the same for `kit-release`. Check:

```bash
unset GH_TOKEN
gh api user --jq .login
for e in release kit-release; do gh api "repos/cyberskill-official/cyberos/environments/$e" --jq '{name, can_admins_bypass, rules: [.protection_rules[] | {type, prevent_self_review, reviewers: [.reviewers[]?.reviewer.login]}]}'; done
```

Expected: `zintaen`. For both environments `can_admins_bypass` is false, the reviewer is `zintaen`, and `prevent_self_review` is false. If `prevent_self_review` is true, stop: Stephen could not approve his own run.

**Act 2. Make a clean clone at the commit.**

```bash
git clone git@github.com:cyberskill-official/cyberos.git "$HOME/cyberos-release-2026.12.1"
cd "$HOME/cyberos-release-2026.12.1"
SHA=900c72c037c7d10f726c620da99ee2d9a8fbc87e
git checkout --detach "$SHA"
```

Check:

```bash
git rev-parse HEAD
git log -1 --format='%P'
git rev-list --first-parent origin/main | grep -Fx "$SHA"
git diff --stat sdd-v1.0.0-candidate.3 "$SHA" -- .github/workflows/ sdd/tools/
```

Expected: the commit, two parents, the commit again, then the list of changed files to read. If the last reviewed commit is newer than candidate 3, use that commit in the last command.

**Act 3. Write the message of the tag and ask the name tool.** The words after `Operator action:` are a proposal. They go into the release notes.

```bash
printf '%s\n' 'Operator action: none for a new installation. Before an upgrade from a release with no entitlement, be ready to use --entitlement core, because this candidate has no entitlement key.' '' 'SDD 2026.12.1 candidate 1. For CyberSkill test installations only. It is not a release.' > ../sdd-tag-message.txt
```

Check:

```bash
gh api --paginate "repos/cyberskill-official/cyberos/actions/workflows/sdd-release.yml/runs?event=push&status=success" --jq '.workflow_runs[].head_branch' > ../sdd-published.txt
cat ../sdd-published.txt
python3 sdd/tools/release_names.py check --module sdd --name 2026.12.1-candidate.1 --published ../sdd-published.txt --message ../sdd-tag-message.txt
date -u
```

Expected: the list holds `sdd-v1.0.0-candidate.3` and no name with 2026.12.1. Then `release_names: sdd-v2026.12.1-candidate.1 may be tagged`. Then a date in December. For a different answer, stop and give the line to the agent.

**Act 4. Make the tag on the Mac.**

```bash
git -c user.email=info@cyberskill.world tag -a sdd-v2026.12.1-candidate.1 -F ../sdd-tag-message.txt "$SHA"
```

Check:

```bash
git cat-file -p sdd-v2026.12.1-candidate.1
```

Expected: `object` is the commit of act 2, `type` is `commit`, the address is the company address, and the message starts with `Operator action:`.

**Act 5. Push the tag.** This starts the run, and the tag is public from now.

```bash
git push origin refs/tags/sdd-v2026.12.1-candidate.1
```

Check, and repeat until `sdd release sign` waits:

```bash
RUN=$(gh run list -R cyberskill-official/cyberos --workflow sdd-release.yml --branch sdd-v2026.12.1-candidate.1 --limit 1 --json databaseId --jq '.[0].databaseId'); echo "$RUN"
gh run view "$RUN" -R cyberskill-official/cyberos
```

Expected: `new tag` from the push, with a line about a bypassed rule. This is the tag ruleset and it is the design. Then a run number, and four green jobs.

**Act 6. Approve the signature.** Do it within one day of the build. In GitHub, open Actions, this run, "Review deployments", mark `release` and approve. First check the tag and the commit on the page. Check:

```bash
gh run view "$RUN" -R cyberskill-official/cyberos --json headBranch,headSha,event,attempt,status,conclusion,jobs --jq '{headBranch, headSha, event, attempt, status, conclusion, jobs: [.jobs[] | .name + ": " + (.conclusion // "-")]}'
```

Expected: `conclusion` is `success`, `event` is `push`, `headBranch` is the tag, `headSha` is the commit, and all six jobs say `success`. Only now is candidate 1 published and the name fixed.

**Act 7. Download, verify and keep the signed archive.**

```bash
gh run download "$RUN" -R cyberskill-official/cyberos -n sdd-v2026.12.1-candidate.1 -D ../sdd-2026.12.1-candidate.1
```

Check:

```bash
A=../sdd-2026.12.1-candidate.1/sdd-2026.12.1-candidate.1.tar.gz
python3 sdd/tools/sdd_release.py verify --archive "$A" --signature "$A.sig" --signer app/installer/signer.pub && shasum -a 256 "$A"
```

Expected: a line that starts with `verified`, then the SHA-256 that the log of the job `verify` prints. Copy both files to a second safe place. GitHub deletes the artifact after 90 days, and until the release channel exists it is the only signed copy.

The agent then writes one progress row: the tag object, the commit, the run, the attempt, the six jobs, the SHA-256 and the end of the artifact. The row closes the item `release-splits-candidate-run`.

### A7. If a job fails

A failed run uses no number.

| What failed | What to do |
|---|---|
| A job stopped for a cause outside the commit: network, runner or GitHub | "Re-run failed jobs" on the same run. The tag stays. The clock of `names` stays, if `names` had passed |
| `sign`, because the approval came late and the archive is gone | "Re-run all jobs", only while it is December in UTC, because `names` reads the clock again |
| `test`, `build`, `archive` or `verify`, because of the code or the records | An agent repairs it in a pull request. Then make the same tag again on the new merge commit, if the tag can be deleted (see below) |
| `names`, because of the tag type, the commit or the message | Make the same tag again, corrected, if the tag can be deleted (see below) |
| `names` with `[release:wrong_month]` | The name is lost if no candidate of 2026.12.1 was published. Ask Stephen. Do not change the clock or the tool |
| `sign` with `secret SDD_RELEASE_SIGNING_KEY is not set`, or `verify` with a signature that is not good | Stop. Make no new tag. The item is about the key and goes to Stephen |

**Can the tag be deleted?** REQ-VER-04 asks for the same tag again after a run that did not succeed, so the old tag must go first. Two tag rules apply to `sdd-v*`. The ruleset `protect-sdd-release-tags` lets the team `sdd-release` delete. The organization ruleset `lock-tags` (id 27176482) forbids the update and the deletion of all tags. Its bypass list is not known: the agent account cannot read it (reported by the coordinator on 2026-12-27). A tag must pass both rules. Stephen reads his own right before act 5:

```bash
gh api repos/cyberskill-official/cyberos/rulesets/27176482 --jq '{name, enforcement, current_user_can_bypass}'
gh api orgs/cyberskill-official/rulesets/27176482 --jq '{name, bypass_actors}'
```

The first command says `always` if Stephen can pass the rule. It says `never` if he cannot.

**Case (a): Stephen can pass `lock-tags`.** Only Stephen deletes the tag. First read that the run did not succeed. Never delete the tag of a run that succeeded.

```bash
git push origin :refs/tags/sdd-v2026.12.1-candidate.1
git tag -d sdd-v2026.12.1-candidate.1
git ls-remote --tags origin 'sdd-v2026.12.1*'
```

Expected: the last command prints nothing. The agent records the deletion in a progress row. Then run `git fetch origin`, set `SHA` to the new merge commit, check it out, and do acts 2 to 7 again without the clone.

**Case (b): nobody can pass `lock-tags`.** The failed tag stays. A run on the same tag again is still possible, so a cause outside the commit does no harm. But a repair needs a new commit, and the same tag cannot move to it. Then:

| Way | What the tools and the texts say |
|---|---|
| Candidate 2, with the name tool of `900c72c03` in the commit | The tool accepts it in December. REQ-VER-04 speaks against it: N must be 1 while no candidate is published |
| Candidate 2, after pull request 752 | The tool refuses it with `[release:wrong_candidate]` |
| The release tag `2026.12.1` with no candidate | The tool accepts it in December only. Do not do this: a release needs its Gate 2 verdict and its authorization, and the tested candidate is the released artifact (REQ-VER-01) |
| Another BUILD in December, 2026.12.2 | The tool refuses it with `[release:wrong_build]` |
| Candidate 1 of 2027.1.1 | The tool accepts it from January. The name 2026.12.1 is then lost |

So in case (b), one failed candidate with a fault in the code can block the name for good. One rule must change. **This is a choice for Stephen.** The best time is before act 5.

- **Option 1 (recommended): change the setting.** Take `sdd-v*` out of `lock-tags`, or put the team `sdd-release` on its bypass list. Good: REQ-VER-04 stays as approved, no code changes, and `protect-sdd-release-tags` still lets only Stephen delete these tags. Bad: `sdd-v*` tags then have one lock and not two. It needs a decision row before the change and a read-back after it. The tags `kit-v*` can have the same problem.
- **Option 2: change the text.** REQ-VER-04 then says that a failed tag stays and that the next candidate takes the next number, also when no candidate is published. Good: no tag is ever deleted. Bad: it needs a new Gate 1 and a change of `wrong_candidate` in `release_names.py` of pull request 752. In December, before that merge, the tool of `900c72c03` already permits it, but the text does not. So a candidate 2 before the new Gate 1 needs Stephen's own decision row that sets this sentence aside one time.
- **Option 3: change nothing.** Good: no work. Bad: a fault in the code of candidate 1 costs the name 2026.12.1.

**When candidate 2 is correct with no change of a rule.** Candidate 2 is for a change after candidate 1 was published. It keeps the name, in December and in January.

**Never run a successful run of candidate 1 again after December in UTC.** The new attempt fails with `[release:wrong_month]`. Candidate 1 then leaves the published list (our reading), and the name is lost if it was the only one.

Push one tag at a time. The workflow runs one tag, holds one more, and cancels the one that waits when a third comes.

## Part B. The proof run on new real accounts

Waits for K10 (one run) and K3 (entitlement). The run uses the frozen candidate, not candidate 1. It can start only when the frozen candidate holds the public entitlement key and the signing tool exists. Neither exists at `74e891fe3`. The operator guide in the archive is the instruction. The table below adds the order, the evidence and the points that the guide does not cover.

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
| Vercel project 2 | The restore onto a spare installation. The drill of class (b) can use project 1 in its place |

### B3. Secrets and values, names only

Write no value of this list in a chat, an issue, a pull request, a record or a picture.

- **Secrets in the configuration file (`install.env`, mode 600):** `SUPABASE_SERVICE_ROLE_KEY`, `SDD_DATABASE_URL`, `GOOGLE_OAUTH_CLIENT_SECRET`, `VERCEL_TOKEN`.
- **Other values in that file:** `APP_ORIGIN`, `GOOGLE_WORKSPACE_DOMAIN`, `ORGANIZATION_NAME`, `FIRST_OWNER_EMAIL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SDD_DATABASE_CA_FILE`, `GOOGLE_OAUTH_CLIENT_ID`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
- **Secrets in the Vercel project:** `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`, and `ALERT_WEBHOOK_URL` if the run uses alerts.
- **Other values in the Vercel project:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_ORIGIN`, `GOOGLE_WORKSPACE_DOMAIN`, `ORGANIZATION_NAME`, `FIRST_OWNER_EMAIL`.
- **Leave out for this run:** the `NOTICE_` values, the `PROVIDER_KEY_ENCRYPTION_KEY_` values, `ENTITLEMENT_ENDPOINT`, `RELEASE_FEED`, `RELEASE_FEED_TOKEN`, `MODULE_ORIGIN` and `MODULE_NOTE_ADDRESS`. All of them are optional.
- **Only on Stephen's offline machine:** the private entitlement key.
- **A second file `restore.env`** with the values of Supabase project 2.

### B4. The steps

In the commands, `R` is the name with its candidate number, for example `R=2026.12.1-candidate.4`. Run them in the installation directory.

| # | Step | Command or place | Evidence to keep |
|---|---|---|---|
| 1 | Check the tools: Node 22 or later, Supabase CLI 2.119.0, Vercel CLI 58.5.1 | `node --version; supabase --version; vercel --version` | The output |
| 2 | Prepare the accounts | Guide section 2 | A list of the settings, with no value |
| 3 | Check the archive before anything runs from it. The installer gets the fingerprint by voice | "Check the archive" below | SHA-256 of the archive, the fingerprint, the line `Good "sdd-release" signature` |
| 4 | Install | "Install" below | `install-report.json` and its SHA-256, the last line of the output, the exit code |
| 5 | The first owner signs in. The second member signs in and is admitted | Guide section 5 | A picture of the People tab with names and addresses covered |
| 6 | Read the installation id | "Entitlement" below | The output. SDD must read `off` before the file |
| 7 | Stephen signs one file for this id that names `sdd` | The signing tool (waits for K3; it does not exist yet) | The serial, the end and the SHA-256 of the file. Not the file |
| 8 | Install the file | "Entitlement" below | The output, with the line for SDD on |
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

**The first project.** The first owner creates the project on the Projects tab of the Organization screen, names its approver, and adds the second member. A member writes a draft and makes a package. The person declares the contribution and marks the revision ready. The second member reviews it. The approver approves the plan (Gate 1). A member submits a delivery with one small attached file, whose SHA-256 is written down first. The evidence reviewer assesses each criterion. The approver accepts the delivery (Gate 2) and exports the complete project archive. If the form for a draft is still the JSON box, the installer writes this down as a finding (waits for K7).

**Restore.** First point the Vercel project of the restore at Supabase project 2, because the restore deploys the application.

```bash
node installer/cli.mjs restore --archive "sdd-$R.tar.gz" --signature "sdd-$R.tar.gz.sig" --operator "Your Name" --backup export --manifest-sha256 "$(shasum -a 256 export/manifest.json | cut -d' ' -f1)" --objects objects --config restore.env
```

Keep the file `god-restore-pending-...json` until the receipt is confirmed. If it is lost, the critical break in the journal stays.

**There is no separate backup command.** The backup of a running installation is the automatic export, each 30 minutes. The installer makes a backup only as a part of `upgrade`. So this run proves the export and the restore. It does not prove the backup of an upgrade.

**Checks after a restore.** Both persons sign in. The second member cannot open a project where they are not a member, in the browser and by a direct request. The project shows its package, revision, review, delivery, assessment and both verdicts. The attached file downloads with the SHA-256 that was written down. The journal check reports no break. A new task bundle opens. `/api/v1/health` answers 200 after the first export of the restored installation. Before that export it can answer 503.

### B5. The recovery drill

Waits for K10. The drill follows plan section 3.5, `sdd/plan/ops/runbook.md` and the method of `sdd/plan/ops/drill-script-2026-11-13.md`. Test data only. The targets are at most 1 hour of lost data and at most 4 hours to a usable application.

1. **Canaries.** A person creates a project with the time in its name every 5 minutes, across at least one export. One attached file is stored before the last export and one after it.
2. **Class (a), a bad release.** The incident is an Instant Rollback in Vercel to an earlier deployment. A new installation has only one deployment, so make a second production deployment first. After the rollback, promote the correct deployment again.
3. **Class (b), damaged data.** An agent writes the statement that damages the test data, for the tables of the frozen candidate. Stephen runs it. Then start recovery mode, restore the newest export from before the incident, install an entitlement file for the new id, and switch SDD on. The time for that file is part of the recovery time. The drill of 2026-11-13 did not have this step.
4. **Class (c), a lost file.** Delete one stored file. Upload the copy from `objects/` again, and check its SHA-256.
5. **The timing sheet**, for each class: the incident, the detection, the decision, the export used, the end of the restore and the end of the last check. Also name the canaries that are present and the ones that are lost.

### B6. Where the evidence goes

Put the files in a new folder under `sdd/records/evidence/dist/`, with a `SHA256SUMS` file. The repository is public. So first read each file, and cover names, work addresses, project references and domains. Never store `install.env`, `restore.env`, an entitlement file, an export or a capture there. The full files stay with Stephen, and the record holds their SHA-256.

## Part C. The order of Stephen's acts, from candidate 1 to the release tag

1. The decision row for the answers K1 and K2, the admin bypass off (DEC-663), and the choice about failed tags if case (b) of A7 applies.
2. Tag and approval of candidate 1 (part A), before the UTC limit of December.
3. Answers to the open choices K3 to K13.
4. The entitlement key, made on an offline machine, with one safe copy. Only the public line and its fingerprint go to the agent. Also the private repository of the signing tool (DEC-572; waits for K3).
5. Gate 1 of the revision that states SDD alone as the scope and carries the answers that change approved text (DEC-671).
6. Approval of each dangerous pull request that must be in the frozen candidate: pull request 752, the repairs, the entitlement key with its migration, and what K5, K6, K7, K9, K12 and K13 bring in.
7. The two old standing GOD statements on staging: revoke and grant again (PRG-5232). Also the query on the main database that is due before the next verdict question (`s1-main-alias-query`, PRG-4205).
8. The word that no more dependency or product update goes in before the freeze (`pre-1-0-updates`, PRG-2239).
9. The tag and the approval of the frozen candidate N, with the steps of part A. N is one above the newest published candidate. Write a new message: it must fit the code of that commit, for example what an operator does with GOD acts that wait. The month is not a limit any more.
10. Accounts, secrets, the names of the persons and the signed entitlement files for the proof run (part B).
11. The reading of the evidence, then the Gate 2 verdict on the commit of candidate N. The recommended option is one verdict for all remaining packages (waits for K4 and K11). If a fault needs a change of the code, go back to step 6 and make a new candidate.
12. The decision row that authorizes release 2026.12.1 for CyberSkill's own and test installations (C-15). It names the commit and the candidate.
13. The release tag `sdd-v2026.12.1` and the approval of its signature.
14. After the release: the change of all document numbers to `year.month.number`, with its own Gate 1 (DEC-372, K2 answered).

**The release tag goes on the commit of the last candidate, not on the newest main.** REQ-VER-01 says that the tested candidate is the released artifact. The workflow does not check this, so Stephen checks it. Put the real number in place of `N`:

```bash
SHA=$(git rev-parse 'sdd-v2026.12.1-candidate.N^{commit}') && git log -1 --format='%H %s' "$SHA"
```

Compare the commit with the one in the Gate 2 verdict. Then do acts 3 to 7 with the name `2026.12.1`, the tag `sdd-v2026.12.1`, the archive `sdd-2026.12.1.tar.gz` and a new message. The workflow builds a new archive, so its SHA-256 is not the one of the candidate. The verdict and the authorization are written after that commit, so the release notes in the archive do not list them.

After the run, the agent reads it back and records it. A tag under which a release was published never moves and is never deleted. Nobody gives this release to a customer (K1). The next build has BUILD 2.

## What was checked and what was not

**Checked on 2026-12-27, with no network, in copies of the repository:**

- The three test files of the job `test` passed at `900c72c03` on macOS (82 tests). Two of them passed at `74e891fe3` (31 tests). The largest one, `test_sdd_release.py`, was not run there.
- `status.py --check` in the form of a tag push gave 0 failures on both commits. The event data were made by us, and the tag did not exist in the copy.
- The name tool accepts candidate 1 with the message of act 3 at 23:59:59 UTC on 31 December and refuses it one second later. The five ways in case (b) of A7 were run with both versions of the tool. In January it accepts candidate 2 after a published candidate 1, and the release after a published candidate 1 or 2.
- The files that come from the repository, the release notes included, pass the checks of the archive tool on both commits. The licence state is `placeholder`.
- The installer commands of part B were compared with the options in `app/installer/cli.mjs` and with the operator guide. They were not run.

**Not checked:**

- The settings on GitHub, by us. The coordinator read the two environments on 2026-12-27: admin bypass on, reviewer `zintaen`, self-approval permitted, `release` only for tags `sdd-v*`. The coordinator also reported `lock-tags`, but not its bypass list. For the team, the secret, the ruleset `protect-sdd-release-tags` and the default branch, the text follows the records (PRG-1776, PRG-4503, PRG-4823).
- The names of buttons and settings in the web pages of GitHub, Vercel, Supabase and Google.
- The `gh` and `git push` commands. They need the network. The words of the push output come from the record of candidate 3 (PRG-2036).
- The jobs `build`, `archive` (with the application in it), `sign` and `verify`. The workflow with six jobs has not run on a tag (`release-splits-candidate-run` is open).
- That "Re-run failed jobs" can read the artifacts of the first attempt, and who can download an artifact.
- All of part B on real accounts.
- The prices and limits of the plans, and the form of the signing tool.
- The statement for class (b) of the drill, and a second deployment for class (a).
