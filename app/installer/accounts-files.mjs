// Sign-in accounts and stored files around a backup and a restore (restore-auth-storage; ADR-004 restore path "reconfigure Auth,
// rehydrate attachments by hash"; REQ-DIST-06; AC-DIST-04). A backup or an export holds the database's schema public only. On a
// new project that is not enough: each person's users.id must equal their Supabase Auth account's id (the sign-in callback upserts
// users by that id), and every attachment lives in the private bucket `evidence` at its objects.storage_path.
//   saveFiles        the upgrade's backup also downloads every stored file the database names (public.objects) into
//                    <backup>/objects/<sha256>, each checked against its recorded length and SHA-256. A file storage cannot
//                    give back intact is listed, not fatal (review M2 of PR #382): production already lacks it, the mirror
//                    sweeper reports it, and a restore takes it from the Blob mirror's copy (--objects).
//   backupFiles      the stored files a backup's own objects table names, read from the backup before anything is written, so
//                    a restore whose files are not all at hand is refused before it touches the new project (review M1).
//   recreateAccounts restore re-creates one Auth account per restored person (none for a service identity), with the same id and
//                    email, confirmed, through the Auth admin API; their next Google sign-in with that verified email links to it
//                    (Supabase links identities by verified email). The API also puts a password that nobody knows and an email
//                    identity on each account, and it has no call that leaves them out. Google is the only way to sign in
//                    (REQ-ACC-01), and the owner's account may have no other one (REQ-DIST-14, REQ-DIST-15), so removeMadeSignIn
//                    takes both away. An account that already exists with that id is left as it is: a password on it is somebody's.
//   restoreFiles     restore uploads every stored file the restored database names, from directories of <sha256> files (the
//                    backup's objects/, a copy of the Blob mirror's objects/), each checked first; never overwriting.
// Every request has a time limit (CALL_TIMEOUT_MS), so a stalled one fails the step instead of hanging it.
// The documented REST endpoints of the project, with the service key, and for removeMadeSignIn the database connection of the
// installer. Nothing here prints an email or a file's content.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { keyHeaders } from "./config.mjs";

export const BUCKET = "evidence";
export const CALL_TIMEOUT_MS = 600_000;   // a whole request, body included: a 100 MB file at well under 1 MB/s
const timed = (init) => ({ ...init, redirect: "manual", signal: globalThis.AbortSignal.timeout(CALL_TIMEOUT_MS) });
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");

/** The stored files the database names: {sha256, size, mime, path}, in hash order. */
export async function referencedFiles(db) {
  return (await db.query(`select sha256, size_bytes::text as size, mime, storage_path as path from public.objects order by sha256`)).rows
    .map((r) => ({ sha256: r.sha256, size: Number(r.size), mime: r.mime, path: r.path }));
}

/** The people the database names: {id, email}. A service identity is not one: it has no sign-in account (ADR-016 point 1). A release
 *  before 0147 has no column kind, and there each row is a person. */
export async function restoredPeople(db) {
  return (await db.query(`select id::text as id, email from public.users u where coalesce(to_jsonb(u)->>'kind', 'person') = 'person' order by id`)).rows;
}

/** Download each file into <dir>/<sha256>, checked. Returns {saved, unreadable: [sha256]} (a file storage did not give back intact). */
export async function saveFiles({ values, fetch, files, dir }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const unreadable = [];
  const done = new Set();
  for (const f of files) {
    if (done.has(f.sha256)) continue;   // one file kept under its hash, however many projects attach it (review N1 of PR #382)
    done.add(f.sha256);
    // any failure of this file (an error, a stall past the time limit, the body cut short) lists it: never an unexpected stop
    let bytes;
    try {
      const r = await fetch(`${values.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${BUCKET}/${encodePath(f.path)}`,
        timed({ headers: keyHeaders(values.SUPABASE_SERVICE_ROLE_KEY) }));
      bytes = r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null;
    } catch { bytes = null; }
    if (!bytes || bytes.byteLength !== f.size || sha256(bytes) !== f.sha256) { unreadable.push(f.sha256); continue; }
    writeFileSync(join(dir, f.sha256), bytes, { flag: "wx", mode: 0o600 });
  }
  return { saved: done.size - unreadable.length, unreadable };
}

/** The stored files a backup names ({sha256, size}), from its tables/objects.ndjson; [] when the backup has no objects table. */
export async function backupFiles(source) {
  const manifest = JSON.parse(Buffer.from(await source.read("manifest.json")).toString("utf8"));
  const t = manifest.tables.find((x) => x.name === "objects");
  if (!t) return [];
  const sha = t.columns.findIndex((c) => c.name === "sha256"), size = t.columns.findIndex((c) => c.name === "size_bytes");
  const text = Buffer.from(await source.read(t.file)).toString("utf8");
  return text.split("\n").filter(Boolean).map((l) => { const r = JSON.parse(l); return { sha256: r[sha], size: Number(r[size]) }; });
}

