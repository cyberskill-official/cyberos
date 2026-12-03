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
//                                                   T-GOD02-06, REQ-GOD-07), the anchor its checks compare the record with
// <identity> is the Supabase project's (headIdentity, as the journal heads), so a preview or a local run writing with the same
// token never mixes its exports with production's, and the retention only ever deletes under its own identity.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Alert } from "@/ops/alerts";
import { READ_CONCURRENCY, mapLimit, manifestHead, restoreCitation, snapshotGodRecord, type GodHead, type RestoreEntry } from "../../installer/god-anchor.mjs";
import { fromPostgres } from "./errors";
import { MIRROR_CALL_TIMEOUT_MS, MIRROR_STORE, type MirrorStore } from "./mirror";

export const EXPORT_FORMAT = "cyberos/export/v1";
export const EXPORTS_PREFIX = "exports/";
/** The newest migration this code exports (tests/logical_export.test.ts fails when a newer migration is added without it). */
export const SCHEMA_MIGRATION = "0150";
/** The job's own deadline, below the route's 800 s function limit; the export stops before writing its manifest past it. */
export const EXPORT_DEADLINE_MS = 600_000;
/** Above this many bytes per export a warning alert asks the operators to plan a larger runner. The snapshot is one jsonb value
 *  (PostgreSQL's limit: 1 GiB) sent as one response, and the function holds it parsed and rendered as files at once (about three
 *  times its size in the 2 GB function memory): a quarter of either limit leaves room to plan. A snapshot taking more than half
 *  the deadline warns too (exportReportAlert), whatever its size. */
