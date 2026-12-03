// The GOD record's anchor outside the database (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-07; ADR-016 point 5; plan §6 row GOD-03;
// R-56; migration 0150). One reading of it for every check: the core's nightly job (app/src/ops/godRecord.ts), the installer's
// diagnostics, the GOD record export and the complete project archive; the database's god_record_check then verifies the chain
// against what this answers (DEC-248 clause 2). Plain JavaScript, so the installer runs it without the application's build.
//
// Every export's manifest, the 30-minute backup's included, records the record's newest entry: `god_record.head` = {seq,
// entry_sha256}, and every restore entry it holds: `god_record.restores` = [{seq, entry_sha256}] (snapshotGodHead and
// snapshotGodRestores read both from the same snapshot as the tables). On every check:
//   - Every restore entry is checked, whatever its time (REQ-GOD-07; plan row GOD-03). It is confirmed only outside the database: the
//     manifest it cites exists in the store (exports/<identity>/<export id>/manifest.json), its SHA-256 is the one the entry records,
//     the head that manifest records is the entry the restore entry follows, and the restore entry follows it directly (its seq is
//     that head's plus one). One that is not confirmed (forged by direct database access, or citing a manifest the store no longer
//     holds) is a break at that entry (`restore_unconfirmed`), on every run, also after later backups.
//   - Every backup of the installation in the store is held against the record, not only the newest (review round 2, H-A and H-B):
//     the head its manifest records must be in the record at that seq with that digest (god_record_uncontained, one query over the
//     pairs; a backup of an empty record is held). One that is not is a break (`backup_not_contained`), unless a confirmed restore
//     explains it. A restore R explains a backup only when (review round 3, H1; round 4, M1): its head is at or above R's seq, it was
//     made after the backup R cites (by export id, which is a time; for a restore from another installation's backup every backup of
//     this one), its manifest records a restores list, its own copy of the record (its god_record file) reads with the manifest's
//     digest and is a verified chain (copyIsChain: every column of the record in the file, seqs 1..head contiguous, each prev_sha256
//     the digest before it, the last row the manifest's head, and each entry_sha256 god_entry_sha256 of its row, computed in the
//     database by god_record_copy_break; review round 5, M1), and it does not hold R (neither the manifest's restores list nor the
//     copy has R's seq and digest), and its manifest records `held: true` (the closing rule, below; review round 8, L1: a manifest
//     that records a head but no `held`, made before round 7, by the installer, or by an export whose check failed, counts as not
//     held, with no recheck at a later run). Any other backup is never explained.
//     The break names the exact first entry at which the record differs from the backup's own copy (god_record_first_difference;
//     review round 3, M2); only when that copy cannot be read is it a bound (`first_bad_seq_bound`, "at or before entry N"). A manifest
//     with no god_record at all that is older than the oldest one with a head was made before migration 0150: it is skipped without a
//     warning and counted (`pre_0150_backups`; review round 3, M3). A backup a restore explains raises the warning
//     `restore_below_backup` on every run, as long as it is in the store: the anchor never moves back on the database's word alone
//     (a restore entry lives only in the database), so a legitimate restore from an older backup warns too, until a confirmation
//     outside the database exists (the analyst's to rule; not built). No time the database records is read (the owner could set it).
//   - Backups never go back (review round 4, H1): the headed backups in export-id order, each later backup's own copy of the record
//     (digest verified) must hold every earlier backup's head (same seq, same digest). The only exception (review round 5, H1) is a
//     confirmed restore entry R that the later copy holds (same seq and digest), the later copy a verified chain, and R explaining
//     the earlier backup (restoreExplains, the same predicate as above). Otherwise it is a break (`backup_regressed`), naming the
//     first entry at which the two copies differ; when the later copy cannot be read, a later head below an earlier one is the
//     break, as a bound. A minimum that is exact while a bound at or below it took part is reported as a bound ("at or before";
//     review round 5, L-3). So an owner who shapes the 30-minute export's snapshot to drop entries is found while the honest backup
//     is in the store, and the export's retention keeps every backup whose head the newest backup's copy does not hold.
//   - The closing rule (review round 6, F3; round 7, M1 and L1): right after export_snapshot, before its manifest is built, the
//     30-minute export holds its own snapshot's head against the record (god_record_uncontained; the maintenance guard rules out a
//     legitimate restore in between). When the record does not hold it, the run is critical, naming the first entry at which the
//     record differs from the snapshot (god_record_first_difference over the snapshot's own entries, else "at or before entry N"), and
//     the manifest records `god_record.held: false` with that `first_bad_seq` (and `first_bad_seq_bound: true` when it is only a
//     bound; review round 8, L4). A manifest with `held: false` is a break on every run while it is in the store, whatever the record
//     holds now (review round 8, L3): no restore ever explains it (restoreExplains), and godCheckInput counts it among the unexplained
//     backups, named as any other when the record does not hold its head, else at its recorded first_bad_seq (as a bound when the
//     manifest says so, or at its head's seq when it records none). The export's retention always keeps it. A held head records
//     `held: true`; a manifest from before round 7, or one whose check failed, records neither, and no restore explains it either
//     (L1). What the closing rule finds: a snapshot shaped while the record is not. A snapshot shaped around a restore entry R in
//     which R is removed or changed and the entries after it are left as they are is also not a verified chain (backup_not_chain at
//     every check, and never explained by R). What it does not find (review round 8, L2): a record rewritten from just before the
//     snapshot until the export holds the snapshot's head against it (one call later), then put back (the reviewer's C1 and D2),
//     since the snapshot and the record agree when the export checks them. For that, as for a forged restore over a truncated record
//     (C1b), the lasting signal is restore_below_backup on every run, with the backups kept, and nothing outside the database
//     confirms restores yet. What remains (R-56): entries the owner keeps out of every backup from the very first one can still be
//     removed undetected.
//   - A backup never loses its head (review round 7, L3): an export whose snapshot has no god_record table while an earlier backup
//     records a head is critical (god_record_missing), and that backup is kept.
//   - The anchor verify_god_chain checks the chain against is the newest backup's head when the record holds it and it is above the
//     newest confirmed restore's (by seq), else that restore's cited head (source `restore`). A newer backup whose manifest cannot be
//     read or records no head is passed over to the newest that records one, with the warning `newest_backup_unusable`; an older
//     one, which cannot be held against the record, raises `backup_unusable`. A warning is never a heartbeat.
//   - More than RETENTION_PINNED_LIMIT backups kept only because a restore entry cites them raise `retention_pinned` (review round
//     3, M1); the retention's plan (planRetention and its settings) lives here, so every checker raises it alike (round 4, M2).
//   - A headed backup whose own copy of the record reads but is not a verified chain from entry 1 to its head raises
//     `backup_not_chain`, naming the backup and the first entry that fails (review round 5, M-A), or, when the copy reads with its
//     digest but its rows do not parse under the columns its manifest names, with no entry (`first_bad_seq` null; review round 6,
//     F2); the 30-minute export checks its own snapshot the same way and is critical when it is not one.
//   - Memory (review round 6, F5): each backup is prepared inside the worker that reads it (copyChainBreak there, then only the map
//     seq -> entry_sha256 kept, its digests shared between backups), so full rows are held for at most READ_CONCURRENCY copies at a
//     time; a copy whose file digest, columns and head another backup shares is parsed and verified once.
// The warnings go into god_record_check's argument, which echoes them into its answer: the job, the diagnostics and the manifests of
// the GOD record export and the complete archive (which record that answer) all carry them (review round 2, M-A).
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
  const t = godTable(snap);
  if (!t) return null;
  let head = { seq: 0, entry_sha256: ZERO_SHA256 };
  for (const r of t.rows) { const n = Number(r[t.s]); if (n > head.seq) head = { seq: n, entry_sha256: r[t.d] }; }
  return head;
}

