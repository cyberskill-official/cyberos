// The GOD record's anchor outside the database (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-07; ADR-016 point 5; plan §6 row GOD-03;
// R-56; migration 0150). One reading of it for every check: the core's nightly job (app/src/ops/godRecord.ts), the installer's
// diagnostics, the GOD record export and the complete project archive; the database's god_record_check then verifies the chain
// against what this answers (DEC-248 clause 2). Plain JavaScript, so the installer runs it without the application's build.
//
// Every export's manifest, the 30-minute backup's included, records the record's newest entry: `god_record.head` = {seq,
// entry_sha256} (snapshotGodHead reads it from the same snapshot as the tables). The anchor is:
//   - the head of the newest backup (the newest complete export under exports/<identity>/, by its export id, which is its time);
//   - unless a `restore` entry is later in time than that backup: a restore from an older backup legitimately ends the record at
//     that backup's head and appends the restore entry, so the newest backup's head is no longer in the record. The newest such
//     entry is the anchor's source, and only when it is confirmed outside the database: the manifest it cites exists in the store
//     (exports/<identity>/<export id>/manifest.json), its SHA-256 is the one the entry records, the head that manifest records is
//     the entry the restore entry follows, and the restore entry follows it directly (its seq is that head's plus one). The anchor
//     is then that head. A restore entry that is not confirmed (forged by direct database access, or citing a manifest the store
//     no longer holds) is a break at that entry, and the newest backup's head stays the anchor;
//   - once a backup is made after the restore, that backup's head (the first rule).
// A restore entry lives only in the database, so a confirmed one whose anchor is lower than the newest backup's head never passes
// as a plain heartbeat (security review S1): an owner of the database could remove the newest entries and append a restore entry
// citing an older backup that is still in the store. The check then reports a warning an operator must see (source `restore`,
// reason `restore_below_backup`), and every backup made after the cited one up to the newest is still checked against the entries
// its manifest records, each difference reported; a later manifest that cannot be read or records no head is a difference too.
// How a restore is confirmed beyond this is the analyst's to rule; until then this fails closed.
// Without a store (no Blob token) or a backup there is no anchor: the chain is still verified from the first entry, but the removal
// of the newest entries cannot be found (R-56 discloses that entries added after the newest backup can be removed undetected).
import { createHash } from "node:crypto";
import { TextDecoder } from "node:util";

export const ZERO_SHA256 = "0".repeat(64);
const SHA = /^[0-9a-f]{64}$/;
const EXPORT_ID = /^\d{8}T\d{9}Z$/;
/** A backup as a restore entry cites it: the identity it was made under and its export id. */
export const BACKUP_NAME = /^[a-z0-9-]{1,64}\/\d{8}T\d{9}Z$/;
/** The restore entry's statement, as record_god_restore (migration 0150) writes it. */
export const RESTORE_STATEMENT = /^Restored from the backup ([a-z0-9-]{1,64}\/\d{8}T\d{9}Z) \(manifest SHA-256 ([0-9a-f]{64})\), whose newest GOD record entry is (\d+) \(([0-9a-f]{64})\)\.$/;

const sha256 = (b) => createHash("sha256").update(b).digest("hex");

/** The installation's identity in the store, from its Supabase project URL (as the application's headIdentity, src/ops/journal.ts,
 *  names its backups' directory exports/<identity>/; tested equal). */
export const supabaseIdentity = (url) => sha256(`supabase:${new URL(url).host.toLowerCase()}`).slice(0, 16);

/** The time an export id names, in ms; NaN for anything else. */
export function exportIdTime(id) {
  if (!EXPORT_ID.test(id)) return NaN;
  return Date.UTC(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13), +id.slice(13, 15), +id.slice(15, 18));
}

/** The newest entry in an export_snapshot() value (the god_record table's rows as text forms): {seq, entry_sha256}, (0, the zero
 *  digest) when the record is empty, null when the snapshot has no god_record table (a database from before migration 0146). */
