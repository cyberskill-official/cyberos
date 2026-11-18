---
id: OPS-DIST01-09-HANDOVER
kind: operational-plan
status: reported complete; the rehearsal has not run
date: 2026-10-31
authority: DEC-183 (test installation), DEC-184 (Vercel team), DEC-185 (candidate signer), DEC-186 (Jay installs, Demo assesses),
  DEC-187 (Google setup), DEC-188 (Vercel seat, Stephen observes), DEC-189 (Jay keeps access for a rerun)
---

# T-DIST01-09 install rehearsal: hand-over

The install rehearsal of plan DIST-01 and AC-DIST-01: a person outside the development team installs a release on empty
accounts from the operator guide alone, with no SQL editor, database console or hand-edited JSON, and reaches a signed-in first
owner and a first project created in the GUI. The session is recorded and kept with the install report. Jay (IT ops) installs
and Demo assesses (DEC-186). Part A is Stephen's preparation; part B is the only sheet Jay receives, with the release and the
guide.

## Part A. Before the rehearsal (Stephen)

Each step is read back before the next (DEC-122). Nothing here is sent to Jay in a chat or email except the files named in
A5; the archive's SHA-256 and the signer's fingerprint go by voice, phone or in person.

1. **Google Workspace and Google Cloud project (DEC-187).** Jay signs in with a work account in CyberSkill's Workspace domain;
   if Jay has none, stop: a new seat is spend and needs its own entry. Create a new Google Cloud project for this test only,
   under CyberSkill's Google Cloud organization (so its consent screen can be *Internal*), with **no billing account linked**
   (DEC-183, no spend), never the CyberOS project. Give Jay the rights guide section 2 step 2 needs there: create an OAuth
   client and configure the OAuth consent screen. Check that the Workspace signs in with Google itself, not through a single
   sign-on provider CyberSkill runs: otherwise a packet capture of this installation would show a CyberSkill host (AC-DIST-07),
   so stop there until a decision records how to go on. Checking it needs a Workspace administrator: Admin console →
   Security → Authentication → SSO with third-party IdP shows no profile assigned to Jay's account.
2. **Supabase access.** Invite Jay to the Supabase organization `sdd-test-installation` as Administrator, so Jay can read the
   project's keys and connection string and change its Authentication settings (project `sdd-dist01-09`, ref
   `kdnxeeeyhqgmkwmarxsb`). The project stays empty: no migration, no table, no sign-in provider set. Check the two settings
   only the create screen sets, which Jay never sees: the Data API is on, and the database password is at least 12 characters
   (reset it to a longer one if not).
3. **Vercel access.** Read the team's slug from its Settings → General first; part B names it as `sdd-test-installation`,
   so correct part B if it differs. Invite Jay to the team as a member who can create a token, change the project's
   environment variables and create a Blob store (project `prj_E0VcCim0P6wUx4bUeAuH2dMItghQ`). The team's $1
   pausing budget stays on; the trial ends 2026-11-14 (DEC-184), so the rehearsal runs before then. Before inviting, check in
   the team's billing that a new member adds no charge during the trial; if it does, stop: that is spend and needs its own
   entry (DEC-183).
4. **Database password.** Stephen generated it when he created the project and keeps it. Share it with Jay through a password
   manager share, never in a chat or email (the guide only covers generating it on the create screen, which Jay never sees).
5. **The release.** Send Jay the files through one private channel, and the two check values by another medium:
   - `sdd-1.0.0.tar.gz` (SHA-256 `976bda3413f8f76508107741fee71f89bced89fe6e3bfab5aa7f5326cad3256f`);
   - `sdd-1.0.0.tar.gz.sig`;
   - by voice, phone or in person, never with the files: the archive's SHA-256 above, so Jay checks the archive before reading
     anything from it, and the signer's fingerprint `SHA256:OkyysSCmuEEkqGPXcmYOnZ7ei3qqtCxnslfpy0Vxtw4`. The archive, the
     guide in it and part B travel together, so whoever controls that channel could change all three; the two values that
     come another way are what catch it. On the call, also say what each is for: Jay checks the SHA-256 with
     `shasum -a 256 sdd-1.0.0.tar.gz` before opening the archive, and the fingerprint against the signer key in guide section 4,
     and stops if either differs;
   - part B of this file. Jay reads the guide from the archive (`guide/operator.md`), not from the repository.
6. **The observer.** Stephen keeps the question log during the run (part B, rule 3; DEC-188). The observer answers only
   with a pointer into the guide and never takes the keyboard.

## Part B. For Jay

You are installing a release candidate of SDD on a test installation, to find out whether its operator guide is enough on its
own. Nothing you do here touches any real data, and every problem you hit is a useful result.

**What you have**

- The archive `sdd-1.0.0.tar.gz` and its signature `sdd-1.0.0.tar.gz.sig`, and, given to you separately by voice, phone or in
  person, the archive's SHA-256 and the signer's fingerprint. Use the two values you were told, never ones written next to the
  files.
- Access to the Supabase organization `sdd-test-installation` and the Vercel team `sdd-test-installation`. The Supabase project
  `sdd-dist01-09` and the empty Vercel project `sdd-dist01-09` (team slug `sdd-test-installation`) already exist: in guide
  section 2, steps 1 and 4, collect the values and do the remaining settings, but do not create another project. The team's
  billing is already set; if you cannot open its Settings → Billing, note it and go on.
