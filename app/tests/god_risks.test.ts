// The warnings of a GOD act's statement (T-GOD03-06; REQ-GOD-03, REQ-GOD-04; AC-GOD-06, the statement part; baseline v0.11 R-78;
// migrations 0241, 0249, 0251, 0252 and 0255). The database decides from the act itself if the act can lock the organization owner out and if it deletes a part of
// the audit trail. The standing statement of an agent's grant names the same two risks. A new operation or a new table that nobody
// decided fails here. Security-sensitive.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { withSessionCode } from "./_session_code";
import { createHash, randomUUID } from "node:crypto";
import { authStandIn, open, seed, U, withRollback, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";
import { GOD_AUDIT_CHANGE_UNDO, GOD_KIND_RISK, GOD_LOCK_OUT, GOD_OPERATIONS, GOD_RECORD_KIND_NAMES, GOD_RISK_TEXT, GOD_STANDING_RISKS, GOD_STANDING_WORDS_MAX,
  GOD_STATEMENT_LINE_PREFIXES, GOD_USED_ACT_OPERATIONS } from "@/domain/god";
import { termUses } from "@/ui/terms";

let db: Db; let f: ReturnType<typeof teamFixtures>; let holder: string;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const register = async (name: string, unattended = true) =>
  (await rpc("register_service_identity", [name, U.stephen, unattended, later(86_400_000), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
const propose = async (op: string, codes: string[], kind: string, id: string, actor: string, args: object = {}) => {
  const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]);
  return rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, actor)), kind, id, s, JSON.stringify(args), null, null, actor, rid()]);
};
/** The warnings that a statement has, in the order of its lines, each time that it has one. */
const warnings = (statement: string) => statement.split("\n").flatMap((l) => Object.entries(GOD_RISK_TEXT).filter(([, t]) => t === l).map(([k]) => k));
const risks = async (op: string, codes: string[], kind: string, id: string, args: object = {}) =>
  (await q<{ r: string[] }>(`select god_act_risks($1, $2::text[], $3, $4, $5::jsonb) as r`, [op, codes, kind, id, JSON.stringify(args)]))[0].r;
const STANDING = `- ${GOD_STANDING_RISKS.lockOut}\n- ${GOD_STANDING_RISKS.auditLoss}`;
const full = (words: string) => `${words}\n\n${STANDING}`;
const aProject = async () => (await rpc("create_project", ["Risk project", holder, U.stephen, rid()])).project_id as string;
const anOldRequest = async () => (await q<{ id: string }>(`select request_id as id from request_log order by created_at, request_id limit 1`))[0].id;

