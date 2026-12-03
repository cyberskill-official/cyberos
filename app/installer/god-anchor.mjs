// The GOD record's anchor outside the database (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-07; ADR-016 point 5; plan §6 row GOD-03;
// R-56; migration 0150). One reading of it for every check: the core's nightly job (app/src/ops/godRecord.ts), the installer's
// diagnostics, the GOD record export and the complete project archive; the database's god_record_check then verifies the chain
// against what this answers (DEC-248 clause 2). Plain JavaScript, so the installer runs it without the application's build.
//
// Every export's manifest, the 30-minute backup's included, records the record's newest entry: `god_record.head` = {seq,
// entry_sha256} (snapshotGodHead reads it from the same snapshot as the tables). The anchor is:
//   - the head of the newest backup whose manifest records one (the complete exports under exports/<identity>/, by export id, which
//     is their time). A newer backup whose manifest cannot be read or records no head is passed over, and the check then always
//     reports a warning naming it (source `backup`, reason `newest_backup_unusable`), never a plain heartbeat;
//   - unless a confirmed `restore` entry is later in time than that backup: a restore from an older backup legitimately ends the
//     record at that backup's head and appends the restore entry, so the newest backup's head is no longer in the record. The newest
//     confirmed such entry's cited head is then the anchor (source `restore`).
// Every restore entry is checked, whatever its time (REQ-GOD-07; plan row GOD-03). It is confirmed only outside the database: the
// manifest it cites exists in the store (exports/<identity>/<export id>/manifest.json), its SHA-256 is the one the entry records,
// the head that manifest records is the entry the restore entry follows, and the restore entry follows it directly (its seq is that
// head's plus one). A restore entry that is not confirmed (forged by direct database access, or citing a manifest the store no
// longer holds) is a break at that entry (`restore_unconfirmed`), on every run, also after later backups.
// The anchor never moves back on the database's word alone: a restore entry, and the time it records, live only in the database.
// So for every confirmed restore entry, each backup made after the backup it cites, up to and including the first whose recorded
// head reaches the restore entry's seq, must record a head that is contained in the record; one that does not, or whose manifest
// cannot be read or records no head, raises a warning (source `restore`, reason `restore_below_backup`) on every run, also after
// later backups, as long as that backup is in the store. The window ends at a backup the record itself places after the restore
// (contained, and at or past the restore entry's seq), never at the restore entry's recorded time. A legitimate restore from an
// older backup therefore warns too, until a confirmation outside the database exists (the analyst's to rule; not built): this
// fails closed.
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

/** The newest complete backup of `identity` in the store whose manifest records a head: {name, at, head, passed_over}, or null
 *  when the store holds no backup. `passed_over` names each newer backup whose manifest cannot be read or records no head, newest
 *  first; when no backup records a head, `head` is null, `name` and `at` are the newest backup's, and every backup is passed over.
 *  `store.list(prefix)` yields {path}; `store.read(path)` gives the bytes or null. */
export async function newestBackup(store, identity) {
  const root = `exports/${identity}/`;
  const ids = [];
  for await (const e of store.list(root)) {
    const m = e.path.slice(root.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/);
    if (m) ids.push(m[1]);
  }
  if (ids.length === 0) return null;
  ids.sort().reverse();
  const passed_over = [];
  for (const id of ids) {
    const read = await readManifest(store, `${root}${id}/manifest.json`);
    const head = read ? manifestHead(read.manifest) : null;
    if (head) return { name: `${identity}/${id}`, at: exportIdTime(id), head, passed_over };
    passed_over.push({ name: `${identity}/${id}`, reason: read ? "no_head" : "unreadable" });
  }
  return { name: `${identity}/${ids[0]}`, at: exportIdTime(ids[0]), head: null, passed_over };
}

/** The backups of `identity` made after export id `after` (by export id, which is a time also across identities), oldest first, up
 *  to and including the first whose recorded head reaches `seq`, each with the head its manifest records (null, with `unreadable`
 *  when the manifest cannot be read, when it records none). */
async function backupsAfter(store, identity, after, seq) {
  const root = `exports/${identity}/`;
  const ids = [];
  for await (const e of store.list(root)) {
    const m = e.path.slice(root.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/);
    if (m && m[1] > after) ids.push(m[1]);
  }
  const out = [];
  for (const id of ids.sort()) {
    const read = await readManifest(store, `${root}${id}/manifest.json`);
    const head = read ? manifestHead(read.manifest) : null;
    out.push(read ? { name: `${identity}/${id}`, head } : { name: `${identity}/${id}`, head: null, unreadable: true });
    if (head && head.seq >= seq) break;
  }
  return out;
}

/** A restore entry confirmed outside the database: {seq, occurred_at, backup, head}, or null when it is not. */
async function confirmRestore(store, r) {
  const m = RESTORE_STATEMENT.exec(r.statement ?? "");
  if (!m) return null;
  const [, name, digest, seqText, headSha] = m;
  const seq = Number(seqText);
  if (digest !== r.subject_sha256 || seq !== Number(r.cites_seq) || headSha !== r.prev_sha256 || Number(r.seq) !== seq + 1) return null;
  const read = await readManifest(store, manifestPath(name));
  if (!read || sha256(read.bytes) !== digest) return null;
  const head = manifestHead(read.manifest);
  if (!head || head.seq !== seq || head.entry_sha256 !== headSha) return null;
  return { seq: Number(r.seq), occurred_at: r.occurred_at, backup: name, head };
}

