# SDD operator guide

This guide is for the person who installs and runs SDD (Spec-Driven Delivery) for an organization: the operator. It assumes you can use a terminal and
the web consoles of Supabase, Vercel and Google Cloud, and nothing about how SDD was built. It covers install, configuration,
upgrade, recovery (export, restore, drill), support diagnostics, the security settings that stay on your side, uninstall, and
which versions are supported. Follow it in order the first time. You never need an SQL editor, a database console or a
hand-edited JSON file.

**One organization per installation.** An installation serves exactly one organization, on that organization's own Supabase and Vercel accounts. CyberSkill operates nothing in it, holds no account in it and receives nothing from it: the application sends no telemetry, no licence check and no update ping. There are two exceptions. Each is off until the organization owner switches it on. The daily entitlement fetch (section 15) sends only the installation id and the serial of the current entitlement file. The daily update check (section 6) sends only the grant token of your release access. A second organization needs a second installation.

## 1. What you need

**Accounts** (all your organization's own):

- A Google Workspace domain. Everyone signs in with a Google work account in that domain; no other sign-in method exists.
- A Google Cloud project where you can create an OAuth client.
- A Supabase Cloud project, new and empty, used for nothing else.
- A Vercel project, new, used for nothing else, with a Blob store connected to it (for the automatic exports, section 7), on a
  Vercel plan that runs scheduled jobs more often than once a day and functions for up to 800 seconds (Pro or higher): the
  AI requests run every minute (`/api/v1/cron/inference`, in every installation), the export every 30 minutes and the health
  check every 15 minutes.

**A machine to run the installer on** (macOS or Linux), with:

- Node.js 22 or later (`node --version`).
- The Supabase CLI at exactly version 2.119.0 (`supabase --version`).
- The Vercel CLI at exactly version 58.5.1 (`vercel --version`).
- `tar`.

The installer refuses to start when a version differs, and names the tool. To install the two CLIs at exactly these versions:

```bash
npm install -g supabase@2.119.0 vercel@58.5.1
```

**The release**: two files you receive through the private channel your licence grant names: the archive `sdd-YEAR.MONTH.BUILD.tar.gz`
and its signature `sdd-YEAR.MONTH.BUILD.tar.gz.sig` (for a release candidate, `sdd-YEAR.MONTH.BUILD-candidate.N.tar.gz` and its `.sig`). The installer checks the signature against the signer key it carries before it
opens any connection; a changed byte anywhere refuses the release. Because that key travels inside the archive, check it
yourself first, against the signer's fingerprint given to you with your grant (section 4).

## 2. Prepare the accounts

Do these once, in this order. Keep the values you collect for section 3; the ones marked *secret* go only into the
configuration file and the hosting settings, never into a chat, ticket or email.

1. **Supabase project.** Create the project in an organization whose plan you mean to pay for (every project in a paid
   organization is billed for its compute; a Free organization costs nothing). On the create screen: generate the database
   password and keep it in your password manager; under Region choose *Need a specific region?* and the exact region you want;
   keep *Enable Data API* on; turn *Automatically expose new tables* **off** (the release grants exactly what the application
   needs, and verify refuses anything more); turn *Enable automatic RLS* **on**. These choices exist only on the create
   screen, so if someone else creates the project, ask them to make them; verify checks row-level security and the grants
   anyway. Then collect:
   - the project URL (`https://<ref>.supabase.co`): Project Settings → General, or the **Connect** button in the project's
     top bar;
   - the public key (anon or publishable): Project Settings → API Keys;
   - the service-role or secret key (*secret*): Project Settings → API Keys. That page shows the *Publishable* and *Secret*
     keys first and the older `anon` and `service_role` keys under *Legacy API Keys*; either family works, as long as both
     keys come from the same one;
   - the database connection string of the session pooler, port 5432, with the database password filled in (*secret*;
     the password must be at least 12 characters, so set a long one when you create the project): the **Connect** button
     in the project's top bar → Session pooler;
   - the CA certificate: Database (in the left sidebar) → Settings → SSL Configuration → Download certificate. Save it as
     a file on the installer machine.
2. **Google OAuth client.** In Google Cloud, open **Google Auth Platform** for your project. A new project first asks you to
   set it up (**Get started**): give the app a name and a support email, choose the audience **Internal** so only your
   Workspace domain can sign in, and give a contact email. Then, under **Clients**, create a client of type *Web
   application* and add the authorized redirect URI `https://<ref>.supabase.co/auth/v1/callback` (your Supabase project URL).
   Collect the client ID and the client secret (*secret*).
3. **Supabase sign-in.** In the Supabase project → Authentication → Sign In / Providers, enable **Google** with that client ID and secret, and turn off every other provider, **Email** included (that is what turns off email sign-up and password sign-in), and *Allow anonymous sign-ins*. Leave *Allow new users to sign up* **on**: a person's first Google sign-in creates their account, so with it off the first owner cannot sign in, and install refuses to start, changing nothing; nobody gets access to anything before the organization admits them. Install, upgrade and restore refuse to start while another way to sign in is on, and they name it. Under Authentication → URL Configuration, set the Site URL to your application's origin and add `<origin>/auth/callback` to the redirect URLs. The origin is the address people will open: `https://<project>.vercel.app`, where `<project>` is the name you give the Vercel project in step 4 (Vercel adds a suffix when that name is taken, so check the project's Settings → Domains after step 4 and correct it here if it differs), or a domain you will attach to that project.
4. **Vercel project.** In the Vercel team that will own the installation, check Settings → Billing first: a payment method on
   file means a trial turns into a paid plan when it ends, and Spend Management can pause projects at a budget. A team
   Member sees that page read-only; only the team's Owner changes the plan or the payment method, so confirm them with the
   Owner. Create an access
   token (Account Settings → Tokens), scoped to that team, with an expiry (*secret*; keep it in your password manager). The
   dashboard creates a project only from a Git repository or a template, and the installer deploys a prebuilt application, so
   create the empty project with the Vercel CLI and the token. Do not use `vercel login`: it fails on a Mac whose name holds a
   typographic apostrophe (the default "Name’s MacBook"). In a terminal, run these one at a time, the first on its own
   (it waits for the token), replacing PROJECT and TEAM with your project's name and the team's slug, each one word:

   ```bash
   read -rs "VERCEL_TOKEN?Paste the token, then Enter: " && export VERCEL_TOKEN VERCEL_TELEMETRY_DISABLED=1
   ```

   ```bash
   npx --yes vercel@58.5.1 project add PROJECT --scope TEAM
   ```

   (`read -rs "NAME?prompt"` is zsh, the macOS default; in bash run `read -rsp "Paste the token, then Enter: " VERCEL_TOKEN && export VERCEL_TOKEN VERCEL_TELEMETRY_DISABLED=1` instead.) If the CLI offers to
   install a plugin for another tool, answer no. If it then asks *Would you like to upgrade now? (Y/n)*, answer **n**
   (Enter alone means yes): the installer requires exactly version 58.5.1 and refuses another. Then `npx --yes vercel@58.5.1 project inspect PROJECT --scope TEAM` prints the
   project ID (`prj_...`). The team ID (`team_...`) is on the **team's** Settings → General (switch to the team first; the
   project's Settings → General shows the project ID instead). Close that terminal (or run `unset VERCEL_TOKEN`) when you
   are done, so the token does not stay in its environment. Connect a Blob store to the project (Storage → Create → Blob):
   choose access **Private** (the exports hold your database and attachments), the region nearest your Supabase project,
   and tick **Add a read-write token env var to this connection**, which is off by default; only then does Vercel add
   `BLOB_READ_WRITE_TOKEN` to the project's environment. Vercel also adds `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY`, and
   sets all three for Production and Preview; SDD does not use the other two or the Preview copies, and they do no harm.
5. **Application settings in Vercel.** In the Vercel project → Settings → Environment Variables, for the Production
   environment, set the variables below. Each one has a **Type**: choose **Secret** for `SUPABASE_SERVICE_ROLE_KEY`,
   `CRON_SECRET` and `ALERT_WEBHOOK_URL` (a webhook address lets anyone who has it post), and **Config** for the others (Vercel refuses Secret for a variable whose name starts with NEXT_PUBLIC, and Secret is the default).

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | the Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the Supabase public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the Supabase service-role or secret key (Type Secret) |
   | `APP_ORIGIN` | the application's origin from step 3, `https://<host>` with no path |
   | `GOOGLE_WORKSPACE_DOMAIN` | your Workspace domain, the part after @ in your work addresses; the installer refuses the reserved example names (`example.org` and the like, RFC 2606 and RFC 6761) |
   | `ORGANIZATION_NAME` | your organization's name as people should see it |
   | `FIRST_OWNER_EMAIL` | the work email of the person who becomes the organization's first owner (section 5) |
   | `CRON_SECRET` | a random value of at least 16 characters, for example the output of `openssl rand -hex 32` (Type Secret); Vercel's scheduler presents it to the scheduled jobs (export, attachment mirror, AI requests, email notices, health check, nightly journal check) |
   | `ALERT_WEBHOOK_URL` | optional: an https address that receives alerts as JSON `{text}` (a chat webhook); without it alerts reach only the function log |
   | `BLOB_READ_WRITE_TOKEN` | set by Vercel when you connected the Blob store in step 4 |
   | `PROVIDER_KEY_ENCRYPTION_KEY_V1` | optional, only when your organization will save AI provider keys: 32 random bytes in base64, the output of `openssl rand -base64 32` (Type Secret); never in the database, never pasted anywhere else (section 9) |
   | `PROVIDER_KEY_ENCRYPTION_KEY_CURRENT` | optional, with the one above: the version new keys are saved under, `1` at first; without both, each save, each removal and each use of an AI key answers that keys are unavailable, and nothing else changes |
   | `NOTICE_SMTP_HOST`, `NOTICE_SMTP_PORT`, `NOTICE_SMTP_USER`, `NOTICE_SMTP_PASSWORD`, `NOTICE_FROM` | optional, all five or none: your mail provider for email notices (section 13); `NOTICE_SMTP_PASSWORD` Type Secret |
   | `ENTITLEMENT_ENDPOINT` | optional, no default: the https address that the entitlement issuer gives for the daily entitlement fetch (section 15); without it the fetch sends nothing |
   | `MODULE_ORIGIN` | optional, no default: the https address of the origin repository of the modules, which your supplier gives; a person who sends a module-improvement note opens a prefilled issue there in their own browser, and the application makes no request to it; without it a send gives the export file only. The person needs an account with access to that repository. If the page is not found, the person sends the export file by email |
   | `MODULE_NOTE_ADDRESS` | optional, no default: the email address that receives module-improvement notes, one address with no name; your supplier gives it to you with the release. After a send, the screen tells the person to send the export file there; the application sends no email to it. Without it, the screen tells the person to ask you, so set it when you have it. Set it here only, and never write it in a repository, an issue or a record |
   | `RELEASE_FEED`, `RELEASE_FEED_TOKEN` | optional, both or none, no default: the address and the grant token of the private release feed for the daily update check (section 6); mark the token as sensitive; without them the check sends nothing |

   The application refuses to start a page with a missing or malformed value and names it; it has no defaults. The optional key-encryption values are the exception: when they are absent or malformed, AI keys are unavailable, and nothing else changes. For a malformed value, the log names the variable. For an absent value, the log says nothing. Five more optional values do not stop a page. With a malformed `MODULE_ORIGIN` or `MODULE_NOTE_ADDRESS`, the Notes page names the setting that is not correct, and no note is sent until you correct it. With a malformed `ENTITLEMENT_ENDPOINT`, the daily fetch asks nothing, and the answer of the job gives the reason. With a malformed `RELEASE_FEED` or `RELEASE_FEED_TOKEN`, or with only one of the two, the update check asks nothing, and the Updates section says that the setting is not correct.

## 3. The configuration file

Make the new, empty directory you will install from (section 4) now, and create the file there: a file only you can read,
for example `install.env`, protected before you write secrets into it. (`--config` takes any path, so the file may live
elsewhere if you name it.)

```bash
mkdir sdd-install && cd sdd-install && touch install.env && chmod 600 install.env
```

Then write one `NAME=value` line for each of these. The installer refuses a file that other users can read, an unknown name, a
name given twice, and any missing or malformed value, naming each one; it uses no defaults. A value may instead come from an
environment variable of the same name, or, when you run the installer in a terminal, it asks for each missing one (secrets are
not echoed).

| Name | What it is |
|---|---|
| `APP_ORIGIN` | the application's origin, `https://<host>[:port]` with no path |
| `GOOGLE_WORKSPACE_DOMAIN` | the Google Workspace domain people sign in with |
| `ORGANIZATION_NAME` | the organization's name, 1 to 200 characters on one line |
| `FIRST_OWNER_EMAIL` | the first owner's email, inside `GOOGLE_WORKSPACE_DOMAIN` |
| `NEXT_PUBLIC_SUPABASE_URL` | the Supabase project URL, `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the project's public key, never the service key |
| `SUPABASE_SERVICE_ROLE_KEY` | the project's service-role or secret key (*secret*) |
| `SDD_DATABASE_URL` | the session pooler connection string with its password (*secret*); `sslmode` absent or `verify-full` |
| `SDD_DATABASE_CA_FILE` | the path of the CA certificate file you downloaded |
| `GOOGLE_OAUTH_CLIENT_ID` | the OAuth client ID, `<number>-<id>.apps.googleusercontent.com` |
| `GOOGLE_OAUTH_CLIENT_SECRET` | the OAuth client secret (*secret*) |
| `VERCEL_TOKEN` | the Vercel access token (*secret*) |
| `VERCEL_ORG_ID` | the Vercel team or account ID that owns the project |
| `VERCEL_PROJECT_ID` | the Vercel project ID, `prj_...` |
| `NOTICE_SMTP_HOST` | optional, with the four below: your mail provider's SMTP server (section 13) |
| `NOTICE_SMTP_PORT` | `465` (TLS from the start) or `587` (STARTTLS) |
| `NOTICE_SMTP_USER` | the SMTP user name |
| `NOTICE_SMTP_PASSWORD` | the SMTP password or sending key (*secret*), used exactly as written: quote it if it begins or ends with a space |
| `NOTICE_FROM` | the sender address, on a domain your provider has verified |
| `ENTITLEMENT_ENDPOINT` | optional: the https address that the entitlement issuer gives for the daily entitlement fetch (section 15) |
| `RELEASE_FEED` | optional, with the one below: the address of the private release feed, `https://<registry>/<repository>` (section 6, "The update check") |
| `RELEASE_FEED_TOKEN` | the read-only grant token of the release feed (*secret*) |

The five NOTICE_ values are set together or not at all. The two RELEASE_FEED values are also set together or not at all. The installer never asks for them or for `ENTITLEMENT_ENDPOINT` in a terminal.

Before it uses them, the installer checks every value against the world: the application origin answers over HTTPS with a
verified certificate, the Supabase project accepts both keys and they belong to that project, the database accepts a TLS
connection verified against your CA file, and the Vercel token can read the project. No secret is ever printed: every output
line passes a filter that replaces configured secrets with `[secret]`, and every report is scanned before it is written.

## 4. Unpack the installer

Put the archive and its signature in the directory you made in section 3, which holds nothing else yet but, if you put it
there, `install.env`. First check the signer key the archive carries against the
fingerprint you were given with your grant, and the signature against that key, before running anything from the archive:

```bash
tar -xzf sdd-YEAR.MONTH.BUILD.tar.gz installer/signer.pub
ssh-keygen -lf installer/signer.pub
grep -v '^#' installer/signer.pub | sed 's/^/sdd-release /' > allowed_signers
ssh-keygen -Y verify -f allowed_signers -I sdd-release -n sdd-release -s sdd-YEAR.MONTH.BUILD.tar.gz.sig < sdd-YEAR.MONTH.BUILD.tar.gz
```

The second command prints the key's fingerprint: it must equal the one you were given. The last one must print
`Good "sdd-release" signature`. If either differs, stop and report it. Then unpack the installer and install its one dependency:

```bash
tar -xzf sdd-YEAR.MONTH.BUILD.tar.gz installer
cd installer && npm ci --omit=dev --ignore-scripts && cd ..
```

The installer itself checks the whole archive later; the archive also holds this guide (`guide/operator.md`), the release
notes (`release-notes.md`) and the licence notice (`licence-notice.md`).

**The CLI for your people.** The archive also holds the folder `cli`, the CyberOS CLI. The people of your organization cannot download it from the installation, so you give it to them. Unpack it with `tar -xzf sdd-YEAR.MONTH.BUILD.tar.gz cli`, after the signature check above. Give the folder `cli`, and nothing else of the archive, to each person who asks for it, or put it on a shared drive of your organization. It holds no key and no address of your installation. Each person needs Node.js 22 or later and runs `npm install --global .` in the folder one time. After an upgrade, give the folder of the new release.

Run the installer from a shell where no database or certificate setting is set: no `DATABASE_URL`, no variable starting with
`PG`, no `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, `SSL_CERT_DIR`, `OPENSSL_CONF` or
`OPENSSL_MODULES`, and no TLS or OpenSSL flag in `NODE_OPTIONS`. The installer refuses to start otherwise and names the
variable, because a tool would otherwise connect somewhere else or with weaker certificate checks.

## 5. Install

```bash
node installer/cli.mjs install --archive sdd-YEAR.MONTH.BUILD.tar.gz --signature sdd-YEAR.MONTH.BUILD.tar.gz.sig --operator "Your Name" --config install.env
```

`--report FILE` names the report (default `install-report.json` in the current directory; an existing file is never
overwritten). What happens, in order, each step printed:

1. **Preflight**, before any connection: the installer's own dependencies, the environment, the tool versions, the release's
   signature and every file of the archive, the report path.
2. **Configuration**: every value set, well formed and verified (section 3).
3. **Version**: the database must be empty (no migrations applied); otherwise install refuses and tells you to upgrade. Google sign-in must be enabled as the only way to sign in, with *Allow new users to sign up* on; otherwise install refuses, nothing changed.
4. **Apply**: the release's database migrations, through the pinned Supabase CLI over a verified TLS connection, then the first
   owner's email is written into the database.
5. **Verify**, read-only: the database holds exactly the release's migrations; every table has row-level security; the database grants exactly the release's privilege catalog to the public roles and nothing more; no role of the API has access to the schema `cyberos_private`; the first owner's email is set; Google sign-in is enabled, no other way to sign in is on, and new users may sign up in the Supabase project.
6. **Deploy**: only onto a verified database, the release's prebuilt application to your Vercel project's production.
7. **Report**: `install-report.json` with the release version, every file's digest, the schema version, the configuration
   digest (a digest of your non-secret values and the names of the secret ones), every step and check, and your name.

The last line says `installed: database verified and application deployed (sdd YEAR.MONTH.BUILD)` and the exit code is 0. Otherwise the
exit code is 1 and the last line says why: `refused: …` (nothing was changed), `not installed: …` with what ran (the report
says which steps), or `failed: …`. A `failed:` line means either the report could not be written (the steps above it ran, and the report path
or its directory is the cause) or an unexpected error stopped the installer before it printed any step: then nothing tells
you how far it got, and install refuses a database that already holds migrations, so before running it again ask for
support with the diagnostics of section 8. Exit code 2
means the command line was wrong; the usage is printed. Some refusals start with a code, for example `[installer:target_not_release]`. Give this code to support.

**When production does not serve the deploy.** After the deploy, install, upgrade and restore read back from Vercel that
every production domain of the project serves the deployment just made. When a read does not show it served, they read again after 5 and then 10 seconds, because Vercel can assign the domains a few seconds after its CLI ends. The deploy step fails if the last read does not show it served, its line starting
with a code; a deploy step that succeeds says `production-served` and names the domains. `production-not-promoted` means the deployment exists but the production domains still serve an older one: an
**Instant Rollback** on the project (Vercel → Deployments → Instant Rollback) switches off the automatic assignment of the
production domains to new deployments, and it stays off until a deployment is promoted. The line names the deployment:
promote it (Vercel → Deployments → that deployment's menu → **Promote**, or `vercel promote <its URL>`), which also switches
the automatic assignment back on, and check that your address shows the new release. The installer does not promote it
itself, because promoting undoes a rollback someone made on purpose. `production-unverified` means the installer could not
read what production serves (the Vercel API did not answer, the CLI printed no deployment URL, or a production domain is assigned to another Vercel project, which the installer does not promote for you): check the address
yourself and promote the deployment if it is not the one serving. Only domains whose ownership Vercel has verified count; one
still waiting for its ownership check is left out. Install and restore then end with `not installed: deployed, not serving (…)`
or `not installed: deployed, serving not confirmed (…)` (restore: `not restored: restored and verified; deployed, …`) and exit
code 1: their database part is done, so after the check (and the promotion, if needed) there
is nothing else to run (do not install or restore again, and do not delete the project); keep the report, which records the
refusal, with a note of when you promoted the deployment. An upgrade ends `not upgraded: upgrade deployed, …` with the recovery flag on; after the promotion it is finished with
`--resume` (section 6), which deploys
and checks again and then clears the recovery flag.

**When install stopped after it changed the database.** If the last line is `not installed: apply failed after the push
started; …`, `not installed: verify failed` or `not installed: deploy failed; the database is installed, …` (not `deployed, not serving` or
`deployed, serving not confirmed`: see the paragraph above), the database
may hold some or all of the release's migrations, and install refuses a database that holds any. Upgrade cannot finish it
either: it needs an organization administrator, and there is none until the first owner signs in to a deployed application.
Run diagnostics (section 8) with the same configuration file: when its `schema_version` is `none`, the push failed on its
first migration and the database is still empty, so you can fix the cause and run install again on the same project (step 4);
starting on a new project is then not needed, though it does no harm. Otherwise start again on a new project. Before you
delete anything, make sure the project holds no one's work: the install report shows no deploy step marked ok (the
application was never deployed onto that database), and in the Supabase project → Authentication → Users nobody is listed
(nobody has signed in). Then:

1. Delete that Supabase project.
2. Create a new one and prepare it as in section 2, steps 1 and 3: in the Google OAuth client, add the new project's
   callback `https://<new ref>.supabase.co/auth/v1/callback` to the authorized redirect URIs.
3. In Vercel, point `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` at the new
   project (section 2, step 5), and write a configuration file for it (section 3).
4. Fix the cause the install report names (its failed step or check), then run install again with a new `--report FILE`:
   install refuses a report file that already exists, so the first run's report is kept.

**First owner and first project.** Open the application and sign in with the `FIRST_OWNER_EMAIL` account. Its first verified
sign-in makes that person the organization's administrator (the role the application calls S) and records it; the step then
closes for good, and later administrators are appointed in the application. The step accepts only an account whose one way in is Google: an account of that address that was made with a password, or that ever signed in with a magic link or a one-time code on this Supabase project, is refused, the person signs in without the role, and the application log names the cause, `first-owner step refused: god:not_owner (other-identity)`. That is why step 3 of section 2 turns the Email provider off before the first owner signs in. Go to Organization (People tab), admit the
people who have signed in. When an entitlement file that names SDD is installed (section 15), open the Projects tab and create the first project with its approver. Keep the install report with your records.

**When no owner can sign in (owner recovery).** The organization owner passes the role on in the application (Organization (People tab) →
"Owner handover"). Only when the one owner can no longer sign in (they left, or lost
their account) do you, the operator, start an owner recovery with the same configuration file:

```bash
node installer/cli.mjs recover-owner --email new.owner@example.org --operator "Your Name" --reason "The owner left on 2026-11-01; their account is closed" --config install.env
```

`--email` is the new owner's address, inside `GOOGLE_WORKSPACE_DOMAIN` (the example.org address above shows the form only: the installer refuses it); `--operator` is your name, recorded as given; `--reason`
says why, because the command cannot check that the owner is lost. `--report FILE` names the report (default
`recover-owner-report.json`; never overwritten). It takes no release, so it checks no archive or signature and no tool versions;
before it connects it checks that the installer's dependencies are installed, that no ambient variable would change the database
connection or its certificate checks (as install refuses them), that the report file does not exist yet and its folder can be
written, and the configuration, and it is refused there for an address outside the sign-in domain, an operator or reason that
carries a configured secret, or a report that would carry one; the database refuses the current owner's own address, and an
installation that has never had an owner (there the first owner signs in with `FIRST_OWNER_EMAIL`, and a wrong one is corrected
by installing again). Exit codes: 0 recorded, 1 refused or failed (`refused: …` means nothing was changed), 2 a wrong command
line.

The command changes no role by itself. It records a pending owner recovery and a decision with the time, your name, the reason
and the email, and writes the report (no secret is in it). If the report cannot be written after that, the command says the
owner recovery is recorded and prints its time and expiry; diagnostics show it. The new owner then signs in to the application
with Google, with exactly that address: that sign-in admits them if they were not admitted, makes them the organization owner
and ends the former owner's role in one step, recorded as a decision. Their account must be a Google sign-in verified for that
address, with no password and no other sign-in method; any other sign-in changes nothing. The pending owner recovery lapses
seven days after the command; run the command again to start a new one. A wrong address is replaced by running the command again
with the right one (only the latest is honoured). While it is pending, the owner cannot hand the role over. Diagnostics (section 8) show a pending owner recovery by its time and method, never its
email. It grants nothing else. It ends the rule-override right of each other person, agent and service identity, and the new owner can grant it again.

**To stop a pending owner recovery.** Only you, the operator, can do it, on the server. No screen of the application does it, and no override act does it. The owner sees the pending recovery on Organization (Maintenance tab) and asks you.

```bash
node installer/cli.mjs stop-owner-recovery --operator "Your Name" --reason "The owner can sign in again" --config install.env
```

The command makes the same checks before it connects. It records a decision with the time, your name and the reason, and it writes a report (default `stop-owner-recovery-report.json`). No role changes. When no owner recovery is pending, or it lapsed, the command is refused and changes nothing.

## 6. Upgrade

Upgrades are forward-only and happen only when you run them: nothing updates itself. Read the new release's notes first:
their first line says whether you must act before upgrading, after upgrading or not at all, and why; the rest lists the
migrations, configuration changes and security fixes. The person who runs it is the organization's administrator, named by
email (admin@example.org below shows the form only: use the address of an administrator of your installation), and names the target version, which must be the release given (a release candidate, for CyberSkill's own and
test installations only, is named with its number, `YEAR.MONTH.BUILD-candidate.N`, as its tag and the preflight line name it):

```bash
node installer/cli.mjs upgrade --archive sdd-YEAR.MONTH.BUILD.tar.gz --signature sdd-YEAR.MONTH.BUILD.tar.gz.sig --operator admin@example.org --target YEAR.MONTH.BUILD --backup backups/before-YEAR.MONTH.BUILD --config install.env
```

Use the installer of the new release: unpack it as section 4 says. An installer of an earlier release refuses an archive that has a part it does not know, for example the folder `cli`.

`--backup` names a new directory for the backup taken before anything changes; `--report FILE` names the report (default
`upgrade-report.json`). The order is fixed:

1. preflight and configuration as for install; the database must already hold an earlier release's migrations. Google must be the only way to sign in that is on in the Supabase project (section 2, step 3). If one of these is not true, the upgrade refuses and changes nothing;
2. a **backup** of every table except the AI key table (section 7) into the backup directory, read back and verified;
3. the **recovery flag** on: the application turns read-only for everyone, with a banner, except for the override act and direction token writes in section 7 ("Override acts and direction tokens during a maintenance window"), the revocation of a paired credential, and the two switches that the organization owner can turn off (section 7, "Switches turned off during a maintenance window");
4. a check that nothing was written between the backup and the flag, then every attachment file downloaded into the backup
   directory's `objects/` (still read-only: a large attachment store keeps the application read-only longer);
5. **apply** the new migrations, then **verify** (as for install);
6. **deploy** the new application, and check that production serves it (section 5, "When production does not serve the
   deploy");
7. the recovery flag off, and the report, with the backup's manifest SHA-256.

**A GOD act that waits for its approval.** This release changes the text of the statement of each GOD act. An act that waits when the upgrade runs becomes stale. The application then refuses its approval, and nothing runs. Its holder proposes the act again and reads the new statement. Before the upgrade, tell the organization owner and each person with an act that waits to approve it or cancel it.

A failure **before apply** clears the flag and changes nothing. A failure **after apply** leaves the flag on, so the old
application keeps serving read-only, never deploys the new one over a failed check, prints the restore procedure (also in the
report) and stops with exit code 1. When every migration was applied (verify, the deploy or a later step failed), you may fix
the cause and run the command again with `--resume RUN-ID` and a new `--report FILE` (the run id is in the report and the
output; a resume takes no new backup, and a report is never overwritten): it finishes the upgrade. When apply stopped part
way, resume is refused; restore the backup instead (section 7).

A run stopped from outside (Ctrl-C, a killed process, a power cut) after the recovery flag went on and before apply, for
example during the stored files step, changed nothing, but its flag stays on and the application stays read-only. `--resume`
is refused for it (nothing was applied), and a new run is refused while the flag is on: the organization administrator ends it
under Organization → Maintenance → "Recovery mode" with **End recovery**, then you run the upgrade
again with a new `--backup` directory.

**The update check.** The organization owner can turn on a daily check for a newer release (Organization > Maintenance > "Updates"). The check is off after an install. While it is on, the installation asks the release feed one time each day which releases exist, and the Updates section shows the newest one. The check downloads no release and installs nothing: an update is always your upgrade, as this section says.

To give the installation its feed, set `RELEASE_FEED` and `RELEASE_FEED_TOKEN` in the Vercel project's production environment, mark the token as sensitive, and deploy again. The values come with your release access. While they are not set, the check asks nothing, and the Updates section says so. No release feed exists yet for this release, so leave both values out until CyberSkill gives you them.

What leaves the installation: requests for the list of release names, and the grant token, which goes only to the address of the feed. The requests hold no installation id, no organization name, no installed release, no usage and no record. As for each request, the feed sees the network address that asks, and it can know from the token which grant asks.

The section compares the newest release with the release that runs. The installer writes the name of the release into the application at each install, upgrade and restore (the environment variable `CYBEROS_RELEASE` of each function), so you do not set it. If you see the variable in the Vercel project's settings, remove it there: the installer's value is the correct one. An application that was not deployed by the installer does not know its own release, and the section says so.

When a check fails, the Updates section shows the time and the reason, and the newest release of the last successful check stays with its own time. The reasons are: the feed did not answer (no connection, a certificate that is not valid, or no full answer in 20 seconds), the feed did not accept the token, or its answer was not a list of releases (each other answer, a server error or a redirect included). When the owner turns the check off, its last result is deleted at the same time. The list of names is not signed. So a feed that gives false answers can hide a release or name one that does not exist, but it cannot install anything: the installer verifies the signature of each release (section 4). Compare the name with the release notes before you upgrade.

The job is `/api/v1/cron/update-check`. Each run writes one log line with its outcome, and the line never holds the token.

## 7. Recover: export, restore, drill

Your recovery targets (how much data you may lose, how long you may be down) are yours to set; the tools below are what you
meet them with.

**Exports.** The application exports every table except the AI key table (section 7, "What a restore brings back") every 30 minutes into your Blob store, under `exports/`, each export a
directory with a `manifest.json` and one file per table. It needs `CRON_SECRET` and `BLOB_READ_WRITE_TOKEN` (section 2). A run
that fails sends an alert to `ALERT_WEBHOOK_URL`. Keep copies outside Vercel as your own policy requires; the export format is
also your exit path if you leave SDD.

**Restore** onto a new, empty Supabase project, from an upgrade's backup directory or from one export directory. To take an
export out of the Blob store: Vercel project → Storage → the Blob store → Browser → `exports/`. There is one folder per
Supabase project that has run the application (after a restore, a second one); the folder of a project is the first 16
characters this command prints for it, given the host of its `NEXT_PUBLIC_SUPABASE_URL` (`<ref>.supabase.co`, or your custom
domain if the URL uses one), in lower case:

```bash
printf 'supabase:%s' "<host of NEXT_PUBLIC_SUPABASE_URL>" | shasum -a 256 | cut -c1-16
```

Open the folder of the project that you are restoring. The name of each export is its start time. Use the newest complete export from before the incident. A complete export has a `manifest.json`. Download the export and keep its layout. Put `manifest.json` at the top of a local directory. Put every table file in the `tables/` subfolder of that directory. The restore refuses a file that is missing or in another place.

The Browser downloads one file at a time. An export has one file for each table (75 in the 2026-11-13 drill). The script below downloads all the files.

1. Go to an empty directory. The script installs Vercel's `@vercel/blob` package there.
2. Set `BLOB_READ_WRITE_TOKEN` to the read-write token of the store.
3. In the script, replace `<folder>/<export>` with the folder of the export.
4. Run the script. If it stops with an error, the export in `export/` is not complete. Delete `export/` and run the script again.

```bash
npm install @vercel/blob@2.9.0 && node --input-type=module -e '
import { list, get } from "@vercel/blob"; import { mkdirSync, writeFileSync } from "node:fs"; import { dirname } from "node:path";
const prefix = "exports/<folder>/<export>/", token = process.env.BLOB_READ_WRITE_TOKEN;
for (let cursor; ;) {
  const page = await list({ prefix, cursor, limit: 1000, token });
  for (const b of page.blobs) {
    const r = await get(b.pathname, { access: "private", useCache: false, token });
    if (!r?.stream) { console.error("The store returned no content for " + b.pathname + ". The export is not complete."); process.exit(1); }
    const rel = "export/" + b.pathname.slice(prefix.length);
    mkdirSync(dirname(rel), { recursive: true }); writeFileSync(rel, Buffer.from(await new Response(r.stream).arrayBuffer())); console.log(rel);
  }
  if (!page.hasMore) break; cursor = page.cursor;
}'
```

The export is then in `export/`. A file that you upload to the store again by hand gets the content type `binary/octet-stream`. The Browser then downloads it without its `.ndjson` or `.txt` name ending. Give the file its name ending again. The restore finds each file by its path and reads only the bytes. The content type does not change the restore.

**What a restore brings back.** No AI provider key: an export and a backup leave the key table out, so after a restore every
saved key reads none and its owner saves it again (section 9). A Supabase platform backup does hold the keys, those of people
whose admission has ended included, so after any restore from a platform backup, run `keys reset --cause restored` before the application serves:

```sh
node installer/cli.mjs keys reset --cause restored --config restore.env
```

Run it on the restored project before you point hosting at that project. If you point hosting first, the application can use those keys before the reset. With this cause the command also runs while recovery is in progress, because a backup that was taken during a recovery brings that state back. The command does not end the recovery. With the cause `kek_unavailable` it is refused while recovery is in progress.

An MCP client that a person approved before the restore works as before. A client that no person approved yet must register again, because the new project makes its own key for the registrations: start the connection again in the client.

The database's tables; each person's sign-in account, re-created with the same identity and
email and with no password, which their next Google sign-in with that email reaches (shown on a live project in the 2026-11-13 recovery drill, check
6.1: two members signed in to the restored project with clean data); and the attachment files. An upgrade's backup holds the files in its `objects/` folder and the
restore uses them by itself; a file storage could not give back intact is named in the stored files step's line and in the backup's
`objects-unreadable.txt`, and you supply it with `--objects` as for an export. For an export, download the Blob store's `objects/` folder (the attachment mirror: one file per attachment,
named by its SHA-256) into a local directory and name it with `--objects DIR`. Before it writes anything, the restore checks
that every file the backup names is at hand with its recorded SHA-256, and refuses otherwise, naming the count; so a refused
restore leaves the new project empty and can simply be run again. If a file is truly lost (neither the backup nor the mirror
has it), you may accept that knowingly with `--accept-missing N`, where N is the count the refusal named; any other number, or the
option when nothing is missing, is refused; the restore step names the first 20 lost files and the restore report lists every
one (`accepted_lost`). A sign-in account the Auth service refuses (for example because someone
signed in to the new project first) or a file storage does not take stops the restore before the deploy, with the reason; so does a failed verify. The
database is then already loaded, and a new restore refuses it (its target must be empty): delete that Supabase project, create
a new one as in step 1 of "After a failed upgrade" below, point Vercel at it again as in step 2 there (the deploy uses whatever Vercel holds), and run the restore
again after fixing the cause.

**When the database role may not change the sign-in accounts.** Before it writes anything, the restore refuses a database role that may not change the sign-in tables (`[installer:sign_in_tables_refused]`): use the project's `postgres` role and run it again. If the restore stops later with `failed (ERR_ACCOUNT_SIGN_IN)`, an account that it made still has a password or an email identity: send the report to your supplier, and restore again onto a new project as above.

**The GOD record check.** The nightly GOD record check (`/api/v1/ops/god-check`, section 14) and the installer's diagnostics (section 8) read the record's rows and compute every rule in application code, calling no database function for their answer. They verify the GOD record's chain against an anchor chosen by entry number (the newest usable backup's head when the record holds it and it is above the newest confirmed restore's cited head, else that restore's cited head), and hold every backup of the installation in the store against the record: each backup's recorded head must still be in the record. They raise a critical alert naming the first entry that does not match, or when the check could not run (the database failing). A check that cannot read the Blob store, or runs without `BLOB_READ_WRITE_TOKEN`, says so, reports no backup, restore or receipt rule as passed or broken, and the nightly job raises the critical alert. A backup whose head the record no longer holds is such a break (`backup_not_contained`, naming the backup and the first entry at which the record differs from that backup's own copy of the record, or "at or before entry N" when that copy cannot be read) unless a restore entry explains it. A restore entry explains a backup only when that backup's own copy of the record reads with the digest its manifest records, is a whole verified chain (every column of the record present, entries 1 to its head with none missing, each linked to the one before, each entry's digest computed again from its row, the last being the head its manifest records), does not hold the restore entry (neither its manifest's list of restore entries nor its copy has that entry's number and digest), and its manifest records `god_record.held: true` (described below; a manifest that records a head but no `held`, made before this rule, by the installer, or by an export that could not check it, counts as not held, and no later run checks it again): a backup made after the restore, which holds the restore entry, is a break if its entries are later removed, and so is a backup whose copy is incomplete or altered. Backups never go back: each backup's own copy of the record must hold the newest entry of every earlier backup, so a later backup that lacks entries an earlier one holds is a break (`backup_regressed`, worded "the backups X and Y differ at entry N", or "at or before entry N" when a copy cannot be read and N is only a bound, also when such a bound at or below N took part), unless a confirmed restore entry excuses it: the later copy holds that entry and is itself a whole verified chain, and the entry explains the earlier backup exactly as above (the restore below a backup described next). The 30-minute export checks this itself against the newest earlier backup whose manifest records a head; a backup whose manifest it cannot read is kept and named in the run's retention error, which is critical. When its snapshot does not hold that backup's newest entry, the run keeps that backup and raises a critical alert, unless a confirmed restore entry its snapshot holds explains that backup, judged from that backup's verified copy exactly as the nightly check judges it: then the alert is a warning naming the restore, and you confirm that restore from your own records. The export also checks that its own snapshot of the record is a whole verified chain from entry 1 to its head, and raises a critical alert on every run where it is not. Right after it takes its snapshot, before it writes its manifest, the export also checks that the record holds the snapshot's newest entry. The export checks for a recovery in progress once, before its snapshot, not between the snapshot and this check, so a restore begun in that window also shows as `held: false`, which you review like any other. When it does not, the export raises a critical alert ("the GOD record does not hold its own snapshot's newest entry N: the snapshot and the record differ at entry M (the snapshot was shaped, or entries were removed from the record after it)", or "at or before entry M" when the first difference cannot be named), and its manifest records `god_record.held: false` with that entry (`first_bad_seq`, with `first_bad_seq_bound: true` when the entry is only a bound). Such a backup is a break on every run while it is in the Blob store, whatever the record holds later, also after the record is rewritten to match it: no restore entry ever explains it, the nightly check reports it as a break (`backup_not_held`, at the entry the record differs from that backup's copy when the record does not hold its newest entry, else at the entry its manifest records, or "at or before" that entry when the manifest records it as a bound), and the retention always keeps it. An export whose snapshot the record holds records `held: true`. This finds a snapshot shaped while the record is not. It does not find a record rewritten from just before the snapshot until this check's read of the record ends, then put back. The snapshot and the record agree when the export checks them. One call reads at most 1,000 entries, so the read of a longer record takes more calls. For that case, the lasting signal comes from the nightly check, on every run, with the backups kept. It is a break (`backup_not_contained`), because the record does not hold that backup's newest entry. When a restore entry explains that backup, it is the `restore_below_backup` warning. A restore entry whose first receipt was in the Blob store before that backup was made never explains it. A restore entry forged over a record cut back to an older backup's head has no receipt in the Blob store (below) and is a break. The export also raises a critical alert when its snapshot has no `god_record` table at all while an earlier backup records a head ("its snapshot has no GOD record table"), since a backup never loses its head, and keeps that earlier backup. When the export cannot verify its own snapshot at all (the database failing on its read), it raises a critical alert saying "the GOD record's own snapshot could not be verified"; this is not a retention error. When it is the check against the record that failed, the alert ends "could not be verified: <error>; no restore will ever explain this backup": its manifest then records no `held`, so no restore entry ever explains that backup, and when the record does not hold its newest entry it is a break on every run. This finds an owner who keeps entries out of a backup while an earlier backup that holds them is in the Blob store; entries the owner keeps out of every backup from the very first one can still be removed without the check finding it. Backups made before migration 0149 (whose manifest has no `god_record` and that are older than the oldest backup that records a head) are skipped without a warning and counted (`pre_0149_backups`). They raise a warning, never a heartbeat, in these cases: the newest backup's manifest cannot be read or records no head (`newest_backup_unusable`; the check then uses the newest backup before it that records one); an older backup's manifest cannot be read or records no head, so it cannot be held against the record (`backup_unusable`); a backup made after the one a restore entry cites records entries the record no longer holds (`restore_below_backup`); a backup's own copy of the record is not a whole verified chain from entry 1 to its head (`backup_not_chain`, naming each such backup and the first entry that fails, or saying the copy "does not read as the record's columns" when the file has the digest its manifest records but its rows do not parse under the columns the manifest names, or that it "cannot be read" when the file is missing or has another digest than its manifest records); more than 4 backups are kept only because a restore entry whose receipt or manifest copy is missing cites them (`retention_pinned`, naming the count and the restore entries), which the nightly job, the installer's diagnostics and the manifests of both exports raise alike, on every run, against the retention's own settings: confirm those restores (below); a receipt replaced by a later confirmed restore below its entry (`restore_receipt_superseded`); and a record holding entries with no usable backup of this installation and no confirmed restore (`anchor_missing`), as after a restore by other means into a new project until its first backup and `--carry-from` (below). The `restore_below_backup` warning comes on every run while that backup is in the store. A restore onto a new, empty Supabase project, as above, starts a new folder in the Blob store and raises neither; the restore's receipt keeps a copy of the cited manifest under the new installation (below), so the check finds it even after the old folder is gone. Every restore entry stays checked: a restore entry whose cited manifest (under `exports/`, or the copy beside its receipt) is missing, or has another digest or head, or that has no receipt, is a break at that entry. The 30-minute export's retention keeps that backup until the entry's receipt and manifest copy exist, and on every run every backup whose head the record does not hold, explained by a restore or not, every backup whose head its own snapshot does not hold, and every backup whose manifest records `held: false`, beyond its usual 48 half-hourly and 30 daily ones: these backups stay until an operator removes them. Remove one only once you have resolved its break or confirmed its restore, and before you remove any backup that a `restore_below_backup` warning names, check that its export id (a UTC time) is earlier than the time you ran the restore. A named backup made after the restore is evidence that a snapshot was shaped or a restore was forged: keep it and treat it as a break. A backup whose manifest the retention cannot read is kept for that run and named in the run's retention error. A restore from an upgrade's backup directory cites a backup the Blob store does not hold; its receipt's manifest copy confirms it like any other. A backup made before migration 0149 records no GOD record head, so restoring it appends no restore entry: restored in place, the installation's backups made after migration 0149 are then not held by the record and nothing explains them, so the check is critical until an operator removes those backups by hand; restored onto a new project, its check has no anchor until its first backup, 30 minutes later. The manifests of the complete project archive and the GOD record export record the same check, its warnings included (`god_record.warnings`), so an export taken while the check warns says so. The archive's manifest names the backup its check used (`god_record.backup`); the archive keeps the backups it read for 60 seconds, so they can be up to a minute older than the newest, while the GOD record export reads the store afresh each time.

