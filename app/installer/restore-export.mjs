#!/usr/bin/env node
// Restore one 30-minute logical export into an EMPTY database (T-PLAN02-06; DEC-027, DEC-179; ADR-004 "restore path";
// runbook section 3 step 3). The export is the app's own (src/domain/export.ts, migration 0091): a manifest and one NDJSON
// file per table, in the private Blob store under exports/<identity>/<export id>/, or a local copy of that directory.
//
//   node scripts/restore-export.mjs --target <postgres URL> --dir <local export directory> [--manifest-sha256 <hex>]
//   node scripts/restore-export.mjs --target <postgres URL> --blob exports/<identity>/<export id>/    (BLOB_READ_WRITE_TOKEN)
//   node scripts/restore-export.mjs --target <postgres URL> --blob exports/<identity>/ --before <ISO time>
//        (the newest complete export taken before that time: the pre-incident point; --before is required with this form)
//   (RESTORE_DATABASE_URL may stand for --target; the connection goes through installer/pg-connect.mjs, TLS verified, T-SEC01-03)
// It lives in installer/ so a release's installer carries it (the upgrade's backup and restore, T-DIST01-06);
// scripts/restore-export.mjs re-exports it and keeps this command line.
//
// The target is a database with every migration applied and no data: the new project of runbook section 3, its schema pushed
// first. The restore, in this order, and refusing (nothing written) at the first failure:
//   1. verify: the manifest's format; its SHA-256 when given; every file's byte length and SHA-256 against the manifest, every
//      line a JSON array of the manifest's column count, the line count equal to the manifest's rows. A file changed after the
//      export, cut short or missing refuses the restore.
//   2. target: the same tables with the same columns (names, types, order) as the manifest; every table empty, except the rows
//      the migrations themselves insert (org_policy's single row; the module declaration's two tables, 0144), which the export's
//      rows replace.
//   3. load, in one transaction: session_replication_role = replica (the immutability, guard and audit triggers do not fire on
//      rows that already passed them in the source; foreign keys are not re-checked one row at a time), marked as the declared
//      core writer "restore" (cyberos.core_write, transaction-scoped; T-MOD01-03, ADR-014 point 4), the tables in
//      foreign-key dependency order (parents first; the order is printed), each row's text forms cast back to the column types,
//      the sequences set to the exported values.
//   4. check, in the same transaction: export_snapshot() of the target rendered as the export renders it gives the manifest's
//      SHA-256 and row count for every table, and the sequences match; then the GOD record's restore entry is appended, citing the
//      backup and the head its manifest records (T-GOD02-06, migration 0150), and the transaction commits. Any difference rolls
//      everything back.
// Timings of each phase and each table are printed. Supabase Auth is not part of the export: re-create the auth users from
// users (id, email) before members sign in, then the remaining runbook section 3 step 3 items.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { TextDecoder, TextEncoder } from "node:util";
import { BACKUP_NAME, manifestHead } from "./god-anchor.mjs";

export const EXPORT_FORMAT = "cyberos/export/v1";
/** Rows the migrations insert into an otherwise empty database (0005: the organization policy's one row). */
export const MIGRATION_SEEDED = { org_policy: 1 };
/** Tables the migrations fill with the module declaration (0144: the record kinds and the core writers): their rows in the target
 *  are the migrations' own, whatever their number, and the export's rows, made by the same migrations, replace them as
 *  org_policy's do; step 4 then checks them with every other table. */
export const MIGRATION_DECLARED = ["module_core_writers", "module_record_kinds"];
/** The restore path is a declared core writer (app/src/domain/modules.ts, migration 0144; ADR-014 point 4): its load transaction
 *  is marked with this name, so a module that is off in the export, or in the target, refuses none of its records. */
export const CORE_WRITER = "restore";
const BATCH_ROWS = 500;
const BATCH_BYTES = 4 * 1024 * 1024;