/** Every restore entry in an export_snapshot() value, from the same snapshot as the head: [{seq, entry_sha256}] by seq, null when the
 *  snapshot has no god_record table (review round 3, H1: a backup that holds a restore entry is never explained by it). */
export function snapshotGodRestores(snap) {
  const t = godTable(snap);
  if (!t) return null;
  const k = t.columns.findIndex((c) => c.name === "entry_kind");
  if (k < 0) throw new Error("the snapshot's god_record has no entry_kind column");
  return t.rows.filter((r) => r[k] === "restore").map((r) => ({ seq: Number(r[t.s]), entry_sha256: r[t.d] })).sort((a, b) => a.seq - b.seq);
}
/** Every entry in an export_snapshot() value as a map seq -> entry_sha256, null when the snapshot has no god_record table: the
 *  30-minute export holds the backups it keeps against its own snapshot with it (review round 4, H1). */
export function snapshotGodEntries(snap) {
  const t = godTable(snap);
  return t ? new Map(t.rows.map((r) => [Number(r[t.s]), r[t.d]])) : null;
}
/** Whether a copy of the record (a map seq -> entry_sha256) holds the head: an empty record's head (0, the zero digest) always. */
export const copyHoldsHead = (map, h) => (h.seq === 0 && h.entry_sha256 === ZERO_SHA256) || map.get(h.seq) === h.entry_sha256;
/** The manifest's god_record block from an export_snapshot() value: {head, restores} (review round 3, H1), or {head: null} when
 *  the snapshot has no god_record table. The 30-minute export and the installer's backup write it alike. */
export function snapshotGodRecord(snap) {
  const head = snapshotGodHead(snap);
  return head ? { head, restores: snapshotGodRestores(snap) } : { head: null };
}
function godTable(snap) {
  const t = (snap?.tables ?? []).find((x) => x.name === "god_record");
  if (!t) return null;
  const s = t.columns.findIndex((c) => c.name === "seq"); const d = t.columns.findIndex((c) => c.name === "entry_sha256");
  if (s < 0 || d < 0) throw new Error("the snapshot's god_record has no seq or entry_sha256 column");
  return { ...t, s, d };
}

const isHead = (h) => h && Number.isSafeInteger(h.seq) && h.seq >= 0 && typeof h.entry_sha256 === "string" && SHA.test(h.entry_sha256);

/** The head a manifest records (`god_record.head`), or null when it records none or a malformed one. */
export function manifestHead(manifest) {
  const h = manifest?.god_record?.head;
  return isHead(h) ? { seq: h.seq, entry_sha256: h.entry_sha256 } : null;
}

/** Whether the record held the manifest's head when its export checked it (`god_record.held`, the closing rule; review round 7, L1):
 *  true or false, null when the manifest records neither (made before round 7, by the installer, or its check failed). */
export function manifestHeld(manifest) {
  const h = manifest?.god_record?.held;
  return h === true || h === false ? h : null;
}

/** Where a manifest that records `held: false` says the record differed from its snapshot (review round 8, L3 and L4): {seq, bound?}
 *  from `god_record.first_bad_seq` (a bound when `first_bad_seq_bound` is true), else a bound at its head's seq; null for any other
 *  manifest. */
