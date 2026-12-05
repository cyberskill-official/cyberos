// Installer backup (T-DIST01-06; ADR-009 Decision 3 "export or backup, verified readable"; DEC-126, DEC-027): before an
// upgrade changes anything, the database is exported in the logical export's own format (cyberos/export/v1, the files
// src/domain/export.ts buildExport writes, so installer/restore-export.mjs restores it), written to the operator's directory
// and read back by restore-export's verifyExport. export_snapshot() refuses while the recovery flag is on (0091 calls
// maintenance_guard), so the backup is taken just before the flag, together with a fingerprint of every table in the same
// snapshot; once the flag is on, the fingerprint is read again (plain reads, which the flag does not refuse) and must be
// equal: no write landed between the backup and the flag. Left out of the fingerprint: maintenance_windows and request_log,
// which turning the flag on writes, and object_access_log, which an attachment read writes outside the guard (reads stay
// allowed during recovery, DEC-126); rows they gain meanwhile are not in the backup.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TextEncoder } from "node:util";
import { snapshotGodRecord } from "./god-anchor.mjs";
import { dirSource, excludedTables, verifyExport } from "./restore-export.mjs";

export const EXPORT_FORMAT = "cyberos/export/v1";
const TEXT_FORMS = "TimeZone UTC; DateStyle ISO, YMD; IntervalStyle postgres; extra_float_digits 1; bytea_output hex";
const TABLE_RE = /^[a-z_][a-z0-9_]*$/;
const FLAG_WRITES = new Set(["maintenance_windows", "request_log", "object_access_log"]);
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

export class BackupError extends Error {
  constructor(message) { super(`backup: ${message}`); this.name = "BackupError"; }
}

/** One table's file: a JSON array per row and a newline after each (as src/domain/export.ts renderRows). */
export const renderRows = (rows) => new TextEncoder().encode(rows.map((r) => `${JSON.stringify(r)}\n`).join(""));
/** Digest of the tables' names and columns (as src/domain/export.ts columnsDigest). */
export const columnsDigest = (tables) => sha256(JSON.stringify(tables.map((t) => [t.name, t.columns.map((c) => [c.name, c.type])])));

/**
 * The files of one backup from an export_snapshot() value: tables/<t>.ndjson and manifest.json, as src/domain/export.ts
 * buildExport makes them (a test keeps the two equal); `migration` is the database's newest applied migration.
 */
export function buildBackup(snap, { identity, exportId, startedAt, migration, store = "installer", sourceIdentity = null }) {
  const files = [];
  const tables = snap.tables.map((t) => {
    if (!TABLE_RE.test(t.name)) throw new BackupError(`unexpected table name ${JSON.stringify(t.name)}`);
    const bytes = renderRows(t.rows); const file = `tables/${t.name}.ndjson`;
    files.push({ path: file, bytes });
    return { name: t.name, file, columns: t.columns, key: t.key, rows: t.rows.length, omitted: Number(t.omitted), bytes: bytes.byteLength, sha256: sha256(bytes) };
  });
  const manifest = {
    format: EXPORT_FORMAT, export_id: exportId, identity, store, started_at: startedAt,
    snapshot_at: snap.snapshot_at, server_version: snap.server_version, text_forms: TEXT_FORMS,
    schema: { migration, columns_sha256: columnsDigest(tables) }, tables, sequences: snap.sequences,
    totals: { tables: tables.length, rows: tables.reduce((n, t) => n + t.rows, 0), omitted: tables.reduce((n, t) => n + t.omitted, 0),
              bytes: tables.reduce((n, t) => n + t.bytes, 0) },
    // the installation the backup was made from (revision v0.26.4 reading 2), derived from its project reference (installationIdentity);
    // recorded only when it can be derived, never as null (review round 1 of v0.26.4, M2)
    ...(sourceIdentity ? { source_identity: sourceIdentity } : {}),
    god_record: snapshotGodRecord(snap),   // the GOD record's newest entry and its restore entries, the anchor of its checks (T-GOD02-06)
  };
  return { files, manifest, manifestBytes: new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`) };
}

/** {table: [rows, md5]} for every table of public but the two the flag itself writes; plain reads. */
export async function fingerprint(db) {
  const excluded = new Set(await excludedTables(db));   // the tables no copy holds (0118): left out as the snapshot leaves them out
  const tables = (await db.query(`select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
                                   where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1`)).rows.map((r) => r.t).filter((t) => !FLAG_WRITES.has(t) && !excluded.has(t));
  const out = {};
  for (const t of tables) {
    if (!TABLE_RE.test(t)) throw new BackupError(`unexpected table name ${JSON.stringify(t)}`);
    const r = (await db.query(`select count(*)::bigint as n, md5(coalesce(string_agg(x::text, E'\\n' order by x::text collate "C"), '')) as h from public."${t}" x`)).rows[0];
    out[t] = [String(r.n), r.h];
  }
  return out;
}

/** The tables whose fingerprints differ (names only). */
export const changedTables = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((t) => JSON.stringify(a[t]) !== JSON.stringify(b[t])).sort();

/**
 * Take the backup into `dir` (a new directory): the snapshot and the fingerprint in one REPEATABLE READ, READ ONLY
 * transaction, the files written manifest last, then read back with verifyExport. Returns {manifestSha256, fingerprint,
 * tables, rows, migration}. `sourceIdentity`: the installation's identity, recorded as the manifest's source_identity.
 */
export async function takeBackup(db, { dir, migration, now = new Date(), sourceIdentity = null }) {
  let snap, fp;
  await db.query("begin isolation level repeatable read read only");
  try {
    snap = (await db.query("select export_snapshot() as s")).rows[0]?.s;
    fp = await fingerprint(db);
  } finally {
    await db.query("rollback").catch(() => {});
  }
  if (!snap || !Array.isArray(snap.tables)) throw new BackupError("export_snapshot() returned no tables");
  const exportId = now.toISOString().replace(/[-:.]/g, "");
  const b = buildBackup(snap, { identity: "installer-backup", exportId, startedAt: now.toISOString(), migration, sourceIdentity });
  mkdirSync(join(dir, "tables"), { recursive: true, mode: 0o700 });
  for (const f of b.files) writeFileSync(join(dir, f.path), f.bytes, { flag: "wx", mode: 0o600 });
  writeFileSync(join(dir, "manifest.json"), b.manifestBytes, { flag: "wx", mode: 0o600 });   // last: no manifest, no backup
  const manifestSha256 = sha256(b.manifestBytes);
  try { await verifyExport(dirSource(dir), { manifestSha256 }); } catch (e) { throw new BackupError(`the written backup does not read back (${e?.message ?? "unreadable"})`); }
  return { manifestSha256, fingerprint: fp, tables: b.manifest.totals.tables, rows: b.manifest.totals.rows, migration };
}