export class RestoreRefused extends Error {
  constructor(message) { super(`restore refused: ${message}`); this.name = "RestoreRefused"; }
}

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;
const decode = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
/** The export's rendering of one table (src/domain/export.ts renderRows): a JSON array and a newline per row. */
export const renderRows = (rows) => new TextEncoder().encode(rows.map((r) => `${JSON.stringify(r)}\n`).join(""));

/** Step 1: read and verify the manifest and every file before anything touches the target. `source.read(rel)` returns the
 *  bytes of manifest.json or tables/<name>.ndjson in the export directory, or null. */
export async function verifyExport(source, o = {}) {
  const mBytes = await source.read("manifest.json");
  if (!mBytes) throw new RestoreRefused("manifest.json not found (an export without a manifest is incomplete)");
  const manifestSha256 = sha256(mBytes);
  if (o.manifestSha256 && o.manifestSha256 !== manifestSha256) throw new RestoreRefused(`manifest SHA-256 is ${manifestSha256}, expected ${o.manifestSha256}`);
  let manifest;
  try { manifest = JSON.parse(decode(mBytes)); } catch { throw new RestoreRefused("manifest.json is not JSON"); }
  if (manifest?.format !== EXPORT_FORMAT || !Array.isArray(manifest.tables) || !Array.isArray(manifest.sequences))
    throw new RestoreRefused(`manifest format is ${JSON.stringify(manifest?.format)}, this script restores ${EXPORT_FORMAT}`);
  const rows = new Map();
  for (const t of manifest.tables) {
    if (!/^[a-z_][a-z0-9_]*$/.test(t.name) || t.file !== `tables/${t.name}.ndjson`) throw new RestoreRefused(`manifest names an unexpected table or file: ${JSON.stringify([t.name, t.file])}`);
    const bytes = await source.read(t.file);
    if (!bytes) throw new RestoreRefused(`${t.file} is missing`);
    if (bytes.byteLength !== t.bytes || sha256(bytes) !== t.sha256) throw new RestoreRefused(`${t.file} does not match the manifest (${bytes.byteLength} bytes, SHA-256 ${sha256(bytes)}; manifest ${t.bytes} bytes, ${t.sha256})`);
    const text = decode(bytes);
    const lines = text === "" ? [] : text.slice(0, -1).split("\n");
    if (text !== "" && !text.endsWith("\n")) throw new RestoreRefused(`${t.file} does not end with a newline`);
    if (lines.length !== t.rows) throw new RestoreRefused(`${t.file} has ${lines.length} rows, the manifest ${t.rows}`);
    rows.set(t.name, lines.map((l, i) => {
      const r = JSON.parse(l);
      if (!Array.isArray(r) || r.length !== t.columns.length || r.some((v) => v !== null && typeof v !== "string"))
        throw new RestoreRefused(`${t.file} line ${i + 1} is not an array of ${t.columns.length} text values`);
      return r;
    }));
  }
  return { manifest, manifestSha256, rows };
}

/** Tables in foreign-key order, parents first; ties by name. Self-references are ignored; a cycle (none today) is broken by name. */
export function dependencyOrder(tables, fks) {
  const deps = new Map(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fks) if (child !== parent && deps.has(child) && deps.has(parent)) deps.get(child).add(parent);
  const order = []; const done = new Set();
  while (order.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...deps.get(t)].every((p) => done.has(p))).sort();
    const next = ready.length ? ready : tables.filter((t) => !done.has(t)).sort().slice(0, 1);
    for (const t of next) { order.push(t); done.add(t); }
  }
  return order;
}

/** The tables no copy holds (ADR-010 point 6, REQ-KEY-08): the database's own declaration, export_excluded_tables() (0118), so the
 *  export, the backup's fingerprint and this comparison agree; none on a database from before it, which has no such table. */
export async function excludedTables(db) {
  const has = (await db.query(`select to_regprocedure('public.export_excluded_tables()') is not null as ok`)).rows[0]?.ok;
  return has ? (await db.query(`select public.export_excluded_tables() as t`)).rows[0].t : [];
}