export function manifestHeldBreak(manifest) {
  const head = manifestHead(manifest);
  if (manifestHeld(manifest) !== false || !head) return null;
  const s = manifest.god_record.first_bad_seq;
  if (Number.isSafeInteger(s) && s >= 1) return manifest.god_record.first_bad_seq_bound === true ? { seq: s, bound: true } : { seq: s };
  return { seq: Math.max(1, head.seq), bound: true };
}

/** The restore entries a manifest records it holds (`god_record.restores`), or null when it records no such list or a malformed one. */
export function manifestRestores(manifest) {
  const l = manifest?.god_record?.restores;
  return Array.isArray(l) && l.every((x) => isHead(x) && x.seq >= 1) ? l.map((x) => ({ seq: x.seq, entry_sha256: x.entry_sha256 })) : null;
}

const manifestPath = (name) => { const [identity, id] = name.split("/"); return `exports/${identity}/${id}/manifest.json`; };

/** Reads and parses one manifest from the store: {bytes, manifest} or null when missing or not JSON. */
async function readManifest(store, path) {
  const bytes = await store.read(path);
  if (!bytes) return null;
  try { return { bytes, manifest: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) }; } catch { return null; }
}

/** The manifests are read this many at a time (review round 3, L4). */
export const READ_CONCURRENCY = 8;
/** `fn` over `items`, at most `limit` at a time, the answers in the items' order. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i], i); };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Every complete backup of `identity` in the store (a manifest under exports/<identity>/<export id>/), oldest first: {name, id,
 *  head, restores, records, copy, has_god_record}; head null with `unusable` "unreadable" (the manifest cannot be read) or "no_head"
 *  (it records none). `records` is the manifest's god_record table file {file, sha256, columns}, when it names one; `copy` the
 *  backup's own copy of the record read from it (backupRecordCopy), null when it cannot be read, with `copy_unparsed` when it reads
 *  with its digest but its rows do not parse under those columns. Both reads of one backup are in one of the READ_CONCURRENCY
 *  workers, so the store is read at most that many at a time, and the complete archive's cache keeps the copies with the manifests
 *  (security review S2). With `chainBreak` (review round 6, F5), each backup is prepared in its worker as prepareBackups prepares it:
 *  the copy verified (copyChainBreak) and kept only as a map seq -> entry_sha256, so full rows are held for at most READ_CONCURRENCY
 *  copies at a time; a copy with the same file digest, columns and head as another is parsed and verified once. `store.list(prefix)`
 *  yields {path}; `store.read(path)` gives the bytes or null. */
export async function listBackups(store, identity, chainBreak) {
  const root = `exports/${identity}/`;
  const ids = [];
  for await (const e of store.list(root)) {
    const m = e.path.slice(root.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/);
    if (m) ids.push(m[1]);
  }
  const shared = sharing();
  return mapLimit([...new Set(ids)].sort(), READ_CONCURRENCY, async (id) => {
    const read = await readManifest(store, `${root}${id}/manifest.json`);
    if (!read) return { name: `${identity}/${id}`, id, head: null, restores: null, records: null, copy: null, has_god_record: false, unusable: "unreadable",
      ...(chainBreak ? { chain: false, chain_break: null } : {}) };
    return backupFromManifest(store, identity, id, read.manifest, chainBreak, shared);
  });
}

/** What the backups of one reading share (review round 6, F5): the prepared copies by copyKey, and each digest string once, so the
 *  maps of many backups that hold the same entries hold their digests once. */
function sharing() {
  const strings = new Map();
  return { prepared: new Map(), digest: (x) => { const v = strings.get(x); if (v !== undefined) return v; strings.set(x, x); return x; } };
}
/** The key a copy is verified once under (review round 6, F1): its file digest, the columns its manifest names, in their order (the
 *  same bytes read under other columns are another copy), and the head it must end at. */
const copyKey = (records, head) => `${records.sha256}:${JSON.stringify(records.columns)}:${head ? pair(head) : "none"}`;

/** One backup as listBackups gives it, from its manifest already read and parsed: the copy of the record is the one more read (the
 *  30-minute export judges its previous backup from it; review round 5, L-1); with `chainBreak`, prepared as prepareBackups prepares
 *  it (review round 6, F5). A store that fails while reading the copy throws, and so does `chainBreak`. */
export async function backupFromManifest(store, identity, id, manifest, chainBreak, shared = sharing()) {
  const name = `${identity}/${id}`;
  const head = manifestHead(manifest);
  const t = (Array.isArray(manifest?.tables) ? manifest.tables : []).find((x) => x?.name === "god_record");
  const records = t && typeof t.file === "string" && typeof t.sha256 === "string" && Array.isArray(t.columns) ? { file: t.file, sha256: t.sha256, columns: t.columns.map((c) => c?.name) } : null;
  const has_god_record = manifest !== null && typeof manifest === "object" && "god_record" in manifest;
  if (!head) return { name, id, head: null, restores: null, records, copy: null, has_god_record, unusable: "no_head", ...(chainBreak ? { chain: false, chain_break: null } : {}) };
  const b = { name, id, head, restores: manifestRestores(manifest), records, has_god_record, held: manifestHeld(manifest), held_break: manifestHeldBreak(manifest) };
  return { ...b, ...(chainBreak ? await preparedCopy(store, b, chainBreak, shared) : await backupRecordCopy(store, b)) };
}