/** The argument of god_record_check (migration 0150): {anchor, source, backup, restore_break}; with `passed_over` when newer
 *  backups could not be used (godWarnings reads it) and `below_backup` when a confirmed restore has backups to hold against the
 *  record (restoreBelowBackup reads it); god_record_check ignores both. `backup` is newestBackup's answer; `restores`
 *  god_restore_entries()'s; `store` may be null (no anchor is read then). */
export async function chooseAnchor({ store, backup, restores }) {
  const fromBackup = backup?.head ? { anchor: backup.head, source: "backup", backup: backup.name } : { anchor: null, source: "none", backup: null };
  const passed = backup?.passed_over?.length ? { passed_over: backup.passed_over } : {};
  if (!store) return { ...fromBackup, restore_break: null, ...passed };
  // every restore entry, whatever its time: the first one not confirmed is the break
  const confirmed = [];
  let breakSeq = null;
  for (const r of [...(restores ?? [])].sort((a, b) => Number(a.seq) - Number(b.seq))) {
    const c = await confirmRestore(store, r);
    if (c) confirmed.push(c); else if (breakSeq === null) breakSeq = Number(r.seq);
  }
  const restore_break = breakSeq === null ? null : { seq: breakSeq, reason: "restore_unconfirmed" };
  // the anchor: the newest confirmed restore entry later than the backup used, else that backup's head
  const last = confirmed[confirmed.length - 1];
  const base = last && (!backup?.head || Date.parse(last.occurred_at) > backup.at)
    ? { anchor: last.head, source: "restore", backup: last.backup } : fromBackup;
  // the backups each confirmed restore must not contradict (never on the database's word alone)
  const identity = backup ? backup.name.split("/")[0] : null;
  const held = [];
  if (identity) for (const c of confirmed) {
    const later = await backupsAfter(store, identity, c.backup.split("/")[1], c.seq);
    if (later.length) held.push({ restore_seq: c.seq, backup: c.backup, later });
  }
  return { ...base, restore_break, ...passed, ...(held.length ? { below_backup: { restores: held } } : {}) };
}

/** The warning for a confirmed restore that a backup made after the one it cites contradicts (restore_below_backup), or null: each
 *  such backup's head checked against the entries through `check` (god_record_check, the one check), each difference reported. */
export async function restoreBelowBackup(input, check) {
  const held = input?.below_backup?.restores ?? [];
  const restores = [];
  for (const h of held) {
    const differences = [];
    for (const l of h.later) {
      if (!l.head) { differences.push({ backup: l.name, head: null, first_bad_seq: null, reason: l.unreadable ? "unreadable" : "no_head" }); continue; }
      const r = await check({ anchor: l.head, source: "backup", backup: l.name, restore_break: null });
      if (!r.ok) differences.push({ backup: l.name, head: l.head, first_bad_seq: r.first_bad_seq, reason: r.reason });
    }
    if (differences.length) restores.push({ restore_seq: h.restore_seq, backup: h.backup, later_checked: h.later.length, differences });
  }
  return restores.length ? { source: "restore", reason: "restore_below_backup", restores } : null;
}

/** The warning for newer backups the anchor passed over (their manifest unreadable or recording no head), or null. */
export function backupPassedOver(input) {
  const p = input?.passed_over ?? [];
  return p.length ? { source: "backup", reason: "newest_backup_unusable", newest_backup: p[0].name, anchor_backup: input.source === "backup" ? input.backup : null, passed_over: p } : null;
}

/** Every warning an operator must see for a check's answer `r` against `input`: the backups passed over, and on a chain that holds,
 *  a restore a later backup contradicts. A warning is never a heartbeat. */
export async function godWarnings(input, r, check) {
  const out = [];
  const passed = backupPassedOver(input);
  if (passed) out.push(passed);
  const below = r.ok ? await restoreBelowBackup(input, check) : null;
  if (below) out.push(below);
  return out;
}

/** The warnings in one sentence each, for the operators' alert and the installer's diagnostics. */
export function warningText(w, anchor) {
  if (w.reason === "newest_backup_unusable")
    return `newest_backup_unusable: the newest backup ${w.newest_backup}'s manifest ${w.passed_over[0].reason === "unreadable" ? "cannot be read" : "records no GOD record head"}`
      + `${w.passed_over.length > 1 ? ` (${w.passed_over.length} newer backups passed over)` : ""}; the check is anchored at `
      + `${w.anchor_backup ? `the older backup ${w.anchor_backup}${anchor ? ` (entry ${anchor.seq})` : ""}` : anchor ? `a restore entry's backup (entry ${anchor.seq})` : "no backup, so the removal of the newest entries is not checked"}`;
  return `restore_below_backup: ${w.restores.map((x) => `the restore entry ${x.restore_seq} (from the backup ${x.backup}): ${x.differences.length} of ${x.later_checked} backups made after that backup record entries the record no longer holds`).join("; ")}. Check that each restore was made by an operator`;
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
 *  god_record_check, with the warnings an operator must see (godWarnings). The installer's diagnostics call it as the database's
 *  owner; the job calls the same steps over the service role. */
export async function checkGodRecord(db, { store, identity }) {
  const restores = (await db.query(`select public.god_restore_entries() as r`)).rows[0].r;
  const backup = store && identity ? await newestBackup(store, identity) : null;
  const input = await chooseAnchor({ store, backup, restores });
  const check = async (i) => (await db.query(`select public.god_record_check($1::jsonb) as r`, [JSON.stringify(i)])).rows[0].r;
  const r = await check(input);
  const warnings = await godWarnings(input, r, check);
  return warnings.length ? { ...r, warnings } : r;
}