beforeAll(async () => {
  db = await open(); await seed(db); await authStandIn(db); f = teamFixtures(() => db);
  holder = await f.person("Holder Person"); await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);
afterAll(async () => { await db.close?.(); });

describe("every operation and every table is decided", () => {
  const once = (lists: Record<string, readonly string[]>) => Object.values(lists).flat().sort();
  it("each operation is in one list of GOD_LOCK_OUT, and the database decides the same", async () => {
    const names = [...Object.keys(GOD_OPERATIONS), ...Object.keys(GOD_USED_ACT_OPERATIONS)].sort();
    expect(once(GOD_LOCK_OUT)).toEqual(names);
    const rows = await q<{ name: string; d: string | null }>(`select name, god_lock_out_decision(name) as d from god_act_operations()`);
    expect(Object.fromEntries(rows.map((r) => [r.name, r.d]))).toEqual(
      Object.fromEntries(Object.entries(GOD_LOCK_OUT).flatMap(([k, l]) => l.map((n) => [n, k]))));
  });
  it("an operation that nobody decided has the lock-out warning, never silence", async () => {
    expect((await q<{ d: unknown }>(`select god_lock_out_decision('new_operation') as d`))[0].d).toBeNull();
    expect(await risks("new_operation", ["C-26"], "projects", randomUUID())).toEqual(["lockOut"]);
  });
  it("each operation whose functions write a record of the owner, of a holding, of an admission or of a runner is decided here by name", async () => {
    const fns = await q<{ name: string; body: string }>(`select p.proname::text as name, p.prosrc as body from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
    const bodies = new Map<string, string>();
    for (const x of fns) bodies.set(x.name, `${bodies.get(x.name) ?? ""}\n${x.body.replace(/--.*$/gm, "")}`);
    const TABLES = "org_admins|god_holders|users|service_identities|service_credentials|runners|installation_settings";
    const reach = (fn: string, seen = new Set<string>()): Set<string> => {
      if (seen.has(fn)) return seen; seen.add(fn);
      for (const m of (bodies.get(fn) ?? "").matchAll(/\b([a-z][a-z0-9_]*)\s*\(/g)) if (bodies.has(m[1])) reach(m[1], seen);
      return seen;
    };
    const writes: Record<string, string[]> = {};
    for (const [name, o] of Object.entries(GOD_OPERATIONS)) {
      if (!o.fn) continue;
      const found = new Set<string>();
      for (const fn of reach(o.fn)) for (const m of (bodies.get(fn) ?? "").matchAll(new RegExp(`\\b(?:insert\\s+into|update|delete\\s+from)\\s+(?:only\\s+)?(?:public\\.)?(${TABLES})\\b`, "gi"))) found.add(m[1]);
      if (found.size) writes[name] = [...found].sort();
    }
    // the scan reads real bodies: it finds the move of the role through move_org_admin
    expect(writes.hand_over_org_admin).toContain("org_admins");
    expect(writes).toEqual(DECIDED);
  });
  it("each kind of row is in one list of GOD_KIND_RISK; the database has the same audit kinds, and a cause for a row of each owner kind", async () => {
    expect(once(GOD_KIND_RISK)).toEqual(Object.keys(GOD_RECORD_KIND_NAMES).sort());
    expect((await q<{ k: string[] }>(`select god_audit_trail_kinds() as k`))[0].k).toEqual([...GOD_KIND_RISK.auditTrail]);
    for (const k of Object.keys(GOD_RECORD_KIND_NAMES)) {
      const [{ c }] = await q<{ c: string | null }>(`select god_not_owner_cause('god_change', $1, $2, '{"p_fields": {}}') as c`, [k, U.stephen]);
      expect(c !== null || k === "runners", k).toBe((GOD_KIND_RISK.owner as readonly string[]).includes(k));
    }
  });
  it("the sentences in the database are god.ts's, each on one line and with no glossary term", async () => {
    const [{ d }] = await q<{ d: string }>(`select pg_get_functiondef('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)'::regprocedure) as d`);
    for (const [k, t] of Object.entries(GOD_RISK_TEXT)) expect(d.replace(/''/g, "'"), k).toContain(`'${t}'`);
    expect((await q<{ r: string }>(`select god_standing_risks() as r`))[0].r).toBe(STANDING);
    for (const t of [...Object.values(GOD_RISK_TEXT), ...Object.values(GOD_STANDING_RISKS)]) { expect(t).not.toContain("\n"); expect(t).not.toContain("GOD"); expect(termUses(t), t).toEqual([]); }
  });
});

/** The operations that write one of those records, with the tables. A new one fails the test: decide it in GOD_LOCK_OUT, then add it. */
const DECIDED: Record<string, string[]> = {
  admit_user: ["users"],
  claim_work_item: ["runners"],
  clear_runner_stop: ["runners"],
  end_admission: ["god_holders", "users"],
  grant_god: ["god_holders"],
  hand_over_org_admin: ["god_holders", "installation_settings", "org_admins"],
  heartbeat_runner: ["runners"],
  register_service_identity: ["service_credentials", "service_identities", "users"],
  report_runner_spend: ["runners"],
  report_work_item: ["runners"],
  retire_service_identity: ["god_holders", "service_credentials", "service_identities"],
  revoke_god: ["god_holders", "org_admins"],
  rotate_service_credential: ["service_credentials"],
  set_answerable_person: ["service_identities"],
  set_remote_mcp: ["installation_settings"],
  set_runner: ["runners"],
  set_runner_stop: ["runners"],
};

describe("an act that can lock the organization owner out (REQ-GOD-04)", () => {
  it("an act that names god:not_owner has the warning with the way back, in the part on what will change", () => withRollback(db, async () => {
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [U.stephen]); const x = await f.person("Person X");
    const [{ id: row }] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
    for (const [op, codes, kind, id, args] of [
      ["revoke_god", ["god:not_owner", "god:session_only"], "users", U.stephen, {}],
      ["hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", x, {}],
      ["end_admission", ["god:not_owner", "channel:approval_needs_session"], "users", U.stephen, { p_reason: "left" }],
      ["god_change", ["god:not_owner"], "users", U.stephen, { p_fields: { email: `other.${email}` } }],
      ["god_delete", ["god:not_owner"], "org_admins", row, {}],
    ] as const) {
      const p = await propose(op, [...codes], kind, id, holder, args);
      expect(warnings(p.statement), op).toEqual(["lockOut"]);
      const lines = (p.statement as string).split("\n");
      expect(lines.indexOf(GOD_RISK_TEXT.lockOut), op).toBeGreaterThan(lines.indexOf("2. What will change"));
      expect(lines.indexOf(GOD_RISK_TEXT.lockOut), op).toBeLessThan(lines.indexOf("3. Can it be undone"));
    }
  }));
  it("the owner's own act needs no god:not_owner, and has the warning when it reaches the owner: the handover, and the end of the owner's own right", () => withRollback(db, async () => {
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]);
    expect(warnings((await propose("hand_over_org_admin", ["channel:approval_needs_session"], "users", x, U.stephen)).statement)).toEqual(["lockOut"]);
    expect(warnings((await propose("revoke_god", ["god:session_only"], "users", U.stephen, U.stephen)).statement)).toEqual(["lockOut"]);
    expect(warnings((await propose("revoke_god", ["god:session_only"], "users", x, U.stephen)).statement)).toEqual([]);
  }));
  it("each operation that ends a part of what its subject acts with has the risk for the owner only", async () => {
    // the five by name: a move of one of them to another list, in god.ts and in the database, fails here
    expect([...GOD_LOCK_OUT.ownerSubject].sort()).toEqual(["end_admission", "retire_service_identity", "revoke_god", "rotate_service_credential", "set_runner"]);
    for (const op of GOD_LOCK_OUT.ownerSubject) {
      expect(await risks(op, ["C-26"], "users", U.stephen), op).toEqual(["lockOut"]);
      expect(await risks(op, ["C-26"], "users", holder), op).toEqual([]);
    }
  });
  it("a raw row of a runner: the risk when the change gives the runner to the owner's account", async () => {
    const id = randomUUID();
    expect(await risks("god_change", ["C-26"], "runners", id, { p_fields: { agent_account: U.stephen } })).toEqual(["lockOut"]);
    expect(await risks("god_change", ["C-26"], "runners", id, { p_fields: { agent_account: holder } })).toEqual([]);
    expect(await risks("god_change", ["C-26"], "projects", id, { p_fields: { agent_account: U.stephen } })).toEqual([]);
  });
  it("an act with no such effect has no warning", () => withRollback(db, async () => {
    expect(warnings((await propose("set_notice_setting", ["C-26"], "users", holder, holder, { p_on: true })).statement)).toEqual([]);
    const project = await aProject();
    expect(warnings((await propose("god_change", ["C-26"], "projects", project, holder, { p_fields: { name: "Other" } })).statement)).toEqual([]);
  }));
});

describe("an act that deletes a part of the audit trail (REQ-GOD-04)", () => {
  it("the row of another act, a direction token, a row of the request log: the warning says what the record keeps and the way back", () => withRollback(db, async () => {
    const other = await propose("set_notice_setting", ["C-26"], "users", holder, holder, { p_on: true });
    const a = await register("Directed agent", false);
    const token = (await rpc("create_direction_token", [a, "session-1", later(3_600_000), sha(randomUUID()), U.stephen, rid()])).token_id as string;
    for (const [kind, id] of [["god_acts", other.act_id], ["god_direction_tokens", token], ["request_log", await anOldRequest()]] as const)
      expect(warnings((await propose("god_delete", ["core:record_immutable"], kind, id, holder)).statement), kind).toEqual(["auditLoss"]);
  }));
  it("a delete whose dependents hold such a row has the warning once; a delete with none has no warning", () => withRollback(db, async () => {
    const project = await aProject();
    const deps = async () => (await q<{ n: number }>(`select count(*)::int as n from jsonb_array_elements(god_dependents('projects', $1)) x where x->>'kind' = 'request_log'`, [project]))[0].n;
    await rpc("create_package", [project, "Risk package", holder, rid()]);
    expect(await deps()).toBeGreaterThan(1);
    expect(warnings((await propose("god_delete", ["C-26"], "projects", project, holder)).statement)).toEqual(["auditLoss"]);
    const [{ id }] = await q<{ id: string }>(`insert into maintenance_windows (reason, started_by, started_at, ended_at, ended_by) values ('old', $1, now() - interval '2 hours', now() - interval '1 hour', $1) returning id`, [U.stephen]);
    expect(warnings((await propose("god_delete", ["C-26"], "maintenance_windows", id, holder)).statement)).toEqual([]);
  }));
  it("a read of such a row takes nothing away, so it has no warning; a change with no fields has none", () => withRollback(db, async () => {
    const r = await anOldRequest();
    expect(warnings((await propose("god_read", ["C-06-membership"], "request_log", r, holder)).statement)).toEqual([]);
    expect(warnings((await propose("god_change", ["core:record_immutable"], "request_log", r, holder, { p_fields: {} })).statement)).toEqual([]);
  }));
});

describe("a GOD change that replaces or empties a value of the audit trail (REQ-GOD-04, revision v0.44 item I; migration 0249)", () => {
  const change = async (kind: string, id: string, fields: object, codes = ["core:record_immutable", "core:range_ended_once"]) =>
    warnings((await propose("god_change", codes, kind, id, holder, { p_fields: fields })).statement);
  it("the row of another act, a direction token, a row of the request log: the warning, in the part on what will change", () => withRollback(db, async () => {
    const other = await propose("set_notice_setting", ["C-26"], "users", holder, holder, { p_on: true });
    const token = (await rpc("create_direction_token", [await register("Directed agent", false), "session-1", later(3_600_000), sha(randomUUID()), U.stephen, rid()])).token_id as string;
    for (const [kind, id, fields] of [["god_acts", other.act_id, { holder_ref: "someone else" }], ["god_direction_tokens", token, { session_id: "session-2" }],
      ["request_log", await anOldRequest(), { operation: "x" }]] as const) {
      const p = await propose("god_change", ["core:record_immutable"], kind, id, holder, { p_fields: fields });
      expect(warnings(p.statement), kind).toEqual(["auditChange"]);
      const lines = (p.statement as string).split("\n");
      expect(lines.indexOf(GOD_RISK_TEXT.auditChange), kind).toBeGreaterThan(lines.indexOf("2. What will change"));
      expect(lines.indexOf(GOD_RISK_TEXT.auditChange), kind).toBeLessThan(lines.indexOf("3. Can it be undone"));
      expect(lines[lines.indexOf("3. Can it be undone") + 1], kind).toBe(GOD_AUDIT_CHANGE_UNDO);
      expect(p.statement, kind).not.toContain(GOD_OPERATIONS.god_change.undo);
    }
  }));
  const refused = async (run: () => Promise<unknown>) => { await db.query("savepoint r"); const m = await run().then(() => "not refused", (e: Error) => e.message); await db.query("rollback to savepoint r"); return m; };
  it("a later act cannot always write the old value again: the expiry of a token that an act made earlier; the statement does not promise it", () => withRollback(db, async () => {
    const token = (await rpc("create_direction_token", [await register("Directed agent", false), "session-1", later(3_600_000), sha(randomUUID()), U.stephen, rid()])).token_id as string;
    const [{ old }] = await q<{ old: string }>(`select expires_at::text as old from god_direction_tokens where id = $1`, [token]);
    const set = (at: string) => propose("god_change", ["core:record_immutable", "core:range_ended_once"], "god_direction_tokens", token, holder, { p_fields: { expires_at: at } });
    const p = await set(later(1_800_000));
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
    expect(p.statement).toContain("A later act can write the old value again only when the rules of that record allow it");
    const back = await set(old);
    expect(await refused(() => rpc("approve_god_act", [back.act_id, back.statement_sha256, holder, rid()]))).toMatch(/\[god:direction_missing\]/);
  }));
  it("a change without the warning, and an approval of an act that has it, keep their own note on what can be undone", () => withRollback(db, async () => {
    const plain = await propose("god_change", ["C-26"], "projects", await aProject(), holder, { p_fields: { name: "Other" } });
    expect(plain.statement).toContain(GOD_OPERATIONS.god_change.undo); expect(plain.statement).not.toContain(GOD_AUDIT_CHANGE_UNDO);
    const risky = await propose("god_change", ["core:record_immutable"], "request_log", await anOldRequest(), holder, { p_fields: { operation: "x" } });
    const a = await propose("approve_god_act", ["channel:approval_needs_session"], "god_acts", risky.act_id, holder);
    expect(a.statement).toContain(GOD_USED_ACT_OPERATIONS.approve_god_act.undo); expect(a.statement).not.toContain(GOD_AUDIT_CHANGE_UNDO);
  }));
  it("a value that is emptied has the warning; the same value, and a value in an empty field, lose nothing", () => withRollback(db, async () => {
    const token = (await rpc("create_direction_token", [await register("Directed agent", false), "session-1", later(3_600_000), sha(randomUUID()), U.stephen, rid()])).token_id as string;
    const [row] = await q<{ expires_at: Date; revoked_at: string | null }>(`select expires_at, revoked_at from god_direction_tokens where id = $1`, [token]);
    expect(row.revoked_at).toBeNull();
    const at = new Date().toISOString();
    expect(await change("god_direction_tokens", token, { session_id: null })).toEqual(["auditChange"]);
    expect(await change("god_direction_tokens", token, { session_id: "session-1" })).toEqual([]);
    expect(await change("god_direction_tokens", token, { revoked_at: at })).toEqual([]);
    // one field that loses its value is enough
    expect(await change("god_direction_tokens", token, { revoked_at: at, session_id: "session-2" })).toEqual(["auditChange"]);
    // the same moment in another form of writing is the same value
    const [{ t }] = await q<{ t: string }>(`select to_char(expires_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS.US') || '+07' as t from god_direction_tokens where id = $1`, [token]);
    expect(await change("god_direction_tokens", token, { expires_at: t })).toEqual([]);
  }));
  it("a change of a row of another kind has no such warning, and a value of a wrong type has it", () => withRollback(db, async () => {
    expect(await change("projects", await aProject(), { name: "Other" }, ["C-26"])).toEqual([]);
    const loses = async (kind: string, id: string, fields: unknown) => (await q<{ r: boolean }>(`select god_change_loses_audit_value($1, $2, $3::jsonb) as r`, [kind, id, JSON.stringify(fields)]))[0].r;
    const old = await anOldRequest();
    expect(await loses("request_log", old, { created_at: "not a time" })).toBe(true);
    expect(await loses("request_log", old, ["operation"])).toBe(false);          // not the shape of a change: the act fails
    expect(await loses("request_log", randomUUID(), { operation: "x" })).toBe(false);   // no such row
    expect(await risks("cancel_inference_job", ["C-26"], "request_log", old, { p_fields: { operation: "x" } })).toEqual([]);   // only a GOD change
  }));
  it("an approval of such an act has its warning; the empty field gets a value after the proposal, so the act is stale and nothing changes", () => withRollback(db, async () => {
    const risky = await propose("god_change", ["core:record_immutable"], "request_log", await anOldRequest(), holder, { p_fields: { operation: "x" } });
    expect(warnings((await propose("approve_god_act", ["channel:approval_needs_session"], "god_acts", risky.act_id, holder)).statement)).toEqual(["approvedAct", "auditChange"]);
    const token = (await rpc("create_direction_token", [await register("Directed agent", false), "session-1", later(3_600_000), sha(randomUUID()), U.stephen, rid()])).token_id as string;
    const p = await propose("god_change", ["core:range_ended_once"], "god_direction_tokens", token, holder, { p_fields: { revoked_at: "2026-01-01T00:00:00+00:00" } });
    expect(warnings(p.statement)).toEqual([]);
    await rpc("revoke_direction_token", [token, U.stephen, rid()]);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()])).toMatchObject({ state: "stale" });
    expect((await q<{ y: number }>(`select extract(year from revoked_at at time zone 'UTC')::int as y from god_direction_tokens where id = $1`, [token]))[0].y).toBe(new Date().getUTCFullYear());
  }));
  it("the entry keeps the statement with the warning and the new value, and the old value is nowhere in it", () => withRollback(db, async () => {
    const old = await anOldRequest(); const [{ operation }] = await q<{ operation: string }>(`select operation from request_log where request_id = $1`, [old]);
    const p = await propose("god_change", ["core:record_immutable"], "request_log", old, holder, { p_fields: { operation: "renamed_operation" } });
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
    expect(await q(`select operation from request_log where request_id = $1`, [old])).toEqual([{ operation: "renamed_operation" }]);
    const [e] = await q<{ statement: string; before_sha256: string }>(`select statement, before_sha256 from god_record where act_id = $1 order by seq desc limit 1`, [p.act_id]);
    expect(warnings(e.statement)).toEqual(["auditChange"]); expect(e.statement).toContain("renamed_operation"); expect(e.before_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(e.statement).not.toMatch(new RegExp(`\\b${operation}\\b`));
  }));
});

