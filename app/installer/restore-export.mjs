#!/usr/bin/env node
// Restore one 30-minute logical export into an EMPTY database (T-PLAN02-06; DEC-027, DEC-179; ADR-004 "restore path";
// runbook section 3 step 3). The export is the app's own (src/domain/export.ts, migration 0091): a manifest and one NDJSON
// file per table, in the private Blob store under exports/<identity>/<export id>/, or a local copy of that directory.
//
//   node scripts/restore-export.mjs --target <postgres URL> --dir <local export directory> [--manifest-sha256 <hex>]
//   node scripts/restore-export.mjs --target <postgres URL> --blob exports/<identity>/<export id>/    (BLOB_READ_WRITE_TOKEN)
//   node scripts/restore-export.mjs --target <postgres URL> --blob exports/<identity>/ --before <ISO time>
//        (the newest complete export taken before that time: the pre-incident point; --before is required with this form)
//   node scripts/restore-export.mjs --target <postgres URL> --receipt <pending receipt file> [--dir <local export directory>]
//        (the confirm step afterwards: a restore made without the store's token, or whose store writes failed; BLOB_READ_WRITE_TOKEN)
//   node scripts/restore-export.mjs --target <postgres URL> --carry-from <identity>
//        (after a restore by other means into a new project: the receipts the store holds under the old identity carried to the new)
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
//      rows replace. The session's role can run the SET LOCAL statement of step 3, else nothing is loaded.
//   3. load, in one transaction: session_replication_role = replica (the immutability, guard and audit triggers do not fire on
//      rows that already passed them in the source; foreign keys are not re-checked one row at a time), marked "restore"
//      (cyberos.core_write, transaction-scoped; the restore is a declared core writer of kind owner session, accepted by the
//      session's role, the tables' owner, so the mark changes nothing the module guard decides; ADR-014 point 4), the tables in
//      foreign-key dependency order (parents first; the order is printed), each row's text forms cast back to the column types,
//      the sequences set to the exported values.
//   4. check, in the same transaction: export_snapshot() of the target rendered as the export renders it gives the manifest's
//      SHA-256 and row count for every table, the sequences match and no row breaks a foreign key; then the GOD record's restore entry is appended, citing the
//      backup and the head its manifest records (T-GOD02-06, migration 0149), and the transaction commits. Any difference rolls
//      everything back.
//   5. the receipt (revision v0.26.4 reading 2): right after the commit, a pending receipt file is written to the local filesystem
//      (beside a local backup directory, else in --pending-dir or the working directory) and printed; then the one confirm step
//      runs: it carries the source installation's receipts and manifest copies for every earlier restore entry, writes a copy of the
//      cited manifest, then the entry's receipt last, skipping identical files and refusing differing ones, and removes the pending
//      file once every write succeeded. With the store's token (BLOB_READ_WRITE_TOKEN) it runs at once; otherwise, or after a failed
//      write, the operator runs --receipt <pending file> against the target. The recovery is never refused because a store write
//      fails; the restore is refused before loading only when the target's project reference cannot be derived, since the
//      installation's identity in the store is derived from it.
// Timings of each phase and each table are printed. Supabase Auth is not part of the export: re-create the auth users from
// users (id, email) before members sign in, then the remaining runbook section 3 step 3 items.
import { createHash } from "node:crypto";
import { refusal } from "./refusals.mjs";
import { entitlementSigner, keyFingerprint, verifyEntitlementFile } from "./entitlement.mjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { TextDecoder, TextEncoder } from "node:util";
import { unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { BACKUP_NAME, IDENTITY, citedManifest, copyHoldsHead, copyPath, godCheckInput, listBackups, listRestoreFiles, manifestHead,
  manifestSourceIdentity, markerBytes, markerPath, parsePending, parseReceipt, pendingBytes, pendingName, readRecordRows, receiptBytes, receiptPath,
  recordMap, recordRestores, restoreCitation, sameBytes, targetIdentity, verifyChain, writeSame } from "./god-anchor.mjs";

export const EXPORT_FORMAT = "cyberos/export/v1";
/** Rows the migrations insert into an otherwise empty database (0005: the organization policy's one row). */
export const MIGRATION_SEEDED = { org_policy: 1 };
/** Tables the migrations fill with the module declaration (0144: the record kinds and the core writers): their rows in the target
 *  are the migrations' own, whatever their number, and the export's rows, made by the same migrations, replace them as
 *  org_policy's do; step 4 then checks them with every other table. */
export const MIGRATION_DECLARED = ["module_core_writers", "module_record_kinds"];
/** The entitlement (migration entitlement; REQ-ENT-02, ADR-018 point 2; T-ENT01-01 and -02).
 *  The installation row is the target's own. A restore onto a new project is a new install with a new id. The export's row is
 *  never loaded, and step 4 does not compare it. The target keeps its row, or make_installation() makes one after the load.
 *  The entitlement tables are append-only. The restore deletes no row of them and adds no key.
 *  The release's key history is the target's own. The target keeps its rows, and the load adds none. Each key row of the export
 *  (fingerprint and release) must be in the target, or the restore is refused before the load. Step 4 does not compare the table.
 *  The accepted files are an ordinary table. The target must hold none, and the export's rows are loaded as they are, after the
 *  checks of checkEntitlement. */
export const INSTALLATION_OWN = ["installation"];
export const ENTITLEMENT_KEYS = "entitlement_signers";
/** The restore path is a declared core writer of kind owner session (app/src/domain/modules.ts, migration 0144; ADR-014 point 4):
 *  it runs as the tables' owner, so a module that is off in the export, or in the target, refuses none of its records. Its load
 *  transaction is still marked with this name, which changes nothing the module guard decides (revision v0.26.1). */
export const CORE_WRITER = "restore";
const BATCH_ROWS = 500;
const BATCH_BYTES = 4 * 1024 * 1024;

/** The one statement that puts a transaction under replica: the load runs it (step 3), and replicaRoleAllowed tries it. */
const setReplicaRole = (db) => db.query("set local session_replication_role = replica");

/** Whether the session's role may run the statement of setReplicaRole. The check comes before anything is written. It runs that
 *  statement in a transaction, then rolls the transaction back (pr357-review-lows N-3). It does not read rolsuper or
 *  has_parameter_privilege. On a hosted Supabase project, the postgres role is no superuser. The load of the 2026-11-13 drill still
 *  worked there (PRG-2015, PRG-2016). Only 42501 (permission denied) means no. Any other error is thrown. */
export async function replicaRoleAllowed(db) {
  await db.query("begin");
  let allowed = true;
  try { await setReplicaRole(db); }
  catch (e) {
    if (e?.code !== "42501") { await db.query("rollback").catch(() => undefined); throw e; }
    allowed = false;
  }
  await db.query("rollback");
  return allowed;
}

/** The foreign keys of schema public that the loaded rows break: the load runs with session_replication_role = replica, so no
 *  foreign key is checked row by row; this reads each one once after the load (pr357-review-lows N-4). A key with a null column
 *  is not checked (MATCH SIMPLE). A key that is not validated is not checked: the source kept its old rows on purpose (0275), and the
 *  database still checks each new value. → ["<table>.<constraint> (<n> rows)"], empty when none. */
export async function brokenForeignKeys(db) {
  const keys = (await db.query(`select c.conname as name, cc.relname as child, pc.relname as parent,
      array(select a.attname::text from unnest(c.conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by k.i) as ccols,
      array(select a.attname::text from unnest(c.confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n order by k.i) as pcols
    from pg_constraint c join pg_class cc on cc.oid = c.conrelid join pg_class pc on pc.oid = c.confrelid join pg_namespace n on n.oid = cc.relnamespace
    where c.contype = 'f' and c.convalidated and n.nspname = 'public' and pc.relnamespace = n.oid order by cc.relname, c.conname`)).rows;
  const out = [];
  for (const k of keys) {
    const set = k.ccols.map((col) => `c.${ident(col)} is not null`).join(" and ");
    const match = k.ccols.map((col, i) => `p.${ident(k.pcols[i])} = c.${ident(col)}`).join(" and ");
    const n = Number((await db.query(`select count(*)::int as n from public.${ident(k.child)} c where ${set}
      and not exists (select 1 from public.${ident(k.parent)} p where ${match})`)).rows[0].n);
    if (n) out.push(`${k.child}.${k.name} (${n} rows)`);
  }
  return out;
}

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
  return { manifest, manifestSha256, rows, manifestBytes: mBytes };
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

/** The entitlement's checks before the load (T-ENT01-02; ADR-018 point 2). The restore adds no key. It loads no file that it
 *  cannot account for. Each check refuses the restore and changes nothing:
 *  - an export key row (fingerprint and release) that is not in the target;
 *  - an export file whose key fingerprint is not one of the target's keys (a key the target never held is not history);
 *  - an export file that names the target's installation id, is of the target's current key, and does not verify against the
 *    release's key with that key's fingerprint.
 *  A file of an older key of the target is history: it loads, and it entitles nothing now. A file that names another
 *  installation id is history too. */
async function checkEntitlement(db, want, rows, cols, signer) {
  const col = (name, c) => want.get(name).columns.findIndex((x) => x.name === c);
  if (want.has(ENTITLEMENT_KEYS)) {
    const held = new Set(cols.has(ENTITLEMENT_KEYS)
      ? (await db.query("select fingerprint, release from public.entitlement_signers")).rows.map((k) => `${k.fingerprint} ${k.release}`) : []);
    const [f, rel] = [col(ENTITLEMENT_KEYS, "fingerprint"), col(ENTITLEMENT_KEYS, "release")];
    const lack = rows.get(ENTITLEMENT_KEYS).filter((k) => !held.has(`${k[f]} ${k[rel]}`)).map((k) => `${k[f]} (${k[rel]})`);
    if (lack.length) throw new RestoreRefused(`the export holds entitlement keys this release does not hold: ${lack.join(", ")}. Restore it with the release that made the export or a later one; nothing was loaded`);
  }
  if (!want.has("entitlement_files") || !rows.get("entitlement_files").length) return;
  const keys = cols.has(ENTITLEMENT_KEYS)
    ? (await db.query("select fingerprint from public.entitlement_signers order by added_at desc, seq desc")).rows.map((k) => k.fingerprint) : [];
  const current = keys[0] ?? null;   // the target's newest key row
  const id = cols.has("installation") ? (await db.query("select id::text as id from public.installation")).rows[0]?.id ?? null : null;
  const [b, fp] = [col("entitlement_files", "body"), col("entitlement_files", "key_fingerprint")];
  for (const row of rows.get("entitlement_files")) {
    const body = typeof row[b] === "string" ? JSON.parse(row[b]) : row[b];
    if (!keys.includes(row[fp])) throw new RestoreRefused(`the export holds an entitlement file (serial ${body?.serial}) of a key this release never held (${row[fp]}); nothing was loaded`);
    if (!id || body?.installation_id !== id || row[fp] !== current) continue;   // history: another installation's, or an older key's
    let ok;
    try {
      const key = signer === undefined ? entitlementSigner() : signer;
      ok = key !== null && keyFingerprint(key) === current && verifyEntitlementFile(JSON.stringify(body), key) !== null;
    } catch { ok = false; }
    if (!ok) throw new RestoreRefused(`the export holds an entitlement file (serial ${body?.serial}) for this installation that does not verify against the release's key; nothing was loaded`);
  }
}

/** Steps 2 to 4. `db.query(sql, params)` → { rows } (pg Client, or PGlite in the tests). Returns the timings. */
export async function restoreExport({ source, db, log = (s) => console.log(s), manifestSha256, clock = () => performance.now(), identity, store = null, pendingDir = null, entitlementSigner: signerLine = undefined }) {
  const ms = (a) => Math.round(clock() - a);
  const T0 = clock();
  // the installation's identity in the store is derived from the target's project reference (reading 2): without it no receipt can be
  // written where the checks read it, so the restore is refused before anything is loaded
  if (!IDENTITY.test(identity ?? "")) throw new RestoreRefused("the target's Supabase project reference cannot be derived (db.<ref>.supabase.co, or the pooler's user postgres.<ref>), so its identity in the store is unknown; nothing was loaded");
  const { manifest, manifestSha256: digest, rows, manifestBytes } = await verifyExport(source, { manifestSha256 });
  const timings = { verify_ms: ms(T0), tables: {} };
  log(`export ${manifest.export_id} (snapshot ${manifest.snapshot_at}, schema ${manifest.schema?.migration}), manifest SHA-256 ${digest}: ${manifest.tables.length} tables, ${manifest.totals?.rows} rows, files verified in ${timings.verify_ms} ms`);

  // 2. the target: same tables and columns, empty; and a role that may load under replica (N-3)
  const T1 = clock();
  if (!await replicaRoleAllowed(db)) throw new RestoreRefused(refusal("replica_role_refused"));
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
    if (INSTALLATION_OWN.includes(name) || name === ENTITLEMENT_KEYS) continue;   // the target's own id and its release's keys
    const n = Number((await db.query(`select count(*)::int as n from public.${ident(name)}`)).rows[0].n);
    if (n > (MIGRATION_SEEDED[name] ?? 0)) throw new RestoreRefused(`the target is not empty: ${name} holds ${n} rows`);
  }
  const fks = (await db.query(`select cc.relname as child, pc.relname as parent from pg_constraint c
    join pg_class cc on cc.oid = c.conrelid join pg_class pc on pc.oid = c.confrelid join pg_namespace n on n.oid = cc.relnamespace
    where c.contype = 'f' and n.nspname = 'public' and pc.relnamespace = n.oid`)).rows;
  const order = dependencyOrder([...want.keys()].filter((n) => !INSTALLATION_OWN.includes(n) && n !== ENTITLEMENT_KEYS), fks);
  await checkEntitlement(db, want, rows, cols, signerLine);
  timings.target_check_ms = ms(T1);
  log(`target: ${cols.size} tables, columns match, empty (checked in ${timings.target_check_ms} ms); load order: ${order.join(", ")}`);

  // 3. load in one transaction; 4. check before commit
  const T2 = clock();
  let restoreEntry;
  await db.query("begin");
  try {
    await setReplicaRole(db);
    // a declared core writer's transaction (0144): under replica no ordinary trigger fires, the module guard included; under any
    // trigger mode the guard accepts the load by the session's role (the owner's), not by this mark, which lasts this transaction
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
    for (const s of manifest.sequences.filter((q) => q.table !== ENTITLEMENT_KEYS)) await db.query(`select setval($1::regclass, $2::bigint, $3::boolean)`, [`public.${ident(s.name)}`, s.last_value, s.is_called]);
    timings.load_ms = ms(T2);

    const T3 = clock();
    // the target's own installation id (REQ-ENT-02): kept, or made now on a new project
    if (want.has("installation")) await db.query("select public.make_installation()");
    const snap = (await db.query("select export_snapshot() as r")).rows[0].r;
    const got = new Map(snap.tables.map((t) => [t.name, t]));
    const diffs = [];
    for (const t of manifest.tables) {
      if (INSTALLATION_OWN.includes(t.name)) continue;   // the target's own id, never the export's
      if (t.name === ENTITLEMENT_KEYS) continue;   // the target's own key history, checked before the load
      const g = got.get(t.name); const bytes = renderRows(g?.rows ?? []);
      if (!g || g.rows.length !== t.rows || sha256(bytes) !== t.sha256) diffs.push(`${t.name}: ${g?.rows.length ?? "missing"} rows, SHA-256 ${sha256(bytes)}; the export ${t.rows} rows, ${t.sha256}`);
    }
    const ownSeq = (q) => q.filter((x) => x.table !== ENTITLEMENT_KEYS);   // the key table keeps the target's sequence
    if (JSON.stringify(ownSeq(snap.sequences)) !== JSON.stringify(ownSeq(manifest.sequences))) diffs.push(`sequences: ${JSON.stringify(snap.sequences)}; the export ${JSON.stringify(manifest.sequences)}`);
    if (diffs.length) throw new RestoreRefused(`the restored tables do not reproduce the export; rolled back:\n  ${diffs.join("\n  ")}`);
    const broken = await brokenForeignKeys(db);
    if (broken.length) throw new RestoreRefused(refusal("foreign_key_broken", broken.join(", ")));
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
    ? "GOD record: the backup records no GOD record head (made before migration 0149) or the target has no GOD record; no restore entry was appended, and the next backup's head is the anchor of the checks"
    : `GOD record: restore entry ${restoreEntry.seq} appended, citing ${manifest.identity}/${manifest.export_id} and its head ${manifest.god_record.head.seq}`);
  let pending = null; let confirmed = false;
  if (restoreEntry !== null) {
    // 5. the pending receipt file, right after the commit, then the one confirm step; never a refusal of the recovery
    const fields = { seq: restoreEntry.seq, entry_sha256: restoreEntry.entry_sha256, backup: `${manifest.identity}/${manifest.export_id}`,
      manifest_sha256: digest, source_identity: manifestSourceIdentity(manifest), identity };
    pending = await writePending(fields, { into: pendingDir, beside: source.dir ?? null, log });
    if (store) {
      try { confirmed = (await confirmStep({ store, db, fields, manifestBytes, pendingPath: pending, log })).confirmed; }
      catch (e) { log(`GOD record: the confirm step failed (${e instanceof Error ? e.message : String(e)}); the restore stands. Keep the pending receipt file and run --receipt ${pending ?? "<the printed pending file, saved>"} against the target once the store can be written`); }
    } else log(`GOD record: no store token (BLOB_READ_WRITE_TOKEN), so the receipt was not written: the entry is restore_unconfirmed, a critical break, until an operator runs --receipt ${pending ?? "<the printed pending file, saved>"} against the target with the store's token`);
  }
  return { exportId: manifest.export_id, manifestSha256: digest, order, timings, restoreEntry: restoreEntry?.seq ?? null, pending, confirmed };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The receipt (revision v0.26.4 readings 1, 2, 7 and 8)

/** Writes the pending receipt file (beside the local backup directory `beside` when it can be written there, else in `into`
 *  (--pending-dir) when given, else in the working directory; ADR-016 point 5) and prints its contents, so a lost file can be saved again from the log. Never overwrites: a file already there with the
 *  same bytes is kept, one with other bytes is reported and left. Returns its path, or null when it could not be written anywhere. */
export async function writePending(fields, { into = null, beside = null, log = (s) => console.log(s) } = {}) {
  const bytes = pendingBytes(fields);
  const name = pendingName(fields.seq, fields.entry_sha256);
  const places = [...(beside ? [join(dirname(beside.replace(/\/+$/, "")), name)] : []), ...(into ? [join(into, name)] : []), join(process.cwd(), name)];
  log(`GOD record: the pending receipt file (keep it until the receipt is confirmed; its contents, to save again if the file is lost):\n${new TextDecoder().decode(bytes)}`);
  for (const path of places) {
    try { await writeFile(path, bytes, { flag: "wx", mode: 0o600 }); log(`GOD record: pending receipt file written: ${path}`); return path; }
    catch (e) {
      if (e?.code === "EEXIST") {
        const there = await readFile(path).catch(() => null);
        if (there && sameBytes(new Uint8Array(there), bytes)) { log(`GOD record: pending receipt file already there: ${path}`); return path; }
        log(`GOD record: ${path} already holds other bytes; left as it is`);
      }
    }
  }
  log("GOD record: the pending receipt file could not be written; save the contents printed above as a file to run --receipt");
  return null;
}

/** The one confirm step (reading 2), for a restore entry whose pending file's fields are `fields` and whose cited manifest's bytes are
 *  `manifestBytes`: it carries the source installation's receipts and manifest copies for every earlier restore entry of the target's
 *  record, writes a copy of the cited manifest, then the entry's receipt last, each skipped when identical and refused when another
 *  file is there; an earlier restore entry with no receipt is named while the entry's own receipt is still written, and the pending
 *  file is then kept until the carried files also exist (run it again once that entry is confirmed; ADR-016 point 5). Removes the
 *  pending file once every write succeeded and nothing is missing. Throws on a failed or refused write (the pending file is then kept). */
export async function confirmStep({ store, db, fields, manifestBytes, pendingPath = null, log = (s) => console.log(s) }) {
  if (sha256(manifestBytes) !== fields.manifest_sha256) throw new Error("the cited manifest's bytes do not have the digest the pending file records");
  const rows = await readRecordRows(db);
  const identity = fields.identity;
  const done = []; const missing = [];
  const earlier = recordRestores(rows).filter((r) => r.seq < fields.seq);
  const here = await listRestoreFiles(store, identity);
  const from = fields.source_identity && fields.source_identity !== identity ? fields.source_identity : null;
  const there = from ? await listRestoreFiles(store, from) : null;
  for (const r of earlier) {
    const key = `${r.seq}-${r.entry_sha256}`;
    if (here.receipts.has(key) && here.copies.has(key)) continue;
    // carried unchanged: the copy first, then the receipt, whose bytes keep naming the identity it was first written under (whose
    // upload time explains backups); an earlier entry is named missing unless both its receipt and its copy exist here or are
    // carried here now (review round 1 of v0.26.4, L6)
    let copy = here.copies.has(key);
    if (!copy && there?.copies.has(key)) {
      const c = await store.read(copyPath(from, r.seq, r.entry_sha256));
      if (c) { done.push([copyPath(identity, r.seq, r.entry_sha256), await writeSame(store, copyPath(identity, r.seq, r.entry_sha256), c)]); copy = true; }
    }
    let receipt = here.receipts.has(key);
    if (!receipt && there?.receipts.has(key)) {
      const b = await store.read(receiptPath(from, r.seq, r.entry_sha256));
      const f = b ? parseReceipt(b) : null;
      if (f && f.seq === r.seq && f.entry_sha256 === r.entry_sha256) { done.push([receiptPath(identity, r.seq, r.entry_sha256), await writeSame(store, receiptPath(identity, r.seq, r.entry_sha256), b)]); receipt = true; }
    }
    if (!(receipt && copy)) missing.push(r.seq);
  }
  if (missing.length)
    log(`GOD record: earlier restore entries with no receipt or manifest copy to carry: ${missing.join(", ")}; each stays restore_unconfirmed until its own pending receipt file is confirmed (--receipt) against its own target or this one`);
  done.push([copyPath(identity, fields.seq, fields.entry_sha256), await writeSame(store, copyPath(identity, fields.seq, fields.entry_sha256), manifestBytes)]);
  done.push([receiptPath(identity, fields.seq, fields.entry_sha256), await writeSame(store, receiptPath(identity, fields.seq, fields.entry_sha256), receiptBytes(fields))]);
  for (const [path, how] of done) log(`GOD record: ${how} ${path}`);
  if (missing.length) log(`GOD record: receipt confirmed; the pending receipt file is kept${pendingPath ? ` (${pendingPath})` : ""}: run --receipt with it again once entries ${missing.join(", ")} are confirmed, to carry their receipts here`);
  else if (pendingPath) { await unlink(pendingPath).catch(() => undefined); log(`GOD record: receipt confirmed; pending receipt file removed: ${pendingPath}`); }
  else log("GOD record: receipt confirmed");
  return { confirmed: true, missing };
}

/** --receipt <pending file>: the confirm step afterwards, against the target (`identity` derived from it). The file is checked against
 *  the record (a restore entry with that seq and digest, citing that backup and manifest digest) and against the cited manifest (from
 *  `dir`, else the store); only the entry it names is confirmed. A file of another identity confirms only against a descendant target:
 *  one whose record holds a later restore entry whose cited manifest records the file's identity as its source_identity, or that
 *  holds a carry marker from it; the receipt is then written under the file's identity, and the later restore's pending file run
 *  again (or --carry-from run again, for a target it ran into) carries it to the target's (ADR-016 point 5). */
export async function confirmPending({ store, db, identity, pendingPath, dir = null, log = (s) => console.log(s) }) {
  if (!IDENTITY.test(identity ?? "")) throw new RestoreRefused("the target's Supabase project reference cannot be derived; its identity in the store is unknown");
  const fields = parsePending(await readFile(pendingPath, "utf8"));
  const rows = await readRecordRows(db);
  const entry = rows.find((r) => r.seq === fields.seq);
  if (!entry || entry.entry_sha256 !== fields.entry_sha256 || entry.text.entry_kind !== "restore")
    throw new RestoreRefused(`the target's GOD record holds no restore entry ${fields.seq} with the digest the pending file records`);
  const c = restoreCitation({ seq: entry.seq, statement: entry.text.statement, entry_sha256: entry.entry_sha256 });
  if (!c || c.backup !== fields.backup || c.manifest_sha256 !== fields.manifest_sha256) throw new RestoreRefused("the restore entry cites another backup or manifest digest than the pending file");
  if (fields.identity !== identity) {
    const files = await listRestoreFiles(store, identity);
    let descended = files.markers.has(fields.identity);
    for (const r of recordRestores(rows).filter((x) => x.seq > fields.seq)) {
      if (descended) break;
      const later = restoreCitation(r);
      const read = later ? await citedManifest(store, identity, later) : null;
      if (read && manifestSourceIdentity(read.manifest) === fields.identity) descended = true;
    }
    if (!descended) throw new RestoreRefused(`the pending file is for the installation ${fields.identity}; the target (${identity}) is not restored from it, nor carried from it, as far as the store shows. When the target's own restore ran without the store's token, run its pending file with --receipt first, then this one, then the target's own again`);
  }
  let manifestBytes = dir ? await dirSource(dir).read("manifest.json") : null;
  if (!manifestBytes || sha256(manifestBytes) !== fields.manifest_sha256) {
    const [bi, be] = fields.backup.split("/");
    manifestBytes = await store.read(`exports/${bi}/${be}/manifest.json`);
  }
  if (!manifestBytes || sha256(manifestBytes) !== fields.manifest_sha256) manifestBytes = await store.read(copyPath(fields.identity, fields.seq, fields.entry_sha256));
  if (!manifestBytes || sha256(manifestBytes) !== fields.manifest_sha256) throw new RestoreRefused("the cited manifest with the digest the pending file records is in neither --dir nor the store");
  const manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(manifestBytes));
  const head = manifestHead(manifest);
  if (!head || head.seq !== c.head.seq || head.entry_sha256 !== c.head.entry_sha256) throw new RestoreRefused("the cited manifest records another head than the restore entry cites");
  if (manifestSourceIdentity(manifest) !== fields.source_identity) throw new RestoreRefused("the cited manifest records another source_identity than the pending file");
  // written under the identity the file names; for a descendant target, its later restore's pending file run again carries it there
  const r = await confirmStep({ store, db, fields, manifestBytes, pendingPath, log });
  if (fields.identity !== identity)
    log(`GOD record: written under ${fields.identity}; run --receipt again with the pending file of the restore into ${identity} (or --carry-from ${fields.identity} again, for a target it ran into) to carry it there`);
  return r;
}

