// T-CH01-01 (spec REQ-CH-06; ADR-017 point 4; revision v0.27.1, DEC-450): god_run_operation gives an act's operation its channel
// itself, never by the default and never from the act's arguments: the act's own channel, `session` when the act names
// channel:approval_needs_session, else `agent`, for every operation (revision v0.29; T-GOD03-02). The function raises its own
// refusal: a function that refuses with god:session_only asks god_set_aside for it, so only an applying act that names the code
// runs it. propose_god_act refuses with core:input_shape, at the proposal, an act whose operation would refuse its channel. A GOD
// act runs hand_over_org_admin, its channel set aside by the act's channel (revision v0.29, DEC-427, DEC-507).
// A proposal that names p_channel among its arguments is refused. At the upgrade to 0163, a proposed act that can never apply
// becomes stale (review of e10bed65c, L1 and L3).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, openLocalAt, seed, U, type Db } from "./db";
import { APPROVAL_FUNCTIONS, SESSION_ONLY_GOD_FUNCTIONS } from "@/domain/channels";

let db: Db;
let ops: Set<string>;
beforeAll(async () => {
  db = await open(); await seed(db);
  ops = new Set((await db.query<{ name: string }>(`select name from god_operations()`)).rows.map((r) => r.name));
});

/** The parameters of an operation's function that have no default, less those god_run_operation gives itself. */
const required = async (operation: string) => (await db.query<{ n: string }>(`
  select a.n from god_operations() o join pg_proc p on p.proname = o.fn join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public',
    unnest(p.proargnames[1:p.pronargs - p.pronargdefaults]) a(n)
   where o.name = $1 and a.n not in ('p_actor', 'p_request_id', 'p_channel')`, [operation])).rows.map((r) => r.n);
/** Runs an operation as an act with these codes and arguments would run it: god_run_operation on a god_acts value. Each
 *  parameter without a default that the arguments do not give is null, so the call finds its function and the function decides. */
const run = async (operation: string, ruleCodes: string[], args: Record<string, unknown> = {}) => {
  const full = { ...Object.fromEntries((await required(operation)).map((n) => [n, null])), ...args };
  return db.query(`select god_run_operation(jsonb_populate_record(null::god_acts, $1::jsonb))`, [JSON.stringify({
    id: randomUUID(), operation, rule_codes: ruleCodes, args: full, holder: U.stephen, subject_kind: "package_revisions",
    subject_id: randomUUID(), run_request_id: randomUUID() })]);
};
const message = (p: Promise<unknown>) => p.then(() => "ran", (e: Error) => e.message);
/** S proposes an act of this operation with these codes; the subject does not matter, as the channel check comes first. */
const propose = (operation: string, ruleCodes: string[]) =>
  db.query(`select propose_god_act($1, $2::jsonb, 'users', $3, null, '{}'::jsonb, null, null, $4, $5, 'session')`,
    [operation, JSON.stringify(ruleCodes), U.demo, U.stephen, randomUUID()]);
/** The approval functions that are declared GOD operations, less S's session-only ones. */
const approvalOps = () => APPROVAL_FUNCTIONS.filter((f) => ops.has(f) && !(SESSION_ONLY_GOD_FUNCTIONS as readonly string[]).includes(f));

