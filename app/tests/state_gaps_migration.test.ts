// Migration 0269 on the rows of an installation of an earlier release, and a backup of those rows (state audit L-7 and L-9; DEC-248
// clauses 3 and 5). The migration repairs a row from its own record. It makes up no value, so some rows stay "not recorded". A restore
// writes each row again, and PostgreSQL checks each constraint then. So the backup of such a row must be restored.
import { testDir } from "./support/test_dir";   // first, so its removal of the directories runs last
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildExport, type Snapshot } from "@/domain/export";
import { dirSource, restoreExport } from "../installer/restore-export.mjs";
import { AUTH_STAND_IN, openLocalAt, openRestoreTarget, seed, U } from "./db";

const DIR = join(__dirname, "../supabase/migrations"), FILE = readdirSync(DIR).filter((f) => f.endsWith("_state_gaps.sql")).sort().pop()!;   // the newest: 0158_god_state_gaps.sql has this end too
const BEFORE = String(Number(FILE.slice(0, 4)) - 1).padStart(4, "0"), MIGRATION = readFileSync(join(DIR, FILE), "utf8");
const OLD = "2026-09-01T08:00:00+00:00", LATER = "2026-09-01T09:00:00+00:00";
let db: PGlite;
const id: Record<string, string> = {};
const one = async <T = Record<string, unknown>>(on: PGlite, sql: string, p: unknown[] = []) => (await on.query<T>(sql, p)).rows[0];