/** --carry-from <identity>: after a restore by other means into a new project (reading 2), the receipts and manifest copies the store
 *  holds under `from` whose entries the target's record holds are copied, unchanged, under the target's identity, and a marker whose
 *  bytes name only the two identities is written, so a second run skips it and the target counts as descended even when nothing was
 *  copied. Refused for the target's own identity, for a target with any break but a restore entry's missing receipt, and for an
 *  identity with neither a backup nor an original receipt (its bytes naming that identity) that the target's record holds. A marker
 *  is no receipt; only an operator removes it. */
export async function carryFrom({ store, db, identity, from, log = (s) => console.log(s) }) {
  if (!IDENTITY.test(identity ?? "")) throw new RestoreRefused("the target's Supabase project reference cannot be derived; its identity in the store is unknown");
  if (!IDENTITY.test(from ?? "")) throw new RestoreRefused("--carry-from takes an identity: 16 hex characters");
  if (from === identity) throw new RestoreRefused("--carry-from names the target's own identity");
  const rows = await readRecordRows(db);
  const input = await godCheckInput({ rows, store, identity });
  if (input.store_unreadable) throw new RestoreRefused(`the store cannot be read: ${input.store_unreadable}`);
  // every break computed on its own, never only the lowest the check reports (review round 1 of v0.26.4, M1): the chain against the
  // anchor (verifyChain over the rows), and every restore, receipt and backup rule (input.breaks); refused unless each is a restore
  // entry's missing receipt
  const chainAt = verifyChain(rows, input.anchor ?? null);
  const other = input.breaks.filter((b) => b.reason !== "restore_unconfirmed");
  if (chainAt !== null || other.length)
    throw new RestoreRefused(`the target has another break than a restore entry's missing receipt (${[...(chainAt !== null ? [`the chain at entry ${chainAt}`] : []), ...other.map((b) => `${b.reason} at entry ${b.seq}`)].join(", ")}); resolve it first`);
  const record = recordMap(rows);
  const theirs = await listRestoreFiles(store, from);
  // a receipt counts, as evidence and to be carried, only when its bytes are a receipt naming the entry its name names and the target's
  // record holds that entry with that digest (L4); as evidence, only when first written under `from` (its bytes name it)
  const receipts = [];
  for (const rec of [...theirs.receipts.values()].sort((a, b) => a.seq - b.seq)) {
    if (record.get(rec.seq) !== rec.entry_sha256) continue;
    const bytes = await store.read(rec.path);
    const f = bytes ? parseReceipt(bytes) : null;
    if (f && f.seq === rec.seq && f.entry_sha256 === rec.entry_sha256) receipts.push({ rec, bytes, original: f.identity === from });
  }
  const originals = receipts.filter((x) => x.original).map((x) => x.rec.seq);
  const heldBackups = (await listBackups(store, from)).filter((b) => b.head && b.head.seq > 0 && copyHoldsHead(record, b.head)).map((b) => b.name);
  if (!originals.length && !heldBackups.length)
    throw new RestoreRefused(`the identity ${from} has neither a backup nor an original receipt that the target's GOD record holds; nothing is carried`);
  log(`GOD record: carrying from ${from} to ${identity}; evidence: ${heldBackups.length ? `backups the record holds: ${heldBackups.join(", ")}` : "no backup"}; ${originals.length ? `original receipts of entries ${originals.join(", ")}` : "no original receipt"}`);
  const out = [];
  for (const { rec, bytes } of receipts) {
    if (theirs.copies.has(`${rec.seq}-${rec.entry_sha256}`)) {
      const c = await store.read(copyPath(from, rec.seq, rec.entry_sha256));
      if (c) out.push([copyPath(identity, rec.seq, rec.entry_sha256), await writeSame(store, copyPath(identity, rec.seq, rec.entry_sha256), c)]);
    }
    out.push([receiptPath(identity, rec.seq, rec.entry_sha256), await writeSame(store, receiptPath(identity, rec.seq, rec.entry_sha256), bytes)]);
  }
  out.push([markerPath(identity, from), await writeSame(store, markerPath(identity, from), markerBytes(identity, from))]);
  for (const [path, how] of out) log(`GOD record: ${how} ${path}`);
  return { carried: out.filter(([p, how]) => how === "written" && !p.endsWith(`carried-from-${from}.json`)).map(([p]) => p), written: out };
}