describe("god_run_operation gives the channel; the function refuses (REQ-CH-06; ADR-017 point 4)", () => {
  it("set_answerable_person run with no applying act refuses god:session_only, whatever the codes name: only god_set_aside sets it aside", async () => {
    for (const codes of [[], ["channel:approval_needs_session"], ["god:session_only"]])
      expect(await message(run("set_answerable_person", codes)), codes.join()).toMatch(/^ERR_FORBIDDEN: \[god:session_only\]/);
  });
  it("an act that runs an approval function and does not name channel:approval_needs_session gets agent; the function refuses that code", async () => {
    // the ten session-only acts of revision v0.27.1 that are declared operations are among them (DEC-448, DEC-449)
    const fns = approvalOps();
    // the cancel of a pending owner recovery is no operation (DEC-429); the owner's handover and the inbox's grant and decline are
    // (revision v0.29, Q32 A, DEC-507)
    expect(fns).toEqual(expect.arrayContaining(["create_pairing_code", "admit_user", "end_admission", "appoint_approver", "set_module_state",
      "create_project", "designate_evidence_reviewer", "set_full_separation", "gate1_approve", "hand_over_org_admin", "grant_request", "decline_request"]));
    expect(fns).not.toContain("cancel_owner_recovery");
    for (const op of fns) expect(await message(run(op, ["C-26"])), op).toMatch(/^ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
  });
  it("an act that names the code reaches the function with the channel session, also when its arguments name another channel", async () => {
    // gate1_approve refuses each channel but session as its first act. So a refusal of the made-up revision shows that the
    // runner passed the channel session and dropped the act's p_channel (review L-b).
    const out = await message(run("gate1_approve", ["channel:approval_needs_session"], { p_subject_sha256: "0".repeat(64), p_channel: "paired" }));
    expect(out).toBe("ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.");
    // set_full_separation, one of the ten, passes its channel guard too: what refuses next is its own input check
    expect(await message(run("set_full_separation", ["channel:approval_needs_session"], { p_required: null })))
      .not.toMatch(/approval_needs_session|session_only/);
    // the same call with the channel paired, made directly, is refused for the channel first
    expect(await message(db.query(`select gate1_approve($1, $2, $3, $4, null, null, 'paired')`,
      [randomUUID(), "0".repeat(64), U.stephen, randomUUID()]))).toMatch(/^ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
  });
});

describe("propose_god_act refuses at the proposal an act whose operation would refuse its channel (revision v0.27.1)", () => {
  it("an act of set_answerable_person that does not name god:session_only, with core:input_shape and the cause; no act is written", async () => {
    for (const codes of [["core:answerable_not_admitted"], ["core:answerable_not_admitted", "channel:approval_needs_session"]]) {
      expect(await message(propose("set_answerable_person", codes)), codes.join())
        .toMatch(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*set_answerable_person is done only in the organization owner's signed-in browser session \(god:session_only\)/);
    }
    expect((await db.query(`select 1 from god_acts where operation = 'set_answerable_person'`)).rows).toEqual([]);
  });
  it("an act of an approval function that does not name channel:approval_needs_session, with core:input_shape and the cause", async () => {
    for (const op of approvalOps()) {
      expect(await message(propose(op, ["core:not_owner"])), op)
        .toMatch(new RegExp(`^ERR_UNPROCESSABLE: \\[core:input_shape\\] .*the operation ${op} is an approval \\(channel:approval_needs_session\\)`));
    }
  });
  it("an act that names the code passes this check: what refuses next is another check of the proposal", async () => {
    const out = await message(propose("admit_user", ["core:not_owner", "channel:approval_needs_session"]));
    expect(out).not.toMatch(/channel:approval_needs_session\)|god:session_only\)/);
  });
  it("a GOD act runs hand_over_org_admin: the act's channel sets its refusal aside; called with another channel it refuses (revision v0.29, DEC-427, DEC-507)", async () => {
    expect(ops.has("hand_over_org_admin")).toBe(true);
    expect(await message(propose("hand_over_org_admin", ["god:not_owner"])))
      .toMatch(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*the operation hand_over_org_admin is an approval \(channel:approval_needs_session\)/);
    expect(await message(run("hand_over_org_admin", ["god:not_owner"], { p_to: U.demo }))).toMatch(/^ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
    expect(await message(db.query(`select hand_over_org_admin($1, $2, $3, 'agent')`, [U.demo, U.stephen, randomUUID()])))
      .toMatch(/^ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
  });
});

describe("the channel is never an argument of an act (review of e10bed65c, L3)", () => {
  it("a proposal that names p_channel among the act's arguments is refused with core:input_shape, also for a function that takes it", async () => {
    // appoint_approver takes p_channel, so only the refused key refuses it; the argument check comes before the subject digest
    const fns = (await db.query<{ n: string[] }>(`select p.proargnames as n from god_operations() o join pg_proc p on p.proname = o.fn where o.name = 'appoint_approver'`)).rows;
    expect(fns.every((r) => r.n.includes("p_channel"))).toBe(true);
    const project = (await db.query<{ id: string }>(`select id from projects order by created_at limit 1`)).rows[0].id;
    await expect(db.query(`select propose_god_act('appoint_approver', $1::jsonb, 'projects', $2, $3, $4::jsonb, null, null, $5, $6, 'session')`,
      [JSON.stringify(["core:not_owner", "channel:approval_needs_session"]), project, "0".repeat(64),
       JSON.stringify({ p_user: U.demo, p_channel: "session" }), U.stephen, randomUUID()]))
      .rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*the argument p_channel is not one of appoint_approver/);
  });
});

describe("an act proposed before migration 0163 that can never apply becomes stale (review of e10bed65c, L1)", () => {
  it("at the upgrade, an end_admission act without channel:approval_needs_session becomes stale; another act stays proposed", async () => {
    const old = await openLocalAt("0162");
    try {
      await seed(old);
      const x = randomUUID();
      await old.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `upgrade-${x.slice(0, 8)}@example.test`]);
      const proposeOld = async (operation: string, codes: string[], id: string, args: Record<string, unknown>) => {
        const a = JSON.stringify(args);
        const sha = (await old.query<{ d: string }>(`select god_act_subject_sha256($1, 'users', $2, god_operation_input($1, $3::jsonb, $2)) as d`, [operation, id, a])).rows[0].d;
        return (await old.query<{ r: { act_id: string } }>(`select propose_god_act($1, $2::jsonb, 'users', $3, $4, $5::jsonb, null, null, $6, $7) as r`,
          [operation, JSON.stringify(codes), id, sha, a, U.stephen, randomUUID()])).rows[0].r.act_id;
      };
      const end = await proposeOld("end_admission", ["core:not_owner"], x, { p_reason: "upgrade" });
      const other = await proposeOld("set_notice_setting", ["C-26"], U.stephen, { p_on: false });
      await old.exec(readFileSync(join(__dirname, "../supabase/migrations/0163_paired_credentials.sql"), "utf8"));
      const state = async (id: string) => (await old.query<{ state: string; decided: boolean }>(`select state, decided_at is not null as decided from god_acts where id = $1`, [id])).rows[0];
      expect(await state(end)).toEqual({ state: "stale", decided: true });
      expect(await state(other)).toEqual({ state: "proposed", decided: false });
    } finally { await old.close(); }
  }, 120_000);
});