export const EXPORT_SIZE_WARN_BYTES = 256 * 1024 * 1024;
/** A Blob write or read-back may take MIRROR_CALL_TIMEOUT_MS plus one second per MiB (a floor of 1 MiB/s), within the run's deadline. */
export const exportWriteTimeoutMs = (bytes: number) => MIRROR_CALL_TIMEOUT_MS + Math.ceil(bytes / (1024 * 1024)) * 1000;
export const RETAIN_HALF_HOURLY = 48;
export const RETAIN_DAILY = 30;
/** An incomplete export (no manifest) older than this, and older than the newest complete one, is removed by the retention. */
export const PARTIAL_GRACE_MS = 2 * 60 * 60 * 1000;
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
  server_version: string; text_forms: string; schema: { migration: string; columns_sha256: string };
  tables: ManifestTable[]; sequences: SequenceState[]; totals: { tables: number; rows: number; omitted: number; bytes: number };
  /** The GOD record's newest entry in this snapshot, outside the database (REQ-GOD-07; migration 0150): (0, the zero digest) for an
   *  empty record, null for a database without one. */
  god_record: { head: { seq: number; entry_sha256: string } | null; restores?: Array<{ seq: number; entry_sha256: string }> };
};
export type ExportReport = {
  schema: "logical-export/1"; export_id: string; prefix: string; store: string; manifest_sha256: string;
  snapshot_at: string; started_at: string; finished_at: string; verified: true;
  tables: number; rows: number; omitted: number; bytes: number;
  timings_ms: { snapshot: number; write_verify: number; retention: number; total: number };
  retention: { kept: number; deleted: string[]; deleted_partial: string[]; objects_deleted: number; error?: string };
  /** The run is recorded in export_runs (0092), the freshness signal of GET /api/v1/health; false with record_error otherwise. */
  recorded: boolean; record_error?: string;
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
export function buildExport(snap: Snapshot, meta: { identity: string; exportId: string; startedAt: string }):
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
    god_record: snapshotGodRecord(snap),
  };
  return { files, manifest, manifestBytes: new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`) };
}

/** Which exports to keep: the 48 newest complete ones, the newest complete one of each of the 30 newest UTC days, and every
 *  complete one in `pinned` (the backups a GOD record restore entry cites, and those whose head the record does not hold, review
 *  round 2 H-C and round 3 H2: the check needs them on every run). An incomplete export (no manifest) is removed once it is older than the newest complete one and older than the grace
 *  period (a run still writing is never touched). Ids that are not export ids are never listed here, so never removed. */
export function planRetention(dirs: Array<{ id: string; complete: boolean }>, nowMs: number,
  o: { halfHourly?: number; daily?: number; partialGraceMs?: number } = {}, pinned: Iterable<string> = []): { keep: string[]; remove: string[]; partial: string[] } {
  const half = o.halfHourly ?? RETAIN_HALF_HOURLY; const daily = o.daily ?? RETAIN_DAILY; const grace = o.partialGraceMs ?? PARTIAL_GRACE_MS;
  const valid = dirs.filter((d) => !Number.isNaN(idTime(d.id)));
  const complete = valid.filter((d) => d.complete).map((d) => d.id).sort().reverse();
  const keep = new Set(complete.slice(0, half));
  const days = new Map<string, string>();   // UTC day -> its newest complete export
  for (const id of complete) if (!days.has(id.slice(0, 8))) days.set(id.slice(0, 8), id);
  for (const day of [...days.keys()].sort().reverse().slice(0, daily)) keep.add(days.get(day)!);
  const pins = new Set(pinned);
  for (const id of complete) if (pins.has(id)) keep.add(id);
  const newest = complete[0];
  const partial = valid.filter((d) => !d.complete && newest !== undefined && d.id < newest && nowMs - idTime(d.id) > grace).map((d) => d.id).sort();
  return { keep: [...keep].sort(), remove: complete.filter((id) => !keep.has(id)).sort(), partial };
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
export async function runExport(db: SupabaseClient, store: ExportStore, o: { identity: string; now?: () => Date; clockMs?: () => number;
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
  const { files, manifest, manifestBytes } = buildExport(snap, { identity: o.identity, exportId: id, startedAt: started.toISOString() });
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
      finished_at: now().toISOString(), tables: manifest.totals.tables, rows: manifest.totals.rows, bytes: manifest.totals.bytes } }),
      "recording the run");
    recorded = true;
  } catch (e) { recordError = (e instanceof Error ? e.message : String(e)).slice(0, 1000); }

  const retention: ExportReport["retention"] = { kept: 0, deleted: [], deleted_partial: [], objects_deleted: 0 };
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
    // the GOD record's evidence is kept (review round 2 H-C, round 3 H2): every backup a restore entry cites (on the database's word
    // only, which can only keep more), and on every run every backup the plan would remove whose head the record does not hold,
    // explained by a restore or not: such a backup is the check's evidence of a break or of a restore below it, and it stays until an
    // operator resolves that and removes it by hand. A listed manifest that cannot be read is kept for this run and reported; a
    // manifest that records no head (made before migration 0150) goes by the usual rule.
    const cites = (await wait(rpc<RestoreEntry[]>(db, "god_restore_entries"), "reading the GOD record's restore entries"))
      .map((r) => restoreCitation(r)).filter((c) => c !== null);
    const pinned = new Set(cites.filter((c) => c.identity === o.identity).map((c) => c.export_id));
    const unread: string[] = [];
    const heads = (await mapLimit(plan.remove.filter((x) => !pinned.has(x)), READ_CONCURRENCY, async (x) => {
      let bytes: Uint8Array | null;
      try { bytes = await wait(store.read(`${root}${x}/manifest.json`), `reading export ${x}'s manifest`); } catch { bytes = null; }
      if (!bytes) { unread.push(x); return null; }
      let manifest: unknown;
      try { manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { unread.push(x); return null; }
      const head = manifestHead(manifest);
      return head ? { id: x, head } : null;
    })).filter((h) => h !== null);
    for (const x of unread) pinned.add(x);
    if (heads.length) {
      const notHeld = new Set((await wait(rpc<GodHead[]>(db, "god_record_uncontained", { p_heads: heads.map((e) => e.head) }), "holding the backups against the GOD record"))
        .map((h) => `${h.seq}:${h.entry_sha256}`));
      for (const e of heads) if (notHeld.has(`${e.head.seq}:${e.head.entry_sha256}`)) pinned.add(e.id);
    }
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
    if (unread.length) retention.error = `kept ${unread.length} export${unread.length === 1 ? "" : "s"} whose manifest could not be read, for this run: ${unread.sort().join(", ")}`;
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
    retention, recorded, ...(recordError ? { record_error: recordError } : {}), warnings };
}

/** The operators' alert for a run that wrote no verified export (runbook sections 1 and 3: the recovery point grows). */
export function exportFailedAlert(e: unknown, at: string): Alert {
  return { source: "logical-export", severity: "critical", at,
    summary: "the 30-minute logical export failed; no new export was written (the recovery point grows until a run succeeds)",
    details: { error: (e instanceof Error ? e.message : String(e)).slice(0, 1000) } };
}
/** The alert for a run that wrote its export but whose retention failed (critical) or that is near the size limit (warning). */
export function exportReportAlert(r: ExportReport): Alert | null {
  if (!r.recorded) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but not recorded in export_runs: the health check will report the export as stale`,
    details: { export_id: r.export_id, error: r.record_error, warnings: r.warnings } };
  if (r.retention.error) return { source: "logical-export", severity: "critical", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, but the retention failed: old exports were not removed`,
    details: { export_id: r.export_id, error: r.retention.error, deleted: r.retention.deleted, warnings: r.warnings } };
  if (r.warnings.length) return { source: "logical-export", severity: "warning", at: r.finished_at,
    summary: `export ${r.export_id} written and verified, with warnings`, details: { export_id: r.export_id, bytes: r.bytes, warnings: r.warnings } };
  return null;
}