/** The restore's GOD record entry (T-GOD02-06; REQ-GOD-06 kind restore, REQ-GOD-07; migration 0149), in the load's transaction once
 *  the check passed: it cites the backup (its identity and export id), its manifest's SHA-256 and the head the manifest records,
 *  which record_god_restore requires to be the restored record's head. Every check confirms the entry on every run: the store must
 *  hold the cited manifest with that digest and head, or the entry is a break; while the entry is later than the newest backup, its
 *  head is the anchor (app/installer/god-anchor.mjs).
 *  Appended as an ordinary write (the replica mode of the load is ended first), so the entry's event is published. Returns the
 *  entry's seq and digest, or null when the target has no GOD record or the manifest records no head (a backup made before 0149). */
async function appendRestoreEntry(db, manifest, digest) {
  const head = manifestHead(manifest);
  const has = (await db.query(`select to_regprocedure('public.record_god_restore(text,text,bigint,text)') is not null as ok`)).rows[0]?.ok;
  if (!has || head === null) return null;
  if (!BACKUP_NAME.test(`${manifest.identity}/${manifest.export_id}`)) throw new RestoreRefused(`the manifest names the backup ${JSON.stringify(`${manifest.identity}/${manifest.export_id}`)}, not <identity>/<export id>`);
  await db.query("set local session_replication_role = origin");
  const r = await db.query(`select public.record_god_restore($1, $2, $3::bigint, $4)::text as seq`, [`${manifest.identity}/${manifest.export_id}`, digest, head.seq, head.entry_sha256]);
  const seq = Number(r.rows[0].seq);
  const e = await db.query(`select entry_sha256 from public.god_record where seq = $1::bigint`, [seq]);
  return { seq, entry_sha256: e.rows[0].entry_sha256 };
}

