// Sign-in accounts and stored files around a backup and a restore (restore-auth-storage; ADR-004 restore path "reconfigure Auth,
// rehydrate attachments by hash"; REQ-DIST-06; AC-DIST-04). A backup or an export holds the database's schema public only. On a
// new project that is not enough: each person's users.id must equal their Supabase Auth account's id (the sign-in callback upserts
// users by that id), and every attachment lives in the private bucket `evidence` at its objects.storage_path.
//   saveFiles        the upgrade's backup also downloads every stored file the database names (public.objects) into
//                    <backup>/objects/<sha256>, each checked against its recorded length and SHA-256.
//   recreateAccounts restore re-creates one Auth account per restored person, with the same id and email, confirmed, through the
//                    Auth admin API; their next Google sign-in with that verified email links to it (Supabase links identities
//                    by verified email). An account that already exists with that id is left as it is.
//   restoreFiles     restore uploads every stored file the restored database names, from a directory of <sha256> files (the
//                    backup's objects/, or a copy of the Blob mirror's objects/), each checked first; never overwriting.
// Only the documented REST endpoints of the project, with the service key; nothing here prints an email or a file's content.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { keyHeaders } from "./config.mjs";

export const BUCKET = "evidence";
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");

export class FilesError extends Error {
  constructor(message) { super(message); this.name = "FilesError"; }
}

/** The stored files the database names: {sha256, size, mime, path}, in hash order. */
export async function referencedFiles(db) {
  return (await db.query(`select sha256, size_bytes::text as size, mime, storage_path as path from public.objects order by sha256`)).rows
    .map((r) => ({ sha256: r.sha256, size: Number(r.size), mime: r.mime, path: r.path }));
}

/** The people the database names: {id, email}. */
export async function restoredPeople(db) {
  return (await db.query(`select id::text as id, email from public.users order by id`)).rows;
}

/** Download each file into <dir>/<sha256>, checked. Returns the count; throws FilesError naming the first failure by hash. */
export async function saveFiles({ values, fetch, files, dir }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const f of files) {
    const r = await fetch(`${values.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${BUCKET}/${encodePath(f.path)}`,
      { headers: keyHeaders(values.SUPABASE_SERVICE_ROLE_KEY), redirect: "manual" });
    const bytes = r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null;
    if (!bytes) throw new FilesError(`stored file ${f.sha256} could not be read (HTTP ${r.status})`);
    if (bytes.byteLength !== f.size || sha256(bytes) !== f.sha256) throw new FilesError(`stored file ${f.sha256} does not match its recorded length and SHA-256`);
    writeFileSync(join(dir, f.sha256), bytes, { flag: "wx", mode: 0o600 });
  }
  return files.length;
}

/** Re-create each person's Auth account with the same id. Returns {created, existing, failed} (counts; nothing personal). */
export async function recreateAccounts({ values, fetch, people }) {
  const base = `${values.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`;
  const headers = { ...keyHeaders(values.SUPABASE_SERVICE_ROLE_KEY), "content-type": "application/json" };
  const out = { created: 0, existing: 0, failed: 0 };
  for (const p of people) {
    const got = await fetch(`${base}/${encodeURIComponent(p.id)}`, { headers, redirect: "manual" });
    await got.body?.cancel?.();
    if (got.status === 200) { out.existing++; continue; }
    const r = await fetch(base, { method: "POST", headers, redirect: "manual", body: JSON.stringify({ id: p.id, email: p.email, email_confirm: true }) });
    await r.body?.cancel?.();
    if (r.status === 200 || r.status === 201) out.created++; else out.failed++;
  }
  return out;
}

/**
 * Upload each file from <dir>/<sha256> to its path, checked first. Returns {uploaded, present, missing, failed} (counts); a file
 * already at its path (a run repeated) counts as present, never overwritten.
 */
export async function restoreFiles({ values, fetch, files, dir }) {
  const out = { uploaded: 0, present: 0, missing: 0, failed: 0 };
  for (const f of files) {
    const p = join(dir, f.sha256);
    const bytes = existsSync(p) ? readFileSync(p) : null;
    if (!bytes || bytes.byteLength !== f.size || sha256(bytes) !== f.sha256) { out.missing++; continue; }
    const r = await fetch(`${values.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodePath(f.path)}`, {
      method: "POST", redirect: "manual", body: bytes,
      headers: { ...keyHeaders(values.SUPABASE_SERVICE_ROLE_KEY), "content-type": f.mime, "x-upsert": "false" } });
    const text = await r.text().catch(() => "");
    if (r.status === 200) out.uploaded++;
    else if (r.status === 409 || /already exists|duplicate/i.test(text)) out.present++;
    else out.failed++;
  }
  return out;
}
