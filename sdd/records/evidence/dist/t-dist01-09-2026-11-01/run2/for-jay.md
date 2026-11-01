# SDD install rehearsal, second run: your sheet

You are installing a release candidate of SDD on a test installation, to find out whether its operator guide is enough on its
own. Nothing you do here touches any real data, and every problem you hit is a useful result.

**What you have**

- The archive `sdd-1.0.1.tar.gz` and its signature `sdd-1.0.1.tar.gz.sig` (a new candidate: it fixes the deploy failure of
  your first run, and its guide fixes the gaps you found), and, given to you separately by voice, phone or in
  person, the archive's SHA-256 and the signer's fingerprint. Use the two values you were told, never ones written next to the
  files.
- Access to the Supabase organization `sdd-test-installation` and the Vercel team `sdd-test-installation`. The new, empty Supabase
  project `sdd-dist01-09-run2` (ref `tkzbzxizfjqoeuweesim`) and the Vercel project `sdd-dist01-09` (team slug
  `sdd-test-installation`) already exist: in guide section 2, steps 1 and 4, collect the values and do the remaining
  settings, but do not create another project. Leave the first run's Supabase project `sdd-dist01-09` exactly as it is.
- What your first run left in place: the Vercel project's Blob store (do not create another; its `BLOB_READ_WRITE_TOKEN`
  is already set) and its environment variables, which still name the first project: in step 5, set every variable again
  for `sdd-dist01-09-run2`, editing the existing ones. In Google Cloud, Google Auth Platform is already configured: in
  step 2, skip *Get started* and create a new Web client whose redirect URI is run2's callback; leave the first client.
  Use your Vercel token from the first run, or create a new one if you deleted it. The team's
  billing is already set; if you cannot open its Settings → Billing, note it and go on.
- The database password of `sdd-dist01-09-run2`, shared with you through a password manager (you will not see the project's create screen).
- Your work account in CyberSkill's Google Workspace domain, and the Google Cloud project Stephen names, where you can
  create an OAuth client and set its consent screen.
- A macOS or Linux machine where you can install the tools guide section 1 names.

**Rules**

1. Follow `guide/operator.md` from the archive, in order, from section 1 to the end of section 5. It is the only installation
   instruction. To read it before anything else, in the directory where you saved the two files, first check that
   `shasum -a 256 sdd-1.0.1.tar.gz` prints the SHA-256 you were told (if not, stop and report it), then take the guide out:
   `tar -xzf sdd-1.0.1.tar.gz guide/operator.md`. When the guide's section 4 asks for a new, empty directory, make one and copy
   the archive and its signature into it.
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

