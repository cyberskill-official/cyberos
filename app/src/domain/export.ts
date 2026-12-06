// The 30-minute logical export (T-PLAN02-06; DEC-027, DEC-179; plan section 3.2 "Database"; ADR-004; runbook sections 0 and 3).
// Vercel Cron calls GET /api/v1/cron/export every 30 minutes (app/vercel.json); the job reads every table of schema public in
// one consistent snapshot (export_snapshot, migration 0091), writes one file per table and a manifest to the private Blob store
// `cyberos-blob` under exports/<identity>/<export id>/, reads every file back and checks its SHA-256, and only then applies the
// retention (48 half-hourly and 30 daily exports). scripts/restore-export.mjs restores an export into an empty database.
//
// Layout of one export (the export id is its start time, UTC, e.g. 20261022T103000Z; names sort by time):
//   exports/<identity>/<id>/tables/<table>.ndjson   one line per row: the JSON array of the columns' text forms (null for NULL),
//                                                   columns in the manifest's order, rows in key order; an empty table is an
//                                                   empty file
//   exports/<identity>/<id>/manifest.json           written last, so an export without a manifest is incomplete: format,
//                                                   identity, snapshot time, schema (newest migration, digest of the tables'
//                                                   columns), each table's columns, key, row count, omitted rows, byte
//                                                   length and SHA-256, the sequences, totals, and the GOD record's newest
//                                                   entry (god_record.head: seq and entry_sha256, read from the same snapshot;
//                                                   T-GOD02-06, REQ-GOD-07), the anchor its checks compare the record with, and
//                                                   whether the record held that head right after the snapshot (god_record.held,
//                                                   with first_bad_seq when it did not, and first_bad_seq_bound when that is
//                                                   only a bound: the closing rule, review round 7, L1; round 8, L4)
// <identity> is the Supabase project's (headIdentity, as the journal heads), so a preview or a local run writing with the same
// token never mixes its exports with production's, and the retention only ever deletes under its own identity. The manifest's
// source_identity is this installation's identity from its project reference (installationIdentity, the one function every reader
// calls; equal to <identity> for a https://<ref>.supabase.co project URL), recorded only when it can be derived (review round 1 of
// v0.26.4, M2): the route passes it as `sourceIdentity`, null when the URL names no project reference.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Alert } from "@/ops/alerts";
import { READ_CONCURRENCY, backupFromManifest, citedLackingReceipt, confirmRestore, copyChainBreak, copyHoldsHead, copyRows, firstDifference, listRestoreFiles, mapLimit,
  manifestHead, manifestHeld, planRetention, recordMap, recordRestores, restoreExplains, snapshotGodEntries, snapshotGodHead, snapshotGodRecord, uncontainedAt,
  type GodHead, type RecordRow, type StoredBackup } from "../../installer/god-anchor.mjs";
import { readGodRecordRows } from "@/ops/godRecord";
import { fromPostgres } from "./errors";
import { MIRROR_CALL_TIMEOUT_MS, MIRROR_STORE, type MirrorStore } from "./mirror";

export const EXPORT_FORMAT = "cyberos/export/v1";
export const EXPORTS_PREFIX = "exports/";
/** The newest migration this code exports (tests/logical_export.test.ts fails when a newer migration is added without it). */
export const SCHEMA_MIGRATION = "0157";
/** The job's own deadline, below the route's 800 s function limit; the export stops before writing its manifest past it. */
export const EXPORT_DEADLINE_MS = 600_000;
/** Above this many bytes per export a warning alert asks the operators to plan a larger runner. The snapshot is one jsonb value
 *  (PostgreSQL's limit: 1 GiB) sent as one response, and the function holds it parsed and rendered as files at once (about three
 *  times its size in the 2 GB function memory): a quarter of either limit leaves room to plan. A snapshot taking more than half
 *  the deadline warns too (exportReportAlert), whatever its size. */
export const EXPORT_SIZE_WARN_BYTES = 256 * 1024 * 1024;
/** A Blob write or read-back may take MIRROR_CALL_TIMEOUT_MS plus one second per MiB (a floor of 1 MiB/s), within the run's deadline. */
export const exportWriteTimeoutMs = (bytes: number) => MIRROR_CALL_TIMEOUT_MS + Math.ceil(bytes / (1024 * 1024)) * 1000;
/** The retention's plan and settings live in installer/god-anchor.mjs, so every GOD record checker raises retention_pinned against the
 *  same plan (review round 4, M2): 48 half-hourly and 30 daily exports; an incomplete export (no manifest) older than PARTIAL_GRACE_MS,
 *  and older than the newest complete one, is removed. */