**What the GOD record check cannot find (R-56).** The check finds a changed or removed entry at its next run. It cannot prevent the change, and it does not find every change. A person with write access to the database can remove the entries added after the newest backup, and the entries that they kept out of every backup from the first one, and no check finds it. A person with write access to the database and the store's token, or with write access to the database and a pending receipt file before its confirm run, can forge a confirmed restore. A database owner who replaces the database's check functions can make the manifest of the GOD record export or of the complete project archive read as intact. They cannot do that to the nightly job, the installer's diagnostics or the 30-minute export's own check, which compute the chain in application code. Run each pending receipt file's confirm step soon, and read every critical alert of the nightly check.

**Override acts and direction tokens during a maintenance window (REQ-GOD-05, REQ-GOD-09; DEC-386, DEC-387).** A maintenance window is open while the recovery flag is on: during an upgrade or a restore, and while the administrator keeps "Recovery mode" on. In a window, the application refuses every write with `core:maintenance`. Some writes stay open. A person or an agent can propose an override act and cancel one. A person can make a direction token and revoke one. An override act that names `core:maintenance` among the rules it sets aside can write. Only an act that names `core:maintenance` is applied or used during a window. The application refuses another act at its approval, at its use, and at its proposal by an agent that runs unattended. Such a refusal writes nothing. A proposed act stays proposed, and an approved act stays not used. The application keeps no record of the refused proposal of an agent that runs unattended. A restore can lose or overwrite the write of an act applied during a window, so read the record and the act's subject after the restore. A proposal, a cancellation, a direction token and a revocation made during a window can also be lost to the restore that the window prepares. After such a restore, the restored database does not hold them: an act cancelled during the window reads as not cancelled, and a token revoked during the window reads as not revoked. Ask the person who made the change, or the organization owner, to make it again: on the act's statement screen, on My account or on the Organization screen.