/** A headed backup's copy prepared in the worker that reads it (review round 6, F5): {copy (a map seq -> entry_sha256, or null),
 *  chain, chain_break, copy_unparsed?}. Every backup's own file is read and its digest checked; it is parsed and verified once per
 *  copyKey, so a copy is never judged from another backup's bytes unless they are the same bytes under the same columns and head. */
async function preparedCopy(store, b, chainBreak, shared) {
  const none = { copy: null, chain: false, chain_break: null };
  const bytes = b.records ? await recordBytes(store, b.name, b.records) : null;
  if (!bytes) return none;
  const key = copyKey(b.records, b.head);
  let p = shared.prepared.get(key);
  if (!p) {
    p = (async () => {
      const rows = parseCopy(bytes, b.records.columns);
      if (!rows) return { ...none, copy_unparsed: true };
      const bad = await copyChainBreak(rows, b.head, chainBreak);
      return { copy: new Map(rows.map((x) => [x.seq, shared.digest(x.entry_sha256)])), chain: bad === null, chain_break: bad };
    })();
    shared.prepared.set(key, p);
  }
  return p;
}

/** The newest backup of `backups` (listBackups' answer) whose manifest records a head: {name, at, head, passed_over}, or null when
 *  there is none. `passed_over` names each newer backup whose manifest cannot be read or records no head, newest first; when no backup
 *  records a head, `head` is null, `name` and `at` are the newest backup's, and every backup is passed over. */
function newestOf(backups) {
  if (!backups.length) return null;
  const passed_over = [];
  for (const b of [...backups].reverse()) {
    if (b.head) return { name: b.name, at: exportIdTime(b.id), head: b.head, passed_over };
    passed_over.push({ name: b.name, reason: b.unusable });
  }
  const last = backups[backups.length - 1];
  return { name: last.name, at: exportIdTime(last.id), head: null, passed_over };
}

/** The restore entry's citation as its statement names it: {restore_seq, entry_sha256, backup, identity, export_id, manifest_sha256,
 *  head}, or null when the statement does not parse. On the database's word only: the retention pins by it (keeping more is safe). */
export function restoreCitation(r) {
  const m = RESTORE_STATEMENT.exec(r?.statement ?? "");
  if (!m) return null;
  const [, name, digest, seqText, headSha] = m;
  const [identity, export_id] = name.split("/");
  return { restore_seq: Number(r.seq), entry_sha256: r.entry_sha256 ?? null, backup: name, identity, export_id, manifest_sha256: digest,
    head: { seq: Number(seqText), entry_sha256: headSha } };
}

/** The first entry at which a copy of the record (copyRows' rows) is not a verified chain ending at `head`, or null when it is one
 *  (review round 4, M1; round 5, M1). The cheap checks here: every column of the record present, seqs 1..head contiguous, each
 *  prev_sha256 the digest of the entry before it (the zero digest for the first), the last row the head; then `chainBreak(rows)`,
 *  god_record_copy_break in the database, computes each entry's digest from its row as verify_god_chain does. A head of 0 with the
 *  zero digest is the empty record's: an empty copy is its chain. */
export async function copyChainBreak(copy, head, chainBreak) {
  if (!Array.isArray(copy) || !head) return 1;
  if (head.seq === 0) return copy.length === 0 && head.entry_sha256 === ZERO_SHA256 ? null : 1;
  for (let i = 0; i < copy.length; i++) {
    if (copy[i].seq !== i + 1 || copy[i].prev_sha256 !== (i === 0 ? ZERO_SHA256 : copy[i - 1].entry_sha256) || !copy[i].text) return i + 1;
    if (i + 1 === head.seq && copy[i].entry_sha256 !== head.entry_sha256) return head.seq;
  }
  if (copy.length !== head.seq) return Math.min(copy.length, head.seq) + 1;
  const bad = await chainBreak(copy.map((x) => x.text));
  return bad === null || bad === undefined ? null : Number(bad);
}
/** Whether a copy of the record is a verified chain ending at `head` (copyChainBreak). */
export const copyIsChain = async (copy, head, chainBreak) => (await copyChainBreak(copy, head, chainBreak)) === null;

/** The backups prepared for the check (review round 5, M1 and L-5): each headed backup's copy verified once (copyChainBreak; copies
 *  with the same file digest, columns and head are verified once: copyKey, review round 6, F1), then kept only as a map seq -> entry_sha256 (`copy`), with `chain` (whether
 *  it is a verified chain ending at the head) and `chain_break` (the first entry that fails, when it reads and is not one). A backup
 *  already prepared is passed through. */
export async function prepareBackups(backups, chainBreak) {
  const seen = new Map();
  return mapLimit(backups, READ_CONCURRENCY, async (b) => {
    if (b.copy instanceof Map || b.copy === null) return { ...b, chain: b.chain ?? false, chain_break: b.chain_break ?? null };
    const key = b.records ? copyKey(b.records, b.head) : null;
    let p = key ? seen.get(key) : undefined;
    if (!p) { p = copyChainBreak(b.copy, b.head, chainBreak); if (key) seen.set(key, p); }
    const bad = b.head ? await p : 1;
    return { ...b, copy: new Map(b.copy.map((x) => [x.seq, x.entry_sha256])), chain: bad === null, chain_break: bad };
  });
}

/** Whether the backup the restore `c` cites was made before the backup of `identity` with export id `id` (a backup of another
 *  installation, before every one of this). */
const citedBefore = (c, identity, id) => { const [citedIdentity, citedId] = c.backup.split("/"); return citedIdentity !== identity || citedId < id; };

