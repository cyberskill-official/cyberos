// T-PLAN02-06 (DEC-027, DEC-179; plan section 3.2 "Database"; ADR-004; runbook sections 0 and 3): the 30-minute logical export
// and its restore, on PGlite with the real migrations. A source database is populated through the transition functions (the
// AC-22 native loop: drafts, both gates, a manual submission, its assessment) plus rows with every special column type; the
// job (src/domain/export.ts) exports it to an in-memory Blob store (tests/mirror-fakes.ts); scripts/restore-export.mjs restores
// the export into a fresh database with every migration applied; every table is then compared row for row and byte for byte.
// A changed, missing or miscounted file, a manifest other than the one named, a non-empty target and a target with another
// schema are each refused before anything is written. The timings are printed and written to
// tests/reports/logical-export-restore.json (not committed); EXPORT_RESTORE_EVIDENCE=<path> writes the same report there, for a
// copy kept in custody under sdd/records/evidence/ops/. Real stores and real-size timings are the operator's (runbook section 0).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { testDir } from "./support/test_dir";
import { asRole, open, openLocal, seed, U, withSessions, type Db, openRestoreTarget, entitleModules } from "./db";
// these tests time the export against budgets of tens of milliseconds, which measure the code only on PGlite: a hosted
// database adds network round trips to every call (staging run 2026-11-02), so they run locally only
const TIMED = it.skipIf(!!process.env.STAGING_DATABASE_URL);
import { MemoryExportStore, rpcClient } from "./mirror-fakes";
import { buildExport, exportId, exportReportAlert, exportWriteTimeoutMs, idTime, planRetention, runExport, SCHEMA_MIGRATION, type Manifest, type Snapshot } from "@/domain/export";
import { DomainError } from "@/domain/errors";
import { dependencyOrder, dirSource, pickExport, restoreExport, verifyExport, type ExportSource } from "../scripts/restore-export.mjs";
import { brokenForeignKeys, replicaRoleAllowed, restoreExport as restoreExportInstaller } from "../installer/restore-export.mjs";
import { refusal } from "../installer/refusals.mjs";
import { restoredTableRows } from "./installer/_installed";
/** The restore's target in the tests: an identity as one derived from a project reference, and a directory of its own for the
 *  pending receipt file (revision v0.26.4 reading 2). */
const RESTORE_TARGET = () => ({ identity: "0123456789abcdef", pendingDir: testDir("god-pending-") });

