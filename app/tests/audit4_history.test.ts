// REC-AUDIT-004 F-042, the rest after 0039 (C-33 bug path; C-14, C-32, ADR-001, architecture section 2 "immutable tables have
// no UPDATE grants", AC-03 removal never rewrites attribution). The logs and records outside the Gate 1 chain refuse every
// update and delete (request_log, exports, generation_contracts, run_manifests, proofs, coverage_units, authorizations,
// progress_reports, object_access_log); objects change only their mirror_status; object bindings are tombstoned once; the
// four effective-range tables (memberships, approver_assignments, org_admins, god_holders) are only ever ended, once.
// Probed as the migration owner and as service_role, which holds UPDATE and DELETE on every table (0011).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const SHA = "d".repeat(64);
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const IMMUTABLE = /immutable|only ever ended|only its mirror status|tombstoned once/;
const refusedBoth = async (sql: string) => {
  await expect(db.query(sql)).rejects.toThrow(IMMUTABLE);
  // since 0147 the service role holds no insert, update or delete on god_holders at all (T-GOD02-01 review round 1, L7)
  const asService = /god_holders/.test(sql) ? new RegExp(`${IMMUTABLE.source}|permission denied for table god_holders`) : IMMUTABLE;
  await expect(asRole(db, "service_role", () => db.query(sql))).rejects.toThrow(asService);
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  const pkg = (await rpc("create_package", [project, "History", U.stephen, randomUUID()])).package_id;
  await db.query(`insert into request_log (request_id, operation, actor_id, response) values ($1, 'probe', $2, '{"ok":true}')`, [randomUUID(), U.stephen]);
  await db.query(`insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values ($1, 'project-archive', '{}', '{}', repeat('0', 64), $2, $3)`, [project, randomUUID(), U.stephen]);
  const c = await db.query<{ id: string }>(`insert into generation_contracts (project_id, name, version, recipe_sha256, allowed_inputs,
      dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
    values ($1, 'gen', 1, repeat('1', 64), '[]', '{}', '{}', '[]', '[]', repeat('2', 64), now(), $2) returning id`, [project, U.stephen]);
  const r = await db.query<{ id: string }>(`insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope,
      actual_inputs, toolchain, recipe_command, environment_ref, output_hashes, results, kind, request_id, created_by)
    values ($1, $2, repeat('2', 64), '{}', '{}', '[]', '{}', 'make', 'env', '{}', '{}', 'repair', $3, $4) returning id`,
    [project, c.rows[0].id, randomUUID(), U.stephen]);
  await db.query(`insert into proofs (project_id, run_manifest_id, kind, verdict, assessed_by) values ($1, $2, 'regeneration', 'pass', $3)`,
    [project, r.rows[0].id, U.stephen]);
  await db.query(`insert into coverage_units (project_id, unit, classification, rationale, created_by) values ($1, 'u1', 'generated', 'r', $2)`,
    [project, U.stephen]);
  await db.query(`insert into authorizations (package_id, project_id, state, created_by) values ($1, $2, 'active', $3)`, [pkg, project, U.stephen]);
  await db.query(`insert into progress_reports (package_id, project_id, status, created_by) values ($1, $2, 'in progress', $3)`, [pkg, project, U.stephen]);
  await db.query(`insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values ($1, $2, $3, true, 'probe')`, [SHA, project, U.stephen]);
  await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 1, 'text/plain', 'p', $2)`, [SHA, U.stephen]);
  await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [SHA, project, U.stephen]);
  await rpc("grant_god", [U.demo, U.stephen, randomUUID()]);
});

const WRITE_ONCE: Array<[table: string, set: string]> = [
  ["request_log", `response = '{}'::jsonb`], ["exports", `manifest = '{}'::jsonb`], ["generation_contracts", `frozen_at = null`],
  ["run_manifests", `results = '{"x":1}'::jsonb`], ["proofs", `verdict = 'fail'`], ["coverage_units", `eligibility = 'retired'`],
  ["authorizations", `state = 'paused'`], ["progress_reports", `status = 'blocked'`], ["object_access_log", `allowed = false`],
];

describe("F-042 logs and records refuse update and delete", () => {
  for (const [table, set] of WRITE_ONCE) {
    it(`${table}: update and delete refused as the migration owner and as service_role`, async () => {
      await refusedBoth(`update ${table} set ${set}`);
      await refusedBoth(`delete from ${table}`);
    });
  }
});

describe("F-042 objects and bindings change only as the code changes them", () => {
  it("an object's content fields and the row itself are immutable; mirror_status may change", async () => {
    await refusedBoth(`update objects set storage_path = 'elsewhere'`);
    await refusedBoth(`update objects set size_bytes = 2`);
    await refusedBoth(`delete from objects`);
    await asRole(db, "service_role", () => db.query(`update objects set mirror_status = 'mirrored'`));
  });
  it("a binding is tombstoned once and never reopened, rebound or deleted", async () => {
    await refusedBoth(`update object_bindings set project_id = gen_random_uuid()`);
    await refusedBoth(`delete from object_bindings`);
    await asRole(db, "service_role", () => db.query(`update object_bindings set tombstoned_at = now()`));
    await refusedBoth(`update object_bindings set tombstoned_at = null`);
    await refusedBoth(`update object_bindings set tombstoned_at = now() - interval '1 day'`);
  });
});

describe("F-042 effective ranges are only ever ended, once", () => {
  const TABLES = ["memberships", "approver_assignments", "org_admins", "god_holders"];
  for (const t of TABLES) {
    it(`${t}: start, holder and creator are immutable; no row is deleted`, async () => {
      await refusedBoth(`update ${t} set effective_from = now() - interval '1 day'`);
      await refusedBoth(`update ${t} set user_id = '${U.outsider}'`);
      await refusedBoth(`delete from ${t}`);
    });
  }
  it("the code's endings still work and an ended range is never reopened or re-ended", async () => {
    await db.query(`with u as (insert into users (id, email, admitted_at) values (gen_random_uuid(), 'extra.member@example.test', now()) returning id) insert into memberships (project_id, user_id, created_by) select $1, id, $2 from u`, [project, U.stephen]);   // a fourth current member: the removal below does not lower the case (REQ-TEAM-08)
    expect((await rpc("remove_member", [project, U.pending, U.stephen, randomUUID()])).status).toBe("removed");
    await rpc("revoke_god", [U.demo, U.stephen, randomUUID()]);
    await rpc("appoint_approver", [project, U.demo, U.stephen, randomUUID()]);
    const a = await db.query<{ user_id: string; ended: boolean }>(`select user_id, effective_to is not null as ended from approver_assignments order by created_at, ended desc`);
    expect(a.rows).toEqual([{ user_id: U.stephen, ended: true }, { user_id: U.demo, ended: false }]);
    await refusedBoth(`update approver_assignments set effective_to = null where user_id = '${U.stephen}'`);
    await refusedBoth(`update memberships set effective_to = null where user_id = '${U.pending}'`);
    await refusedBoth(`update memberships set effective_to = now() + interval '1 day' where user_id = '${U.pending}'`);
    await refusedBoth(`update god_holders set effective_to = null, revoked_by = null`);
    await refusedBoth(`update god_holders set revoked_by = '${U.pending}'`);
    await asRole(db, "service_role", () => db.query(`update org_admins set effective_to = now() where user_id = $1`, [U.stephen]));
    await refusedBoth(`update org_admins set effective_to = null`);
  });
});