/** A local copy of one export directory. */
export const dirSource = (dir) => ({ dir, read: async (rel) => { try { return new Uint8Array(await readFile(join(dir, rel))); } catch { return null; } } });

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
  const dir = arg("--dir"); const blob = arg("--blob"); const receipt = arg("--receipt"); const carry = arg("--carry-from");
  const modes = [receipt !== undefined, carry !== undefined, (dir !== undefined || blob !== undefined) && receipt === undefined].filter(Boolean).length;
  if (!target || modes !== 1 || (receipt === undefined && carry === undefined && (!dir) === (!blob))) {
    console.error("usage: restore-export.mjs --target <postgres URL> (--dir <export directory> | --blob exports/<identity>/<export id>/ | --blob exports/<identity>/ --before <ISO time>) [--manifest-sha256 <hex>] [--pending-dir <dir>]\n"
      + "       restore-export.mjs --target <postgres URL> --receipt <pending receipt file> [--dir <export directory>]\n"
      + "       restore-export.mjs --target <postgres URL> --carry-from <identity>");
    process.exit(2);
  }
  // the identity is derived from the target's project reference; refused before anything is read or loaded when it cannot be
  const identity = targetIdentity(target);
  if (!identity) throw new RestoreRefused("the target's Supabase project reference cannot be derived from --target (db.<ref>.supabase.co, or the pooler's user postgres.<ref>); nothing was loaded");
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const { blobStore } = await import("./god-anchor.mjs");
  const store = token ? await blobStore(token) : null;
  if ((receipt !== undefined || carry !== undefined) && !store) throw new Error("--receipt and --carry-from write to the store: BLOB_READ_WRITE_TOKEN is not set");
  const { connectClient } = await import("./pg-connect.mjs");
  const client = connectClient(target);
  await client.connect();
  try {
    if (receipt !== undefined) await confirmPending({ store, db: client, identity, pendingPath: receipt, dir: dir ?? null });
    else if (carry !== undefined) await carryFrom({ store, db: client, identity, from: carry });
    else {
      const source = dir ? dirSource(dir) : await blobSource(blob, token, arg("--before"));
      await restoreExport({ source, db: client, manifestSha256: arg("--manifest-sha256"), identity, store, pendingDir: arg("--pending-dir") ?? null });
    }
  } finally { await client.end(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