/** The first of `dirs` holding the file intact (its length and SHA-256), or null. */
export function findFile(f, dirs) {
  for (const d of dirs) {
    const p = d ? join(d, f.sha256) : null;
    if (!p || !existsSync(p)) continue;
    const bytes = readFileSync(p);
    if (bytes.byteLength === f.size && sha256(bytes) === f.sha256) return bytes;
  }
  return null;
}

/** The rights that removeMadeSignIn needs, as three yes or no values. The runbook has the same query (section 8). */
export const SIGN_IN_RIGHTS = "select has_table_privilege('auth.users', 'SELECT') and has_table_privilege('auth.users', 'UPDATE') as users_ok, has_table_privilege('auth.identities', 'SELECT') and has_table_privilege('auth.identities', 'DELETE') as identities_ok, not row_security_active('auth.users') and not row_security_active('auth.identities') as sees_all_rows";

/** Whether the session's role may do what removeMadeSignIn does. The restore asks before it writes anything. It only reads. */
export async function signInTablesAllowed(db) {
  const r = (await db.query(SIGN_IN_RIGHTS)).rows[0];
  return r.users_ok && r.identities_ok && r.sees_all_rows;
}

/** Takes away the password and the email identity that the Auth admin API put on the accounts `ids`, which this run made. It reads the
 *  result back: a row that a policy hides changes nothing and raises no error. Throws when an account still has one of them. */
async function removeMadeSignIn(db, ids) {
  await db.query(`with p as (update auth.users set encrypted_password = '' where id = any($1::uuid[]))
    delete from auth.identities where user_id = any($1::uuid[]) and provider = 'email'`, [ids]);
  const { n } = (await db.query(`select count(*)::int as n from auth.users u where u.id = any($1::uuid[]) and coalesce(u.encrypted_password, '') = ''
    and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')`, [ids])).rows[0];
  if (n !== ids.length) throw new Error("ERR_ACCOUNT_SIGN_IN: a made account still has a password or an email identity");
}

/** Re-create each person's Auth account with the same id, with Google as its only way to sign in. withClient runs a function with a
 *  database connection of the installer. Returns {created, existing, failed, reasons, kept}: counts, and the HTTP status and error
 *  code of each refusal, e.g. "422 email_exists"; nothing personal. kept counts the people whose account was there before and still has
 *  a password or an email identity: this run does not change it, and the owner check refuses it. */
export async function recreateAccounts({ values, fetch, withClient, people }) {
  const base = `${values.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`;
  const headers = { ...keyHeaders(values.SUPABASE_SERVICE_ROLE_KEY), "content-type": "application/json" };
  const out = { created: 0, existing: 0, failed: 0, reasons: [], kept: 0 };
  const made = [], found = [];
  for (const p of people) {
    let r, body;
    try {
      const got = await fetch(`${base}/${encodeURIComponent(p.id)}`, timed({ headers }));
      await got.body?.cancel?.();
      if (got.status === 200) { out.existing++; found.push(p.id); continue; }
      r = await fetch(base, timed({ method: "POST", headers, body: JSON.stringify({ id: p.id, email: p.email, email_confirm: true }) }));
      body = await r.json().catch(() => null);
    } catch {   // an error or a stall: counted with its reason (review N5 of PR #382)
      out.failed++;
      if (!out.reasons.includes("not reachable")) out.reasons.push("not reachable");
      continue;
    }
    if (r.status === 200 || r.status === 201) { out.created++; made.push(p.id); continue; }
    out.failed++;
    const why = `${r.status}${typeof body?.error_code === "string" && /^[a-z_]{1,40}$/.test(body.error_code) ? ` ${body.error_code}` : ""}`;
    if (!out.reasons.includes(why)) out.reasons.push(why);
  }
  if (made.length) await withClient((db) => removeMadeSignIn(db, made));
  if (found.length) out.kept = await withClient(async (db) => (await db.query(`select count(*)::int as n from auth.users u where u.id = any($1::uuid[])
    and (coalesce(u.encrypted_password, '') <> '' or exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email'))`, [found])).rows[0].n);
  return out;
}

/**
 * Upload each file, found intact in the first of `dirs` holding it, to its path. Returns {uploaded, present, missing, failed}
 * (counts); a file already at its path (Storage answers 409, or 400 naming a duplicate) counts as present, never overwritten.
 */
export async function restoreFiles({ values, fetch, files, dirs }) {
  const out = { uploaded: 0, present: 0, missing: 0, failed: 0 };
  for (const f of files) {
    const bytes = findFile(f, dirs);
    if (!bytes) { out.missing++; continue; }
    let r, text;
    try {
      r = await fetch(`${values.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodePath(f.path)}`, timed({
        method: "POST", body: bytes,
        headers: { ...keyHeaders(values.SUPABASE_SERVICE_ROLE_KEY), "content-type": f.mime, "x-upsert": "false" } }));
      text = await r.text();
    } catch { out.failed++; continue; }   // an error or a stall: counted, the step fails with the rest
    if (r.status === 200) out.uploaded++;
    else if (r.status === 409 || /already exists|duplicate/i.test(text)) out.present++;
    else out.failed++;
  }
  return out;
}
