# T-DIST01-09 evidence for Demo's assessment

Demo, this folder holds everything from the two install rehearsals of SDD's release candidates. You assess **AC-DIST-01**
from it, and **AC-DIST-02** from the install reports (DEC-067, DEC-186). The agent that prepared it does not judge whether the
criteria are met. That is your call.

**AC-DIST-01** (spec §15): *On empty accounts of the supported target, a person outside the development team installs a
release from the operator guide alone, with no SQL editor, database console or hand-edited JSON, and reaches a signed-in
first owner and a first project created in the GUI.*

Task T-DIST01-09 asks for the step log or recording and the install report, each stored with its SHA-256, and your findings
or an explicit "none".

## What is here

Check the files first: `shasum -a 256 -c SHA256SUMS` in this folder. The same hashes are in the records (PRG-1401 for run 1,
PRG-1414 and PRG-1417 for run 2, on `impl/first-wave`).

| File | Run 1 (candidate 1.0.0) | Run 2 (candidate 1.0.1) |
|---|---|---|
| Jay's sheet (part B of `sdd/plan/ops/dist01-09-handover.md`) | `run1/for-jay.md` | `run2/for-jay.md` |
| Jay's step log, with times | `run1/step-log.md` | `run2/step-log.md` |
| Jay's note: time taken, where unsure, what the guide got wrong | `run1/jay-note.md` | `run2/jay-note.md` |
| Observer's question log (Stephen) | `run1/question-log.md` | `run2/question-log.md` |
| Install report, written by the installer, holds no secret | `run1/install-report.json` | `run2/install-report.json` |
| The signed archive and signature Jay installed (the guide is `guide/operator.md` inside) | `run1/sdd-1.0.0.tar.gz` + `.sig` | `run2/sdd-1.0.1.tar.gz` + `.sig` |

There is no screen recording. Jay kept a step log instead, which the sheet allows.

## The two runs in brief

**Run 1**, 2026-10-31 23:18 to 2026-11-01 00:00 +07, candidate 1.0.0 (PRG-1401, PRG-1402):

- **Where it stopped:** the deploy step, with `not installed: deploy failed; the database is installed, the application is
  not deployed`. Before that, 96 migrations were applied and all 6 checks passed. The archive lacked the functions' traced
  files, so `vercel deploy --prebuilt` refused it. That was a builder defect, fixed in PR #397.
- **Questions:** 6 of the 8 rows in the question log were guide gaps, answered "the guide does not say" or by a pointer.
  Jay's note adds 2 more: step 3 uses step 4's origin, and there is no command for `CRON_SECRET`. All 8 are fixed in 1.0.1's
  guide.
- **Outcome:** no sign-in and no first project, so AC-DIST-01 was not met.

**Run 2**, 2026-11-01 10:52 to 11:16 +07, candidate 1.0.1 (PRG-1413, PRG-1414):

- **Result:** `installed: database verified and application deployed (sdd 1.0.1)`, with 96 migrations, all 6 checks ok and
  the app deployed to `https://sdd-dist01-09.vercel.app`.
- **First owner and project:** Jay signed in as first owner (`jay@cyberskill.world`) and created "Jay first project" in the
  GUI.
- **Questions:** none. There were two configuration refusals, both caught by the installer before it touched the database:
  run 1's database URL left in the file, and run 1's revoked token. Neither the log nor Jay counts them as guide gaps.

## What to weigh (hand-over part C)

- **Who prepared what.** Stephen, not Jay, created the Supabase and Vercel projects (DEC-183, DEC-190). The database password
  was shared with Jay, not set by Jay. The Workspace and Jay's work account already existed (DEC-187).
- **The observer.** Stephen is the approver who drives the agent sessions and provisioned the installation (DEC-188). He
  answered only with pointers into the guide or "the guide does not say". Run 2's log has no questions.
- **Run 2 is Jay's second pass** (DEC-189). It also reused part of run 1's setup, so these 1.0.1 guide fixes were **read, not
  followed** in run 2:
  - Google Auth Platform's *Get started* (the platform was already set up; Jay only created a new client);
  - the Blob store dialog (the store from run 1 was reused);
  - finding the Vercel team ID.

  Run 2 did follow these freshly: the Supabase menu paths, Secret vs Config for the variables, and the whole install and
  first-owner path. The CLI install was not repeated: the tools were already installed.
- **No SQL editor, console or hand-edited JSON.** Neither step log nor note mentions using one. The sheet's rule 2 told Jay to
  stop and note it if the guide seemed to need one.

## Still open, for your timing

- **The installation runs until the teardown,** no later than 2026-11-13 (`dist01-09-teardown`), so you can look at it or
  take an AC-DIST-07 capture before then. Tell Stephen when you no longer need it.
- **Your assessment** (`dist01-09-demo-assess`): send Stephen your verdict on AC-DIST-01 and AC-DIST-02, with findings or an
  explicit "none". An agent session records it with these files' SHA-256 under `sdd/records/evidence/dist`.