beforeAll(async () => {
  db = await openLocalAt(BEFORE); const project = (await seed(db)).project; await db.exec(AUTH_STAND_IN);
  const device = async (user: string) => (await one<{ id: string }>(db, `insert into devices (user_id, name, token_hash) values ($1, 'old', $2) returning id`, [user, createHash("sha256").update(randomUUID()).digest("hex")])).id;
  id.person = await device(U.demo); id.ended = await device(U.outsider); id.unknown = await device(U.stephen); id.open = await device(U.stephen);
  await db.query(`select revoke_device($1, $2, $3)`, [id.person, U.demo, randomUUID()]);
  await db.query(`select end_admission($1, 'left', $2, $3)`, [U.outsider, U.stephen, randomUUID()]);
  await db.query(`update devices set revoked_at = $2 where id = $1`, [id.unknown, OLD]);   // the log has no entry for it
  const draft = (await one<{ r: { draft_id: string } }>(db, `select create_draft($1, 'Old', $2, $3) as r`, [project, U.stephen, randomUUID()])).r.draft_id;
  const conversation = (await one<{ id: string }>(db, `insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [project, draft, U.stephen])).id;
  // before 0030 an expired job kept its lease, and no job that expired has completed_at
  const job = async (availability: unknown[]) => (await one<{ id: string }>(db, `insert into inference_jobs (project_id, conversation_id, status, request, request_sha256, expires_at, lease_until, claim_id, availability, request_id, created_by)
    values ($1, $2, 'expired', '{}', repeat('0', 64), $3, $3, $4, $5, $6, $7) returning id`, [project, conversation, OLD, randomUUID(), JSON.stringify(availability), randomUUID(), U.stephen])).id;
  id.lease = await job([]); id.entry = await job([{ at: LATER }]);
  id.retraction = (await one<{ id: string }>(db, `insert into assumptions (conversation_id, project_id, text, status, created_by) values ($1, $2, 'old', 'retracted', $3) returning id`, [conversation, project, U.stephen])).id;
  // a proof of the earlier release: only its created_at has its time
  const contract = (await one<{ id: string }>(db, `insert into generation_contracts (project_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
    values ($1, 'gen', 1, repeat('1', 64), '[]', '{}', '{}', '[]', '[]', repeat('2', 64), now(), $2) returning id`, [project, U.stephen])).id;
  id.run = (await one<{ id: string }>(db, `insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command, environment_ref, output_hashes, results, kind, request_id, created_by)
    values ($1, $2, repeat('2', 64), '{}', '{}', '[]', '{}', 'make', 'env', '{}', '{}', 'repair', $3, $4) returning id`, [project, contract, randomUUID(), U.stephen])).id;
  id.project = project;
  id.proof = (await one<{ id: string }>(db, `insert into proofs (project_id, run_manifest_id, kind, verdict, assessed_by, created_at) values ($1, $2, 'regeneration', 'pass', $3, $4) returning id`, [project, id.run, U.stephen, OLD])).id;
  await db.exec(MIGRATION);
}, 120_000);

const devices = async (on: PGlite) => Object.fromEntries((await on.query<{ id: string; by: string | null; at: boolean }>(`select id, revoked_by as by, revoked_at is not null as at from devices`)).rows.map((r) => [r.id, [r.at, r.by]]));
const EXPECTED = () => ({ [id.person]: [true, U.demo], [id.ended]: [true, U.stephen], [id.unknown]: [true, null], [id.open]: [false, null] });

describe("migration 0269 on old rows", () => {
  it("a revoked workstation takes its person from the log, and one with no entry stays not recorded", async () => {
    expect(await devices(db)).toEqual(EXPECTED());
  });
  it("an expired job loses its lease and gets the time of its last entry, or its end time; an old retraction keeps an empty time", async () => {
    const jobs = await db.query<{ id: string; lease_until: null; claim_id: null; at: Date }>(`select id, lease_until, claim_id, completed_at as at from inference_jobs`);
    expect(Object.fromEntries(jobs.rows.map((r) => [r.id, [r.lease_until, r.claim_id, r.at.getTime()]]))).toEqual({ [id.lease]: [null, null, Date.parse(OLD)], [id.entry]: [null, null, Date.parse(LATER)] });
    expect(await one(db, `select status, retracted_at from assumptions where id = $1`, [id.retraction])).toEqual({ status: "retracted", retracted_at: null });
  });
  it("a new revocation and a new retraction have their person and their time", async () => {
    await db.query(`select revoke_device($1, $2, $3)`, [id.open, U.stephen, randomUUID()]);
    expect((await devices(db))[id.open]).toEqual([true, U.stephen]);
    await db.query(`update devices set revoked_at = null, revoked_by = null where id = $1`, [id.open]);
    await db.query(`update assumptions set status = 'visible' where id = $1`, [id.retraction]);
    await db.query(`select set_assumption_status($1, 'retracted', $2, $3)`, [id.retraction, U.stephen, randomUUID()]);
    expect((await one<{ t: Date | null }>(db, `select retracted_at as t from assumptions where id = $1`, [id.retraction])).t).not.toBeNull();
    await db.query(`update assumptions set retracted_at = null where id = $1`, [id.retraction]);
  });
  it("an old proof takes its created_at as the time of its record, the proofs stay immutable, and a new one takes the clock at the insert", async () => {
    expect(await one(db, `select recorded_at = created_at as same, recorded_at = $2::timestamptz as old from proofs where id = $1`, [id.proof, OLD])).toEqual({ same: true, old: true });
    await expect(db.query(`update proofs set recorded_at = now() where id = $1`, [id.proof])).rejects.toThrow(/core:record_immutable/);
    await db.query("begin");
    await db.query(`select now()`); await new Promise((r) => setTimeout(r, 5));
    const p = await one(db, `insert into proofs (project_id, run_manifest_id, kind, verdict, assessed_by) values ($1, $2, 'regeneration', 'pass', $3) returning created_at = now() as start, recorded_at > created_at as later`, [id.project, id.run, U.stephen]);
    await db.query("rollback");
    expect(p).toEqual({ start: true, later: true });
  });
  it("a backup that holds the rows that are not recorded is restored with the same rows", async () => {
    // the target has the newest schema, so the source gets the later migrations first, as an installation does
    for (const f of readdirSync(DIR).filter((f) => f.endsWith(".sql") && f > FILE).sort()) await db.exec(readFileSync(join(DIR, f), "utf8"));
    const snap = (await one<{ s: Snapshot }>(db, `select export_snapshot() as s`)).s;
    const dir = testDir("state-gaps-");
    const e = buildExport(snap, { identity: "x", exportId: "20261127T000000000Z", startedAt: "2026-11-27T00:00:00.000Z" });
    const at = e.files[0].path.indexOf("tables/");
    for (const f of e.files) { const p = join(dir, f.path.slice(at)); mkdirSync(join(p, ".."), { recursive: true }); writeFileSync(p, f.bytes); }
    writeFileSync(join(dir, "manifest.json"), e.manifestBytes);
    const target = await openRestoreTarget();
    await restoreExport({ identity: "0123456789abcdef", pendingDir: testDir("god-pending-"), source: dirSource(dir), db: target, log: () => {},
      manifestSha256: createHash("sha256").update(e.manifestBytes).digest("hex") });
    expect(await devices(target)).toEqual(EXPECTED());
    expect(await one(target, `select recorded_at = $2::timestamptz as old from proofs where id = $1`, [id.proof, OLD])).toEqual({ old: true });
    expect(await one(target, `select status, retracted_at from assumptions where id = $1`, [id.retraction])).toEqual({ status: "retracted", retracted_at: null });
  });
});
