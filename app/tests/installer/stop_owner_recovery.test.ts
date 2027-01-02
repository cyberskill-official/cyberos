// `cli.mjs stop-owner-recovery` (REQ-DIST-15): the operator's command is the only way to stop a pending owner recovery. It has the checks of recover-owner before
// any connection. It records a decision with the time, the operator and the reason, changes no role, and writes a report with no secret. Synthetic data only.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main, parseArgs } from "../../installer/cli.mjs";
import { AUTH_STAND_IN, seed, U } from "../db";
import { installed } from "./_installed";
import { secretsIn } from "./_secrets";
import { configFile, DB_PASSWORD, FIXTURE_DOMAIN, tmp, values, world } from "./_world";

const NEW_OWNER = `new.owner@${FIXTURE_DOMAIN}`; const REASON = "The owner can sign in again";
const line = (operator = "Pat Operator", reason = REASON) => ["stop-owner-recovery", "--operator", operator, "--reason", reason];
async function pglite(pending = true) {
  const db = await installed(); await db.exec(AUTH_STAND_IN); await seed(db); const w = world();
  if (pending) await db.query(`select start_owner_recovery($1, 'Pat Operator', 'The owner left', gen_random_uuid())`, [NEW_OWNER]);
  w.io.connect = () => { w.calls.connect++; return { connect: async () => {}, query: (sql: string, p?: unknown[]) => db.query(sql, p) as never, end: async () => {} }; };
  const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
  const facts = async () => [await rows(`select * from org_admins order by id`), await rows(`select * from users order by id`), await rows(`select * from god_holders order by id`)];
  const pendingNow = async () => (await rows(`select 1 from owner_recovery_pending()`)).length;
  return { db, w, rows, facts, pendingNow };
}
const at = () => { const dir = tmp(); return { dir, report: join(dir, "stop-owner-recovery-report.json") }; };