/** Whether the restore `c` ({restore_seq, entry_sha256, backup}) explains the backup `b` ({id, head, restores, copy, chain, held}, as
 *  prepareBackups gives it) of `identity` (review round 3, H1; round 4, M1; round 5, M1): its manifest records that the record held its
 *  head when it was made (`held: true`, the closing rule; review round 7, L1; round 8, L1: a manifest that records no `held` counts as
 *  not held), its head is at or above the restore entry's
 *  seq, it was made after the backup the restore cites (for another installation's backup, any backup), its manifest records a
 *  restores list, its own copy of the record reads (digest verified) and is a verified chain ending at its head (`chain`), and it does
 *  not hold the restore entry (neither the list nor the copy has that seq and digest). Any other backup is never explained. */
export function restoreExplains(c, identity, b) {
  if (b.held !== true || !b.head || !Array.isArray(b.restores) || b.chain !== true || !(b.copy instanceof Map)) return false;
  const holds = (x) => x.seq === c.restore_seq && x.entry_sha256 === c.entry_sha256;
  return b.head.seq >= c.restore_seq && citedBefore(c, identity, b.id) && !b.restores.some(holds) && b.copy.get(c.restore_seq) !== c.entry_sha256;
}

/** A restore entry confirmed outside the database: {restore_seq, entry_sha256, backup, head}, or null when it is not. */
export async function confirmRestore(store, r) {
  const c = restoreCitation(r);
  if (!c) return null;
  if (c.manifest_sha256 !== r.subject_sha256 || c.head.seq !== Number(r.cites_seq) || c.head.entry_sha256 !== r.prev_sha256 || c.restore_seq !== c.head.seq + 1) return null;
  const read = await readManifest(store, manifestPath(c.backup));
  if (!read || sha256(read.bytes) !== c.manifest_sha256) return null;
  const head = manifestHead(read.manifest);
  if (!head || head.seq !== c.head.seq || head.entry_sha256 !== c.head.entry_sha256) return null;
  return { restore_seq: c.restore_seq, entry_sha256: c.entry_sha256, backup: c.backup, head };
}

/** Every column of the GOD record that its entry's digest covers, and the digest itself (god_entry_canonical, migration 0146): a
 *  copy that lacks one cannot be verified as a chain (review round 5, M1). */
export const GOD_RECORD_COLUMNS = ["seq", "id", "entry_kind", "act_id", "operation", "rule_codes", "approver_id", "holder_id", "holder_kind",
  "granter_id", "occurred_at", "subject_kind", "subject_id", "subject_sha256", "statement_sha256", "statement", "before_sha256", "content_gone",
  "cites_seq", "carried", "prev_sha256", "entry_sha256"];

/** The rows of a copy of the record (the god_record file's or the snapshot's rows: arrays of text forms in `columns`' order) as
 *  [{seq, entry_sha256, prev_sha256, text}] by seq: `text` every column of GOD_RECORD_COLUMNS as its text form, null when a column is
 *  missing (then the copy is never a verified chain); null when a row cannot be read. */
export function copyRows(columns, rows) {
  const s = columns.indexOf("seq"); const d = columns.indexOf("entry_sha256");
  if (s < 0 || d < 0) return null;
  const p = columns.indexOf("prev_sha256");
  const at = GOD_RECORD_COLUMNS.map((c) => columns.indexOf(c));
  const whole = at.every((i) => i >= 0);
  if (!rows.every((r) => Array.isArray(r) && r.every((v) => v === null || typeof v === "string"))) return null;
  const out = rows.map((r) => ({ seq: Number(r[s]), entry_sha256: r[d], prev_sha256: p < 0 ? null : r[p],
    text: whole ? Object.fromEntries(GOD_RECORD_COLUMNS.map((c, i) => [c, r[at[i]]])) : null }));
  return out.every((x) => Number.isSafeInteger(x.seq) && x.seq >= 1 && typeof x.entry_sha256 === "string" && SHA.test(x.entry_sha256)
    && (x.prev_sha256 === null || (typeof x.prev_sha256 === "string" && SHA.test(x.prev_sha256)))) ? out.sort((a, b) => a.seq - b.seq) : null;
}

/** The bytes of the god_record file a backup's manifest names, or null when it cannot be read or its digest is not the manifest's. */
async function recordBytes(store, name, records) {
  const [identity, id] = name.split("/");
  const bytes = await store.read(`exports/${identity}/${id}/${records.file}`);
  return bytes && sha256(bytes) === records.sha256 ? bytes : null;
}
/** A god_record file's rows under the columns its manifest names (copyRows), or null when they do not parse. */
function parseCopy(bytes, columns) {
  try { return copyRows(columns, new TextDecoder("utf-8", { fatal: true }).decode(bytes).split("\n").filter((l) => l !== "").map((l) => JSON.parse(l))); }
  catch { return null; }
}
/** A backup's own copy of the record, from the god_record file its manifest names, its digest verified (copyRows): {copy}, copy null
 *  when it cannot be read or its digest differs, and with `copy_unparsed` when it reads with its digest but its rows do not parse
 *  under the manifest's columns (review round 6, F2). */
async function backupRecordCopy(store, b) {
  const bytes = b.records ? await recordBytes(store, b.name, b.records) : null;
  if (!bytes) return { copy: null };
  const copy = parseCopy(bytes, b.records.columns);
  return copy ? { copy } : { copy: null, copy_unparsed: true };
}
const pair = (h) => `${h.seq}:${h.entry_sha256}`;

