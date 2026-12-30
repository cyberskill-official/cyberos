// Installer verify (T-DIST01-05; ADR-009 Decision 2 "Verify"; AC-DIST-03, REQ-DIST-05): after apply, the installation is
// checked read-only. The database: the applied migrations are exactly the release's (count and latest); every table in
// public has row-level security; the catalog sweep with the release's privilege-catalog.json finds nothing undeclared and
// nothing missing (installer/sweep.mjs, the suite's own sweep); nothing is executable by anon or PUBLIC beyond the catalog;
// the first owner's email is the configured one. Sign-in: the project's Auth settings have Google sign-in enabled and no
// other way to sign in (and, at install, sign-up allowed). Each check is {name, ok, detail}; a detail names objects and counts, never a configured value.
import { readAppliedMigrations } from "./apply.mjs";
import { PRIVATE_SCHEMA, privateSchemaAccess, sweep, sweepReport } from "./sweep.mjs";

/** Run `fn(client)` inside one READ ONLY transaction with a statement timeout; always rolled back. */
export async function readOnly(client, fn, timeout = "30s") {
  await client.query("begin read only");
  try {
    await client.query(`set local statement_timeout = '${/^\d+(ms|s)$/.test(timeout) ? timeout : "30s"}'`);
    return await fn(client);
  } finally {
    await client.query("rollback").catch(() => {});
  }
}

/** The privilege catalog of a release (privilege-catalog.json), checked for shape. */
export function parseCatalog(bytes) {
  let entries;
  try { entries = JSON.parse(Buffer.from(bytes).toString("utf8")); } catch { entries = null; }
  if (!Array.isArray(entries) || !entries.length || entries.some((e) => !e || typeof e !== "object"
      || !["grantee", "kind", "object", "privilege"].every((k) => typeof e[k] === "string" && e[k])))
    throw new Error("privilege-catalog.json is not a list of entries (grantee, kind, object, privilege)");
  return entries;
}

/** The database checks, on `db` (inside readOnly for a live database). `migrations` are the release's, in order. */
export async function verifyDatabase(db, { migrations, catalog, firstOwnerEmail, firstOwnerRequired = true }) {
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok, detail });

  const applied = await readAppliedMigrations(db);
  const same = applied.length === migrations.length && applied.every((a, i) => a.version === migrations[i].version && a.name === migrations[i].name);
  const latest = (l) => (l.length ? l[l.length - 1].version : "none");
  check("migrations", same, `${applied.length} applied, latest ${latest(applied)}; release ${migrations.length}, latest ${latest(migrations)}`);

  const noRls = (await db.query(`select case when n.nspname = 'public' then c.relname else n.nspname || '.' || c.relname end as relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                                  where n.nspname in ('public', $1) and c.relkind in ('r', 'p') and not c.relrowsecurity order by 1`, [PRIVATE_SCHEMA])).rows.map((r) => r.relname);
  check("row-level security", noRls.length === 0, noRls.length ? `tables without RLS: ${noRls.join(", ")}` : `every table in public and ${PRIVATE_SCHEMA}`);

  const swept = await sweep(db, catalog);
  const lines = sweepReport(swept);
  check("privilege catalog", lines.length === 0, lines.length ? lines.join("; ") : `PUBLIC, anon and authenticated hold exactly the ${catalog.length} catalog entries`);
  const anon = swept.undeclared.filter((u) => (u.grantee === "anon" || u.grantee === "PUBLIC") && u.kind === "function");
  check("anon executes nothing beyond the catalog", anon.length === 0, anon.length ? anon.map((u) => `${u.grantee} ${u.object}`).join("; ") : "none");

  // the private schema is outside the catalog: no role of the API holds a privilege in it (0252)
  const access = await privateSchemaAccess(db);
  check("private schema", access.length === 0, access.length ? access.map((a) => `${a.grantee} ${a.privilege} on ${a.kind} ${a.object}`).join("; ") : `no role of the API has access to ${PRIVATE_SCHEMA}`);

  // install: the configured email must be set. upgrade and restore (firstOwnerRequired false): an installation from
  // before 0094 has no settings row, or no settings table, and its first-owner step is closed once an S exists
  const table = (await db.query(`select to_regclass('public.installation_settings') is not null as present`)).rows[0]?.present;
  const stored = table ? (await db.query(`select first_owner_email from public.installation_settings where id = 1`)).rows[0]?.first_owner_email ?? null : null;
  const want = String(firstOwnerEmail ?? "").toLowerCase();
  if (stored !== null) check("first owner", stored === want, stored === want ? "the configured email is set" : "installation_settings names another email than FIRST_OWNER_EMAIL");
  else if (firstOwnerRequired) check("first owner", false, "no first owner email in installation_settings");
  else {
    const s = Number((await db.query(`select count(*)::int as n from public.org_admins`)).rows[0]?.n ?? 0);
    check("first owner", s > 0, s > 0 ? "no first-owner settings; the step is closed, an organization admin exists" : "no first-owner settings and no organization admin");
  }
  return checks;
}

/**
 * The ways to sign in, other than Google, that the Auth settings give as on: each provider of `external` (email, phone and
 * anonymous_users too), and saml and passkeys, for which the Auth service gives a value of their own. Sorted names.
 */
const otherSignIn = (body) => [...Object.entries(body.external).filter(([name, on]) => name !== "google" && on === true).map(([name]) => name),
  ...["saml", "passkeys"].filter((name) => body[`${name}_enabled`] === true)].sort();

/**
 * Sign-in configuration: Google sign-in is enabled on the project (Auth settings, read with the public key), and it is the only way
 * to sign in (REQ-ACC-01): with a password of Email, a person whose Google account the company closed still signs in. With
 * requireSignup (install only), new users may also sign up: with "Allow new users to sign up" off the first owner's Google
 * sign-in is refused (dist01-run3 S4); an installation that closed sign-up after its members joined still upgrades.
 */
export async function verifySignIn(values, fetch, { requireSignup = false, timeoutMs = 15000 } = {}) {
  try {
    const r = await fetch(`${values.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      redirect: "manual", signal: globalThis.AbortSignal.timeout(timeoutMs), headers: { apikey: values.NEXT_PUBLIC_SUPABASE_ANON_KEY } });
    const body = r.status === 200 ? await r.json().catch(() => null) : null;
    const google = body?.external?.google === true, open = body?.disable_signup !== true, signup = !requireSignup || open;
    const others = google ? otherSignIn(body) : [];
    const detail = r.status !== 200 ? `Auth settings answered HTTP ${r.status}`
      : !google ? "Google sign-in is not enabled in the project's Auth providers"
      : others.length ? `sign-in methods other than Google are on: ${others.join(", ")}; Google is the only permitted one, so turn off each other one in the project's Auth settings (Authentication, Sign In / Providers)`
      : !signup ? "\"Allow new users to sign up\" is off in the project's Auth settings; a new person's first Google sign-in, the first owner's included, is refused"
      : open ? "Google sign-in enabled" : "Google sign-in enabled; sign-up is off, so a new person cannot sign in";
    return { name: "sign-in", ok: google && !others.length && signup, detail };
  } catch {
    return { name: "sign-in", ok: false, detail: "Auth settings not reachable over verified HTTPS" };
  }
}