**Switches turned off during a maintenance window (REQ-CH-04, REQ-UPD-03; DEC-592).** The organization owner can turn remote MCP, the update check and the entitlement fetch off during a maintenance window. The application refuses "on" until the window ends. A restore from a backup that was made before the switch was turned off turns it on again. So after such a restore, ask the organization owner to look at the three switches on the Organization screen: remote MCP and the update check on the Maintenance tab, and the entitlement fetch on the Modules tab.

**Revoking a paired credential during a maintenance window (REQ-CH-03; DEC-452).** A person can revoke their own paired credential for the CLI or MCP during a maintenance window. The organization owner can revoke the credential of any person during a window too. The application does not refuse this write. The credential is refused at its next request. A restore from a backup that was made before the revocation undoes it. Then the credential is valid again until someone revokes it again or it expires. So after such a restore, ask each person who revoked a credential during the window to revoke it again. As the organization owner, you can also revoke it yourself. The person does this on Connected devices (`/connect`). The organization owner does it on the Organization screen, People tab, "Paired credentials".

**A secret value in an override act (REQ-GOD-05; T-GOD02-14).** The migration `god_secret_inputs` refuses a new override act whose inputs hold a secret value: an AI key, or a credential, a code or a token in a field for its fingerprint. An act that was proposed before the migration can still hold one, in its row and in its entry of the override record. After the upgrade that brings this migration, do these steps on each installation, on staging first and then on production:

1. Read the migration's notice in the output of the upgrade: `god_secret_inputs: N device(s) revoked; the stored value of M device(s) replaced`. N is the number of workstations that the migration revoked, because their stored value was not a fingerprint. Usually N is 0. Each of these workstations must be paired again. An upgrade can hide the notice. In that case, the person sees the workstation as revoked on My workstation. Tell the person to pair it again.
2. Run the scan. It changes nothing, and it prints no value:

```bash
node installer/cli.mjs god-secret-scan --config install.env
```

The scan names each act by its id and each entry of the override record by its number, with the fields that hold a value. It reads the inputs of the acts and the "With:" line of the entries, also when the act is gone. It also names an act or an entry whose inputs it could not read: look at its statement yourself. It exits with 0 when it finds nothing and with 1 when there is something to look at. It does not read free text such as a reason, the request log (which holds the same statement as the act), the backups, the mirror or the exports made before.

If the scan finds a value, make the value useless, because the entry cannot be changed and the copies stay. For an AI key, make a new key at the provider, save it on the AI tab and delete the old key at the provider. For a credential of an agent, rotate it on the People tab. For a pairing code or a direction token, wait until it has expired or revoke it. For a workstation, revoke it and pair it again. For a paired credential of the CLI or MCP (`hash`), revoke it on Connected devices and pair the client again. For the password of the mail provider (`mail_digest`), make a new password at the provider, set `NOTICE_SMTP_PASSWORD` to it and deploy again as section 13 says. Then write down the act's id and what you did. A later scan names the same act and entry again: this is correct.