export function snapshotGodHead(snap) {
  const t = (snap?.tables ?? []).find((x) => x.name === "god_record");
  if (!t) return null;
  const s = t.columns.findIndex((c) => c.name === "seq"); const d = t.columns.findIndex((c) => c.name === "entry_sha256");
  if (s < 0 || d < 0) throw new Error("the snapshot's god_record has no seq or entry_sha256 column");
  let head = { seq: 0, entry_sha256: ZERO_SHA256 };
  for (const r of t.rows) { const n = Number(r[s]); if (n > head.seq) head = { seq: n, entry_sha256: r[d] }; }
  return head;
}

/** The head a manifest records (`god_record.head`), or null when it records none or a malformed one. */
export function manifestHead(manifest) {
  const h = manifest?.god_record?.head;
  return h && Number.isSafeInteger(h.seq) && h.seq >= 0 && typeof h.entry_sha256 === "string" && SHA.test(h.entry_sha256) ? { seq: h.seq, entry_sha256: h.entry_sha256 } : null;
}

const manifestPath = (name) => { const [identity, id] = name.split("/"); return `exports/${identity}/${id}/manifest.json`; };

/** Reads and parses one manifest from the store: {bytes, manifest} or null when missing or not JSON. */
async function readManifest(store, path) {
  const bytes = await store.read(path);
  if (!bytes) return null;
  try { return { bytes, manifest: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) }; } catch { return null; }
}

/** The newest complete backup of `identity` in the store: {name, at, head}, or null when there is none. `store.list(prefix)`
 *  yields {path}; `store.read(path)` gives the bytes or null. */
export async function newestBackup(store, identity) {
  const root = `exports/${identity}/`;
  let newest = null;
  for await (const e of store.list(root)) {
    const m = e.path.slice(root.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/);
    if (m && (newest === null || m[1] > newest)) newest = m[1];
  }
  if (newest === null) return null;
  const read = await readManifest(store, `${root}${newest}/manifest.json`);
  return { name: `${identity}/${newest}`, at: exportIdTime(newest), head: read ? manifestHead(read.manifest) : null };
}

/** The backups of `identity` made after export id `after` up to `upTo` (both by export id), oldest first, each with the head its
 *  manifest records (null when the manifest cannot be read or records none). */
async function backupsBetween(store, identity, after, upTo) {
  const root = `exports/${identity}/`;
  const ids = [];
  for await (const e of store.list(root)) {
    const m = e.path.slice(root.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/);
    if (m && m[1] > after && m[1] <= upTo) ids.push(m[1]);
  }
  const out = [];
  for (const id of ids.sort()) {
    const read = await readManifest(store, `${root}${id}/manifest.json`);
    out.push({ name: `${identity}/${id}`, head: read ? manifestHead(read.manifest) : null });
  }
  return out;
}

/** The argument of god_record_check (migration 0150): {anchor, source, backup, restore_break}, and `below_backup` when a confirmed
 *  restore's anchor is lower than the newest backup's head (god_record_check ignores it; restoreBelowBackup reads it). `backup` is
 *  newestBackup's answer; `restores` god_restore_entries()'s; `store` may be null (no anchor is read then). */