/** The lowest of the breaks `xs` ({seq, bound?}), an exact one before a bound at the same seq; reported as a bound when a bound at
 *  or below it took part (review round 5, L-3: the first bad entry is then known only to be at or before it). null when none. */
export function lowestBreak(xs) {
  let m = null;
  for (const x of xs) if (!m || x.seq < m.seq || (x.seq === m.seq && m.bound && !x.bound)) m = x;
  if (!m || m.bound || !xs.some((x) => x.bound && x.seq <= m.seq)) return m;
  return { ...m, bound: true };
}

/** The first break where backups go back (review round 4, H1): the headed backups `headed` (oldest first, as prepareBackups gives
 *  them), each later copy held against every earlier head. A later copy that lacks an earlier head is a break, unless (review round
 *  5, H1) a confirmed restore entry R (`confirmed`) excuses it: the later copy holds R (same seq and digest), the later copy is a
 *  verified chain, and R explains the earlier backup (restoreExplains). The break names the first entry at which the two copies
 *  differ; a bound when the earlier copy cannot be read (the first entry the later copy lacks, at most the earlier head's seq); when
 *  the later copy cannot be read, a later head below an earlier one is the break, as a bound at the entry after the later head.
 *  {seq, backup, earlier_backup, reason: "backup_regressed", bound?} with the lowest seq (lowestBreak), or null. */
export function backupRegression(headed, confirmed, identity) {
  const found = [];
  for (let j = 1; j < headed.length; j++) {
    const later = headed[j]; const lm = later.copy instanceof Map ? later.copy : null;
    for (let i = 0; i < j; i++) {
      const earlier = headed[i];
      const at = { backup: later.name, earlier_backup: earlier.name, reason: "backup_regressed" };
      if (!lm) {
        if (later.head.seq < earlier.head.seq) found.push({ ...at, seq: later.head.seq + 1, bound: true });
        continue;
      }
      if (copyHoldsHead(lm, earlier.head)) continue;
      // a restore: the later copy holds R and is a verified chain, and R explains the earlier backup (restore_below_backup)
      if (later.chain === true && confirmed.some((c) => lm.get(c.restore_seq) === c.entry_sha256 && restoreExplains(c, identity, earlier))) continue;
      const em = earlier.copy instanceof Map ? earlier.copy : null;
      let s = 1;
      if (em) { while (s < earlier.head.seq && lm.get(s) === em.get(s)) s++; found.push({ ...at, seq: s }); }
      else { while (s < earlier.head.seq && lm.has(s)) s++; found.push({ ...at, seq: s, bound: true }); }
    }
  }
  return lowestBreak(found);
}

/** The argument of god_record_check (migration 0150): {anchor, source, backup, restore_break, backup_break?, warnings?}, with
 *  `pre_0150_backups` (the count of backups made before the record's head was recorded, skipped; review round 3, M3), which the
 *  database ignores. `backups` is listBackups' answer for `identity`; `restores` god_restore_entries()'s; `uncontained(heads)`
 *  god_record_uncontained's (the heads the record does not hold, each with first_bad_seq); `firstDifference(entries)`
 *  god_record_first_difference's; `chainBreak(rows)` god_record_copy_break's (review round 5, M1: each backup's copy verified as a chain
 *  in the database, prepareBackups); `store` may be null (no anchor is read then). `nowMs` and `retain` are the retention's (its
 *  defaults when absent), for the warning retention_pinned (review round 4, M2). */