export { PARTIAL_GRACE_MS, RETAIN_DAILY, RETAIN_HALF_HOURLY, planRetention } from "../../installer/god-anchor.mjs";
const TEXT_FORMS = "TimeZone UTC; DateStyle ISO, YMD; IntervalStyle postgres; extra_float_digits 1; bytea_output hex";

/** The Blob store as the export uses it: the mirror's adapter plus delete (only ever called with paths under exports/); read takes the
 *  expected size, so the real adapter aborts a large read-back no sooner than exportWriteTimeoutMs(size) (PR #357 review L-5). */
export interface ExportStore extends MirrorStore { read(path: string, expectedBytes?: number): Promise<Uint8Array | null>; delete(paths: string[]): Promise<void> }

export type Column = { name: string; type: string };
type SnapshotTable = { name: string; columns: Column[]; key: string[] | null; rows: Array<Array<string | null>>; omitted: number };
export type SequenceState = { name: string; table: string; column: string; last_value: string; is_called: boolean };
export type Snapshot = { snapshot_at: string; server_version: string; tables: SnapshotTable[]; sequences: SequenceState[] };
export type ManifestTable = { name: string; file: string; columns: Column[]; key: string[] | null; rows: number; omitted: number; bytes: number; sha256: string };
export type Manifest = {
  format: typeof EXPORT_FORMAT; export_id: string; identity: string; store: string; started_at: string; snapshot_at: string;
  /** The installation the export was made from (revision v0.26.4 reading 2): whether a restore from it is from another installation.
   *  Absent when this installation's identity cannot be derived from its project reference (review round 1 of v0.26.4, M2). */
  source_identity?: string;
  server_version: string; text_forms: string; schema: { migration: string; columns_sha256: string };
  tables: ManifestTable[]; sequences: SequenceState[]; totals: { tables: number; rows: number; omitted: number; bytes: number };
  /** The GOD record's newest entry in this snapshot, outside the database (REQ-GOD-07; migration 0149): (0, the zero digest) for an
   *  empty record, null for a database without one. `held` (the closing rule; review round 7, L1): whether the record held that head
   *  right after the snapshot, with `first_bad_seq` when it did not (then this backup is a break on every run, whatever the record
   *  holds later, and the retention keeps it; review round 8, L3), and `first_bad_seq_bound: true` when that entry is only a bound
   *  (round 8, L4); absent when the check failed, and in the installer's backups (then no restore ever explains this backup either;
   *  round 8, L1). */
  god_record: { head: { seq: number; entry_sha256: string } | null; restores?: Array<{ seq: number; entry_sha256: string }>; held?: boolean; first_bad_seq?: number;
    first_bad_seq_bound?: true };
};
export type ExportReport = {
  schema: "logical-export/1"; export_id: string; prefix: string; store: string; manifest_sha256: string;
  snapshot_at: string; started_at: string; finished_at: string; verified: true;
  tables: number; rows: number; omitted: number; bytes: number;
  timings_ms: { snapshot: number; write_verify: number; retention: number; total: number };
  retention: { kept: number; deleted: string[]; deleted_partial: string[]; objects_deleted: number; error?: string };
  /** The run is recorded in export_runs (0092), the freshness signal of GET /api/v1/health; false with record_error otherwise. */
  recorded: boolean; record_error?: string;
  /** The identity whose run_job act started the run; absent for the scheduler (ADR-016 point 1a). Its alert names it. */
  started_by?: string;
  /** Set when this run's snapshot does not hold the GOD record head of the newest earlier backup that records one (review round 4,
   *  H1; round 5, L-2): the record went back between the two backups (entries removed, or kept out of this snapshot). That backup is
   *  kept. The run is critical, unless a confirmed restore entry this snapshot holds explains that backup (`restore`; review round 5,
   *  L-1: exactly as the nightly check excuses it), when it is a warning naming the restore. */
  god_record_regressed?: { backup: string; head: GodHead; restore?: { restore_seq: number; backup: string } };
  /** Set when this run's own snapshot of the GOD record is not a verified chain from entry 1 to its head (review round 5, M-A):
   *  the first entry that fails. The run is critical, on every run that has it. */
  god_record_not_chain?: { first_bad_seq: number };
  /** Set when the record does not hold this run's own snapshot's head, checked right after the snapshot, before the manifest is
   *  built (the closing rule, by a plain read in application code; the maintenance guard is checked once before the snapshot and does
   *  not cover the time from the snapshot to this read): the snapshot and the record differ (the snapshot was shaped, or entries were
   *  removed from the record after it). `first_bad_seq` is the first entry at which the record differs from the snapshot's own
   *  entries, or, with
   *  `bound`, an entry at or before which it does. The manifest records `held: false` (L1). The run is critical. */
  god_record_not_held?: { head: GodHead; first_bad_seq: number; bound?: true };
  /** Set when this run's snapshot has no god_record table while an earlier backup records a head (review round 7, L3: a backup never
   *  loses its head): that backup and its head. That backup is kept. The run is critical. */
  god_record_missing?: { backup: string; head: GodHead };
  /** Set when this run's own snapshot of the GOD record could not be verified (held against the record, or as a chain): the error,
   *  followed by "; no restore will ever explain this backup" when it was the check against the record that failed (the manifest then
   *  records no `held`; review round 8, L1). The run is critical; never a retention error (review round 6, F4). */
  god_record_unverified?: string;
  warnings: string[];
};