async function targetColumns(db) {
  const r = await db.query(`select c.relname as t, a.attname as c, format_type(a.atttypid, a.atttypmod) as ty
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    order by c.relname collate "C", a.attnum`);
  const m = new Map();
  for (const x of r.rows) { if (!m.has(x.t)) m.set(x.t, []); m.get(x.t).push({ name: x.c, type: x.ty }); }
  return m;
}

/** Steps 2 to 4. `db.query(sql, params)` → { rows } (pg Client, or PGlite in the tests). Returns the timings. */
export async function restoreExport({ source, db, log = (s) => console.log(s), manifestSha256, clock = () => performance.now() }) {
  const ms = (a) => Math.round(clock() - a);
  const T0 = clock();
  const { manifest, manifestSha256: digest, rows } = await verifyExport(source, { manifestSha256 });
  const timings = { verify_ms: ms(T0), tables: {} };
  log(`export ${manifest.export_id} (snapshot ${manifest.snapshot_at}, schema ${manifest.schema?.migration}), manifest SHA-256 ${digest}: ${manifest.tables.length} tables, ${manifest.totals?.rows} rows, files verified in ${timings.verify_ms} ms`);

  // 2. the target: same tables and columns, empty
  const T1 = clock();
  const cols = await targetColumns(db);
  const excluded = new Set(await excludedTables(db));   // compared by neither side; still required empty below
  const want = new Map(manifest.tables.map((t) => [t.name, t]));
  for (const name of new Set([...cols.keys(), ...want.keys()])) {
    if (excluded.has(name)) {
      if (want.has(name)) throw new RestoreRefused(`the export holds ${name}, which no copy may hold; it was not made by this application`);
      continue;
    }
    const a = JSON.stringify(cols.get(name) ?? null); const b = JSON.stringify(want.get(name)?.columns ?? null);
    if (a !== b) throw new RestoreRefused(`table ${name} differs between the target (${a}) and the export (${b}); apply the export's migrations (${manifest.schema?.migration}) and nothing else`);
  }
  for (const name of cols.keys()) {
    if (MIGRATION_DECLARED.includes(name)) continue;   // the migrations' declaration, replaced in step 3
    const n = Number((await db.query(`select count(*)::int as n from public.${ident(name)}`)).rows[0].n);
    if (n > (MIGRATION_SEEDED[name] ?? 0)) throw new RestoreRefused(`the target is not empty: ${name} holds ${n} rows`);
  }
  const fks = (await db.query(`select cc.relname as child, pc.relname as parent from pg_constraint c
    join pg_class cc on cc.oid = c.conrelid join pg_class pc on pc.oid = c.confrelid join pg_namespace n on n.oid = cc.relnamespace
    where c.contype = 'f' and n.nspname = 'public' and pc.relnamespace = n.oid`)).rows;
  const order = dependencyOrder([...want.keys()], fks);
  timings.target_check_ms = ms(T1);
  log(`target: ${cols.size} tables, columns match, empty (checked in ${timings.target_check_ms} ms); load order: ${order.join(", ")}`);

  // 3. load in one transaction; 4. check before commit
  const T2 = clock();
  let restoreEntry;
  await db.query("begin");
  try {
    await db.query("set local session_replication_role = replica");
    // a declared core writer's transaction (0144): under replica no ordinary trigger fires, the module guard included; the mark
    // makes the load a core writer's under any trigger mode, and only for this transaction
    await db.query("select set_config('cyberos.core_write', $1, true)", [CORE_WRITER]);
    await db.query("set local timezone = 'UTC'");
    await db.query("set local datestyle = 'ISO, YMD'");
    await db.query("set local intervalstyle = 'postgres'");
    for (const name of [...Object.keys(MIGRATION_SEEDED), ...MIGRATION_DECLARED]) if (want.has(name)) await db.query(`delete from public.${ident(name)}`);
    for (const name of order) {
      const t = want.get(name); const data = rows.get(name); const t1 = clock();
      const sql = `insert into public.${ident(name)} (${t.columns.map((c) => ident(c.name)).join(", ")}) select ${
        t.columns.map((c, i) => `(r->>${i})::${c.type}`).join(", ")} from jsonb_array_elements($1::jsonb) as e(r)`;
      for (let i = 0; i < data.length;) {
        let j = i; let size = 0;
        while (j < data.length && j - i < BATCH_ROWS && size < BATCH_BYTES) { size += JSON.stringify(data[j]).length; j++; }
        await db.query(sql, [JSON.stringify(data.slice(i, j))]);
        i = j;
      }
      timings.tables[name] = { rows: data.length, ms: ms(t1) };
    }
    for (const s of manifest.sequences) await db.query(`select setval($1::regclass, $2::bigint, $3::boolean)`, [`public.${ident(s.name)}`, s.last_value, s.is_called]);
    timings.load_ms = ms(T2);

    const T3 = clock();
    const snap = (await db.query("select export_snapshot() as r")).rows[0].r;
    const got = new Map(snap.tables.map((t) => [t.name, t]));
    const diffs = [];
    for (const t of manifest.tables) {
      const g = got.get(t.name); const bytes = renderRows(g?.rows ?? []);
      if (!g || g.rows.length !== t.rows || sha256(bytes) !== t.sha256) diffs.push(`${t.name}: ${g?.rows.length ?? "missing"} rows, SHA-256 ${sha256(bytes)}; the export ${t.rows} rows, ${t.sha256}`);
    }
    if (JSON.stringify(snap.sequences) !== JSON.stringify(manifest.sequences)) diffs.push(`sequences: ${JSON.stringify(snap.sequences)}; the export ${JSON.stringify(manifest.sequences)}`);
    if (diffs.length) throw new RestoreRefused(`the restored tables do not reproduce the export; rolled back:\n  ${diffs.join("\n  ")}`);
    timings.check_ms = ms(T3);
    restoreEntry = await appendRestoreEntry(db, manifest, digest);
    await db.query("commit");
  } catch (e) {
    await db.query("rollback").catch(() => undefined);
    throw e;
  }
  timings.total_ms = ms(T0);
  for (const name of order) log(`  ${name}: ${timings.tables[name].rows} rows in ${timings.tables[name].ms} ms`);
  log(`restored export ${manifest.export_id}: ${manifest.tables.length} tables, ${manifest.totals?.rows} rows; verify ${timings.verify_ms} ms, target check ${timings.target_check_ms} ms, load ${timings.load_ms} ms, check ${timings.check_ms} ms, total ${timings.total_ms} ms`);
  log(restoreEntry === null
    ? "GOD record: the backup records no GOD record head (made before migration 0150) or the target has no GOD record; no restore entry was appended, and the next backup's head is the anchor of the checks"
    : `GOD record: restore entry ${restoreEntry} appended, citing ${manifest.identity}/${manifest.export_id} and its head ${manifest.god_record.head.seq}`);
  return { exportId: manifest.export_id, manifestSha256: digest, order, timings, restoreEntry };
}