export async function godCheckInput({ store, identity, backups, restores, uncontained, firstDifference, chainBreak, nowMs, retain }) {
  if (!store) return { anchor: null, source: "none", backup: null, restore_break: null };
  // every restore entry, whatever its time: the first one not confirmed is the break
  const confirmed = [];
  let breakSeq = null;
  for (const r of [...(restores ?? [])].sort((a, b) => Number(a.seq) - Number(b.seq))) {
    const c = await confirmRestore(store, r);
    if (c) confirmed.push(c); else if (breakSeq === null) breakSeq = Number(r.seq);
  }
  const restore_break = breakSeq === null ? null : { seq: breakSeq, reason: "restore_unconfirmed" };
  // a manifest with no god_record at all, older than the oldest that has a head, was made before the head was recorded (0150)
  const raw = await prepareBackups(backups ?? [], chainBreak);
  const oldestHeaded = raw.find((b) => b.head)?.id;
  const pre = raw.filter((b) => !b.head && !b.has_god_record && b.unusable === "no_head" && oldestHeaded !== undefined && b.id < oldestHeaded);
  const all = raw.filter((b) => !pre.includes(b));
  // every backup of the installation held against the record (one query over the pairs)
  const headed = all.filter((b) => b.head).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const notHeld = new Map();
  if (headed.length) for (const u of await uncontained(headed.map((b) => b.head))) notHeld.set(pair(u), Number(u.first_bad_seq));
  const newestFirst = [...confirmed].sort((a, b) => b.restore_seq - a.restore_seq);
  const explained = new Map();   // restore seq -> the backups it explains that the record does not hold
  const unexplained = [];
  // a manifest with held: false is a break on every run, whatever the record holds now (review round 8, L3)
  for (const b of headed) {
    if (!notHeld.has(pair(b.head)) && b.held !== false) continue;
    const c = newestFirst.find((x) => restoreExplains(x, identity, b));
    // a backup a restore explains differs at the restore entry at the latest (the restore entry follows the head it cites)
    if (c) { const l = explained.get(c.restore_seq) ?? []; l.push({ backup: b.name, head: b.head, first_bad_seq: Math.min(notHeld.get(pair(b.head)), c.restore_seq) }); explained.set(c.restore_seq, l); }
    else unexplained.push(b);
  }
  // each break named exactly from the backup's own copy of the record; a bound only when that copy cannot be read (review round 3, M2)
  const breaks = await mapLimit(unexplained, READ_CONCURRENCY, async (b) => {
    // held by the record now, but not when its export checked it (held: false): at the entry its manifest records, or as a bound
    if (!notHeld.has(pair(b.head))) { const r = b.held_break ?? { seq: Math.max(1, b.head.seq), bound: true }; return { seq: r.seq, backup: b.name, ...(r.bound ? { bound: true } : {}) }; }
    const exact = b.copy instanceof Map && b.copy.size ? await firstDifference([...b.copy].map(([seq, entry_sha256]) => ({ seq, entry_sha256 }))) : null;
    return exact !== null && exact !== undefined ? { seq: Number(exact), backup: b.name } : { seq: notHeld.get(pair(b.head)), backup: b.name, bound: true };
  });
  // backups never go back (review round 4, H1)
  const regression = backupRegression(headed, confirmed, identity);
  if (regression) breaks.push(regression);
  const backup_break = lowestBreak(breaks);
  // the anchor: the newest backup's head when the record holds it and it is above the newest confirmed restore's, else that restore's
  const newest = newestOf(all);
  const nb = newest?.head ? newest : null;
  const cr = newestFirst[0];
  const nbHeld = nb && !notHeld.has(pair(nb.head));
  const base = nb && nbHeld && (!cr || nb.head.seq > cr.head.seq) ? { anchor: nb.head, source: "backup", backup: nb.name }
    : cr ? { anchor: cr.head, source: "restore", backup: cr.backup }
    : nb ? { anchor: nb.head, source: "backup", backup: nb.name }
    : { anchor: null, source: "none", backup: null };
  // the warnings an operator must see
  const warnings = [];
  if (newest?.passed_over.length)
    warnings.push({ source: "backup", reason: "newest_backup_unusable", newest_backup: newest.passed_over[0].name, anchor_backup: base.source === "backup" ? base.backup : null, passed_over: newest.passed_over });
  const older = nb ? all.filter((b) => !b.head && b.id < nb.name.split("/")[1]).reverse().map((b) => ({ name: b.name, reason: b.unusable })) : [];
  if (older.length) warnings.push({ source: "backup", reason: "backup_unusable", backups: older });
  if (explained.size)
    warnings.push({ source: "restore", reason: "restore_below_backup", restores: confirmed.filter((c) => explained.has(c.restore_seq))
      .map((c) => ({ restore_seq: c.restore_seq, backup: c.backup, differences: explained.get(c.restore_seq) })) });
  const pinned = identity ? retentionPinnedWarning(raw, restores ?? [], identity, nowMs ?? Date.now(), retain) : null;
  if (pinned) warnings.push(pinned);
  // a headed backup whose copy reads but is not a verified chain from entry 1 to its head (review round 5, M-A), or reads with its
  // digest but does not parse under its manifest's columns (review round 6, F2: no entry is named then)
  const notChain = headed.filter((b) => (b.copy instanceof Map && !b.chain) || b.copy_unparsed === true)
    .map((b) => ({ name: b.name, first_bad_seq: b.copy_unparsed === true ? null : b.chain_break }));
  if (notChain.length) warnings.push({ source: "backup", reason: "backup_not_chain", backups: notChain });
  return { ...base, restore_break, ...(backup_break ? { backup_break } : {}), ...(warnings.length ? { warnings } : {}),
    ...(pre.length ? { pre_0150_backups: pre.length } : {}) };
}

/** The retention of the 30-minute export (src/domain/export.ts runExport; review round 4, M2: here, so every checker raises
 *  retention_pinned alike): 48 half-hourly and 30 daily exports; an incomplete export older than PARTIAL_GRACE_MS, and older than
 *  the newest complete one, is removed. */
export const RETAIN_HALF_HOURLY = 48;
export const RETAIN_DAILY = 30;
export const PARTIAL_GRACE_MS = 2 * 60 * 60 * 1000;

/** Which exports to keep: the 48 newest complete ones, the newest complete one of each of the 30 newest UTC days, and every
 *  complete one in `pinned` (the backups a GOD record restore entry cites, and those whose head the record or the newest backup's
 *  copy does not hold: review round 2 H-C, round 3 H2, round 4 H1; the check needs them on every run). An incomplete export (no
 *  manifest) is removed once it is older than the newest complete one and older than the grace period (a run still writing is never
 *  touched). Ids that are not export ids are never listed here, so never removed. */
export function planRetention(dirs, nowMs, o = {}, pinned = []) {
  const half = o.halfHourly ?? RETAIN_HALF_HOURLY; const daily = o.daily ?? RETAIN_DAILY; const grace = o.partialGraceMs ?? PARTIAL_GRACE_MS;
  const valid = dirs.filter((d) => !Number.isNaN(exportIdTime(d.id)));
  const complete = valid.filter((d) => d.complete).map((d) => d.id).sort().reverse();
  const keep = new Set(complete.slice(0, half));
  const days = new Map();   // UTC day -> its newest complete export
  for (const id of complete) if (!days.has(id.slice(0, 8))) days.set(id.slice(0, 8), id);
  for (const day of [...days.keys()].sort().reverse().slice(0, daily)) keep.add(days.get(day));
  const pins = new Set(pinned);
  for (const id of complete) if (pins.has(id)) keep.add(id);
  const newest = complete[0];
  const partial = valid.filter((d) => !d.complete && newest !== undefined && d.id < newest && nowMs - exportIdTime(d.id) > grace).map((d) => d.id).sort();
  return { keep: [...keep].sort(), remove: complete.filter((id) => !keep.has(id)).sort(), partial };
}