const IDENTITY = "0123456789abcdef";
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
type Row = Record<string, unknown>;
const call = async (db: Db, fn: string, args: unknown[]): Promise<Row> =>
  (await db.query<{ r: Row }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;

/** The AC-22 native loop through the transition functions, plus rows carrying every special type the schema uses. */
async function populate(db: Db): Promise<{ project: string; liveCode: string; usedCode: string }> {
  const { project } = await seed(db);
  await db.exec(`insert into users (id, email, display_name, admitted_at) values ('${R}', 'reviewer@example.test', 'Người duyệt "R"', now())`);
  await call(db, "add_member", [project, R, U.stephen, randomUUID()]);
  await call(db, "designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  const profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, est_cost_usd) values ('lm', 'lmstudio', 'local', 'm', true, 'T1', 0.0125) returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);
  const draft = (await call(db, "create_draft", [project, "Native intent", U.demo, randomUUID()])).draft_id;
  await call(db, "save_draft", [project, draft, 0, JSON.stringify({ intent: "Tiếng Việt \"quoted\"\nsecond line \\ tab\t emoji 🙂 nul-free" }), U.demo, randomUUID()]);
  const conv = (await call(db, "start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
  await call(db, "create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]);
  const pkg = (await call(db, "create_package", [project, "Native loop", U.stephen, randomUUID()])).package_id;
  const rev = await call(db, "create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "Native", text: "written by hand" }, policy_version: "CONST-SDD-001 v0.6",
    adr_refs: ["ADR-001", "ADR-006"], plan: { text: "p" }, tasks: [{ id: "T-NATIVE-01", criteria: ["AC-22"] }],
    criteria: [{ id: "AC-22", text: "native loop", check: "ac22_native_loop.test" }] }), U.demo, randomUUID()]);
  await call(db, "declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await call(db, "mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await call(db, "gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
  const s = await call(db, "submit_delivery", [pkg, null, "Hand-made delivery", rev.revision_id, rev.content_sha256, "commit native", null, null,
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-22", result: "pass", summary: "run by hand", check_ref: "ac22_native_loop.test" }]),
    null, U.demo, randomUUID()]);
  await call(db, "record_assessment", [s.submission_id, s.content_sha256, "AC-22", "satisfied", "AC-22 checked", R, randomUUID()]);
  await call(db, "gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null,
    JSON.stringify({ applies: false, changed_units: ["app/src/native.ts"], coverage_version: await call(db, "coverage_inventory_version", [project]) })]);
  // a used pairing code (exported) and a live one (never exported, nor the response that carries it)
  const usedCode = String((await call(db, "create_pairing_code", [U.demo, randomUUID()])).code);
  await call(db, "pair_device", [usedCode, "workstation", sha(`device ${randomUUID()}`)]);
  const liveCode = String((await call(db, "create_pairing_code", [U.demo, randomUUID()])).code);
  // numeric, arrays, NULLs, microseconds; a table keyed by a timestamp (pairing_failures, with no primary key before 0182)
  await db.query(`insert into allowance_reservations (period, amount_usd, status, request_id, created_by, reported_cost_usd, created_at)
    values ('2026-10', 1.2345, 'settled', $1, $2, 0.0001, '2026-10-22 01:02:03.456789+07')`, [randomUUID(), U.demo]);
  await db.query(`insert into pairing_failures (at, n) values ('2026-10-22 00:00:00+00', 2), ('2026-10-21 23:58:59.999999+00', 1)`);
  // GOD acts, one applied and one proposed, and a direction token (migration 0148): restored as they were, in any state (review
  // round 1, H1)
  // (grant_god left god_operations() in revision v0.26.5, T-GOD02-04a: the applied act is S's own notice setting, left as it was)
  const self = (await call(db, "god_subject_digest", ["users", U.stephen, U.stephen])).subject_sha256;
  const applied = await call(db, "propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", U.stephen, self, JSON.stringify({ p_on: true }), null, null, U.stephen, randomUUID()]);
  await call(db, "approve_god_act", [applied.act_id, applied.statement_sha256, U.stephen, randomUUID()]);
  // the proposed act: S's own notice setting again (no act names another person's record since T-GOD02-04a review round 1)
  const again = (await call(db, "god_subject_digest", ["users", U.stephen, U.stephen])).subject_sha256;
  await call(db, "propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", U.stephen, again, JSON.stringify({ p_on: false }), null, null, U.stephen, randomUUID()]);
  const agent = (await call(db, "register_service_identity", ["Export agent", U.stephen, false, "2099-01-01T00:00:00Z", "a".repeat(64), U.stephen, randomUUID()])).identity_id;
  await call(db, "create_direction_token", [agent, "session-1", new Date(Date.now() + 30 * 86_400_000).toISOString(),   // at most 90 days ahead (T-GOD02-09)
    "b".repeat(64), U.stephen, randomUUID()]);
  await db.query(`select record_mirror_parity($1)`, [JSON.stringify({ schema: "mirror-parity/1", parity: true, unresolved: 0, hash_cursor: null, started_at: "2026-10-22T00:00:00Z", finished_at: "2026-10-22T00:01:00Z" })]);
  return { project, liveCode, usedCode };
}

/** Every table's rows as jsonb, in the whole row's text order: the row-for-row comparison, independent of the export's code. */
async function tableRows(db: Db): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const { t } of (await db.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by tablename collate "C"`)).rows)
    out[t] = (await db.query<{ r: unknown[] }>(`select coalesce(jsonb_agg(to_jsonb(x) order by x::text collate "C"), '[]'::jsonb) as r from public."${t}" x`)).rows[0].r;
  return out;
}
const sequences = async (db: Db) => (await db.query<{ s: string; v: string; c: boolean }>(
  `select sequencename as s, last_value::text as v, last_value is not null as c from pg_sequences where schemaname = 'public' order by 1`)).rows;
const sourceOf = (store: MemoryExportStore, prefix: string): ExportSource => ({ read: async (rel) => store.read(`${prefix}${rel}`) });
const emptyTarget = async (db: Db) => (await db.query<{ n: number }>(`select count(*)::int as n from users`)).rows[0].n === 0;

describe("migration 0091: export_snapshot", () => {
  let db: Db; let codes: { liveCode: string; usedCode: string };
  beforeAll(async () => { db = await open(); codes = await populate(db); });

  it("is server-only, STABLE (one snapshot for every table) and SECURITY DEFINER", async () => {
    for (const role of ["anon", "authenticated"])
      expect((await db.query<{ ok: boolean }>(`select has_function_privilege($1, 'export_snapshot()', 'EXECUTE') ok`, [role])).rows[0].ok, role).toBe(false);
    expect((await db.query<{ ok: boolean }>(`select has_function_privilege('service_role', 'export_snapshot()', 'EXECUTE') ok`)).rows[0].ok).toBe(true);
    expect((await db.query(`select provolatile, prosecdef from pg_proc where proname = 'export_snapshot'`)).rows).toEqual([{ provolatile: "s", prosecdef: true }]);
    await asRole(db, "authenticated", async () => { await expect(db.query(`select export_snapshot()`)).rejects.toThrow(/permission denied/); }, { sub: U.stephen });
  });

  // PR #357 review L-1 (snapshot-two-connection): PGlite is one session, so only a real database shows that every table is read
  // in one snapshot. A table the test creates (and drops) sorts between projects and users; a third connection holds it locked,
  // so the export waits there, after reading projects and before reading users, while a second connection commits a user and
  // that user's project. (A sleeping row policy would not hold it: the function's owner bypasses row-level security.) The
  // export must hold both rows or neither.
  it.skipIf(!process.env.STAGING_DATABASE_URL)("real Postgres: a two-table write committed while the export runs is in both tables or in neither", async () => {
    const id = randomUUID();
    await db.exec(`drop table if exists public.snapshot_hook_probe; create table public.snapshot_hook_probe (id int primary key)`);
    try {
      await withSessions(db, 3, async ([exporter, writer, locker]) => {
        await locker.query(`begin`);
        await locker.query(`lock table public.snapshot_hook_probe in access exclusive mode`);
        const pending = exporter.query<{ r: Snapshot }>(`select export_snapshot() as r`);
        pending.catch(() => {});   // awaited below; a failure before then must not surface as an unhandled rejection
        const blocked = async () => (await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [locker.pid, exporter.pid])).rows[0].w;
        for (let t = 0; !(await blocked()); t += 50) {   // the export waits at the probe table: projects read, users not yet
          if (t > 20_000) throw new Error("the export never reached the probe table");
          await new Promise((r) => setTimeout(r, 50));
        }
        await writer.query(`begin`);
        await writer.query(`insert into users (id, email) values ($1, $2)`, [id, `snapshot.${id}@example.test`]);
        await writer.query(`insert into projects (name, created_by) values ('Snapshot probe', $1)`, [id]);
        await writer.query(`commit`);
        expect(await blocked()).toBe(true);   // the write committed while the export was between the two tables
        await locker.query(`commit`);
        const snap = (await pending).rows[0].r;
        const held = (name: string, col: string) => {
          const t = snap.tables.find((x) => x.name === name)!; const i = t.columns.findIndex((c) => c.name === col);
          return t.rows.filter((r) => r[i] === id).length;
        };
        const inUsers = held("users", "id"), inProjects = held("projects", "created_by");
        // neither: the STABLE function reads every table in the calling statement's snapshot, which predates the write
        expect([inUsers, inProjects], "users and projects rows of the concurrent write").toEqual([0, 0]);
        expect(snap.tables.map((t) => t.name)).toContain("snapshot_hook_probe");
      });
    } finally { await db.exec(`drop table if exists public.snapshot_hook_probe`); }
    expect((await db.query<{ n: number }>(`select count(*)::int n from pg_class where relname = 'snapshot_hook_probe'`)).rows[0].n).toBe(0);
  });

  it("lists every table of schema public by name, its columns in order and every row as text forms; never the tables no copy holds (0118)", async () => {
    const snap = (await db.query<{ r: Snapshot }>(`select export_snapshot() as r`)).rows[0].r;
    const excluded = (await db.query<{ t: string[] }>(`select export_excluded_tables() as t`)).rows[0].t;
    expect(excluded).toEqual(["provider_keys"]);   // REQ-KEY-08, ADR-010 point 6
    const tables = (await db.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by tablename collate "C"`)).rows.map((r) => r.t);
    expect(snap.tables.map((t) => t.name)).toEqual(tables.filter((t) => !excluded.includes(t)));
    for (const t of snap.tables) {
      const cols = (await db.query<{ c: string }>(`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`, [t.name])).rows.map((r) => r.c);
      expect(t.columns.map((c) => c.name), t.name).toEqual(cols);
      for (const row of t.rows) expect(row.length, t.name).toBe(cols.length);
    }
    expect(snap.sequences.map((s) => s.name)).toEqual((await sequences(db)).map((s) => s.s));
    const ar = snap.tables.find((t) => t.name === "allowance_reservations")!;
    const row = ar.rows.map((r) => Object.fromEntries(ar.columns.map((c, i) => [c.name, r[i]]))).find((r) => r.status === "settled");
    expect(row).toMatchObject({ amount_usd: "1.2345", reported_cost_usd: "0.0001", created_at: "2026-10-21 18:02:03.456789+00", job_id: null });
    // 0182 (T-GOD03-04) made its unique minute its primary key, so a GOD act names its rows; a key of null stays covered below
    expect(snap.tables.find((t) => t.name === "pairing_failures")!.key).toEqual(["at"]);
  });

  it("the text forms do not depend on the caller's session settings", async () => {
    const a = (await db.query<{ r: Snapshot }>(`select export_snapshot() as r`)).rows[0].r.tables;
    await db.exec(`set timezone = 'America/New_York'; set datestyle = 'SQL, DMY'; set extra_float_digits = 0`);
    try { expect((await db.query<{ r: Snapshot }>(`select export_snapshot() as r`)).rows[0].r.tables).toEqual(a); }
    finally { await db.exec(`reset timezone; reset datestyle; reset extra_float_digits`); }
  });

  // the review of fc59262e5, H-6 (migration 0188): the database keeps a code's SHA-256 and logs no code, so no plain code is exported
  it("no secret leaves the database: no plain pairing code is exported; a live code's digest is omitted; a used one's digest is exported", async () => {
    const snap = (await db.query<{ r: Snapshot }>(`select export_snapshot() as r`)).rows[0].r;
    const text = JSON.stringify(snap);
    expect(text).not.toContain(codes.liveCode);
    expect(text).not.toContain(codes.usedCode);
    expect(text).not.toContain(sha(codes.liveCode));
    expect(text).toContain(sha(codes.usedCode));
    expect(snap.tables.find((t) => t.name === "pairing_codes")!.omitted).toBe(1);
    expect(snap.tables.find((t) => t.name === "request_log")!.omitted).toBe(0);
    expect(snap.tables.filter((t) => t.omitted > 0).map((t) => t.name)).toEqual(["pairing_codes"]);
  });

  it("SCHEMA_MIGRATION names the newest migration (bump it with every migration: the manifest records it)", () => {
    const newest = readdirSync(join(__dirname, "..", "supabase", "migrations")).filter((f) => f.endsWith(".sql")).sort().pop()!;
    expect(newest.slice(0, 4)).toBe(SCHEMA_MIGRATION);
  });
});