/** The restore's GOD record entry (T-GOD02-06; REQ-GOD-06 kind restore, REQ-GOD-07; migration 0150), in the load's transaction once
 *  the check passed: it cites the backup (its identity and export id), its manifest's SHA-256 and the head the manifest records,
 *  which record_god_restore requires to be the restored record's head. Every check confirms the entry on every run: the store must
 *  hold the cited manifest with that digest and head, or the entry is a break; while the entry is later than the newest backup, its
 *  head is the anchor (app/installer/god-anchor.mjs).
 *  Appended as an ordinary write (the replica mode of the load is ended first), so the entry's event is published. Returns the
 *  entry's seq, or null when the target has no GOD record or the manifest records no head (a backup made before 0150). */
async function appendRestoreEntry(db, manifest, digest) {
  const head = manifestHead(manifest);
  const has = (await db.query(`select to_regprocedure('public.record_god_restore(text,text,bigint,text)') is not null as ok`)).rows[0]?.ok;
  if (!has || head === null) return null;
  if (!BACKUP_NAME.test(`${manifest.identity}/${manifest.export_id}`)) throw new RestoreRefused(`the manifest names the backup ${JSON.stringify(`${manifest.identity}/${manifest.export_id}`)}, not <identity>/<export id>`);
  await db.query("set local session_replication_role = origin");
  const r = await db.query(`select public.record_god_restore($1, $2, $3::bigint, $4)::text as seq`, [`${manifest.identity}/${manifest.export_id}`, digest, head.seq, head.entry_sha256]);
  return Number(r.rows[0].seq);
}