/** More backups than this kept only because a restore entry cites them raise retention_pinned (review round 3, M1). */
export const RETENTION_PINNED_LIMIT = 4;

/** The warning `retention_pinned` (review round 3, M1): when more than RETENTION_PINNED_LIMIT backups of the installation are kept
 *  only because a restore entry cites them (planRetention would remove them without the pin), the count and those restore entries;
 *  else null. A forged restore entry pins a backup on the database's word alone, so many pins are a sign an operator must check.
 *  `backups` is listBackups' answer; `retain` the retention's settings (its defaults when absent). */
export function retentionPinnedWarning(backups, restores, identity, nowMs, retain) {
  const plan = planRetention(backups.map((b) => ({ id: b.id, complete: true })), nowMs, retain);
  const removed = new Set(plan.remove);
  const cites = restores.map((r) => restoreCitation(r)).filter((c) => c !== null && c.identity === identity && removed.has(c.export_id));
  const ids = new Set(cites.map((c) => c.export_id));
  if (ids.size <= RETENTION_PINNED_LIMIT) return null;
  return { source: "backup", reason: "retention_pinned", count: ids.size,
    restores: cites.map((c) => ({ restore_seq: c.restore_seq, backup: c.backup })).sort((a, b) => a.restore_seq - b.restore_seq) };
}

const unusableText = (list) => {
  const by = (reason) => list.filter((x) => x.reason === reason).map((x) => x.name);
  const unreadable = by("unreadable"); const headless = by("no_head");
  return [unreadable.length ? `${unreadable.length} whose manifest cannot be read (${unreadable.join(", ")})` : null,
    headless.length ? `${headless.length} whose manifest records no GOD record head (${headless.join(", ")})` : null].filter(Boolean).join(" and ");
};

/** The warnings in one sentence each, for the operators' alert and the installer's diagnostics. */
export function warningText(w, anchor) {
  if (w.reason === "newest_backup_unusable")
    return `newest_backup_unusable: the newest backups passed over: ${unusableText(w.passed_over)}; the check is anchored at `
      + `${w.anchor_backup ? `the older backup ${w.anchor_backup}${anchor ? ` (entry ${anchor.seq})` : ""}` : anchor ? `a restore entry's backup (entry ${anchor.seq})` : "no backup, so the removal of the newest entries is not checked"}`;
  if (w.reason === "backup_unusable")
    return `backup_unusable: older backups that cannot be held against the record: ${unusableText(w.backups)}`;
  if (w.reason === "backup_not_chain")
    return `backup_not_chain: backups whose own copy of the record is not a whole verified chain: ${w.backups.map((b) => `${b.name} (${b.first_bad_seq === null ? "does not read as the record's columns" : `from entry ${b.first_bad_seq}`})`).join(", ")}. Check how each was made`;
  if (w.reason === "retention_pinned")
    return `retention_pinned: ${w.count} backups are kept only because a restore entry cites them (more than ${RETENTION_PINNED_LIMIT}): ${w.restores.map((x) => `entry ${x.restore_seq} (${x.backup})`).join(", ")}. Check that each restore was made by an operator`;
  return `restore_below_backup: ${w.restores.map((x) => `the restore entry ${x.restore_seq} (from the backup ${x.backup}): ${x.differences.length} backup${x.differences.length === 1 ? "" : "s"} made after that backup record${x.differences.length === 1 ? "s" : ""} entries the record no longer holds (${x.differences.map((d) => d.backup).join(", ")})`).join("; ")}. Check that each restore was made by an operator`;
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

/** The whole check through a query client (`db.query(sql, params)` → {rows}): the restore entries, every backup held against the
 *  record and against the later backups, the anchor and the warnings, retention_pinned included (godCheckInput), then the database's
 *  god_record_check, which echoes the warnings. The installer's diagnostics call it as the database's owner; the job calls the same
 *  steps over the service role. `nowMs` and `retain` as godCheckInput's. */
export async function checkGodRecord(db, { store, identity, nowMs, retain }) {
  const restores = (await db.query(`select public.god_restore_entries() as r`)).rows[0].r;
  const uncontained = async (heads) => (await db.query(`select public.god_record_uncontained($1::jsonb) as r`, [JSON.stringify(heads)])).rows[0].r;
  const firstDifference = async (entries) => (await db.query(`select public.god_record_first_difference($1::jsonb) as r`, [JSON.stringify(entries)])).rows[0].r;
  const chainBreak = async (rows) => (await db.query(`select public.god_record_copy_break($1::jsonb) as r`, [JSON.stringify(rows)])).rows[0].r;
  const backups = store && identity ? await listBackups(store, identity, chainBreak) : [];
  const input = await godCheckInput({ store: store && identity ? store : null, identity, backups, restores, uncontained, firstDifference, chainBreak, nowMs, retain });
  const r = (await db.query(`select public.god_record_check($1::jsonb) as r`, [JSON.stringify(input)])).rows[0].r;
  return input.pre_0150_backups ? { ...r, pre_0150_backups: input.pre_0150_backups } : r;
}