describe("stop-owner-recovery", () => {
  it("takes --operator and --reason, with --config and --report, and nothing else (exit 2)", async () => {
    expect(parseArgs([...line(), "--config", "c.env", "--report", "r.json"])).toMatchObject({ mode: "stop-owner-recovery", operator: "Pat Operator", reason: REASON }); const w = world();
    for (const argv of [["stop-owner-recovery", "--operator", "Op"], ["stop-owner-recovery", "--reason", "r"], [...line(), "--email", NEW_OWNER], [...line(), "--archive", "a.tar.gz"], line("  "), line("Op", "two\nlines"), line("Op", "x".repeat(1001))])
      expect(await main(argv, w.io), argv.join(" ")).toBe(2);
    expect(w.output()).toContain("cli.mjs stop-owner-recovery --operator NAME --reason TEXT [--config FILE] [--report FILE]"); expect(w.calls.connect).toBe(0);
  });
  it("stops the pending one: a decision that names the operator, no change of a role, and a clean report", async () => {
    const { w, rows, facts, pendingNow } = await pglite(); const { dir, report } = at(); const before = await facts();
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(0); expect(w.output()).toMatch(/owner recovery stopped: nobody takes the organization owner role through it; no role has changed/);
    expect(await pendingNow()).toBe(0); expect(await facts()).toEqual(before);
    expect(await rows(`select actor_id, operator, reason, email from installation_decisions where method = 'owner-recovery-stopped'`)).toEqual([{ actor_id: null, operator: "Pat Operator", reason: REASON, email: NEW_OWNER }]);
    const text = readFileSync(report, "utf8"); expect(secretsIn(text + w.output())).toEqual([]);
    expect(JSON.parse(text)).toMatchObject({ mode: "stop-owner-recovery", outcome: "owner recovery stopped", operator: "Pat Operator", owner_recovery: { email: NEW_OWNER, reason: REASON, method: "owner-recovery-stopped", decided_at: expect.any(String) } });
  });
  it.each([["none is pending", null, /no owner recovery is pending; nothing was changed/], ["it lapsed", `update installation_settings set owner_recovery_started_at = now() - interval '8 days'`, /the owner recovery has lapsed already; nothing is pending; nothing was changed/]] as const)("is refused when %s, and writes nothing", async (_n, sql, text) => {
    const { db, w, rows } = await pglite(sql !== null); if (sql) await db.exec(sql); const { dir, report } = at();
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(1); expect(w.output()).toMatch(text); expect(existsSync(report)).toBe(false);
    expect(await rows(`select 1 from installation_decisions where method = 'owner-recovery-stopped'`)).toEqual([]);
  });
  it.each([["an ambient DATABASE_URL", { env: { DATABASE_URL: "postgres://elsewhere/db" } }, /ambient environment: DATABASE_URL is set/], ["a reason that carries a secret", { reason: `see ${values().GOOGLE_OAUTH_CLIENT_SECRET}` }, /would record the value of GOOGLE_OAUTH_CLIENT_SECRET/],
    ["an operator that carries the database password", { operator: `Op ${DB_PASSWORD}` }, /would record the value of/]] as [string, { env?: Record<string, string>; operator?: string; reason?: string }, RegExp][])("refuses %s before any connection", async (_n, o, text) => {
    const { w, pendingNow } = await pglite(); const { dir, report } = at(); if (o.env) w.io.env = o.env;
    expect(await main([...line(o.operator, o.reason), "--config", configFile(dir), "--report", report], w.io)).toBe(1); expect(w.output()).toMatch(text); expect(secretsIn(w.output())).toEqual([]); expect([w.calls.connect, await pendingNow()]).toEqual([0, 1]);
  });
  it("says that the recovery IS stopped when the report cannot be written after the call", async () => {
    const { db, w, pendingNow } = await pglite(); const { dir, report } = at();
    w.io.connect = () => ({ connect: async () => {}, end: async () => {}, query: async (sql: string, p?: unknown[]) => { const r = await db.query(sql, p); if (/stop_owner_recovery/.test(sql)) writeFileSync(report, "taken\n"); return r as never; } });
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(1); expect(w.output()).toMatch(/the owner recovery IS stopped \(decision at /); expect(await pendingNow()).toBe(0);
  });
});

describe("a code that the database raises gets a sentence that nothing changed and what to do", () => {
  it.each([["stop-owner-recovery", line()], ["recover-owner", ["recover-owner", "--email", NEW_OWNER, "--operator", "Pat Operator", "--reason", REASON]]] as const)("%s", async (mode, argv) => {
    for (const [code, text] of [["core:owner_lock_busy", "other writes did not stop in time; nothing was changed. Run this command again in a moment"], ["core:maintenance", "a maintenance window is open; nothing was changed. The organization owner ends the window."]] as const) {
      const { db, w, rows } = await pglite(mode === "stop-owner-recovery"); const { dir, report } = at(); const facts = async () => rows(`select * from installation_decisions order by id`); const before = await facts();
      w.io.connect = () => ({ connect: async () => {}, end: async () => {}, query: async (sql: string, p?: unknown[]) => { if (/(start|stop)_owner_recovery/.test(sql)) throw Object.assign(new Error(`ERR_CONFLICT: [${code}] The database refused.`), { code: "P0001" }); return await db.query(sql, p) as never; } });
      expect(await main([...argv, "--config", configFile(dir), "--report", report], w.io), code).toBe(1); expect(w.output(), code).toContain(text); expect(w.output(), code).not.toContain("ERR_CONFLICT"); expect(existsSync(report)).toBe(false); expect(await facts()).toEqual(before);
    }
  });
});

describe("a pending owner recovery stops only on the server", () => {
  it("no role of the application runs the start or the stop, and the function of the earlier cancel is gone", async () => {
    const { rows } = await pglite(); expect(await rows(`select has_function_privilege('service_role', 'stop_owner_recovery(text, text, uuid)', 'EXECUTE') or has_function_privilege('service_role', 'start_owner_recovery(text, text, text, uuid)', 'EXECUTE') as s, to_regprocedure('cancel_owner_recovery(uuid, uuid, uuid, text)') as gone`)).toEqual([{ s: false, gone: null }]);
  });
  it("a decision with no person is a start or a stop with an operator and a reason, and no other", async () => {
    const { db } = await pglite(); const put = (method: string, actor: string | null, operator: string | null, reason: string | null) => db.query(`insert into installation_decisions (method, actor_id, operator, reason, email, request_id) values ($1, $2, $3, $4, 'a@example.test', gen_random_uuid())`, [method, actor, operator, reason]).then(() => true, (e: Error) => { expect(e.message).toMatch(/installation_decisions_who_check/); return false; });
    expect(await put("owner-recovery-stopped", null, "Op", "r")).toBe(true); expect(await put("owner-recovery-cancelled", U.stephen, null, null)).toBe(true);   // a cancel of an earlier release
    for (const x of [["owner-recovery-stopped", null, null, "r"], ["owner-recovery-stopped", null, "Op", null], ["owner-recovery-stopped", null, null, null], ["owner-recovery-stopped", U.stephen, null, null], ["owner-recovery-stopped", U.stephen, "Op", "r"],
      ["owner-recovery-cancelled", null, "Op", "r"], ["owner-recovery-cancelled", null, null, null], ["handover", null, null, null], ["handover", null, "Op", "r"], ["owner-recovery-sign-in", null, null, null]] as const) expect(await put(x[0], x[1], x[2], x[3]), x.join()).toBe(false);
  });
});