const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const ID_RE = /^\d{8}T\d{9}Z$/;
const TABLE_RE = /^[a-z_][a-z0-9_]*$/;
const FILE_RE = /^(manifest\.json|tables\/[a-z_][a-z0-9_]*\.ndjson)$/;

/** The export id of a start time: UTC to the millisecond, e.g. 20261022T103000123Z, so a second delivery of the same cron event
 *  (Vercel may deliver one twice) writes its own export instead of failing on the first one's files (PR #357 review N-2). */
export const exportId = (d: Date) => d.toISOString().replace(/[-:.]/g, "");
/** The time an export id names, in ms; NaN for anything else. */
export function idTime(id: string): number {
  if (!ID_RE.test(id)) return NaN;
  return Date.UTC(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13), +id.slice(13, 15), +id.slice(15, 18));
}
export const exportPrefix = (identity: string) => `${EXPORTS_PREFIX}${identity}/`;

/** One table's file: a JSON array per row and a newline after each (scripts/restore-export.mjs renders the same bytes). */
export const renderRows = (rows: Array<Array<string | null>>) => new TextEncoder().encode(rows.map((r) => `${JSON.stringify(r)}\n`).join(""));
/** Digest of the exported tables' names and columns (names and types, in order): equal digests, equal schemas for the restore. */
export const columnsDigest = (tables: Array<{ name: string; columns: Column[] }>) =>
  sha256(JSON.stringify(tables.map((t) => [t.name, t.columns.map((c) => [c.name, c.type])])));