describe("retention: 48 half-hourly and 30 daily exports", () => {
  const at = (ms: number) => exportId(new Date(ms));
  const T = Date.UTC(2026, 9, 22, 12, 0, 0);

  it("keeps the 48 newest and the newest of each of the 30 newest days; the rest goes; the newest is always kept", () => {
    const ids: string[] = [];
    for (let i = 0; i < 40 * 48; i++) ids.push(at(T - i * 30 * 60_000));   // 40 days of half-hourly exports
    const plan = planRetention(ids.map((id) => ({ id, complete: true })), T);
    const newest48 = ids.slice(0, 48);
    const days = [...new Set(ids.map((id) => id.slice(0, 8)))].sort().reverse().slice(0, 30);
    const dailies = days.map((d) => ids.filter((id) => id.startsWith(d)).sort().pop()!);
    expect(plan.keep).toEqual([...new Set([...newest48, ...dailies])].sort());
    expect(plan.keep).toContain(ids[0]);
    expect(plan.keep.length).toBeLessThanOrEqual(78);
    expect(plan.remove.length + plan.keep.length).toBe(ids.length);
    expect(plan.remove.every((id) => !newest48.includes(id) && !dailies.includes(id))).toBe(true);
    expect(dailies.every((id) => id.endsWith("233000000Z") || id === ids[0])).toBe(true);   // a day's keeper is its last export
  });

  it("fewer exports than the limits: nothing is removed", () => {
    const ids = [at(T), at(T - 1800_000), at(T - 86_400_000)];
    expect(planRetention(ids.map((id) => ({ id, complete: true })), T)).toEqual({ keep: [...ids].sort(), remove: [], partial: [] });
  });

  it("an incomplete export goes only when older than the newest complete one and than the grace period; other names are never planned", () => {
    const dirs = [{ id: at(T), complete: true }, { id: at(T + 60_000), complete: false }, { id: at(T - 60_000), complete: false },
      { id: at(T - 3 * 3600_000), complete: false }, { id: "notanid", complete: true }, { id: "20261399T999999Z", complete: false }];
    expect(planRetention(dirs, T + 120_000)).toEqual({ keep: [at(T)], remove: [], partial: [at(T - 3 * 3600_000)] });
    expect(planRetention([{ id: at(T - 3 * 3600_000), complete: false }], T)).toEqual({ keep: [], remove: [], partial: [] });   // no complete export: nothing goes
    expect(Number.isNaN(idTime("20261022T1030Z"))).toBe(true);
  });
});