export async function chooseAnchor({ store, backup, restores }) {
  const fromBackup = backup?.head ? { anchor: backup.head, source: "backup", backup: backup.name } : { anchor: null, source: "none", backup: null };
  if (!store) return { ...fromBackup, restore_break: null };
  const later = (restores ?? []).filter((r) => !backup || Date.parse(r.occurred_at) > backup.at).sort((a, b) => b.seq - a.seq);
  const r = later[0];
  if (!r) return { ...fromBackup, restore_break: null };
  const unconfirmed = { ...fromBackup, restore_break: { seq: r.seq, reason: "restore_unconfirmed" } };
  const m = RESTORE_STATEMENT.exec(r.statement ?? "");
  if (!m) return unconfirmed;
  const [, name, digest, seqText, headSha] = m;
  const seq = Number(seqText);
  if (digest !== r.subject_sha256 || seq !== Number(r.cites_seq) || headSha !== r.prev_sha256 || Number(r.seq) !== seq + 1) return unconfirmed;
  const read = await readManifest(store, manifestPath(name));
  if (!read || sha256(read.bytes) !== digest) return unconfirmed;
  const head = manifestHead(read.manifest);
  if (!head || head.seq !== seq || head.entry_sha256 !== headSha) return unconfirmed;
  const confirmed = { anchor: head, source: "restore", backup: name, restore_break: null };
  // the restore's anchor below the newest backup's head: a warning, never a plain heartbeat (S1). A newest backup whose manifest
  // records no head cannot be compared, so it is held below too (fail closed).
  if (backup && (!backup.head || head.seq < backup.head.seq)) {
    const newestId = backup.name.split("/")[1];
    const [citedIdentity, citedId] = name.split("/");
    const identity = backup.name.split("/")[0];
    const later = await backupsBetween(store, identity, citedIdentity === identity ? citedId : "", newestId);
    return { ...confirmed, below_backup: { restore_seq: Number(r.seq), newest_backup: backup.name, newest_head: backup.head, later } };
  }
  return confirmed;
}

/** The warning for a confirmed restore below the newest backup's head (S1), or null when the input carries none: each later
 *  backup's head checked against the entries through `check` (god_record_check, the one check), each difference reported. */
export async function restoreBelowBackup(input, check) {
  const b = input?.below_backup;
  if (!b) return null;
  const differences = [];
  for (const l of b.later) {
    if (!l.head) { differences.push({ backup: l.name, head: null, first_bad_seq: null, reason: "no_head" }); continue; }
    const r = await check({ anchor: l.head, source: "backup", backup: l.name, restore_break: null });
    if (!r.ok) differences.push({ backup: l.name, head: l.head, first_bad_seq: r.first_bad_seq, reason: r.reason });
  }
  return { source: "restore", reason: "restore_below_backup", restore_seq: b.restore_seq, anchor: input.anchor, backup: input.backup,
           newest_backup: b.newest_backup, newest_head: b.newest_head, later_checked: b.later.length, differences };
}

/** The Blob store (@vercel/blob) as the anchor reads it, for the installer; the application passes its own export store. */
export async function blobStore(token) {
  const { get, list } = await import("@vercel/blob");
  return {
    async *list(prefix) {
      for (let cursor; ;) {
        const page = await list({ prefix, cursor, limit: 1000, token });
        for (const b of page.blobs) yield { path: b.pathname };
        if (!page.hasMore || !page.cursor) return;
        cursor = page.cursor;
      }
    },
    async read(path) {
      const r = await get(path, { access: "private", useCache: false, token });
      if (!r || r.statusCode !== 200 || !r.stream) return null;
      const chunks = [];
      for await (const c of r.stream) chunks.push(c);
      return new Uint8Array(Buffer.concat(chunks));
    },
  };
}

/** The whole check through a query client (`db.query(sql, params)` → {rows}): the restore entries, the anchor, then the database's
 *  god_record_check, with the warning of a restore below the newest backup when there is one (S1). The installer's diagnostics call it as the database's owner; the job calls the same steps over the service role. */
export async function checkGodRecord(db, { store, identity }) {
  const restores = (await db.query(`select public.god_restore_entries() as r`)).rows[0].r;
  const backup = store && identity ? await newestBackup(store, identity) : null;
  const input = await chooseAnchor({ store, backup, restores });
  const check = async (i) => (await db.query(`select public.god_record_check($1::jsonb) as r`, [JSON.stringify(i)])).rows[0].r;
  const r = await check(input);
  const warning = r.ok ? await restoreBelowBackup(input, check) : null;
  return warning ? { ...r, warning } : r;
}