- The database password, shared with you through a password manager (you will not see the project's create screen).
- Your work account in CyberSkill's Google Workspace domain, and the Google Cloud project Stephen names, where you can
  create an OAuth client and set its consent screen.
- A macOS or Linux machine where you can install the tools guide section 1 names.
- Your phone and your mailbox at hand: the accounts ask for codes (run 3). Supabase's sign-in offers no Google option (use
  GitHub or an email and password, with a CAPTCHA); Vercel's team invitation asks to verify a phone number by SMS; creating
  your first Vercel access token asks for a code sent by email.

**Rules**

1. Follow `guide/operator.md` from the archive, in order, from section 1 to the end of section 5. It is the only installation
   instruction. Save the two files into a new, empty folder: an older archive with the same file name is not this release
   (run 3). To read the guide before anything else, in that folder, first check that
   `shasum -a 256 sdd-1.0.0.tar.gz` prints the SHA-256 you were told (if not, stop and report it), then take the guide out:
   `tar -xzf sdd-1.0.0.tar.gz guide/operator.md`. When the guide's section 3 asks you to make the directory you install from,
   make it and copy the archive and its signature into it.
2. Do not open an SQL editor or a database console, and do not edit any JSON file by hand. If the guide seems to need one,
   stop there and note it.
3. You may ask the observer a question at any time. The answer will only be a pointer to a part of the guide, or "the guide
   does not say". Every question is logged, because each one shows where the guide falls short.
4. Secrets (the database password, the service key, the OAuth client secret, the Vercel token, `CRON_SECRET`,
   `BLOB_READ_WRITE_TOKEN`) go only where
   the guide puts them: your password manager, the configuration file, Vercel's settings and Supabase's sign-in provider
   settings. Never paste them into a chat, ticket, email, screenshot or the recording.
5. Use the email of that work account as `FIRST_OWNER_EMAIL`: you become the first owner when you first sign in.

**Record the run** with a screen recording, or a step log with the time of each step if recording is not possible. Pause the
recording, or cover the window, while a secret is on screen.

**Done** when you have signed in to the installed application as the first owner and created a first project in it (guide
section 5, "First owner and first project"). If the installer stops with `refused:`, `not installed:` or `failed:`, stop
there: that is a result too.

**Hand back** to Stephen, through the same private channel:

- `install-report.json` (it holds no secret; the installer checks that before writing it);
- the recording or the step log;
- a short note: how long it took, each place you were unsure or stuck, and anything the guide got wrong;
- never `install.env` or any secret. Delete `install.env` and the secrets you stored for this test when you are done.

**Second run (DEC-189, DEC-190).** Jay received this sheet again with these changes only: the archive `sdd-1.0.1.tar.gz` and
its signature (new SHA-256 by voice, same fingerprint); the new, empty Supabase project `sdd-dist01-09-run2` instead of
`sdd-dist01-09`, which stays untouched, with its own database password; the Blob store and the Vercel environment variables
from the first run reused (every variable set again for run2, editing the existing ones); in Google Cloud, *Get started*
skipped and a new Web client created with run2's callback, the first client left; Jay's own Vercel token, or a new one.

## Part C. After the rehearsal

- The observer's question log, Jay's note and the report are each read back and recorded in a progress row, with the
  SHA-256 of each file kept (LSN-016).
- Every question and stumble becomes a guide finding. Whether a run that needed questions still meets "from the guide alone" is
  Demo's assessment, not the installer's or the agent's.
- Demo assesses AC-DIST-01 on this run's evidence (DEC-067, DEC-068, DEC-186), and AC-DIST-02 on its report. Demo weighs that
  Stephen, not Jay, created the Supabase and Vercel projects (DEC-183), that the database password was shared, not set by Jay,
  that the Workspace and Jay's work account already existed (DEC-187), that the observer is the approver who drives the
  sessions and provisioned the installation (DEC-188), and, for a rerun, that it is Jay's second pass (DEC-189). AC-DIST-07
  evidence from this installation tells CyberSkill's domain as a sign-in value apart from a call to a CyberSkill host.
- Right after the first run, Stephen revokes the earlier token `sdd-dist01-09 installer` (PRG-1374), which is not Jay's.
  Right after the rerun (DEC-189), Stephen removes Jay from both `sdd-test-installation` organizations and from the test
  Google Cloud project, and has Jay's Vercel tokens revoked (the first run's, reported revoked by Jay, and the second run's).
- Jay has held every secret of the installation. The installation keeps running only while Demo needs it (the AC-DIST-01
  assessment, any AC-DIST-07 capture); then, together, Stephen deletes both Supabase projects (`sdd-dist01-09` and `sdd-dist01-09-run2`, DEC-190), the Blob store and the test
  Google Cloud project with its OAuth client, which ends those secrets, no later than 2026-11-13 (`dist01-09-teardown`,
  `dist01-09-google-cleanup`).
- A secret that shows in the recording is replaced at once, before the recording is kept, where it lives: the database
  password is reset in Supabase (nothing running uses it); for the service-role key, a new secret key is created and the old
  one deleted (on legacy JWT keys, rolling them changes the public key too, so both are set again); it and `CRON_SECRET` are
  set again in the Vercel project's environment variables and the production deployment is redeployed, or the application
  stops working; the OAuth client secret is reset in Google Cloud and set again in Supabase's Google sign-in provider; a
  Vercel token is revoked; a shown `BLOB_READ_WRITE_TOKEN` means deleting the Blob store early.
- Stephen downgrades or deletes the Vercel team before 2026-11-14 (`dist01-09-trial-end`).