**Restore receipts.** Every restore, the installer's after a failed upgrade included, confirms its restore entry outside the database. Right after the load commits it writes a pending receipt file, `god-restore-pending-<entry>-<digest>.json`, beside the backup directory when that is a local directory it can write to, else in the directory `--pending-dir` names, else in the working directory, and it prints the file's contents. Keep that file, or save the printed contents as a file, until the receipt is confirmed: if it is lost, the restore stays a critical break (`restore_unconfirmed`) for good. With `BLOB_READ_WRITE_TOKEN` set, the restore then runs its confirm step at once: under the new installation's folder `god-restores/<identity>/` it writes a copy of the cited manifest and then the receipt, skipping a file that is already there with the same bytes and refusing one with other bytes, and removes the pending file. The identity is derived from the target's Supabase project reference (the host `db.<ref>.supabase.co` or the pooler's user `postgres.<ref>`); a restore whose reference cannot be derived is refused before it loads anything. A store write that fails never refuses the recovery: the restore stands, and the pending file stays. Without the token, or after a failed write, run the confirm step yourself with the store's token:

```bash
BLOB_READ_WRITE_TOKEN=... node installer/restore-export.mjs --target "<the restored project's session-pooler URL>" --receipt god-restore-pending-<entry>-<digest>.json [--dir <the backup directory>]
```

It checks the file against the restored record (a restore entry with that number and digest, citing that backup and manifest digest) and against the cited manifest (from `--dir`, else the Blob store), and confirms only the entry the file names. Running it twice is harmless: identical files are skipped.

**An earlier unconfirmed restore.** A restore of a backup that itself came from an earlier restore carries that earlier restore's receipt and manifest copy from the old installation's folder to the new one. When the earlier restore was never confirmed, its entry has no receipt to carry: the new restore still writes its own receipt, using the store's token, names the earlier entry, and keeps its own pending file. Then run the earlier restore's pending file with `--receipt` against its own project, or, when that project is gone, against the new one (it counts as descended from the old installation when its record holds a later restore of a backup whose manifest records the old installation as `source_identity`, or a carry marker from it); this writes the receipt under the old installation's folder. When the new restore ran without the token, so that its own receipt and manifest copy are not yet in the store, the new project cannot yet be shown to descend from the old installation: run the new restore's pending file first, then the earlier one. Run the new restore's pending file with `--receipt` again: it now carries the earlier receipt and removes itself. When the earlier pending file is lost, the earlier entry stays a break in every later restore.

**A restore by other means.** A restore in place by other means (a Supabase daily backup restored over the project) is not used once the GOD record exists: the record goes back while receipts of later restores stay, which reads as a break. If one was done, the remedy is removals after review: remove the carried copies of the affected receipts under other installations' folders first (a drill's included, which needs that test project gone), then the receipts and manifest copies under this installation's folder whose entries neither this record nor a kept backup holds. A restore by other means into a new project is followed by the carry run, with the new project's connection and the store's token:

