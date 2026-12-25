// T-OWNER01-02 deciding evidence, installer part (REQ-DIST-15, AC-65; plan section 6 row 65; AC-DIST-02 kept for the new report).
// `cli.mjs recover-owner` follows install and upgrade: the same preflight (the installer's dependency, no ambient database or TLS
// variable, the report path) with no connection, the configuration, then the email checked against the configured sign-in domain
// and the operator and reason checked to carry no configured secret, still with no connection; then one call of
// start_owner_recovery on PGlite with every migration applied. It records a pending owner recovery and a decision with time,
// method, operator, reason and email, changes no role, and writes a report that the secret scan (the gate's gitleaks rules where
// installed, and the configured values) finds clean although the configuration holds seeded secrets. An open maintenance window is
// ended first, in the same transaction, its end recorded with the operator (revision v0.29; T-GOD03-02). Exit codes 0, 1, 2.
// The lock-out drill's case of the command (T-GOD03-08; AC-GOD-06, AC-65; REQ-DIST-15): a holder's GOD act holds a maintenance
// window open; the command ends it, no act starts another while the recovery is pending, and the named person's sign-in completes.
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OWNER_RECOVERY_REFUSALS, main, parseArgs } from "../../installer/cli.mjs";
import { OWNER_RECOVERY_DAYS } from "@/domain/membership";
import { AUTH_STAND_IN, U, seed } from "../db";
import { installed } from "./_installed";
import { DB_PASSWORD, SECRET_NAMES, VERCEL_TOKEN_FIXTURE, configFile, scanReports, tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const NEW_OWNER = `new.owner@${FIXTURE_DOMAIN}`;
const REASON = "The owner left on 2026-11-01; their account is closed";
const line = (o: { email?: string; operator?: string; reason?: string } = {}) =>
  ["recover-owner", "--email", o.email ?? NEW_OWNER, "--operator", o.operator ?? "Pat Operator", "--reason", o.reason ?? REASON];

/** A world whose database is PGlite with every migration applied, S present unless `owner` is false (S's email inside the domain). */
async function pglite({ owner = true } = {}) {
  const db = await installed();
  await db.exec(AUTH_STAND_IN);   // start_owner_recovery reads the current owner's auth account (none here: the users row's email stands)
  if (owner) { await seed(db); await db.query(`update users set email = 'owner@${FIXTURE_DOMAIN}' where id = $1`, [U.stephen]); }
  const w = world();
  w.io.connect = () => {
    w.calls.connect++;
    return { connect: async () => {}, query: (sql: string, params?: unknown[]) => { w.calls.queries.push(sql); return db.query(sql, params) as never; }, end: async () => {} };
  };
  return { db, w };
}
const rows = async (db: Awaited<ReturnType<typeof installed>>, sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
const roles = async (db: Awaited<ReturnType<typeof installed>>) => ({
  owners: await rows(db, `select * from org_admins order by id`), users: await rows(db, `select * from users order by id`),
  memberships: await rows(db, `select * from memberships order by id`), god: await rows(db, `select * from god_holders order by id`) });
const secretsIn = (text: string) => [...SECRET_NAMES.map((n) => values()[n]), DB_PASSWORD].filter((s) => text.includes(s));

describe("recover-owner: the command line (exit 2)", () => {
  it("takes --email, --operator and --reason, with --config and --report; no release, nothing else", async () => {
    expect(parseArgs([...line(), "--config", "c.env", "--report", "r.json"])).toMatchObject({ mode: "recover-owner", email: NEW_OWNER, operator: "Pat Operator", reason: REASON });
    const w = world();
    for (const argv of [["recover-owner", "--email", NEW_OWNER, "--operator", "Op"], ["recover-owner", "--email", NEW_OWNER, "--reason", "r"],
      ["recover-owner", "--operator", "Op", "--reason", "r"], [...line(), "--archive", "a.tar.gz"], [...line(), "--signature", "a.sig"],
      [...line(), "--target", "1.2.3"], line({ reason: "two\nlines" }), line({ email: `a\u0007@${FIXTURE_DOMAIN}` }), line({ reason: "x".repeat(1001) }),
      line({ operator: "  " }), line({ email: "" })])
      expect(await main(argv, w.io), argv.join(" ")).toBe(2);
    expect(w.output()).toContain("cli.mjs recover-owner --email ADDRESS --operator NAME --reason TEXT [--config FILE] [--report FILE]");
    expect(w.calls.connect).toBe(0);
  });
});

describe("recover-owner: refused before any connection (exit 1, nothing written)", () => {
  const cases: Array<[string, (dir: string) => { argv: string[]; env?: Record<string, string> }, RegExp]> = [
    ["an ambient DATABASE_URL", (d) => ({ argv: [...line(), "--config", configFile(d)], env: { DATABASE_URL: "postgres://elsewhere/db" } }), /ambient environment: DATABASE_URL is set/],
    ["an ambient PGHOST", (d) => ({ argv: [...line(), "--config", configFile(d)], env: { PGHOST: "elsewhere" } }), /ambient environment: PGHOST is set/],
    ["an email outside the sign-in domain", (d) => ({ argv: [...line({ email: "new.owner@elsewhere.org" }), "--config", configFile(d)] }), /--email must be one address inside GOOGLE_WORKSPACE_DOMAIN/],
    ["a subdomain of the sign-in domain", (d) => ({ argv: [...line({ email: `new.owner@mail.${FIXTURE_DOMAIN}` }), "--config", configFile(d)] }), /inside GOOGLE_WORKSPACE_DOMAIN/],
    ["a malformed email", (d) => ({ argv: [...line({ email: "not-an-address" }), "--config", configFile(d)] }), /inside GOOGLE_WORKSPACE_DOMAIN/],
    ["a bad configuration", (d) => { const v = values(); delete (v as Record<string, string>).SDD_DATABASE_URL; return { argv: [...line(), "--config", configFile(d, v)] }; }, /configuration: SDD_DATABASE_URL is not set/],
    ["a reason that carries a configured secret", (d) => ({ argv: [...line({ reason: `see ${values().GOOGLE_OAUTH_CLIENT_SECRET}` }), "--config", configFile(d)] }), /--operator or --reason would record the value of GOOGLE_OAUTH_CLIENT_SECRET/],
    ["an operator that carries the database password", (d) => ({ argv: [...line({ operator: `Op ${DB_PASSWORD}` }), "--config", configFile(d)] }), /--operator or --reason would record the value of/],
  ];
  it.each(cases.map(([label], i) => [label, i] as const))("%s", async (_label, i) => {
    const [, make, message] = cases[i];
    const { db, w } = await pglite();
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    const { argv, env } = make(dir);
    if (env) w.io.env = env;
    const before = { ...(await roles(db)), decisions: await rows(db, `select * from installation_decisions`), settings: await rows(db, `select * from installation_settings`) };
    expect(await main([...argv, "--report", report], w.io)).toBe(1);
    expect(w.output()).toMatch(message);
    expect(w.output()).toMatch(/refused: /);
    expect(secretsIn(w.output())).toEqual([]);
    expect([w.calls.connect, w.calls.fetch.length]).toEqual([0, 0]);
    expect(existsSync(report)).toBe(false);
    expect({ ...(await roles(db)), decisions: await rows(db, `select * from installation_decisions`), settings: await rows(db, `select * from installation_settings`) }).toEqual(before);
  });
  it("a report the secret scan would refuse (an email that carries a configured secret): nothing recorded, no connection", async () => {
    const { db, w } = await pglite();
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    const before = { ...(await roles(db)), decisions: await rows(db, `select * from installation_decisions`), settings: await rows(db, `select * from installation_settings`) };
    expect(await main([...line({ email: `${VERCEL_TOKEN_FIXTURE}@${FIXTURE_DOMAIN}` }), "--config", configFile(dir), "--report", report], w.io)).toBe(1);
    expect(w.output()).toMatch(/refused: the report would carry the value of VERCEL_TOKEN\b.*; nothing was recorded/);
    expect(secretsIn(w.output())).toEqual([]);
    expect([w.calls.connect, w.calls.fetch.length]).toEqual([0, 0]);
    expect(existsSync(report)).toBe(false);
    expect({ ...(await roles(db)), decisions: await rows(db, `select * from installation_decisions`), settings: await rows(db, `select * from installation_settings`) }).toEqual(before);
  });
  it("a report path that exists already", async () => {
    const { w } = await pglite();
    const dir = tmp(); const report = join(dir, "recover-owner-report.json"); writeFileSync(report, "earlier\n");
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(1);
    expect(w.output()).toMatch(/refused: .*already exists; a report is never overwritten/);
    expect([w.calls.connect, readFileSync(report, "utf8")]).toEqual([0, "earlier\n"]);
  });
});

describe("recover-owner on an installation with an S (PGlite, every migration)", () => {
  it("records a pending owner recovery and a decision with time, method, operator, reason and email; changes no role; writes a clean report", async () => {
    const { db, w } = await pglite();
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    const before = await roles(db);
    expect(await main([...line({ email: ` New.Owner@${FIXTURE_DOMAIN.toUpperCase()} ` }), "--config", configFile(dir), "--report", report], w.io)).toBe(0);
    expect(w.output()).toMatch(/owner recovery pending: the person named takes the organization owner role at their next verified sign-in, until .*; no role has changed/);
    const d = await rows(db, `select method, actor_id, operator, reason, email, decided_at from installation_decisions`);
    expect(d).toEqual([expect.objectContaining({ method: "owner-recovery-started", actor_id: null, operator: "Pat Operator", reason: REASON, email: NEW_OWNER })]);
    expect((await rows(db, `select owner_recovery_email as e from installation_settings`))[0].e).toBe(NEW_OWNER);
    expect(await roles(db)).toEqual(before);   // no org_admins row, admission, membership or override holding changed
    // the report: the command, the outcome, the owner recovery; no secret, no database URL
    const text = readFileSync(report, "utf8"); const r = JSON.parse(text);
    expect(r).toMatchObject({ mode: "recover-owner", outcome: "owner recovery pending", operator: "Pat Operator",
      owner_recovery: { email: NEW_OWNER, reason: REASON, method: "owner-recovery-started", replaced_a_pending_one: false } });
    expect(new Date(r.owner_recovery.expires_at).getTime() - new Date(r.owner_recovery.started_at).getTime()).toBe(OWNER_RECOVERY_DAYS * 86_400_000);
    expect(r.configuration).toContain("SDD_DATABASE_URL");
    expect(secretsIn(text)).toEqual([]);
    expect(secretsIn(w.output())).toEqual([]);
    expect(text).not.toMatch(/postgres(ql)?:\/\//);
    // the gate's scan over this report (gitleaks where installed) with the seeded secrets of the configuration
    const s = scanReports([dir]);
    expect(s.reports).toBe(1);
    expect(s.findings).toEqual([]);
    // the one write is the function call: no statement of the installer writes a table itself
    expect(w.calls.queries.filter((q) => /^\s*(insert|update|delete|truncate)\b/i.test(q))).toEqual([]);
  });

  it("the report cannot be written after the call: it says the owner recovery IS recorded, with its time and expiry, never the email; exit 1", async () => {
    const { db, w } = await pglite();
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    const connect = w.io.connect!;
    w.io.connect = (...a: Parameters<typeof connect>) => {   // the report path is taken by someone else while the database records it
      const c = connect(...a) as unknown as { query: (sql: string, p?: unknown[]) => Promise<unknown> };
      return { ...c, query: async (sql: string, p?: unknown[]) => { const r = await c.query(sql, p); if (/start_owner_recovery/.test(sql)) writeFileSync(report, "taken\n"); return r; } } as never;
    };
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(1);
    const [d] = await rows(db, `select to_jsonb(decided_at) #>> '{}' as at, to_jsonb(decided_at + interval '${OWNER_RECOVERY_DAYS} days') #>> '{}' as until, email from installation_decisions`);
    expect(d.email).toBe(NEW_OWNER);   // recorded
    expect(w.output()).toContain(`the owner recovery IS recorded (decision at ${d.at}, pending until ${d.until}); diagnostics show it`);
    expect(w.output()).toMatch(/failed: report: .*already exists/);
    expect(w.output()).not.toContain(NEW_OWNER);
    expect(secretsIn(w.output())).toEqual([]);
    expect(readFileSync(report, "utf8")).toBe("taken\n");
  });

  it("a second command replaces the first: only the latest email is pending", async () => {
    const { db, w } = await pglite();
    const dir = tmp();
    expect(await main([...line(), "--config", configFile(dir), "--report", join(dir, "first-report.json")], w.io)).toBe(0);
    expect(await main([...line({ email: `other.owner@${FIXTURE_DOMAIN}` }), "--config", configFile(dir), "--report", join(dir, "second-report.json")], w.io)).toBe(0);
    expect((await rows(db, `select owner_recovery_email as e from installation_settings`))[0].e).toBe(`other.owner@${FIXTURE_DOMAIN}`);
    expect(JSON.parse(readFileSync(join(dir, "second-report.json"), "utf8")).owner_recovery.replaced_a_pending_one).toBe(true);
    expect(w.output()).toContain("(it replaces the one pending before)");
  });

  it("an open maintenance window is ended first and its end recorded with the operator and the reason; a refusal keeps it open (REQ-DIST-15; revision v0.29)", async () => {
    const { db, w } = await pglite();
    const dir = tmp();
    await db.query(`select set_maintenance(true, 'An upgrade left open', $1, gen_random_uuid())`, [U.stephen]);
    // refused for the current owner's own email: the window stays open, as before the command
    expect(await main([...line({ email: `owner@${FIXTURE_DOMAIN}` }), "--config", configFile(dir), "--report", join(dir, "refused.json")], w.io)).toBe(1);
    expect(await rows(db, `select ended_at from maintenance_windows`)).toEqual([{ ended_at: null }]);
    const report = join(dir, "recover-owner-report.json");
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(0);
    expect(await rows(db, `select ended_by, end_operator, end_reason, ended_at is not null as ended from maintenance_windows`))
      .toEqual([{ ended_by: null, end_operator: "Pat Operator", end_reason: `Ended by the owner recovery: ${REASON}`, ended: true }]);
    expect(w.output()).toContain("maintenance window ended: the owner recovery ended the window open since before this command, and recorded the end");
    const r = JSON.parse(readFileSync(report, "utf8"));
    expect(r.owner_recovery.maintenance_window_ended).toMatchObject({ window_id: expect.any(String), ended_at: expect.any(String) });
    expect((await rows(db, `select owner_recovery_email as e from installation_settings`))[0].e).toBe(NEW_OWNER);
    // the window's history names the operator as the one who ended it
    const view = (await db.query<{ v: { active: boolean; history: Array<{ ended_by: string }> } }>(`select maintenance_view($1) as v`, [U.stephen])).rows[0].v;
    expect([view.active, view.history[0].ended_by]).toEqual([false, "Pat Operator"]);
    // no window starts while the recovery is pending
    await expect(db.query(`select set_maintenance(true, 'Another upgrade', $1, gen_random_uuid())`, [U.stephen])).rejects.toThrow(/\[god:recovery_cancel_not_owner\] A maintenance window does not start while an owner recovery is pending/);
  });

  it("refused by the database for the current owner's own email: exit 1, no report, nothing changed", async () => {
    const { db, w } = await pglite();
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    const before = { ...(await roles(db)), decisions: await rows(db, `select * from installation_decisions`) };
    expect(await main([...line({ email: `OWNER@${FIXTURE_DOMAIN}` }), "--config", configFile(dir), "--report", report], w.io)).toBe(1);
    expect(w.output()).toContain(`refused: ${OWNER_RECOVERY_REFUSALS["current-owner"]}; nothing was changed`);
    expect(existsSync(report)).toBe(false);
    expect({ ...(await roles(db)), decisions: await rows(db, `select * from installation_decisions`) }).toEqual(before);
  });
});

describe("recover-owner where no S has ever existed", () => {
  it("is refused by the database (the first-owner step applies there): exit 1, no report, nothing recorded", async () => {
    const { db, w } = await pglite({ owner: false });
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(1);
    expect(w.output()).toContain(`refused: ${OWNER_RECOVERY_REFUSALS["never-owned"]}; nothing was changed`);
    expect(existsSync(report)).toBe(false);
    expect(await rows(db, `select * from installation_decisions`)).toEqual([]);
    expect((await rows(db, `select owner_recovery_email as e from installation_settings`))[0].e).toBeNull();
  });
  it("names every refusal the database can give in the operator's words", () => {
    const sql = readFileSync(join(__dirname, "..", "..", "supabase", "migrations", "0111_owner_recovery.sql"), "utf8");
    const body = sql.slice(sql.indexOf("create or replace function start_owner_recovery("), sql.indexOf("end $$;", sql.indexOf("create or replace function start_owner_recovery(")));
    const codes = [...body.matchAll(/'reason', '([a-z-]+)'/g)].map((m) => m[1]).sort();
    expect(Object.keys(OWNER_RECOVERY_REFUSALS).sort()).toEqual(codes);
  });
});

describe("the lock-out drill: a holder's GOD act holds a maintenance window open (T-GOD03-08; AC-GOD-06, AC-65)", () => {
  it("the command ends the window and records the end; no act starts a window while the recovery is pending; the full sign-in completes", async () => {
    const { db, w } = await pglite();
    const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
    const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
    // a holder who is not S, granted by S; the person the recovery names, signed in with a verified Google identity, not admitted
    const holder = randomUUID(); const heir = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, 'holder@${FIXTURE_DOMAIN}', now())`, [holder]);
    expect(await rpc("grant_god", [holder, U.stephen, randomUUID()])).toMatchObject({ status: "granted" });
    await q(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [heir, NEW_OWNER]);
    await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
      [`g-${heir}`, heir, JSON.stringify({ email: NEW_OWNER, email_verified: true })]);
    await q(`insert into users (id, email) values ($1, $2)`, [heir, NEW_OWNER]);
    const [{ id: installation }] = await q<{ id: string }>(`select god_installation_id()::text as id`);
    /** A real GOD act of the holder on set_maintenance: proposed, then approved by the holder. */
    const maintenanceAct = async (codes: string[]) => {
      const a = JSON.stringify({ p_active: true, p_reason: "Held open by a GOD act" });
      const [{ d }] = await q<{ d: string }>(`select god_act_subject_sha256('set_maintenance', 'installation', $1, god_operation_input('set_maintenance', $2::jsonb, $1)) as d`, [installation, a]);
      const p = await rpc("propose_god_act", ["set_maintenance", JSON.stringify(codes), "installation", installation, d, a, null, null, holder, randomUUID()]);
      return rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, randomUUID()]);
    };
    expect(await maintenanceAct(["core:not_owner", "channel:approval_needs_session"])).toMatchObject({ status: "applied", result: { status: "set", active: true, started_by: holder } });
    const dir = tmp(); const report = join(dir, "recover-owner-report.json");
    expect(await main([...line(), "--config", configFile(dir), "--report", report], w.io)).toBe(0);
    expect(w.output()).toContain("maintenance window ended: the owner recovery ended the window open since before this command, and recorded the end");
    expect(await q(`select started_by, ended_by, end_operator, end_reason, ended_at is not null as ended from maintenance_windows`))
      .toEqual([{ started_by: holder, ended_by: null, end_operator: "Pat Operator", end_reason: `Ended by the owner recovery: ${REASON}`, ended: true }]);
    // no act starts a window while the recovery is pending, whatever code it names
    for (const codes of [["core:not_owner", "channel:approval_needs_session"], ["core:not_owner", "channel:approval_needs_session", "core:maintenance"]]) {
      await expect(maintenanceAct(codes), codes.join()).rejects.toThrow(/^ERR_CONFLICT: \[god:recovery_cancel_not_owner\] A maintenance window does not start while an owner recovery is pending, also not by a GOD act\.$/);
    }
    expect(await q(`select count(*)::int as n from maintenance_windows where ended_at is null`)).toEqual([{ n: 0 }]);
    // the full sign-in: the named person is the only S, admitted; every other holding ended with its revocation entry
    expect(await rpc("recover_owner", [heir, randomUUID()])).toMatchObject({ status: "moved", method: "owner-recovery-sign-in", from_user_id: U.stephen, to_user_id: heir });
    expect(await q(`select user_id from org_admins where effective_to is null`)).toEqual([{ user_id: heir }]);
    expect(await q(`select admitted_at is not null as admitted from users where id = $1`, [heir])).toEqual([{ admitted: true }]);
    expect(await q(`select user_id from god_holders where effective_to is null`)).toEqual([]);
    expect(await q(`select g.operation, g.holder_id, g.approver_id from god_record g join god_holders h on g.subject_id = h.id::text
      where g.entry_kind = 'revocation' and g.subject_kind = 'god_holders'`)).toEqual([{ operation: "owner_recovery_sign_in", holder_id: holder, approver_id: heir }]);
    expect((await rows(db, `select owner_recovery_email as e from installation_settings`))[0].e).toBeNull();
  });
});