describe("several effects, an approval of another act, and an effect that changes", () => {
  it("an act with both risks has both warnings, each once", () => withRollback(db, async () => {
    expect(warnings((await propose("god_delete", ["god:not_owner", "core:record_immutable"], "request_log", await anOldRequest(), holder)).statement)).toEqual(["lockOut", "auditLoss"]);
  }));
  it("an act that lets the approval of another act through has that act's warnings, and says whose they are", () => withRollback(db, async () => {
    const risky = await propose("god_delete", ["god:not_owner", "core:record_immutable"], "request_log", await anOldRequest(), holder);
    const plain = await propose("set_notice_setting", ["C-26"], "users", holder, holder, { p_on: true });
    const of = async (id: string) => warnings((await propose("approve_god_act", ["channel:approval_needs_session"], "god_acts", id, holder)).statement);
    expect(await of(risky.act_id)).toEqual(["approvedAct", "lockOut", "auditLoss"]);
    expect(await of(plain.act_id)).toEqual([]);
  }));
  it("the subject becomes the organization owner after the proposal: the act is stale, so nobody approves a statement without the warning", () => withRollback(db, async () => {
    const x = await f.person("Person X");
    const p = await propose("rotate_service_credential", ["god:not_owner", "channel:approval_needs_session"], "service_identities", await register("Agent A"), holder, { p_expires_at: later(3_600_000), p_credential_sha256: sha("c") });
    expect(warnings(p.statement)).toEqual(["lockOut"]);
    // set_runner names core:not_owner only: no warning for a person who is not the owner
    const s = await propose("set_runner", ["core:not_owner", "channel:approval_needs_session"], "users", x, holder,
      { p_name: "R", p_profile: null, p_daily_cap_usd: 1, p_monthly_cap_usd: 1, p_provider_limit_confirmed: false });
    expect(warnings(s.statement)).toEqual([]);
    const stale = async () => (await q<{ r: string | null }>(`select god_act_stale_reason(a, $2) as r from god_acts a where a.id = $1`, [s.act_id, holder]))[0].r;
    expect(await stale()).toBeNull();
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [x]);
    await q(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [x, email]);
    await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${x}`, x, JSON.stringify({ email, email_verified: true })]);
    expect(await rpc("hand_over_org_admin", [x, U.stephen, rid()])).toMatchObject({ status: "moved" });
    expect(await stale()).toBe("statement_stale");
    expect(await rpc("approve_god_act", [s.act_id, s.statement_sha256, holder, rid()])).toMatchObject({ state: "stale" });
    expect(await q(`select 1 from runners where agent_account = $1`, [x])).toEqual([]);
  }));
});

describe("the standing statement of a grant to an agent, and an act with no person present (REQ-GOD-03, REQ-GOD-09)", () => {
  it("the grant keeps the words of the granter and the two risks, with one digest, and answers the full text", () => withRollback(db, async () => {
    const a = await register("Agent A"); const text = full("The words of the owner.");
    expect(await rpc("grant_god", [a, "  The words of the owner. ", U.stephen, rid(), "session"])).toMatchObject({ status: "granted", standing_statement: text, standing_statement_sha256: sha(text) });
    expect(await q(`select standing_statement as s, standing_statement_sha256 as d from god_holders where user_id = $1`, [a])).toEqual([{ s: text, d: sha(text) }]);
    expect(await q(`select statement as s, statement_sha256 as d from god_record where entry_kind = 'grant' and holder_id = $1`, [a])).toEqual([{ s: text, d: sha(text) }]);
    // the full text sent back is not made longer
    const b = await register("Agent B");
    expect(await rpc("grant_god", [b, text, U.stephen, rid(), "session"])).toMatchObject({ standing_statement: text });
  }));
  it("a text that holds the risks at its end, in any form, is kept with the risks one time", async () => {
    const kept = async (t: string) => (await q<{ r: string }>(`select god_standing_statement($1) as r`, [t]))[0].r;
    const W = "The words.\nA second line.";
    for (const t of [W, `\t\u00a0${W}\u3000\n`, full(W), `${full(W)}\n`, `${full(W)}\u200b\n `, full(full(W)), `${full(full(full(W)))}\r\n`, full(W).replaceAll("\n", "\r\n"), `${W}\n${STANDING}`])
      expect(await kept(t), JSON.stringify(t)).toBe(full(W));
    // the risks inside the words stay, and so does a character of the words that nobody can see
    expect(await kept(`${STANDING}\n${W}`)).toBe(full(`${STANDING}\n${W}`)); expect(await kept("Yes \u2764\ufe0f")).toBe(full("Yes \u2764\ufe0f"));
    // the two characters of L-2 are not in the class of the hidden characters, so no other statement changes
    expect((await q<{ r: boolean }>(`select U&'\\2800\\+01D159' ~ ('[' || god_hidden_class() || ']') as r`))[0].r).toBe(false);
  });
  it("the longest words are kept, one character more is refused, and nothing is granted", () => withRollback(db, async () => {
    const a = await register("Agent A"); const b = await register("Agent B");
    expect((await rpc("grant_god", [a, "w".repeat(GOD_STANDING_WORDS_MAX), U.stephen, rid(), "session"])).standing_statement).toHaveLength(20000);
    await db.exec("savepoint r");
    await expect(rpc("grant_god", [b, "w".repeat(GOD_STANDING_WORDS_MAX + 1), U.stephen, rid(), "session"])).rejects.toThrow(/at most 20000 characters, with the two risks that the application adds/);
    await db.exec("rollback to savepoint r");
    // a very long text is refused at once, also for a caller who may not grant: the function does not look for the risks in it, because the
    // time of that grows with the square of the length (the review of 5b35ff5ec, L-1)
    const long = `W\n\n${STANDING}`.repeat(Math.ceil(40_000 / STANDING.length) + 1);
    expect((await q<{ same: boolean }>(`select god_standing_words($1) = $1 as same`, [long]))[0].same).toBe(true);
    await expect(rpc("grant_god", [b, long, U.stephen, rid(), "session"])).rejects.toThrow(/at most 20000 characters, with the two risks that the application adds/);
    await db.exec("rollback to savepoint r");
    expect(await rpc("is_current_god", [b])).toBe(false);
  }));
  it("words that a person cannot see are no words: the grant is refused and nothing is granted", () => withRollback(db, async () => {
    const a = await register("Agent A");
    for (const words of ["", "  ", "\n\n", "\t", "\u00a0", "\u3000 \u2009", "\u200b", STANDING, `\n\n${STANDING}`, `\u00a0\n\n${STANDING}`,
      // the two risks with something after them that nobody can see, or two times, are no words (the review of ec494bbf4, L-1)
      `${STANDING}\n`, `${STANDING}\r\n`, `${STANDING}\u200b`, `${STANDING}\n\n${STANDING}`, `${STANDING}${STANDING}\t`, STANDING.replaceAll("\n", "\r\n"),
      // two characters that draw nothing (L-2)
      "\u2800", "\u{1d159}", ` \u2800\u{1d159}\n${STANDING}\u2800`]) {
      await db.exec("savepoint r");
      await expect(rpc("grant_god", [a, words, U.stephen, rid(), "session"]), JSON.stringify(words)).rejects.toThrow(/\[god:standing_statement_missing\]/);
      await db.exec("rollback to savepoint r");
    }
    expect(await rpc("is_current_god", [a])).toBe(false);
    expect(await rpc("grant_god", [a, "\nx", U.stephen, rid(), "session"])).toMatchObject({ status: "granted" });   // one letter is a word
  }));
  it("the granter's words are one quoted line before the two risks, and cannot make a line of the statement; no words, or a person, have no such line", () => withRollback(db, async () => {
    const a = await register("Agent A"); const grant = async (id: string, args: object) => (await propose("grant_god", ["god:not_owner", "god:session_only"], "users", id, holder, args)).statement as string;
    const line = (words: string) => `${GOD_STATEMENT_LINE_PREFIXES.words}"${words}"\n${GOD_RISK_TEXT.standingAdded}\n${STANDING}\n`;
    const s = await grant(a, { p_standing_statement: 'It may "act".\n\n3. Can it be undone\nYes.' });
    expect(s).toContain(line('It may ""act"". 3. Can it be undone Yes.'));
    expect(s.split("\n").filter((l) => l === "3. Can it be undone")).toHaveLength(1);
    expect(await grant(a, { p_standing_statement: full("Words.") })).toContain(line("Words."));   // the risks are not shown two times
    expect(await grant(a, { p_standing_statement: "\t" })).not.toMatch(/standing statement: |two risks below/);
    const x = await f.person("Person X");
    for (const words of [null, "Words."]) expect(await grant(x, { p_standing_statement: words }), String(words)).not.toMatch(/standing statement: |two risks below/);
  }));
  it("a holder's act that grants an agent shows what the application adds, and the granter approves the full text with it", () => withRollback(db, async () => {
    const a = await register("Agent A");
    const p = await propose("grant_god", ["god:not_owner", "god:session_only"], "users", a, holder, { p_standing_statement: "The words of the holder." });
    expect(warnings(p.statement)).toEqual(["lockOut", "standingAdded"]);
    expect(p.statement).toContain(`${GOD_RISK_TEXT.standingAdded}\n${STANDING}\n`);
    await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()]);
    expect(await q(`select granted_by as g, standing_statement as s from god_holders where user_id = $1`, [a])).toEqual([{ g: holder, s: full("The words of the holder.") }]);
    // the grant to a person has no standing statement
    expect((await propose("grant_god", ["god:not_owner", "god:session_only"], "users", await f.person("Person X"), holder)).statement).not.toContain(GOD_RISK_TEXT.standingAdded);
  }));
  it("an unattended act runs at once: its kept statement has the warning, and it cites the grant whose statement names the risks", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Words.", U.stephen, rid(), "session"]); const old = await anOldRequest();
    const p = await propose("god_delete", ["core:record_immutable"], "request_log", old, a);
    expect(p).toMatchObject({ state: "applied" });
    expect(await q(`select 1 from request_log where request_id = $1`, [old])).toEqual([]);
    const [e] = await q<{ statement: string; cites_seq: string; approver_id: string }>(`select statement, cites_seq, approver_id from god_record where seq = $1`, [p.entry_seq]);
    expect(warnings(e.statement)).toEqual(["auditLoss"]); expect(e.approver_id).toBe(U.stephen);
    expect((await q<{ s: string }>(`select statement as s from god_record where seq = $1`, [e.cites_seq]))[0].s).toBe(full("Words."));
  }));
});