```bash
BLOB_READ_WRITE_TOKEN=... node installer/restore-export.mjs --target "<the new project's session-pooler URL>" --carry-from <the old installation's 16-character identity>
```

It byte-copies every receipt and manifest copy the store holds under the old identity whose entry the new record holds, and writes a carry marker `god-restores/<new>/carried-from-<old>.json`, so a second run skips it. It refuses the new project's own identity, a new project whose check reports any break other than a restore's missing receipt, and an identity under which the store holds neither a backup nor an original receipt that the new record holds, so a drill's receipts cannot be carried into production. When a carry ran into a project and a later project is restored from it with the restore tool, run the same `--carry-from <the old identity>` into the later project as well; after an earlier pending file is confirmed under the old identity (above), run the carry again to bring that receipt over. A carry marker is no receipt: the checks never read it as one, retention never removes it, and only an operator removes it, after review.

**Removals after review.** Retention never removes a receipt, a manifest copy or a carry marker under `god-restores/`. Remove a receipt and its manifest copy only once neither the record of the folder they are in (none, when that project no longer exists) nor any kept backup holds their entry, and no carried copy of them exists under another installation's folder (remove those first). Remove a backup kept as evidence (one the record does not hold, one whose manifest records `held: false`, one a restore cites) only after you reviewed its break or warning, as above. These steps are also in the recovery runbook's section 3 (`sdd/plan/ops/runbook.md`).

**After a failed upgrade.** When every migration was applied (verify, the deploy or a later step failed), fix the cause and
finish the upgrade with `--resume` (section 6). When apply stopped part way, resume is refused and the restore below is the way
back.