describe("the export job (in-memory Blob store)", () => {
  let db: Db; let client: ReturnType<typeof rpcClient>;
  beforeAll(async () => { db = await open(); await populate(db); client = rpcClient(db); });
  let second = 0;
  const clock = () => new Date(Date.UTC(2026, 9, 22, 12, 0, second++));

  it("writes one file per table and the manifest under exports/<identity>/<id>/, each read back and verified", async () => {
    const store = new MemoryExportStore();
    const r = await runExport(client, store, { identity: IDENTITY, now: clock });
    // one row omitted: the live pairing code's; the request log keeps no code (0188, the review of fc59262e5, H-6)
    expect(r).toMatchObject({ schema: "logical-export/1", verified: true, store: "cyberos-blob", omitted: 1, warnings: [], retention: { deleted: [], kept: 1 } });
    expect(r.prefix).toBe(`exports/${IDENTITY}/${r.export_id}/`);
    const manifest = JSON.parse(new TextDecoder().decode(store.files.get(`${r.prefix}manifest.json`)!.bytes)) as Manifest;
    expect(sha(store.files.get(`${r.prefix}manifest.json`)!.bytes)).toBe(r.manifest_sha256);
    expect(manifest).toMatchObject({ format: "cyberos/export/v1", identity: IDENTITY, export_id: r.export_id, schema: { migration: SCHEMA_MIGRATION } });
    // every manifest records the installation it was taken from (revision v0.26.4 reading 2): a restore reads it to decide whether
    // the backup is another installation's
    expect(manifest.source_identity).toBe(IDENTITY);
    expect(manifest.tables.length).toBe(r.tables);
    for (const t of manifest.tables) {
      const f = store.files.get(`${r.prefix}${t.file}`)!;
      expect(f.bytes.byteLength, t.name).toBe(t.bytes);
      expect(sha(f.bytes), t.name).toBe(t.sha256);
    }
    expect(store.writes.map((w) => w.path).pop()).toBe(`${r.prefix}manifest.json`);   // the manifest last
    expect(store.writes.every((w) => !w.overwrite)).toBe(true);
    expect(Object.keys(r.timings_ms)).toEqual(["snapshot", "write_verify", "retention", "total"]);
  });

  it("a file read back with other bytes fails the run before the manifest is written", async () => {
    const store = new MemoryExportStore(); const read = store.read.bind(store);
    store.read = async (p: string) => { const b = await read(p); if (b && p.endsWith("/tables/users.ndjson")) b[0] ^= 1; return b; };
    await expect(runExport(client, store, { identity: IDENTITY, now: clock })).rejects.toThrow(/tables\/users\.ndjson read back with other bytes/);
    expect([...store.files.keys()].some((p) => p.endsWith("manifest.json"))).toBe(false);
  });

  TIMED("a store that stops answering: the run stops at its deadline without a manifest", async () => {
    const store = new MemoryExportStore();
    store.beforeWrite = () => new Promise(() => undefined);
    await expect(runExport(client, store, { identity: IDENTITY, now: clock, deadlineMs: 200 })).rejects.toThrow(/deadline reached/);
    expect([...store.files.keys()]).toEqual([]);
  });

  it("refused while S has recovery in progress (maintenance_guard): nothing is written", async () => {
    const store = new MemoryExportStore();
    await db.query(`select set_maintenance(true, 'drill', $1, $2)`, [U.stephen, randomUUID()]);
    try { await expect(runExport(client, store, { identity: IDENTITY, now: clock })).rejects.toSatisfy((e: unknown) => e instanceof DomainError && e.code === "UNAVAILABLE"); }
    finally { await db.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]); }
    expect(store.files.size).toBe(0);
  });

  it("retention after a verified export: only export objects of this identity go, the manifest of each last; everything else stays", async () => {
    const store = new MemoryExportStore();
    // a manifest the retention can read, from before migration 0149 (no GOD record head): it goes by the usual rule (review round 3, H2)
    const put = (p: string) => store.files.set(p, { bytes: p.endsWith("/manifest.json") ? new TextEncoder().encode("{}") : new Uint8Array([1]), contentType: "application/json" });
    const base = Date.UTC(2026, 9, 22, 11, 30, 0); const old: string[] = [];
    for (let i = 0; i < 50; i++) { const id = exportId(new Date(base - i * 1800_000)); old.push(id); put(`exports/${IDENTITY}/${id}/manifest.json`); put(`exports/${IDENTITY}/${id}/tables/users.ndjson`); }
    const partial = exportId(new Date(base - 5 * 3600_000 - 60_000)); put(`exports/${IDENTITY}/${partial}/tables/users.ndjson`);
    const foreign = [`objects/${"a".repeat(64)}`, `journal/heads/${IDENTITY}/000000000001-x.json`, `exports/fedcba9876543210/${old[49]}/manifest.json`,
      `exports/${IDENTITY}/notanid/manifest.json`, `exports/${IDENTITY}/${old[49]}/notes.txt`];
    for (const p of foreign) put(p);
    const r = await runExport(client, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 9, 22, 12, 0, 0)) });
    // 51 complete now: the 48 newest stay (this run and 47 of the old), plus the last of 21 October (a daily keeper)
    const kept = [r.export_id, ...old.slice(0, 47)]; const day21 = old.filter((id) => id.startsWith("20261021")).sort().pop()!;
    expect(r.retention.error).toBeUndefined();
    expect(r.retention.deleted_partial).toEqual([partial]);
    expect(r.retention.deleted.sort()).toEqual(old.slice(47).filter((id) => id !== day21).sort());
    for (const id of [...kept, day21]) expect(store.files.has(`exports/${IDENTITY}/${id}/manifest.json`), id).toBe(true);
    for (const p of foreign) expect(store.files.has(p), p).toBe(true);
    for (const id of r.retention.deleted) {
      const mine = store.deleted.filter((p) => p.includes(`/${id}/`));
      expect(mine.pop(), id).toBe(`exports/${IDENTITY}/${id}/manifest.json`);   // the manifest last
    }
    expect(store.deleted.every((p) => p.startsWith(`exports/${IDENTITY}/`))).toBe(true);
  });

  it("a retention failure keeps the verified export and is reported for a critical alert", async () => {
    const store = new MemoryExportStore();
    store.files.set(`exports/${IDENTITY}/20200101T000000000Z/manifest.json`, { bytes: new TextEncoder().encode("{}"), contentType: "application/json" });
    store.failDeletes = true;
    const r = await runExport(client, store, { identity: IDENTITY, now: clock, retain: { halfHourly: 1, daily: 0 } });
    expect(r.retention.error).toMatch(/store unavailable/);
    expect(store.files.has(`${r.prefix}manifest.json`)).toBe(true);
    expect(exportReportAlert(r)).toMatchObject({ source: "logical-export", severity: "critical", summary: expect.stringMatching(/retention failed/) });
    expect(exportReportAlert({ ...r, retention: { ...r.retention, error: undefined } })).toBeNull();
  });

  // sm2 C-11: a run below the previous backup through a confirmed restore keeps the restore's warning when a record or retention
  // failure makes the alert critical: the details carry god_record_regressed and the summary asks for the operator check
  it("a record or retention failure keeps a restore-explained GOD record regression in the critical alert", async () => {
    const store = new MemoryExportStore();
    store.files.set(`exports/${IDENTITY}/20200101T000000000Z/manifest.json`, { bytes: new TextEncoder().encode("{}"), contentType: "application/json" });
    store.failDeletes = true;
    const r = await runExport(client, store, { identity: IDENTITY, now: clock, retain: { halfHourly: 1, daily: 0 } });
    const regressed = { backup: `${IDENTITY}/20200101T000000000Z`, head: { seq: 4, entry_sha256: "a".repeat(64) }, restore: { restore_seq: 5, backup: `${IDENTITY}/20190101T000000000Z` } };
    const retention = exportReportAlert({ ...r, god_record_regressed: regressed })!;
    expect(retention).toMatchObject({ severity: "critical", summary: expect.stringMatching(/retention failed.*restore entry 5 explains: check that the restore was made by an operator$/),
      details: { god_record_regressed: regressed, error: r.retention.error } });
    const unrecorded = exportReportAlert({ ...r, retention: { ...r.retention, error: undefined }, recorded: false, record_error: "insert refused", god_record_regressed: regressed })!;
    expect(unrecorded).toMatchObject({ severity: "critical", summary: expect.stringMatching(/not recorded in export_runs.*check that the restore was made by an operator$/),
      details: { god_record_regressed: regressed, error: "insert refused" } });
    // with no regression, the two critical alerts are as before: no restore sentence and no god_record_regressed
    const plain = exportReportAlert(r)!;
    expect(plain.summary).not.toMatch(/restore/);
    expect(plain.details).not.toHaveProperty("god_record_regressed");
  });
});