/** A local copy of one export directory. */
export const dirSource = (dir) => ({ read: async (rel) => { try { return new Uint8Array(await readFile(join(dir, rel))); } catch { return null; } } });

function beforeTime(before) {
  const limit = typeof before === "string" && /^\d{4}-\d{2}-\d{2}T/.test(before) ? Date.parse(before) : NaN;
  if (Number.isNaN(limit)) throw new Error("--blob exports/<identity>/ needs --before <ISO time> (the pre-incident point), or name the export: exports/<identity>/<export id>/");
  // export ids are UTC; without a zone Date.parse would read the time as the operator machine's local time (PR #357 review N-5)
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(before)) throw new Error(`--before ${before} needs Z or an explicit offset (e.g. 2026-10-22T10:00:00Z or 2026-10-22T17:00:00+07:00)`);
  return limit;
}
const ID = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z$/;
/** The newest complete export taken strictly before `before` (an ISO time: the pre-incident point of runbook section 3). Required:
 *  the newest export of all may already hold the damage (PR #357 review N-1). */
export function pickExport(ids, before) {
  const limit = beforeTime(before);
  const at = (id) => { const m = id.match(ID); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]) : NaN; };
  const ok = ids.filter((id) => at(id) < limit).sort();
  if (!ok.length) throw new Error(`no complete export before ${before}`);
  return ok.pop();
}

/** The Blob store: `prefix` is one export (exports/<identity>/<id>/) or an identity (exports/<identity>/: the newest complete
 *  export before `before`). */
async function blobSource(prefix, token, before) {
  const { get, list } = await import("@vercel/blob");
  if (!token) throw new Error("BLOB_READ_WRITE_TOKEN is not set");
  if (!/^exports\/[0-9a-f]{16}\/(\d{8}T\d{9}Z\/)?$/.test(prefix)) throw new Error("--blob takes exports/<identity>/ or exports/<identity>/<export id>/");
  let dir = prefix;
  if (!/\d{8}T\d{9}Z\/$/.test(prefix)) {
    beforeTime(before);   // a missing or malformed --before is refused before anything is listed
    const ids = [];
    for (let cursor; ;) {
      const page = await list({ prefix, cursor, limit: 1000, token });
      for (const b of page.blobs) { const m = b.pathname.slice(prefix.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/); if (m) ids.push(m[1]); }
      if (!page.hasMore || !page.cursor) break;
      cursor = page.cursor;
    }
    dir = `${prefix}${pickExport(ids, before)}/`;
  }
  console.log(`source: ${dir}`);
  return { read: async (rel) => {
    const r = await get(`${dir}${rel}`, { access: "private", useCache: false, token });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    const chunks = [];
    for await (const c of r.stream) chunks.push(c);
    return new Uint8Array(Buffer.concat(chunks));
  } };
}

export async function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const target = arg("--target") ?? process.env.RESTORE_DATABASE_URL;
  const dir = arg("--dir"); const blob = arg("--blob");
  if (!target || (!dir) === (!blob)) {
    console.error("usage: restore-export.mjs --target <postgres URL> (--dir <export directory> | --blob exports/<identity>/<export id>/ | --blob exports/<identity>/ --before <ISO time>) [--manifest-sha256 <hex>]");
    process.exit(2);
  }
  const { connectClient } = await import("./pg-connect.mjs");
  const source = dir ? dirSource(dir) : await blobSource(blob, process.env.BLOB_READ_WRITE_TOKEN, arg("--before"));
  const client = connectClient(target);
  await client.connect();
  try { await restoreExport({ source, db: client, manifestSha256: arg("--manifest-sha256") }); }
  finally { await client.end(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
