# SDD-DIST-01 run 3 evidence (candidate.3, 2026-11-14)

Demo, this folder holds run 3 of the outside install (DEC-272, DEC-273; procedure `sdd/plan/ops/dist01-run3.md`). You
assess AC-DIST-01 from it, AC-DIST-02 from the install report, and AC-DIST-07 from the packet capture summary
here. The agent that prepared this folder does not judge the criteria. Check the files first with
`shasum -a 256 -c SHA256SUMS`.

| File | What it is |
|---|---|
| `jay-note.md` | Jay's note: result, time taken, where unsure, guide differences (his message to Stephen, the step log part omitted because it is `step-log.md`) |
| `step-log.md` | Jay's step log, with times |
| `install-report.json` | Written by the installer; outcome `installed`, 111 migrations, 6 of 6 checks ok, commit `02ccd185`; gitleaks: no leaks |
| `sdd-1.0.0.tar.gz` + `.sig` | The archive and signature installed (SHA-256 as PRG-2070); the guide is `guide/operator.md` inside |
| `capture-summary.md` | AC-DIST-07: the three packet capture attempts; attempt 3 (a separate Chrome, split out by its network process) is the one to assess. The captures themselves (2.4 to 4.7 GB) stay on Stephen's Mac, named there by SHA-256 |
| `capture-summarize.py`, `capture-quic-sni.py` | The parsers that produced the summary (macOS pcapng with process metadata) |

The observer's question log is empty: Stephen logged no questions during the run (PRG-2099).

## Facts to weigh (as the records show them; not judged here)

- **Where and how the install ran.** The step log's paths are on Stephen's Mac (`/Users/anhtrinh/…`; runs 1 and 2 ran under
  `/Users/jay`), and its wording ("agent-tab-2", "browser sandbox", "Guiding user to sign in", "User confirmed") shows a
  browser agent driving the consoles while a person did the sign-ins, CAPTCHA and codes. Who that person was is not
  recorded in the step log (open item `dist01-run3-operator`).
- **The database password** arrived in the same session as the voice values (step log 12:28), not through a password-manager
  share as the sheet says.
- **A stale archive** in the old run folder hashed `976bda34…`, which is run 1's `sdd-1.0.0.tar.gz`
  (`t-dist01-09-2026-11-01/SHA256SUMS`); the hash check caught it and nothing was extracted from it.
- As in runs 1 and 2: Stephen created the Supabase, Vercel and Google projects (DEC-183, DEC-272), the Workspace account
  existed (DEC-187), the observer is the approver (DEC-188). This is Jay's third pass.
- Time: the install command 45.6 s (run 2: 51.1 s); the whole run 2 h 11 min from the verified archive to the first
  project, most of it waits on account sign-ins (run 2: about 24 min, reusing run 1's accounts).

## Guide and product findings

Each point of Jay's note checked against `docs/guide/operator.md` and `app/installer/` at `02ccd185` by one agent and
challenged by a second (classification and severity below are after the challenge).

| Id | Jay's point | Classification | Severity | Proposed fix |
|---|---|---|---|---|
| S4 | Step 3 says "turn off … email sign-up"; the live UI's global *Allow new users to sign up* must stay **on** | guide omits | medium | Say: turn off the Email provider and all but Google, turn off anonymous sign-ins, leave *Allow new users to sign up* on (first Google sign-in creates the account; nobody gets access before admission). Turning it off passes install (verify checks only that Google is on) and blocks the first owner. Product: verify could also check sign-up is enabled |
| I1 | Console showed the deploy URL as `[secret]` | product defect | low | `cli.mjs` adds every value of the config file to the output filter, `APP_ORIGIN` included; filter only secret fields after validation |
| V3 | `vercel project add` asks "upgrade now? (Y/n)", default yes | guide omits | medium | Add `< /dev/null` or "answer n: the installer requires exactly 58.5.1" (preflight refuses another version) |
| S1 | Project URL no longer on Project Settings → Data API | guide wrong (Supabase moved it since run 1) | low | Point to Project Settings → General or the Connect button |
| S2 | *Enable automatic RLS* only on the create screen | guide omits | low | Say whoever creates the project makes these choices; verify checks RLS and grants anyway |
| S3 | API Keys shows Publishable/Secret; anon/service_role under Legacy | guide ok | low | Optional: say both key families work |
| V1 | Billing read-only for a Member | guide omits | low | Say only the Owner changes the plan; confirm it with them |
| V5 | Blob store adds `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY`, Production and Preview | guide omits | low | Say they are unused and harmless |
| O1 | `install.env` written in §3, empty work directory in §4 | guide omits | low | Create the work directory first, or say `--config` takes any path |
| V4, V6 | Domain shown at once; variable Type defaults to Secret | guide ok | low | none |
| P1 | Stale archive with the same file name | hand-over sheet | low | Part B: save the files into a new, empty folder |
| P2a–c, V2 | Supabase has no Google login; Vercel invite asks SMS; first token asks an emailed code | not the guide | low to medium | Part B: warn of the account gates (SMS phone at hand) |