describe("restore proof: export, restore into an empty database, compare every table", () => {
  let source: Db; let store: MemoryExportStore; let prefix: string; let manifestSha: string; let liveCode: string;
  beforeAll(async () => {
    source = await openLocal(); ({ liveCode } = await populate(source));
    store = new MemoryExportStore();
    const r = await runExport(rpcClient(source), store, { identity: IDENTITY });
    prefix = r.prefix; manifestSha = r.manifest_sha256;
  });

  it("restores the export: every table equal row for row and byte for byte, the sequences continue; timings recorded", async () => {
    const target = await openRestoreTarget();
    const ownInstallation = (await tableRows(target)).installation;   // the target's row, before the restore
    expect(ownInstallation).toHaveLength(1);
    const lines: string[] = [];
    const out = await restoreExport({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db: target, log: (s) => lines.push(s), manifestSha256: manifestSha });
    console.info(lines.join("\n"));
    // the restore appends its own GOD record entry and that entry's stream event (T-GOD02-06, 0149): every table is otherwise the export's
    const before = await tableRows(source); const after = await restoredTableRows(target) as Record<string, unknown[]>;
    const nonEmpty = Object.keys(before).filter((t) => before[t].length > 0);
    // the live pairing code's row (its digest) was never exported, nor the run's own export_runs row (recorded after its snapshot);
    // every other row is restored exactly
    const exportedId = prefix.split("/")[2];
    const live = (r: unknown) => JSON.stringify(r).includes(sha(liveCode)) || JSON.stringify(r).includes(exportedId);
    expect(before.export_runs.filter(live)).toHaveLength(1);
    for (const t of Object.keys(before)) if (t !== "installation") expect(after[t], t).toEqual(before[t].filter((r) => !live(r)));
    // the target's installation row is its own (REQ-ENT-02): the restore keeps it as it was and does not load the export's row
    expect(after.installation).toEqual(ownInstallation);
    expect(after.installation).not.toEqual(before.installation);
    expect(before.pairing_codes.filter(live)).toHaveLength(1);
    expect(before.request_log.filter(live)).toHaveLength(0);   // the request log keeps no code (0188, H-6)
    // byte for byte: the target's own export equals the source's, file by file
    const again = new MemoryExportStore();
    const r2 = await runExport(rpcClient(target), again, { identity: IDENTITY });
    const m1 = JSON.parse(new TextDecoder().decode(store.files.get(`${prefix}manifest.json`)!.bytes)) as Manifest;
    const m2 = JSON.parse(new TextDecoder().decode(again.files.get(`${r2.prefix}manifest.json`)!.bytes)) as Manifest;
    // the two tables the restore entry adds to, and their sequences, differ by that entry and its event alone (checked above)
    const restoreAdds = (n: string) => n === "god_record" || n === "module_events";
    const own = (n: string) => restoreAdds(n) || n === "installation";   // and the target's own installation id (REQ-ENT-02)
    expect(m2.tables.filter((t) => !own(t.name)).map((t) => [t.name, t.rows, t.sha256])).toEqual(m1.tables.filter((t) => !own(t.name)).map((t) => [t.name, t.rows, t.sha256]));
    expect(m2.tables.filter((t) => restoreAdds(t.name)).map((t) => [t.name, t.rows])).toEqual(m1.tables.filter((t) => restoreAdds(t.name)).map((t) => [t.name, t.rows + 1]));
    const restoreSeq = (s: string) => /^(god_record|module_events)_/.test(s);   // pg_sequences names them <table>_<column>_seq
    expect(m2.sequences.filter((x) => !restoreAdds(x.table))).toEqual(m1.sequences.filter((x) => !restoreAdds(x.table)));
    expect((await sequences(target)).filter((x) => !restoreSeq(x.s))).toEqual((await sequences(source)).filter((x) => !restoreSeq(x.s)));
    expect(out.order.indexOf("users")).toBeLessThan(out.order.indexOf("projects"));
    expect(out.order.indexOf("projects")).toBeLessThan(out.order.indexOf("memberships"));
    // the restored database works: a transition runs on it as before
    await entitleModules(target, ["sdd", "evolve"]);   // the target's own id: the export's files name the source's (history)
    expect((await call(target, "create_package", [(await target.query<{ id: string }>(`select id from projects limit 1`)).rows[0].id, "after restore", U.stephen, randomUUID()])).status).toBe("created");

    const report = { schema: "logical-export-restore/1", export_id: out.exportId, manifest_sha256: out.manifestSha256, tables: m1.tables.length,
      non_empty_tables: nonEmpty.length, rows: m1.totals.rows, omitted: m1.totals.omitted, bytes: m1.totals.bytes, load_order: out.order,
      timings_ms: { export: r2.timings_ms, restore: out.timings }, compared: "every table row for row (to_jsonb) and byte for byte (the target's export files)" };
    console.info(`restore proof: ${report.tables} tables (${report.non_empty_tables} with rows), ${report.rows} rows; restore ${out.timings.total_ms} ms`);
    for (const p of ["tests/reports/logical-export-restore.json", process.env.EXPORT_RESTORE_EVIDENCE].filter(Boolean) as string[]) {
      mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `${JSON.stringify(report, null, 2)}\n`);
    }
    expect(nonEmpty.length).toBeGreaterThanOrEqual(25);
    // the special column types and shapes are among them: numeric, uuid[], jsonb, a table keyed by a timestamp, the immutable logs
    expect(nonEmpty).toEqual(expect.arrayContaining(["allowance_reservations", "submissions", "draft_versions", "pairing_failures", "decisions",
      "request_log", "mirror_parity_runs", "devices", "org_policy", "god_acts", "god_direction_tokens"]));
  });

  it("GOD acts in any state and direction tokens round-trip through both entry points, the runbook's and the installer's (0148; review round 1, H1)", async () => {
    const before = await tableRows(source);
    expect((before.god_acts as Array<{ state: string }>).map((a) => a.state).sort()).toEqual(["applied", "proposed"]);
    expect(before.god_direction_tokens).toHaveLength(1);
    for (const restore of [restoreExport, restoreExportInstaller]) {
      const target = await openRestoreTarget();
      await restore({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db: target, log: () => undefined, manifestSha256: manifestSha });
      const after = await restoredTableRows(target) as Record<string, unknown[]>;   // besides the restore's own entry (T-GOD02-06)
      for (const t of ["god_acts", "god_direction_tokens", "god_record", "god_holders"]) expect(after[t], t).toEqual(before[t]);
      // the restored act's guard is back in force: a direct insert outside the restore is refused
      await expect(target.query(`insert into god_acts select * from jsonb_populate_record(null::god_acts, $1)`,
        [JSON.stringify({ ...(before.god_acts as Array<Record<string, unknown>>)[0], id: randomUUID(), request_id: randomUUID(), run_request_id: randomUUID() })]))
        .rejects.toThrow(/proposed only by propose_god_act/);
    }
  });

  it("restores from a local copy of the export directory as well (--dir)", async () => {
    const dir = join(testDir("cyberos-export-"), "export");   // the restore writes its pending receipt file beside this directory
    for (const [p, f] of store.files) if (p.startsWith(prefix)) { mkdirSync(dirname(join(dir, p.slice(prefix.length))), { recursive: true }); writeFileSync(join(dir, p.slice(prefix.length)), f.bytes); }
    const target = await openRestoreTarget();
    expect((await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => undefined })).manifestSha256).toBe(manifestSha);
  });

  it("refuses a target that is not empty", async () => {
    const target = await openRestoreTarget(); await seed(target);
    await expect(restoreExport({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db: target, log: () => undefined })).rejects.toThrow(/restore refused: the target is not empty: approver_assignments holds 1 rows/);
  });

  it("refuses a target with another schema", async () => {
    const target = await openRestoreTarget(); await target.exec(`alter table lessons add column extra text`);
    await expect(restoreExport({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db: target, log: () => undefined })).rejects.toThrow(/restore refused: table lessons differs between the target/);
  });

  const tampered = (change: (files: Map<string, Uint8Array>) => void): ExportSource => {
    const files = new Map<string, Uint8Array>();
    for (const [p, f] of store.files) if (p.startsWith(prefix)) files.set(p.slice(prefix.length), new Uint8Array(f.bytes));
    change(files);
    return { read: async (rel) => files.get(rel) ?? null };
  };
  const manifestOf = (files: Map<string, Uint8Array>) => JSON.parse(new TextDecoder().decode(files.get("manifest.json")!)) as Manifest;

  it("refuses a tampered export before writing anything: a changed byte, a missing file, a miscounted table, another manifest", async () => {
    const target = await openRestoreTarget();
    const cases: Array<[string, ExportSource, RegExp, string?]> = [
      ["a changed byte", tampered((f) => { const b = f.get("tables/users.ndjson")!; b[b.length - 3] ^= 1; }), /tables\/users\.ndjson does not match the manifest/],
      ["a missing file", tampered((f) => f.delete("tables/decisions.ndjson")), /tables\/decisions\.ndjson is missing/],
      ["a missing manifest", tampered((f) => f.delete("manifest.json")), /manifest\.json not found/],
      ["a line removed, the manifest's digest updated to match", tampered((f) => {
        const m = manifestOf(f); const t = m.tables.find((x) => x.name === "users")!; const text = new TextDecoder().decode(f.get(t.file)!);
        const bytes = new TextEncoder().encode(text.split("\n").slice(1).join("\n")); f.set(t.file, bytes); t.bytes = bytes.byteLength; t.sha256 = sha(bytes);
        f.set("manifest.json", new TextEncoder().encode(JSON.stringify(m)));
      }), /tables\/users\.ndjson has \d+ rows, the manifest \d+/],
      ["the same edit, checked against the manifest's recorded SHA-256", tampered((f) => {
        const m = manifestOf(f); m.tables.find((x) => x.name === "users")!.rows += 1; f.set("manifest.json", new TextEncoder().encode(JSON.stringify(m)));
      }), /manifest SHA-256 is [0-9a-f]{64}, expected/, manifestSha],
    ];
    for (const [what, src, err, digest] of cases) {
      await expect(restoreExport({ ...RESTORE_TARGET(), source: src, db: target, log: () => undefined, manifestSha256: digest }), what).rejects.toThrow(err);
      expect(await emptyTarget(target), what).toBe(true);
    }
    await expect(verifyExport(sourceOf(store, prefix), { manifestSha256: manifestSha })).resolves.toMatchObject({ manifestSha256: manifestSha });
  });

  it("a load the target cannot reproduce rolls back entirely", async () => {
    const target = await openRestoreTarget();
    // a row the export holds but whose text form the target renders otherwise: a manifest digest that the files match, yet the
    // restored table re-exports differently (simulated by a target trigger rewriting a value: replica mode skips ordinary
    // triggers, so this one is made ALWAYS)
    await target.exec(`create function zz_rewrite() returns trigger language plpgsql as $$ begin new.display_name := 'changed'; return new; end $$;
      create trigger zz_rewrite before insert on users for each row execute function zz_rewrite();
      alter table users enable always trigger zz_rewrite;`);
    await expect(restoreExport({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db: target, log: () => undefined })).rejects.toThrow(/the restored tables do not reproduce the export; rolled back:\n {2}users:/);
    expect(await emptyTarget(target)).toBe(true);
    expect((await target.query(`select count(*)::int as n from decisions`)).rows).toEqual([{ n: 0 }]);
  });

  // pr357-review-lows N-4: the load runs under replica, so no foreign key is checked row by row; a backup whose files and manifest
  // agree but whose rows name a row it does not hold is found after the load, and everything is rolled back
  it("a load whose rows break a foreign key rolls back entirely and names the key", async () => {
    const target = await openRestoreTarget();
    const src = tampered((f) => {
      const m = manifestOf(f); const t = m.tables.find((x) => x.name === "users")!;
      const lines = new TextDecoder().decode(f.get(t.file)!).split("\n").filter(Boolean);
      const bytes = new TextEncoder().encode(lines.slice(1).map((l) => `${l}\n`).join(""));
      f.set(t.file, bytes); t.bytes = bytes.byteLength; t.sha256 = sha(bytes); t.rows = lines.length - 1;
      m.totals = { ...m.totals, rows: (m.totals?.rows ?? 0) - 1 };
      f.set("manifest.json", new TextEncoder().encode(JSON.stringify(m)));
    });
    const e = await restoreExport({ ...RESTORE_TARGET(), source: src, db: target, log: () => undefined }).catch((x) => x);
    expect(String(e?.message)).toMatch(/^restore refused: \[installer:foreign_key_broken\] Some loaded rows name rows that the backup does not hold\. The restore rolled everything back\. Detail: \w+\.\w+ \(\d+ rows\)/);
    expect(await emptyTarget(target)).toBe(true);
    expect(await brokenForeignKeys(target)).toEqual([]);
  });
  it("a key that is not validated keeps the old rows of the source; a key that is validated reports the same rows", async () => {
    const target = await openRestoreTarget();
    await target.query("begin");
    try {
      await target.query("create table zz_parent (id int primary key)"); await target.query("create table zz_child (parent int)"); await target.query("insert into zz_child values (1)");
      await target.query("alter table zz_child add constraint zz_fk foreign key (parent) references zz_parent (id) not valid");
      expect(await brokenForeignKeys(target)).toEqual([]);
      await target.query("update pg_constraint set convalidated = true where conname = 'zz_fk'");
      expect(await brokenForeignKeys(target)).toEqual(["zz_child.zz_fk (1 rows)"]);
    } finally { await target.query("rollback"); }
  });
  // pr357-review-lows N-3: the check runs the load's own statement and rolls it back. A role that may not run it is refused before
  // anything is loaded.
  const REPLICA = /session_replication_role = replica/;
  it("a role that may not set session_replication_role is refused before anything is loaded", async () => {
    const target = await openRestoreTarget();
    const db = { query: (sql: string, p?: unknown[]) => (/^set local session_replication_role/.test(sql)
      ? Promise.reject(Object.assign(new Error("permission denied to set parameter"), { code: "42501" })) : target.query(sql, p)) } as unknown as Db;
    await expect(restoreExport({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db, log: () => undefined })).rejects.toThrow(`restore refused: ${refusal("replica_role_refused")}`);
    expect(await emptyTarget(target)).toBe(true);
  });
  it("a role that is no superuser and has no recorded privilege, but whose SET LOCAL works, restores (hosted Supabase, the 2026-11-13 drill)", async () => {
    const target = await openRestoreTarget();
    const ran: string[] = [];
    const db = { query: (sql: string, p?: unknown[]) => {
      if (/has_parameter_privilege|rolsuper/.test(sql)) return Promise.resolve({ rows: [{ ok: false }] });
      if (REPLICA.test(sql)) ran.push(sql);
      return target.query(sql, p);
    } } as unknown as Db;
    await restoreExport({ ...RESTORE_TARGET(), source: sourceOf(store, prefix), db, log: () => undefined });
    expect(await emptyTarget(target)).toBe(false);
    expect(ran).toEqual([ran[0], ran[0]]);   // the check and the load run one statement
  });
  it("replicaRoleAllowed says no only on 42501. It throws any other error. The setting and the transaction do not stay", async () => {
    const target = await openRestoreTarget();
    const setting = async () => (await target.query<{ s: string }>("select current_setting('session_replication_role') as s")).rows[0].s;
    expect(await replicaRoleAllowed(target as never)).toBe(true);
    expect(await setting()).toBe("origin");
    await asRole(target, "authenticated", async () => {
      expect(await replicaRoleAllowed(target as never)).toBe(false);   // PostgreSQL's own refusal
      expect(await setting()).toBe("origin");
      expect((await target.query<{ r: string }>("select current_user as r")).rows[0].r).toBe("authenticated");   // the role stays for the caller
    });
    const ran: string[] = [];
    const cut = { query: (sql: string) => { ran.push(sql); return REPLICA.test(sql) ? Promise.reject(Object.assign(new Error("cut"), { code: "57014" })) : target.query(sql); } };
    await expect(replicaRoleAllowed(cut as never)).rejects.toMatchObject({ code: "57014" });
    expect(ran.at(-1)).toBe("rollback");
    expect(await setting()).toBe("origin");
  });

  it("dependency order: parents first, ties by name, self-references ignored", () => {
    expect(dependencyOrder(["c", "b", "a", "d"], [{ child: "c", parent: "b" }, { child: "b", parent: "d" }, { child: "a", parent: "a" }])).toEqual(["a", "d", "b", "c"]);
  });

  it("the export's rendering and the restore's agree (buildExport vs the target check)", () => {
    const snap: Snapshot = { snapshot_at: "x", server_version: "170005", sequences: [], tables: [{ name: "t", columns: [{ name: "a", type: "text" }], key: null, rows: [["é\n\"q\""], [null]], omitted: 0 }] };
    const { files, manifest } = buildExport(snap, { identity: IDENTITY, exportId: "20261022T000000000Z", startedAt: "x" });
    expect(new TextDecoder().decode(files[0].bytes)).toBe(`["é\\n\\"q\\""]\n[null]\n`);
    expect(manifest.tables[0]).toMatchObject({ rows: 2, bytes: files[0].bytes.byteLength, sha256: sha(files[0].bytes) });
  });
});