1. Create a new Supabase project and prepare it as in section 2, steps 1 and 3: in the Google OAuth client, add the new
   project's callback `https://<new ref>.supabase.co/auth/v1/callback` to the authorized redirect URIs. Write a configuration
   file for it (the new project's URL, keys, connection string and CA; the rest unchanged).
2. In Vercel, point `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` at the new
   project first: the restore deploys the application, and the deployment takes the variables set at that moment.
3. Run, with the release the backup was taken from:

   ```bash
   node installer/cli.mjs restore --archive sdd-YEAR.MONTH.BUILD.tar.gz --signature sdd-YEAR.MONTH.BUILD.tar.gz.sig --operator "Your Name" --backup backups/before-YEAR.MONTH.BUILD --manifest-sha256 HEX --config restore.env
   ```

   For an export, and for a backup whose `objects-unreadable.txt` lists files, add `--objects DIR` (above). HEX stands for the backup's manifest SHA-256: from the upgrade report for an upgrade's backup. For an export no digest is
   readable without a database console, so use the downloaded manifest's own (`shasum -a 256 manifest.json`); the restore
   still checks every file against that manifest. The installer applies that release's migrations, loads the backup, checks
   every table against the manifest, re-creates the sign-in accounts, uploads the attachment files, verifies and deploys. The default report is `restore-report.json`.
   Right after the load it writes the pending receipt file beside the backup directory and prints it; set `BLOB_READ_WRITE_TOKEN` in the environment to confirm the receipt at once, otherwise keep the file and run `--receipt` afterwards ("Restore receipts" above). The report's "GOD record receipt" step says which.
   If you rolled the project back (Instant Rollback) during the incident, production does not take the restore's deployment
   until it is promoted: the deploy step then fails with `production-not-promoted` and names the deployment to promote
   (section 5, "When production does not serve the deploy").
   The restored installation has a new installation id and only the core on: install an entitlement file for it (section 15).

**Recovery in progress.** While you repair anything by hand, the administrator can switch the whole application to read-only
under Organization → Maintenance → "Recovery mode", with a reason everyone sees, and end it there. Recovery mode is a maintenance window: the override act and direction token writes above stay open in it. The revocation of a paired credential also stays open. The organization owner can also turn remote MCP, the update check and the entitlement fetch off, but not on.

**Drill.** At least as often as your policy says, restore the newest export onto a spare empty Supabase project with a
configuration that names a spare Vercel project (its variables set to the spare Supabase project), check that people and projects are there (for the projects, install an entitlement file for the spare installation's id first, section 14 and section 15), then delete the spare projects.
Record the date and the restore report.

## 8. Support diagnostics

When you ask for support, run:

```bash
node installer/cli.mjs diagnostics --archive sdd-YEAR.MONTH.BUILD.tar.gz --signature sdd-YEAR.MONTH.BUILD.tar.gz.sig --config install.env
```

It changes nothing and writes no file. It prints, as JSON: the release you named, the database's schema version, the verify
checks (with the number of enabled AI profiles), the configuration digest and whether an owner recovery is pending (its
time and method only) and the state of email notices that the notice job last recorded: "not configured", "verified at <time>"
or "changed since verification (seen <time>)" (section 13). It never prints a record, an attachment, an
email, a prompt or a configured value, and it is scanned for secrets before it is printed. The installation does not record
which release is deployed, so name the release you believe is installed: the migrations check shows whether the database
matches it. Exit code 0 means every check passed. You choose what to send; nothing is sent by the tool.

After an upgrade, also give its report with `--upgrade-report`:

```bash
node installer/cli.mjs diagnostics --archive sdd-YEAR.MONTH.BUILD.tar.gz --signature sdd-YEAR.MONTH.BUILD.tar.gz.sig --upgrade-report upgrade-report.json --config install.env
```

`upgrade_report` then gives the outcome of that report, word for word, and the time when the upgrade finished. It says that the report is still the last known change of the installation only when four conditions hold: the release of the report is the release you named, the database's last migration is the schema version of the report, the configuration digest is the digest of the report, and the recovery flag is as the report left it. If not, it names each condition that fails. A report that is out of date is not refused, and it does not change the exit code. A file that is not an upgrade report of this installer is refused with the reason.

The diagnostics cannot see which application your hosting serves now, with a report or without one, and `serving_application` says so. A promotion or a rollback that you do by hand in the hosting leaves no trace in the database. Look in your hosting to see which deployment serves.

The check "GOD record" runs whenever the release you named has the GOD record (its migrations include 0146 or a later one), whatever the database says about itself, and a failure to read the record's rows fails it ("could not run"). It verifies the record's chain and, with `BLOB_READ_WRITE_TOKEN` in the environment, reads the Blob store and checks every backup, restore and receipt rule as the nightly check does (section 7, "The GOD record check"), under this installation's identity, derived from the project reference in `NEXT_PUBLIC_SUPABASE_URL` (`https://<ref>.supabase.co`). Without the token the check passes when the chain verifies, and its detail says that no backup, restore or receipt rule was checked. With the token, a store that cannot be read, or a `NEXT_PUBLIC_SUPABASE_URL` that names no project reference (a custom domain), fails the check and says why; the nightly check raises its critical alert in both cases.

## 9. AI assistance

AI is off in a fresh installation and discovery works without it. A profile (an AI model and its provider) is used only after
the administrator enables it under Organization → AI → AI profiles. Before enabling one, the screen shows the
conditions to check with the provider: it must not train on your inputs or outputs, and must keep them for 30 days or less in
ordinary operation. CyberSkill cannot verify your provider contract; the administrator confirms the conditions, and the
confirmation is recorded with the profile.

**Cloud profiles and AI keys.** A profile is local (a member's paired workstation runs the model) or cloud: the application's
server sends the request to the provider's own endpoint, with a provider key. The administrator adds a cloud profile under
Organization → AI → AI profiles with its evaluation record, its adapter (Anthropic's Messages API is the one this release ships),
the HTTPS endpoint on that provider's host, the model and its estimated cost per request in USD, above zero; it starts disabled,
and enabling it shows the conditions above first. An endpoint that is not HTTPS or not on the adapter's host is refused, and so
is a cloud profile without an estimate (DEC-318). Each request on the organization's key reserves that estimate against the shared
allowance and is refused when the allowance cannot cover it, so set the estimate at or above what one request costs with that model.
Each cloud profile draws its key from the organization's
key, which only the administrator saves, replaces or removes under Organization → AI → AI keys, or, where the administrator
allows it for that profile, from a member's own key, which each member saves on their own screen, My AI keys. Before allowing
member keys the administrator reads and confirms the statement shown there: the organization does not check the training and
retention settings of members' own provider accounts. Requests on the organization's key count against the shared allowance;
requests on a member's key are paid by that member and reserve nothing. A request never moves to another key, member or profile.
A saved key is never shown again, to anyone: the screens show only that it exists, its provider, its state and when it was saved.

**The key-encryption key.** Saved keys are stored encrypted on the server under a key-encryption key that is never in the
database: it lives in Vercel (section 2 step 5) and in your configuration file (section 3): `PROVIDER_KEY_ENCRYPTION_KEY_V1`, 32 random bytes in base64 (`openssl rand -base64 32`, Type Secret), and
`PROVIDER_KEY_ENCRYPTION_KEY_CURRENT=1`. Set them only when your organization will save AI keys; without them the application
serves as before, and each save, each removal and each use of an AI key answers that keys are unavailable. The administrator
can still allow or withdraw member keys. The values are optional in the configuration file
(section 3) too: the installer checks each one's length when present, never prints it and leaves it out of every report. Keep
the value in your password manager; never paste it into a ticket, a chat or a pull request.

**Rotating it.** Add `PROVIDER_KEY_ENCRYPTION_KEY_V2` in Vercel and in your configuration file, set
`PROVIDER_KEY_ENCRYPTION_KEY_CURRENT=2` in both, redeploy, then re-encrypt every saved key under version 2 in one transaction:

```sh
node installer/cli.mjs keys rotate --config install.env
```

It prints how many keys it re-encrypted. A key whose version is not configured, or that does not decrypt, stops it with nothing
changed and names the key by its profile and saved time. Afterwards remove `PROVIDER_KEY_ENCRYPTION_KEY_V1` from Vercel and the
file.

**A lost key-encryption key, or a restore.** If a version still in use is lost, the keys under it cannot be read: requests that
would use them end with "key unavailable" and the application never deletes a key on its own. Remove them all, recorded with
the cause, then ask the administrator and the members to save their keys again:

```sh
node installer/cli.mjs keys reset --cause kek_unavailable --config install.env
```

An export and a backup leave the key table out, so a restore from one brings back no key (section 7); after a restore from a
Supabase platform backup, run `keys reset --cause restored` as section 7 says. Records are unaffected either way. In CyberSkill's
own installation no cloud profile is enabled and no member keys are allowed until a constitution revision allows them.

## 10. Security settings on your side

The installer checks the database part of the security baseline after every install and upgrade: verified TLS, row-level
security on every table, and the privilege catalog. These settings are outside the package and are yours to keep:

- **Key rotation.** Rotate the Supabase service-role key, the database password, the Google OAuth client secret, the Vercel
  token and `CRON_SECRET` on your schedule and whenever someone who knew them leaves. After a rotation, update the Vercel
  environment variables (and redeploy) and your configuration file.
- **Sign-in settings.** Google is the only sign-in provider; email sign-up, password sign-in and anonymous sign-ins stay off (install, upgrade, restore and the diagnostics check it); *Allow new users to sign up* stays on (install checks it), since a person's first Google sign-in creates their account; the OAuth consent screen stays *Internal* to your domain; the redirect URLs list only your application.
- **Hosting access.** Keep Vercel and Supabase team membership to the people who operate the installation, with two-factor
  authentication; keep secret environment variables of type Secret; never expose the service-role key to a browser or a script
  outside the installer.
- **Row-level security by default.** Keep row-level security enabled on every table, and create no tables, functions or
  grants in the database yourself: the next verify fails on anything the release did not declare.
- **Database connections.** Connect only over TLS verified against the project's CA; keep the CA file current.
- **The configuration file and backups** hold secrets or your data: keep them readable only by you, and delete them when no
  longer needed.

## 11. Uninstall

1. Take a final export or an upgrade-style backup and keep it as your organization's policy requires.
2. Delete the Vercel project (this removes the application, its environment variables and its scheduled jobs) and its Blob
   store once you hold the exports you need.
3. Delete the Supabase project.
4. Delete the Google OAuth client.
5. Revoke the Vercel token, and delete the configuration files, reports and backups you no longer need.

Nothing remains anywhere else: CyberSkill holds no copy of your data.

## 12. Versions and security fixes

Releases are named `YEAR.MONTH.BUILD`: the year and month in which the release's first candidate was built (in UTC), then a
build number that counts up by one with every release and never restarts, so `2027.1.1` reads "2027 Jan build 1". Each
release's notes begin with one line saying whether you must act before upgrading, after upgrading or not at all, and why;
the rest lists its database migrations, configuration changes and security fixes. Every fix, security fixes included, ships
in the newest build; nothing is back-ported. A build is supported while the month it was published is the current or the
previous calendar month, and the newest build always is; to receive a fix, upgrade to the newest build, which every
supported build upgrades to directly. Critical security fixes are published within 7 days
and high ones within 30 days of being found; applying a fix in your installation is your upgrade (section 6), never automatic.
An upgrade goes forward only: there are no down-migrations or downgrades; to go back, restore a backup (section 7). Support
works from the diagnostics of section 8, through the contact named in your licence grant.

## 13. Email notices

Email notices are off until you set them up. When they are on, the application emails a person when more things wait for them
than at the count it kept, at most once an hour per address (a notice held back by that limit does not change the count). The email says only the organization's name, how many things wait
and the links to them. For the organization owner it can also say that a notice about the entitlement waits, with the link to the Modules tab. It names no project, package, draft, delivery, person, module or date. Each person can turn it off on My work. The
notice job runs every 15 minutes (Vercel's scheduler, with `CRON_SECRET`).

**What you need.** An account with a mail provider that offers SMTP with TLS, a sending domain verified there, and a sending-only
password or key. The provider receives each recipient's address and the time of each notice, nothing else.

**Set it up.**

1. Put the five values in your configuration file (section 3): `NOTICE_SMTP_HOST`, `NOTICE_SMTP_PORT`, `NOTICE_SMTP_USER`,
   `NOTICE_SMTP_PASSWORD`, `NOTICE_FROM`.
2. Send one test message to an address you can read (in place of you@example.org, which the installer refuses):

   ```sh
   node installer/cli.mjs notices verify --to you@example.org --config install.env
   ```

   It checks the configuration as `install` does, then sends the test message. Only when the provider accepts it does it record
   the host, port, user and sender, a salted digest of all five values (the password included) and the time in the database, and
   print what it recorded. The password itself is never stored or printed. If the provider refuses, nothing is recorded.
3. Set the same five values in Vercel (section 2 step 5; `NOTICE_SMTP_PASSWORD` as Type Secret) and redeploy.

**Changing a value.** The application sends only while its five values give the recorded digest. A host, user or sender written
with extra spaces, or a port written with spaces, still matches; a password with an extra space does not. If you change any value
in Vercel, run `notices verify` again with the new values; until then nothing is sent, and diagnostics (section 8) say "changed
since verification (seen <time>)". To turn email notices off for everyone, remove the five values from Vercel: nothing is sent from then on, and diagnostics say "changed since verification" because a verification is still recorded.

**When a notice fails.** A failed notice blocks nothing anyone does. Each attempt is recorded with its address, time, count and
outcome (`sent`, `smtp_refused`, `smtp_unreachable`, `smtp_timeout` or `address_invalid`); a run with failures raises one alert
(`ALERT_WEBHOOK_URL`) with the outcome codes and how many failed, never an address.

**The email about unattended GOD acts.** An agent that runs unattended can do a GOD act that no person approves at that time. After the other notices, the same job tells the organization owner about these acts. It also tells the person whose approval of the grant covers them (the approver of record). The email gives the organization's name and the number of acts. A person who can read the GOD record also gets the link to it (`/god`). The email names no act, agent or person. A person gets it at most once an hour, apart from the hourly limit of the other notices. The setting on My work turns off both emails.

**The alert about unattended GOD acts (`god-unattended`).** The health check (`/api/v1/ops/health-check`, every 15 minutes) counts these acts in the 30 minutes before its quarter hour. A count above zero raises one alert to `ALERT_WEBHOOK_URL`. The alert gives the count only. It also counts each act whose own row a later GOD act deleted, because that row says if the act was unattended. The entry of such an act in the GOD record says who approved it. One act is in two runs, so it can raise two alerts. The alert also comes while recovery is in progress, while SDD is off, and when email notices are off. When you get it, ask the organization owner to read the GOD record. When the count could not be read, the alert says "count unknown": then see if the database answers, and read the log of the function.

## 14. Modules switched off

CyberOS is made of modules: SDD (Spec-Driven Delivery) and EVOLVE in this release, around a core that is always on. The organization owner switches a module on or off on the Organization screen's Modules tab (organization owner guide, "Modules"); no installer command switches one, and you never need to. With an entitlement file that names SDD, a fresh installation has SDD on and EVOLVE off. An installation upgraded from the release before the modules keeps SDD on and has EVOLVE off when the upgrade installs a file that names SDD. Without a file that verifies, only the core is on (section 15). Switching off deletes nothing: every record of the module stays in the database.

**Jobs.** The core's jobs run whatever the modules' states: the export (`/api/v1/cron/export`, every 30 minutes), the attachment mirror (`/api/v1/cron/mirror`, hourly), the health check (`/api/v1/ops/health-check`, every 15 minutes), and the GOD record check (`/api/v1/ops/god-check`, nightly), which verifies the GOD record's chain against the newest backup's head and raises a critical alert naming the first entry that does not match. The entitlement fetch (`/api/v1/cron/entitlement`, daily) is a core job too. It sends nothing while the organization owner's fetch switch is off (section 15). The update check (`/api/v1/cron/update-check`, daily) is also a core job. It sends nothing while its switch is off (section 6). SDD's jobs, the AI requests (`/api/v1/cron/inference`), the email notices (`/api/v1/cron/notices`) and the nightly journal check (`/api/v1/ops/journal-check`), do no work while SDD is off: each run answers 200, so the scheduler does not retry, and logs `skipped: module sdd off`. The email notices send nothing then, and nothing afterwards for that time: switching SDD on replays nothing.

**Backups and restore with a module off.** The export every 30 minutes and an upgrade's backup cover every table except the AI key table (section 7, "What a restore brings back"), the records of a module that is off included, and the history of the switches with them. A restore (section 7) loads every table the backup holds, whatever the modules' states in the backup or in the new project: the restore is one of the core's declared writers, run in your session as the database's owner, whose writes the module guard lets through. The restore keeps the switch history, not the states. A restore onto a new project makes a new installation id, so only the core is on after the restore, whatever the states in the backup (section 15). Install an entitlement file for the new id. Then the organization owner switches SDD on on the Modules tab to see the projects again. In a drill (section 7), check the people on Organization > People. To check the projects, install an entitlement file for the spare installation's id first, then the owner switches SDD on there.

**The upgrade with SDD off.** An upgrade (section 6) works with SDD off: every switch and its history are kept, no switch is added, and SDD is still off afterwards. The upgrade is one of the core's declared writers: its migrations run in your session as the database's owner (the connection the installer opens with the database password you hold), and the module guard lets the owner's writes through, so a migration that inserts, updates or deletes rows of SDD's tables applies with SDD off as it does with SDD on. You do not need the organization owner to switch SDD on before an upgrade. The same holds for any session of yours as the owner, such as the hosting provider's SQL editor or psql: it writes SDD's tables while SDD is off, so the switch limits the application's requests, not your own SQL.

**The module_off refusal.** While SDD is off, every request of SDD, through the screens, a direct request or the workstation connector, reads and exports included, is refused with status 422 and a JSON body naming the module and its state: `"error": "UNPROCESSABLE"`, `"reason": "module:module_off"`, `"module": "sdd"`, `"state": "off"`, and a message that starts with the code `[module:sdd:off]` followed by "SDD (Spec-Driven Delivery) is off on this installation. The organization owner switches it on, on the Organization screen's Modules tab.". A screen of SDD shows the same sentence. The database refuses a request's write of SDD's records with the same code, so a request under way when the owner switches off stores nothing. This is expected, not a fault: the remedy is the owner's switch. A request to switch a module from anyone but the organization owner is refused with status 403 and `"reason": "module:not_owner"`.

**The unread state.** When the database does not answer a module's state (it is down, or the connection failed), nothing of that module runs: its requests and its jobs answer 500 (`"error": "INTERNAL"`) and do nothing, and a job is run again at its next scheduled time. The screens hide the module's parts as if it were off, without the `module_off` code, and say "Whether SDD (Spec-Driven Delivery) is on could not be read just now; try again shortly."; the Modules tab offers no switch for it. Nothing is lost: once the database answers, every screen and job works as before. If it lasts, check the health check's alerts and run the support diagnostics (section 8), which do not report the module states themselves: the organization owner reads those on the Modules tab.

## 15. Entitlement

Each module except the core needs an entitlement, SDD included. The entitlement is a signed file from the entitlement issuer. The file names one installation id, the modules, an end time and a serial. The installation checks the file offline with the release's entitlement key. Without a file that verifies, only the core is on: people sign in, the organization owner manages people, and the export and the restore work. The first file that names SDD brings SDD on. After a time with no entitlement, a new file does not switch a module on by itself: the organization owner does that, on the Organization screen's Modules tab.

**The release's key.** A release holds its entitlement key in `installer/entitlement-signer.pub`, as one line that starts with `ssh-ed25519`. When the file has no such line, the release holds no key: the installer refuses every entitlement file with `[entitlement:no_signer]`, nothing is stored, and the installation runs with only the core on until you upgrade to a release that holds a key. Do not try to make or edit an entitlement file yourself: the installation refuses a file that the release's key did not sign.

**The installation id.** Install (section 5) makes the installation id. The install report shows it in the step `installation id`. The id never changes for that project. To read it again, run:

```bash
node installer/cli.mjs entitlement id --config install.env
```

The command prints the id, the file that the installation holds now with its serial and its end, and the state of each module. A line that starts with "attention:" says that you need another file. Use this command to see when the file ends: no email about the end goes to you.

**Getting a file.** The entitlement issuer is CyberSkill. Ask the contact at CyberSkill that gave you access to the release, and send:

- The installation id, copied from the command above.
- The modules that your organization needs, for example SDD.
- The serial of the file that the installation holds now, or "none". The new file must have a higher serial.

Send no password, no configuration file and no record of your organization. You get one file, `entitlement.json`. Save it as you got it, in the folder where you run the installer. If you open it in an editor, do not save it: the installer refuses a file whose signed values changed. The file is not a secret, but it works only for this installation. Keep a copy with your records.

**Installing a file.** When you have the file, run:

```bash
node installer/cli.mjs entitlement entitlement.json --config install.env
```

The installer verifies the file's signature before it connects. Then the database checks the installation id, the key and the serial. A refused file stores nothing, and the current file stays. The refusals are: `[entitlement:wrong_installation]` (the file names another installation id), `[entitlement:serial_not_newer]` (the file's serial is not newer than the installed file's), `[entitlement:key_not_current]` (the file was not verified with the key this release holds), `[entitlement:signature_invalid]`, `[entitlement:file_malformed]` and `[entitlement:no_signer]`. On success the installer prints the installation id, the serial, the end time and the modules, and then the state of each module. When a module is entitled and off, the line says that the organization owner switches it on. The installation also accepts a file that has ended already, or that names a module that this release does not have, because the issuer signed it. Such a file replaces the earlier one, and the installer prints a line that starts with "attention:". Then ask the issuer for a correct file with a higher serial. Exit codes: 0 installed, 1 refused or failed (nothing stored), 2 a wrong command line.

**The upgrade that brings entitlement.** An installation of an earlier release has no installation id. The first upgrade to a release that brings entitlement stops before it changes anything. It prints a new installation id and the two ways to go on. Ask the entitlement issuer for a file for that id, then run the upgrade again with the id and the file:

```bash
node installer/cli.mjs upgrade --archive sdd-YEAR.MONTH.BUILD.tar.gz --signature sdd-YEAR.MONTH.BUILD.tar.gz.sig --operator admin@example.org --target YEAR.MONTH.BUILD --backup backups/before-YEAR.MONTH.BUILD --config install.env --installation-id 0b6f2c1e-6a1d-4c3e-9f7a-2d5b8e4c1a90 --entitlement entitlement.json
```

Use the address of an administrator of your installation in place of admin@example.org. Replace the example id with the id that the first run printed, in lower case. The installer verifies the file before the backup, and refuses a file that names another id. The upgrade stores the id and installs the file after the migrations. To go on with only the core, give `--entitlement core` in place of the file, and install a file later with the `entitlement` command above. `--installation-id` and `--entitlement` go together, and only for this one upgrade. For a later upgrade, use the `entitlement` command. While this release holds no entitlement key, use `--entitlement core`.

**A release with a new entitlement key.** A release can bring a new key, for example after the earlier key was stolen. A file that is signed with the earlier key then entitles nothing. The upgrade to such a release says so before the backup, and the report has the step `entitlement key`. After that upgrade each module except the core is off, and every record is kept. You cannot install the new file before the upgrade, because the earlier release refuses it. Do these steps:

1. Before the upgrade, ask the entitlement issuer for a file that is signed with the new key. Its serial must be higher than the serial of the file that you have now.
2. Tell the people who use the installation that SDD is off for a short time.
3. Run the upgrade (section 6).
4. Install the new file with the `entitlement` command.
5. Ask the organization owner to switch each module on, on the Organization screen's Modules tab.

**A restore into a new project.** A restore (section 7) onto a new Supabase project is a new installation: it gets a new installation id of its own. The restore report shows it in the step `installation id`. The entitlement files in the backup name the old id, so they do not verify on the new project, and only the core is on after the restore. Ask the entitlement issuer for a file for the new id, then install it with the `entitlement` command.

**The daily entitlement fetch.** The installation can ask the entitlement issuer once a day for a newer file (`/api/v1/cron/entitlement`). It asks only when two conditions are true: `ENTITLEMENT_ENDPOINT` is set in Vercel (section 2, step 5), and the organization owner switched the fetch on, on the Modules tab. The fetch is off by default. A request sends only the installation id and the serial of the current file. A newer file goes through the same checks as a file that you install.

Set the same address in the configuration file (section 3) and in Vercel. The installer checks its form and puts it in the configuration digest of the report; the application reads the value in Vercel. While no address is set, the Modules tab says so, and no request leaves, also when the fetch is on.

## 16. After an override act: the lock-out recovery and the restore

A holder of the override right can do almost everything that the product can do. Two results of an override act can need you, the operator: the organization owner is locked out, or a part of the audit trail is deleted or changed. The owner's guide lists the risks (section "The override right is developer mode"). You do not need the override right for the steps below.

**When an override act locked the owner out (REQ-DIST-14, REQ-DIST-15; baseline R-78).** An override act can give the owner's role to another person or to an agent. The owner then no longer has the "Organization" screen and is locked out: do steps 1 to 5 below. Do them also when the owner cannot sign in for another reason.

In these other cases the owner still has the "Organization" screen and needs no recovery. A recovery that is not necessary ends the override right of each other holder.

- **The owner's admission ended.** The home page says that the account waits for admission. The owner opens the "Organization" screen and presses "Admit this person again" on their own row of the People tab.
- **The owner's override right ended.** When the admission also ended, the owner does that step first, because each other act of the owner waits for it. Then the owner presses "Grant override right" on their own row of the People tab. After that they press "Revoke override right" or "Revoke the override right of ..." for the holder who did the act, if that is necessary. The command `recover-owner` refuses this case (`current-owner`).
- **The owner's address in the records changed.** The owner loses nothing, because the access goes by their account. To correct the address, run `recover-owner` with the address that they sign in with, and ask them to sign in again. That also ends the override right of each other holder. Another way is a new override act.
- **Recovery mode is on.** It stops most writes (section 7). The owner ends it on the Maintenance tab first, and then does the other steps.

1. Speak with the owner, and make sure that the message comes from them. Agree on the person who becomes the owner and on their exact Google address.
2. Run `recover-owner` with that address (section 5, "When no owner can sign in"). You can name the owner's own address again: the command refuses it only while that owner is still admitted and their address in the records is the address that they sign in with. The command also ends an open maintenance window, and the report names the window. So do not run it while an upgrade or a restore runs.
3. Ask the named person to sign in with Google at once. Until that sign-in, each holder still has the override right. No override act stops, changes or deletes the pending recovery, and the owner of that time cannot hand the role over. Only the command `stop-owner-recovery` stops it (section 5). Nobody can start recovery mode while the recovery is pending, also not by an override act.
4. After the sign-in, the named person is the only organization owner, and the override right of each other holder has ended. Nothing else ends: another person stays admitted, and the credential of an agent stays valid.
5. Ask the new owner to open the override record (`/god`) and read the newest entries. They name the holder, the approver and the rules of each act. The owner then ends the admission of a person ("End admission of ...") or retires an identity ("Retire ...") on the People tab, if that is necessary.

The recovery does not undo the act. When the act also deleted records, read the next part.

**When an override act deleted or changed a part of the audit trail (REQ-GOD-04; baseline R-78).** An override act can delete other override acts, direction tokens and entries of the request log, or replace or empty a value in them. The override record keeps its entry of each act, with the statement and the fingerprints, but the deleted rows and the old values are gone. Only a restore puts them back into the installation, and it loses each change that people made after the export. So decide with the owner first:

- **Only read the deleted rows or the old values.** Do step 1 below, and read the files `tables/request_log.ndjson`, `tables/god_acts.ndjson` and `tables/god_direction_tokens.ndjson` of that export. Each line is one row. A restore is not necessary, and the installation does not change. This is usually the better way.
- **Return the installation to the time before the act.** Do the steps below.

1. Ask the owner for the time of the act: the override record (`/god`) shows the time of each entry in the GMT+7 time zone. The file `manifest.json` of an export gives the time of its content in UTC (`snapshot_at`), which is seven hours less. Choose the newest complete export whose `snapshot_at` is before the act. The store keeps the newest 48 exports, which is about one day, and one export of each day for 30 days. Download the export at once, because the store deletes older ones.
2. Ask the owner to press "Export the override record" on that screen and to keep the file. The restored database does not hold the entries that came after the export.
3. Ask the owner to start recovery mode (Organization, Maintenance tab, "Recovery mode", "Start recovery (read-only)"), so that nobody makes changes that the restore loses.
4. Restore the export into a new Supabase project with the `restore` command (section 7: "Restore", and steps 1 to 3 of "After a failed upgrade"). Keep the old project until the owner has read what they need from it.
5. The restored database has the state of the time before the act. The person or the agent that did the act can hold the override right again, and a credential that somebody revoked after the export is valid again. A direction token that somebody revoked after the export is also valid again, until its own expiry (at most 90 days after it was made). A person whose admission ended after the export is admitted again. Ask the owner to sign in first, to press "Revoke override right" or "Revoke the override right of ..." for that holder, and to revoke each such credential again. Then ask the owner to press "Revoke this token" for each such token, and "End admission of ..." for each such person.
6. If the owner of that time cannot sign in, run `recover-owner` with the configuration file of the new project.

An override act can also leave records in a state that a later operation does not expect. The database refuses some broken records, but not each one. When an operation fails after an override act, send the error text and the entry number of the act to support (section 8), and do not change the database by hand.