/** The files of one export, the manifest last. */
export function buildExport(snap: Snapshot, meta: { identity: string; exportId: string; startedAt: string; godHeld?: { held: boolean; first_bad_seq?: number; first_bad_seq_bound?: true };
  /** The manifest's source_identity: `identity` when not given; null records none (the identity cannot be derived). */
  sourceIdentity?: string | null }):
  { files: Array<{ path: string; bytes: Uint8Array; contentType: string }>; manifest: Manifest; manifestBytes: Uint8Array } {
  const dir = `${exportPrefix(meta.identity)}${meta.exportId}/`;
  const files: Array<{ path: string; bytes: Uint8Array; contentType: string }> = [];
  const tables: ManifestTable[] = snap.tables.map((t) => {
    if (!TABLE_RE.test(t.name)) throw new Error(`logical export: unexpected table name ${JSON.stringify(t.name)}`);
    const bytes = renderRows(t.rows); const file = `tables/${t.name}.ndjson`;
    files.push({ path: `${dir}${file}`, bytes, contentType: "application/x-ndjson" });
    return { name: t.name, file, columns: t.columns, key: t.key, rows: t.rows.length, omitted: Number(t.omitted), bytes: bytes.byteLength, sha256: sha256(bytes) };
  });
  const manifest: Manifest = {
    format: EXPORT_FORMAT, export_id: meta.exportId, identity: meta.identity, store: MIRROR_STORE, started_at: meta.startedAt,
    snapshot_at: snap.snapshot_at, server_version: snap.server_version, text_forms: TEXT_FORMS,
    schema: { migration: SCHEMA_MIGRATION, columns_sha256: columnsDigest(tables) }, tables, sequences: snap.sequences,
    totals: { tables: tables.length, rows: tables.reduce((n, t) => n + t.rows, 0), omitted: tables.reduce((n, t) => n + t.omitted, 0),
              bytes: tables.reduce((n, t) => n + t.bytes, 0) },
    ...(meta.sourceIdentity === null ? {} : { source_identity: meta.sourceIdentity ?? meta.identity }),
    god_record: { ...snapshotGodRecord(snap), ...(meta.godHeld ?? {}) },
  };
  return { files, manifest, manifestBytes: new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`) };
}

/** The job's waits: each store or database call stops being waited for at the per-call timeout or the deadline, whichever comes
 *  first (the real Blob adapter also aborts its own request, src/db/mirrorStores.ts). */
function bounded(deadlineAt: number, callTimeoutMs: number, clockMs: () => number) {
  return <T>(p: Promise<T>, what: string, callMs: number = callTimeoutMs): Promise<T> => {
    p.catch(() => undefined);
    const left = deadlineAt - clockMs();
    if (left <= 0) return Promise.reject(new Error(`logical export: deadline reached before ${what}`));
    const ms = Math.min(left, callMs);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(left <= callMs ? `logical export: deadline reached during ${what}` : `logical export: ${what} timed out after ${ms} ms`)), ms); });
    return Promise.race([p, limit]).finally(() => clearTimeout(timer));
  };
}

async function rpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

/** One run: snapshot, files, read-back verification, retention. Throws when no verified export was written (the manifest is
 *  then missing, so the partial export is never taken for a complete one); a retention failure is reported, not thrown. */
export async function runExport(db: SupabaseClient, store: ExportStore, o: { identity: string; sourceIdentity?: string | null; now?: () => Date; clockMs?: () => number;
  /** The identity whose run_job act started the run (the job gate's takeJobAct), recorded in export_runs.started_by; null or left
   *  out for the scheduler (ADR-016 point 1a; T-GOD02-04a). */
  startedBy?: string | null;
  deadlineMs?: number; callTimeoutMs?: number; retain?: { halfHourly?: number; daily?: number; partialGraceMs?: number } }): Promise<ExportReport> {
  const now = o.now ?? (() => new Date()); const clockMs = o.clockMs ?? (() => performance.now());
  const t0 = clockMs(); const deadlineAt = t0 + (o.deadlineMs ?? EXPORT_DEADLINE_MS);
  const wait = bounded(deadlineAt, o.callTimeoutMs ?? MIRROR_CALL_TIMEOUT_MS, clockMs);
  if (!/^[0-9a-f]{16}$/.test(o.identity)) throw new Error("logical export: the identity must be the project's 16-hex identity");
  await wait(rpc(db, "maintenance_guard"), "the maintenance check");   // recovery in progress: refused (runbook section 1 step 3)
  const started = now(); const id = exportId(started);
  // the snapshot is one database call and may take the run's whole remaining deadline (PR #357 review L-2); never split it into
  // calls per table (nor into several statements): one call of the STABLE function is what makes every table come from the same
  // snapshot (0091); per-table reads would each see what committed in between. The two-connection test in
  // tests/logical_export.test.ts proves it on real Postgres (snapshot-two-connection)
  const snap = await wait(rpc<Snapshot>(db, "export_snapshot"), "the snapshot", Infinity);
  const t1 = clockMs();
  // the closing rule, before the manifest is built, in application code (reading 9): right after the snapshot, a plain read of the
  // record must hold the snapshot's own head (a snapshot shaped in a savepoint rolled back after it, its digests computed again, is a
  // verified chain the record does not hold). The maintenance guard is checked once, before the snapshot; it does not cover the time
  // from the snapshot to this read, so a restore begun in that window also shows here as held: false, which an operator reviews (L4).
  // When the record does not hold the head, the run is critical, naming the first entry at which the record differs from the snapshot,
  // and the manifest records held: false (with first_bad_seq_bound when that entry is only a bound), so this backup is backup_not_held
  // on every check whatever the record holds later, no restore ever explains it, and the retention keeps it until an operator removes
  // it. A failure to read is the run's own, never the retention's; the manifest then records neither, and no restore explains it
  // either. A record rewritten from just before the snapshot and put back before this read is not found (R-56)
  const godHead = snapshotGodHead(snap);
  const own = snapshotGodEntries(snap);
  let godNotHeld: ExportReport["god_record_not_held"];
  let godUnverified: string | undefined;
  let recordNow: RecordRow[] | null = null;
  if (godHead) {
    try {
      recordNow = await wait(readGodRecordRows(db), "reading the GOD record");
      const record = recordMap(recordNow);
      if (!copyHoldsHead(record, godHead)) {
        const exact = own?.size ? firstDifference(record, own as Map<number, string>) : null;
        godNotHeld = exact !== null ? { head: godHead, first_bad_seq: exact } : { head: godHead, first_bad_seq: uncontainedAt(record, godHead), bound: true };
      }
    } catch (e) { godUnverified = `${(e instanceof Error ? e.message : String(e)).slice(0, 1000)}; no restore will ever explain this backup`; }
  }
  const godHeld = godHead && godUnverified === undefined
    ? (godNotHeld ? { held: false, first_bad_seq: godNotHeld.first_bad_seq, ...(godNotHeld.bound ? { first_bad_seq_bound: true as const } : {}) } : { held: true }) : undefined;
  const { files, manifest, manifestBytes } = buildExport(snap, { identity: o.identity, exportId: id, startedAt: started.toISOString(), ...(godHeld ? { godHeld } : {}),
    ...(o.sourceIdentity !== undefined ? { sourceIdentity: o.sourceIdentity } : {}) });
  const put = async (path: string, bytes: Uint8Array, contentType: string) => {
    const callMs = Math.max(o.callTimeoutMs ?? 0, exportWriteTimeoutMs(bytes.byteLength));   // write and read-back alike (L-5)
    await wait(store.write(path, bytes, contentType, false), `writing ${path}`, callMs);
    const back = await wait(store.read(path, bytes.byteLength), `reading back ${path}`, callMs);
    if (!back || back.byteLength !== bytes.byteLength || sha256(back) !== sha256(bytes)) throw new Error(`logical export: ${path} read back with other bytes than written`);
  };
  for (const f of files) await put(f.path, f.bytes, f.contentType);
  const prefix = `${exportPrefix(o.identity)}${id}/`;
  await put(`${prefix}manifest.json`, manifestBytes, "application/json");
  const t2 = clockMs();

  // the freshness signal (0092): GET /api/v1/health fails its export check when the newest recorded run is too old
  let recorded = false; let recordError: string | undefined;
  try {
    await wait(rpc(db, "record_export_run", { p_run: { export_id: id, manifest_sha256: sha256(manifestBytes), snapshot_at: snap.snapshot_at,
      finished_at: now().toISOString(), tables: manifest.totals.tables, rows: manifest.totals.rows, bytes: manifest.totals.bytes,
      ...(o.startedBy ? { started_by: o.startedBy } : {}) } }),
      "recording the run");
    recorded = true;
  } catch (e) { recordError = (e instanceof Error ? e.message : String(e)).slice(0, 1000); }

  // this run's own snapshot of the record is a verified chain from entry 1 to its head, its digests computed in application code
  // (reading 9), or the run is critical; checked on its own, so a failure is reported as such and never as a retention error
  let godNotChain: ExportReport["god_record_not_chain"];
  if (own && godHead) {
    try {
      const t = snap.tables.find((x) => x.name === "god_record")!;
      const bad = copyChainBreak(copyRows(t.columns.map((c) => c.name), t.rows), godHead);
      if (bad !== null) godNotChain = { first_bad_seq: bad };
    } catch (e) { godUnverified ??= (e instanceof Error ? e.message : String(e)).slice(0, 1000); }
  }
  // a snapshot that is not a verified chain held by the record, or not verified, never excuses going below a backup
  const ownChain = !godNotChain && !godNotHeld && godUnverified === undefined;

  const retention: ExportReport["retention"] = { kept: 0, deleted: [], deleted_partial: [], objects_deleted: 0 };
  let godRegressed: ExportReport["god_record_regressed"];
  let godMissing: ExportReport["god_record_missing"];
  try {
    const byId = new Map<string, { complete: boolean; paths: string[] }>();
    const root = exportPrefix(o.identity);
    const it = store.list(root)[Symbol.asyncIterator]();
    for (let e = await wait(it.next(), `listing ${root}`); !e.done; e = await wait(it.next(), `listing ${root}`)) {
      const rest = e.value.path.startsWith(root) ? e.value.path.slice(root.length) : "";
      const slash = rest.indexOf("/"); const dirId = rest.slice(0, slash); const file = rest.slice(slash + 1);
      if (slash < 0 || !ID_RE.test(dirId) || !FILE_RE.test(file)) continue;   // not an export object: never touched
      const d = byId.get(dirId) ?? { complete: false, paths: [] }; byId.set(dirId, d);
      d.paths.push(e.value.path); if (file === "manifest.json") d.complete = true;
    }
    if (!byId.get(id)?.complete) throw new Error(`the listing does not show this run's manifest (${prefix}manifest.json); nothing deleted`);
    const dirs = [...byId].map(([k, v]) => ({ id: k, complete: v.complete }));
    let plan = planRetention(dirs, started.getTime(), o.retain);
    // the GOD record's evidence is kept (reading 7): every backup a restore entry cites until that entry's receipt and manifest copy
    // exist under this identity; and every backup the plan would remove whose head the record does not hold, explained by a restore or
    // not, or whose head this run's snapshot (the newest backup's copy of the record) does not hold, or whose manifest records
    // held: false: such a backup is the check's evidence of a break or of a restore below it, and it stays until an operator resolves
    // that and removes it by hand. Receipts, manifest copies and carry markers live under god-restores/, which the retention never
    // lists. A listed manifest that cannot be read is kept for this run and reported; one that records no head (made before migration
    // 0149) goes by the usual rule.
    const rows = recordNow ?? await wait(readGodRecordRows(db), "reading the GOD record");
    const record = recordMap(rows);
    const restoreEntries = recordRestores(rows);
    const files = await wait(listRestoreFiles(store, o.identity), "listing the GOD record's restore receipts");
    // backups never go back: this snapshot must hold the head of the newest earlier backup that records one (a manifest that cannot
    // be read is kept and reported, never skipped silently; one with no head is passed); a snapshot with no god_record table at all
    // holds none (a backup never loses its head)
    const unread = new Set<string>();
    let previous: string | undefined;
    {
      for (const x of dirs.filter((d) => d.complete && d.id < id).map((d) => d.id).sort().reverse()) {
        let manifestRead: unknown;
        try {
          const bytes = await wait(store.read(`${root}${x}/manifest.json`), `reading export ${x}'s manifest`);
          if (!bytes) throw new Error("missing");
          manifestRead = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
        } catch { unread.add(x); continue; }
        const prevHead = manifestHead(manifestRead);
        if (!prevHead) continue;
        previous = x;
        if (!own) { godMissing = { backup: `${o.identity}/${x}`, head: prevHead }; break; }
        if (!copyHoldsHead(own, prevHead)) {
          godRegressed = { backup: `${o.identity}/${x}`, head: prevHead };
          // excused exactly as the nightly check excuses it: a restore entry confirmed by its manifest and its receipt, this snapshot
          // holding it and a verified chain, and the restore explaining the previous backup, judged from its own verified copy
          if (ownChain) {
            let prev: StoredBackup | null = null;
            try { prev = await wait(backupFromManifest(store, o.identity, x, manifestRead), `reading export ${x}'s copy of the GOD record`); }
            catch { prev = null; }
            if (prev) {
              for (const r of [...restoreEntries].sort((a, b) => b.seq - a.seq)) {
                const c = await wait(confirmRestore(store, o.identity, r, files), `confirming the GOD record's restore entry ${r.seq}`);
                if (c && own.get(c.restore_seq) === c.entry_sha256 && restoreExplains(c, o.identity, prev)) {
                  godRegressed = { ...godRegressed, restore: { restore_seq: c.restore_seq, backup: c.backup } };
                  break;
                }
              }
            }
          }
        }
        break;
      }
    }
    const pinned = new Set(citedLackingReceipt(restoreEntries, o.identity, files).keys());
    const heads = (await mapLimit(plan.remove.filter((x) => !pinned.has(x) && !unread.has(x)), READ_CONCURRENCY, async (x) => {
      let bytes: Uint8Array | null;
      try { bytes = await wait(store.read(`${root}${x}/manifest.json`), `reading export ${x}'s manifest`); } catch { bytes = null; }
      if (!bytes) { unread.add(x); return null; }
      let manifest: unknown;
      try { manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { unread.add(x); return null; }
      const head = manifestHead(manifest);
      return head ? { id: x, head, held: manifestHeld(manifest) } : null;
    })).filter((h) => h !== null);
    for (const x of unread) pinned.add(x);
    // a backup whose manifest records held: false is a break on every run, whatever the record holds now: always kept
    for (const e of heads) if (e.held === false) pinned.add(e.id);
    if (godRegressed || godMissing) pinned.add(previous!);
    if (own) for (const e of heads) if (!copyHoldsHead(own, e.head)) pinned.add(e.id);
    for (const e of heads) if (!copyHoldsHead(record, e.head)) pinned.add(e.id);
    if (pinned.size) plan = planRetention(dirs, started.getTime(), o.retain, pinned);
    const doomed = [...plan.remove, ...plan.partial].filter((x) => x !== id);
    for (const x of doomed) {
      const paths = byId.get(x)!.paths.filter((p) => p.startsWith(`${root}${x}/`));
      // the manifest goes last: an export cut short while being deleted reads as incomplete, never as complete with files missing
      const ordered = [...paths.filter((p) => !p.endsWith("/manifest.json")), ...paths.filter((p) => p.endsWith("/manifest.json"))];
      if (ordered.length) await wait(store.delete(ordered), `deleting export ${x}`);
      retention.objects_deleted += ordered.length;
      (plan.partial.includes(x) ? retention.deleted_partial : retention.deleted).push(x);
    }
    retention.kept = plan.keep.length;
    if (unread.size) retention.error = `kept ${unread.size} export${unread.size === 1 ? "" : "s"} whose manifest could not be read, for this run: ${[...unread].sort().join(", ")}`;
  } catch (e) { retention.error = (e instanceof Error ? e.message : String(e)).slice(0, 1000); }
  const t3 = clockMs();

  const warnings: string[] = [];
  const budget = o.deadlineMs ?? EXPORT_DEADLINE_MS;
  if (t1 - t0 > budget / 2)
    warnings.push(`the snapshot took ${Math.round(t1 - t0)} ms, more than half of the run's ${budget} ms deadline: plan a larger runner before it stops fitting`);
  if (manifest.totals.bytes > EXPORT_SIZE_WARN_BYTES)
    warnings.push(`the export holds ${manifest.totals.bytes} bytes, above ${EXPORT_SIZE_WARN_BYTES}: the one-response snapshot nears its limits; plan a larger runner`);
  return { schema: "logical-export/1", export_id: id, prefix, store: MIRROR_STORE, manifest_sha256: sha256(manifestBytes),
    snapshot_at: snap.snapshot_at, started_at: started.toISOString(), finished_at: now().toISOString(), verified: true,
    tables: manifest.totals.tables, rows: manifest.totals.rows, omitted: manifest.totals.omitted, bytes: manifest.totals.bytes,
    timings_ms: { snapshot: Math.round(t1 - t0), write_verify: Math.round(t2 - t1), retention: Math.round(t3 - t2), total: Math.round(t3 - t0) },
    retention, recorded, ...(recordError ? { record_error: recordError } : {}), ...(godRegressed ? { god_record_regressed: godRegressed } : {}),
    ...(godNotChain ? { god_record_not_chain: godNotChain } : {}), ...(godNotHeld ? { god_record_not_held: godNotHeld } : {}),
    ...(godMissing ? { god_record_missing: godMissing } : {}),
    ...(godUnverified !== undefined ? { god_record_unverified: godUnverified } : {}), ...(o.startedBy ? { started_by: o.startedBy } : {}), warnings };
}

/** The operators' alert for a run that wrote no verified export (runbook sections 1 and 3: the recovery point grows). */
export function exportFailedAlert(e: unknown, at: string, startedBy: string | null = null): Alert {
  return { source: "logical-export", severity: "critical", at,
    summary: "the 30-minute logical export failed; no new export was written (the recovery point grows until a run succeeds)",
    details: { error: (e instanceof Error ? e.message : String(e)).slice(0, 1000), ...(startedBy ? { started_by: startedBy } : {}) } };
}
/** The alert for a run that wrote its export but whose own snapshot of the GOD record the record does not hold (review round 6, F3),
 *  could not be verified (F4), is not a verified chain, is missing while an earlier backup records a head (review round 7, L3), or
 *  does not hold the
 *  previous backup's GOD record head and no confirmed restore explains it, that was not recorded or whose retention failed
 *  (critical); or whose snapshot went below the previous backup through a confirmed restore that explains it (warning, naming the
 *  restore; review round 5, L-1), or that is near the size limit (warning). */
export function exportReportAlert(r: ExportReport): Alert | null {
  const godDetails = { ...(r.god_record_regressed ? { god_record_regressed: r.god_record_regressed } : {}),
    ...(r.god_record_not_chain ? { god_record_not_chain: r.god_record_not_chain } : {}), ...(r.god_record_not_held ? { god_record_not_held: r.god_record_not_held } : {}),
    ...(r.god_record_unverified !== undefined ? { god_record_unverified: r.god_record_unverified } : {}),
    ...(r.god_record_missing ? { god_record_missing: r.god_record_missing } : {}) };
  const rest = { ...(r.retention.error ? { retention_error: r.retention.error } : {}), ...(r.recorded ? {} : { record_error: r.record_error }), warnings: r.warnings,
    ...(r.started_by ? { started_by: r.started_by } : {}) };
  if (r.god_record_not_held) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but the GOD record does not hold its own snapshot's newest entry ${r.god_record_not_held.head.seq}: `
      + `the snapshot and the record differ ${r.god_record_not_held.bound ? "at or before" : "at"} entry ${r.god_record_not_held.first_bad_seq} `
      + `(the snapshot was shaped, or entries were removed from the record after it); no restore explains this backup, which is kept. See the operator guide on the GOD record check`,
    details: { export_id: r.export_id, ...godDetails, ...rest } };
  if (r.god_record_not_chain) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but its own snapshot of the GOD record is not a verified chain from entry 1 to its head `
      + `(it fails at entry ${r.god_record_not_chain.first_bad_seq}): entries were removed from or changed in the snapshot. See the operator guide on the GOD record check`,
    details: { export_id: r.export_id, ...godDetails, ...rest } };
  if (r.god_record_unverified !== undefined) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but the GOD record's own snapshot could not be verified: ${r.god_record_unverified}. See the operator guide on the GOD record check`,
    details: { export_id: r.export_id, ...godDetails, ...rest } };
  if (r.god_record_missing) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but its snapshot has no GOD record table, while the earlier backup ${r.god_record_missing.backup} `
      + `records the record's newest entry ${r.god_record_missing.head.seq}: a backup never loses its head; that backup is kept. See the operator guide on the GOD record check`,
    details: { export_id: r.export_id, ...godDetails, ...rest } };
  if (r.god_record_regressed && !r.god_record_regressed.restore) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but its GOD record does not hold the previous backup ${r.god_record_regressed.backup}'s newest entry `
      + `${r.god_record_regressed.head.seq}: entries were removed or kept out of the snapshot; that backup is kept. See the operator guide on the GOD record check`,
    details: { export_id: r.export_id, ...godDetails, ...rest } };
  // a run below the previous backup through a confirmed restore keeps its warning when a critical branch below wins (sm2 C-11):
  // the details carry god_record_regressed and the summary asks the operator to check the restore
  const restoreNote = r.god_record_regressed?.restore
    ? `; also, its GOD record does not hold the previous backup ${r.god_record_regressed.backup}'s newest entry ${r.god_record_regressed.head.seq}, `
      + `which the restore entry ${r.god_record_regressed.restore.restore_seq} explains: check that the restore was made by an operator` : "";
  if (!r.recorded) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but not recorded in export_runs: the health check will report the export as stale${restoreNote}`,
    details: { export_id: r.export_id, ...godDetails, error: r.record_error, warnings: r.warnings } };
  if (r.retention.error) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but the retention failed: old exports were not removed${restoreNote}`,
    details: { export_id: r.export_id, ...godDetails, error: r.retention.error, deleted: r.retention.deleted, warnings: r.warnings } };
  if (r.god_record_regressed?.restore) return { source: "logical-export", severity: "warning", at: r.finished_at,
    summary: `export ${r.export_id} written and verified; its GOD record does not hold the previous backup ${r.god_record_regressed.backup}'s newest entry `
      + `${r.god_record_regressed.head.seq}, which the restore entry ${r.god_record_regressed.restore.restore_seq} (from the backup ${r.god_record_regressed.restore.backup}) explains; `
      + `that backup is kept. Check that the restore was made by an operator. See the operator guide on the GOD record check`,
    details: { export_id: r.export_id, ...godDetails, warnings: r.warnings } };
  if (r.warnings.length) return { source: "logical-export", severity: "warning", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, with warnings`, details: { export_id: r.export_id, bytes: r.bytes, warnings: r.warnings } };
  return null;
}