describe("PR #357 review: recorded runs (M-1), the snapshot's budget (L-2), duplicate deliveries (N-2), --before (N-1)", () => {
  let db: Db; let client: ReturnType<typeof rpcClient>;
  beforeAll(async () => { db = await open(); await populate(db); client = rpcClient(db); });
  type Client = typeof client;
  /** The client with one function that takes time or fails. */
  const wrapped = (fn: string, o: { fail?: string; tookMs?: () => Promise<unknown> }) => ({ rpc: async (f: string, args: Record<string, unknown>) => {
    if (f === fn && o.fail) return { data: null, error: { message: o.fail } };
    if (f === fn && o.tookMs) await o.tookMs();
    return client.rpc(f, args);
  }, from: (t: string) => (client as unknown as { from: (t: string) => unknown }).from(t) }) as unknown as Client;

  it("each verified export is recorded in export_runs (the health check's freshness signal)", async () => {
    const r = await runExport(client, new MemoryExportStore(), { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 9, 22, 12)) });
    expect(r.recorded).toBe(true);
    const rows = (await db.query<{ export_id: string; manifest_sha256: string; tables: number }>(`select export_id, manifest_sha256, tables from export_runs where export_id = $1`, [r.export_id])).rows;
    expect(rows).toEqual([{ export_id: r.export_id, manifest_sha256: r.manifest_sha256, tables: r.tables }]);
  });

  it("a run that cannot record itself keeps its export and is reported for a critical alert", async () => {
    const store = new MemoryExportStore();
    const r = await runExport(wrapped("record_export_run", { fail: "database answered 500" }), store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 9, 22, 12, 1)) });
    expect(r.recorded).toBe(false);
    expect(store.files.has(`${r.prefix}manifest.json`)).toBe(true);
    expect(exportReportAlert(r)).toMatchObject({ severity: "critical", summary: expect.stringMatching(/not recorded/) });
  });

  it("two deliveries in the same second write two exports, neither fails (ids carry milliseconds)", async () => {
    const store = new MemoryExportStore(); let ms = 0;
    const at = () => new Date(Date.UTC(2026, 9, 22, 13, 0, 0, ms++));
    const a = await runExport(client, store, { identity: IDENTITY, now: at });
    const b = await runExport(client, store, { identity: IDENTITY, now: at });
    expect(a.export_id).toMatch(/^\d{8}T\d{9}Z$/);
    expect(a.export_id).not.toBe(b.export_id);
    expect(idTime(a.export_id)).toBe(Date.UTC(2026, 9, 22, 13, 0, 0, 0));
  });

  /** Run `fn` with set timers, which only pass(ms) moves, so the load of the machine cannot end a call at its limit
   *  (export-deadline-test-load). `clockMs` is the clock of the same time. On PGlite only: a connection to a server needs real timers. */
  const withSetTimers = async <T>(fn: (t: { clockMs: () => number; pass: (ms: number) => Promise<unknown> }) => Promise<T>): Promise<T> => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    try { return await fn({ clockMs: () => performance.now(), pass: (ms) => vi.advanceTimersByTimeAsync(ms) }); } finally { vi.useRealTimers(); }
  };

  TIMED("the snapshot may use the run's remaining deadline, not the per-call store timeout", async () => {
    const run = (tookMs: number, minute: number) => withSetTimers(({ clockMs, pass }) => runExport(wrapped("export_snapshot", { tookMs: () => pass(tookMs) }), new MemoryExportStore(),
      { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 9, 22, 14, minute)), clockMs, callTimeoutMs: 50, deadlineMs: 10_000 }));
    expect((await run(9_999, 0)).verified).toBe(true);
    await expect(run(10_000, 1)).rejects.toThrow("logical export: deadline reached during the snapshot");
  });

  // a set clock, which only the snapshot moves, so the load of the machine does not change the result (export-deadline-test-load)
  it("a snapshot taking more than half the deadline warns, and one that takes all of it stops the run (what fits is time as much as size)", async () => {
    const DEADLINE = 60_000;   // not the default, so the test sees which deadline the run uses
    const run = (minute: number, tookMs: number, store = new MemoryExportStore()) => {
      let at = 1_000;
      const slow = { rpc: async (f: string, args: Record<string, unknown>) => { const r = await client.rpc(f, args); if (f === "export_snapshot") at += tookMs; return r; },
        from: (t: string) => (client as unknown as { from: (t: string) => unknown }).from(t) } as unknown as Client;
      return runExport(slow, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 9, 22, 15, minute)), clockMs: () => at, deadlineMs: DEADLINE });
    };
    const half = await run(0, DEADLINE / 2);
    expect(half.warnings).toEqual([]);
    const more = await run(1, DEADLINE / 2 + 1);
    expect(more.warnings.join("\n")).toMatch(/snapshot took 30001 ms, more than half of the run's 60000 ms deadline/);
    expect(exportReportAlert(more)).toMatchObject({ severity: "warning" });
    const stopped = new MemoryExportStore();
    await expect(run(2, DEADLINE, stopped)).rejects.toThrow(/deadline reached before /);
    expect([...stopped.files.keys()].filter((f) => f.endsWith("manifest.json"))).toEqual([]);   // so the export is never taken for a complete one
  });

  TIMED("L-5: the read-back gets the same size-scaled timeout as the write, and the store is told the size it reads", async () => {
    const store = new MemoryExportStore(); const read = store.read.bind(store); const write = store.write.bind(store); const hints: Array<number | undefined> = [];
    const r = await withSetTimers(({ clockMs, pass }) => {
      // each write and each read-back takes more than the per-call timeout and less than the timeout of its size
      store.write = async (...a: Parameters<typeof write>) => { await pass(150); return write(...a); };
      store.read = async (p: string, size?: number) => { hints.push(size); await pass(150); return read(p); };
      return runExport(client, store, { identity: IDENTITY, now: () => new Date(Date.UTC(2026, 9, 22, 16)), clockMs, callTimeoutMs: 50 });
    });
    expect(r.verified).toBe(true);
    expect(hints.length).toBe(r.tables + 1);
    expect(hints.every((h) => typeof h === "number")).toBe(true);
  }, 60_000);

  it("a Blob write's timeout grows with its size", () => {
    expect(exportWriteTimeoutMs(0)).toBe(120_000);
    expect(exportWriteTimeoutMs(512 * 1024 * 1024)).toBeGreaterThan(120_000 + 400_000);
  });

  it("restore --blob exports/<identity>/ picks the newest complete export taken before --before, never a later one", () => {
    const ids = ["20261022T090000000Z", "20261022T093000000Z", "20261022T100000000Z"];
    expect(pickExport(ids, "2026-10-22T09:45:00Z")).toBe("20261022T093000000Z");
    expect(pickExport(ids, "2026-10-22T10:00:00Z")).toBe("20261022T093000000Z");   // strictly before
    expect(() => pickExport(ids, "2026-10-22T08:00:00Z")).toThrow(/no complete export before/);
    expect(() => pickExport(ids, undefined)).toThrow(/--before/);
    expect(() => pickExport(ids, "yesterday")).toThrow(/--before/);
    // N-5: export ids are UTC; a time without Z or an offset would be read as the operator machine's local time
    expect(() => pickExport(ids, "2026-10-22T09:45:00")).toThrow(/Z or an explicit offset/);
    expect(() => pickExport(ids, "2026-10-22T09:45")).toThrow(/Z or an explicit offset/);
    expect(pickExport(ids, "2026-10-22T16:45:00+07:00")).toBe("20261022T093000000Z");
  });
});
