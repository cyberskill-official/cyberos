// T-GOD02-04a (revision v0.26.5; DEC-385 S2, DEC-386, DEC-387; spec REQ-GOD-05; ADR-016 points 1a and 3; migration 0150): the path
// of setting a rule aside, the database part. Without an applying act every refusal stays as it was. create_project names the
// installation as its subject: the act is looked up in no table, its digest is that of its input, its entry records no subject id,
// and its owner guard passes by god_set_aside. An act whose read record changes between proposal and approval goes stale. During
// an open window approval, an unattended proposal and use refuse an act that does not name core:maintenance with maintenance_guard's
// own refusal, writing nothing and leaving the act as it was; proposing an act not applied at once, and cancelling, stay open; an
// act naming core:maintenance applies during the window, and the window opening or ending does not change its statement.
// Security-sensitive (sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { GOD_CORE_CODES, GOD_INSTALLATION_ID, GOD_INSTALLATION_KIND, GOD_RECORD_KIND_NAMES, GOD_STATEMENT_SUBJECT_TEXT } from "@/domain/god";

let db: Db;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const head = async () => Number((await q<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
const actState = async (id: string) => (await q<{ state: string }>(`select state from god_acts where id = $1`, [id]))[0].state;
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const MAINT = /ERR_MAINTENANCE: \[core:maintenance\] A write is refused while a maintenance window is open/;

/** Inside the test's transaction: an expected refusal, the transaction kept usable. */
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}
const openWindow = () => rpc("set_maintenance", [true, "restore drill", U.stephen, rid()]);
const closeWindow = () => rpc("set_maintenance", [false, "drill over", U.stephen, rid()]);

let f: ReturnType<typeof teamFixtures>;
let holder: string;   // a person holding GOD who is not S
let approverP: string;
// the proposal names the installation's digest, from the operation's input (T-GOD02-04a review round 1, M1: required for every kind)
async function proposeProject(codes: string[], name: string) {
  const args = JSON.stringify({ p_name: name, p_approver: approverP });
  const digest = (await db.query<{ d: string }>(`select god_act_subject_sha256($1, $2, god_operation_input('create_project', $3::jsonb)) as d`,
    [GOD_INSTALLATION_KIND, GOD_INSTALLATION_ID, args])).rows[0].d;
  // create_project is a session-only act; its GOD act names channel:approval_needs_session (revision v0.27.1)
  return rpc("propose_god_act", ["create_project", JSON.stringify([...codes, "channel:approval_needs_session"]), GOD_INSTALLATION_KIND, GOD_INSTALLATION_ID, digest, args, null, null, holder, rid()]);
}

/** Declares, in this transaction only, the probe operation: it reads the user named by p_target (DEC-385 S2) and changes nothing. */
async function declareProbe() {
  await db.exec(`
    alter function god_operations() rename to god_operations_declared;
    create function god_operations() returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
    language sql stable set search_path = public as $f$
      select * from god_operations_declared()
      union all values ('probe', 'god_probe', 'users', 'p_user', null::text, 'none', 'Probes the dispatcher.', 'Nothing to undo.')
    $f$;
    alter function god_operation_extras() rename to god_operation_extras_declared;
    create function god_operation_extras() returns table (name text, reads jsonb, fixed jsonb)
    language sql stable set search_path = public as $f$
      select * from god_operation_extras_declared() union all values ('probe', '{"p_target": "users"}'::jsonb, '{}'::jsonb)
    $f$;
    create function god_probe(p_user uuid, p_target uuid, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'user_id', p_user, 'target', p_target) $f$;`);
}

beforeAll(async () => {
  db = await open(); await seed(db);
  f = teamFixtures(() => db);
  holder = await f.person("Holder Person"); approverP = await f.person("Approver Person");
  await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);

describe("without an applying act every refusal stays as it was (REQ-GOD-05)", () => {
  it("a GOD holder who is not S is refused create_project, nothing stored; god_set_aside answers no outside an act", async () => {
    await expect(rpc("create_project", ["Direct", approverP, holder, rid()])).rejects.toThrow(/ERR_FORBIDDEN: \[core:not_owner\] Only the organization owner does this\./);
    expect((await q(`select 1 from projects where name = 'Direct'`)).length).toBe(0);
    expect((await q<{ a: boolean }>(`select god_set_aside('core:not_owner', 'installation', god_installation_id()) as a`))[0].a).toBe(false);
  });
});

describe("create_project on the installation (DEC-385 S2)", () => {
  it("the act names the installation, with no row read and no id printed, digested from its input; applied, its guard passes by god_set_aside and its entry records no subject id", async () => {
    await withRollback(db, async () => {
      const before = await head();
      const r = await proposeProject(["core:not_owner"], "By act");
      expect(r).toMatchObject({ status: "proposed", state: "proposed" });
      const [act] = await q<{ subject_kind: string; subject_id: string; subject_sha256: string; operation_input: unknown }>(
        `select subject_kind, subject_id, subject_sha256, operation_input from god_acts where id = $1`, [r.act_id]);
      expect(act.subject_kind).toBe("installation"); expect(act.subject_id).toBe(GOD_INSTALLATION_ID);
      expect(act.operation_input).toEqual({ inputs: { p_name: "By act", p_approver: approverP }, reads: [] });
      expect(act.subject_sha256).toBe((await q<{ s: string }>(`select encode(sha256(convert_to(god_canonical_json($1::jsonb), 'UTF8')), 'hex') as s`,
        [JSON.stringify(act.operation_input)]))[0].s);
      expect(r.statement).toContain(`${GOD_STATEMENT_SUBJECT_TEXT.installation}${act.subject_sha256}`);
      expect(r.statement).not.toContain(GOD_INSTALLATION_ID);
      expect(GOD_RECORD_KIND_NAMES.installation).toBe("the installation");
      const a = await rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()]);
      expect(a).toMatchObject({ status: "applied", state: "applied", result: { status: "created", approver_id: approverP } });
      const [e] = await q<{ subject_kind: string; subject_id: string | null; operation: string }>(`select subject_kind, subject_id, operation from god_record where seq > $1`, [before]);
      expect(e).toEqual({ subject_kind: "installation", subject_id: null, operation: "create_project" });
      expect((await q<{ created_by: string }>(`select created_by from projects where id = $1`, [a.result.project_id]))[0].created_by).toBe(holder);
    });
  });
  it("an act on the installation not naming core:not_owner is refused by the guard at approval, nothing applied", async () => {
    await withRollback(db, async () => {
      const r = await proposeProject(["C-26"], "Without the code");
      expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()]))).toMatch(/\[core:not_owner\]/);
      expect(await actState(r.act_id)).toBe("proposed");
      expect((await q(`select 1 from projects where name = 'Without the code'`)).length).toBe(0);
    });
  });
  it("create_project's approver: a missing user is not a rule, a user not admitted is the admission rule, both 422 (review round 1, M2)", async () => {
    await withRollback(db, async () => {
      expect(await refused(() => rpc("create_project", ["No such approver", randomUUID(), U.stephen, rid()])))
        .toBe("ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist.");
      const waiting = randomUUID();
      await q(`insert into users (id, email) values ($1, $2)`, [waiting, `waiting.${waiting.slice(0, 8)}@example.test`]);
      expect(await refused(() => rpc("create_project", ["Approver waiting", waiting, U.stephen, rid()])))
        .toBe("ERR_UNPROCESSABLE: [core:not_admitted] Only an admitted person does this: the approver named is not admitted.");
      expect((await q(`select 1 from projects where name in ('No such approver', 'Approver waiting')`)).length).toBe(0);
    });
  });
  it("a proposal on the installation names its digest: none, or another, is refused and nothing is stored (review round 1, M1)", async () => {
    await withRollback(db, async () => {
      const args = JSON.stringify({ p_name: "No digest", p_approver: approverP });
      for (const digest of [null, "0".repeat(64)])
        expect(await refused(() => rpc("propose_god_act", ["create_project", JSON.stringify(["core:not_owner", "channel:approval_needs_session"]), GOD_INSTALLATION_KIND, GOD_INSTALLATION_ID, digest,
          args, null, null, holder, rid()]))).toMatch(/^ERR_STALE: \[god:subject_stale\] The subject fingerprint does not match/);
      expect((await q(`select 1 from god_acts where operation = 'create_project' and args->>'p_name' = 'No digest'`)).length).toBe(0);
    });
  });
  it("god_delete names a record: the installation and a scheduled job are refused at the proposal (review round 1, L2)", async () => {
    await withRollback(db, async () => {
      for (const [kind, id] of [[GOD_INSTALLATION_KIND, GOD_INSTALLATION_ID], ["job_route", "/api/v1/jobs/notices"]])
        expect(await refused(() => rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26"]), kind, id, "0".repeat(64), JSON.stringify({}), null, null, holder, rid()])))
          .toMatch(/^ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: the operation god_delete deletes a record; the installation and a scheduled job are no record/);
    });
  });
});

describe("the records an operation's effect depends on (DEC-385 S2)", () => {
  it("an act whose read record changes between proposal and approval goes stale, nothing run", async () => {
    await withRollback(db, async () => {
      await declareProbe();
      const target = await f.person("Target Person");
      const s = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
      const r = await rpc("propose_god_act", ["probe", JSON.stringify(["C-26"]), "users", holder, s, JSON.stringify({ p_target: target }), null, null, holder, rid()]);
      const [act] = await q<{ operation_input: { reads: Array<{ arg: string; kind: string; id: string; sha256: string }> } }>(`select operation_input from god_acts where id = $1`, [r.act_id]);
      expect(act.operation_input.reads).toEqual([{ arg: "p_target", kind: "users", id: target,
        sha256: (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [target]))[0].s }]);
      expect(r.statement).toContain(GOD_STATEMENT_SUBJECT_TEXT.reads);
      const before = await head();
      await q(`update users set display_name = 'Target Renamed' where id = $1`, [target]);
      expect(await rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()])).toMatchObject({ status: "stale", state: "stale", reason: "statement_stale" });
      expect(await head()).toBe(before);
    });
  });
});

describe("an open maintenance window (DEC-386, DEC-387)", () => {
  it("approval of an act not naming core:maintenance is refused with maintenance_guard's own refusal, the act left proposed; proposing and cancelling stay open", async () => {
    await withRollback(db, async () => {
      const r = await proposeProject(["core:not_owner"], "In the window");
      await openWindow();
      const before = await head();
      expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()]))).toMatch(MAINT);
      expect(await actState(r.act_id)).toBe("proposed"); expect(await head()).toBe(before);
      const p = await proposeProject(["core:not_owner"], "Proposed in the window");   // a proposal not applied at once stays open
      expect(p).toMatchObject({ status: "proposed" });
      expect(await rpc("cancel_god_act", [p.act_id, holder, rid()])).toMatchObject({ status: "cancelled" });
      await closeWindow();
      expect(await rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
    });
  });
  it("an act naming core:maintenance carries the code's fixed sentence, applies during the window, its statement unchanged by the window", async () => {
    await withRollback(db, async () => {
      const r = await proposeProject(["core:maintenance", "core:not_owner"], "Through the window");
      expect(r.statement).toContain(GOD_CORE_CODES.maintenance);
      await openWindow();
      const a = await rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()]);   // not stale: the window is not in the statement
      expect(a).toMatchObject({ status: "applied", result: { status: "created" } });
      // outside the act the window still refuses the same write
      expect(await refused(() => rpc("create_project", ["After the act", approverP, U.stephen, rid()]))).toMatch(MAINT);
      await closeWindow();
    });
  });
  it("approval of an act whose operation has no window check of its own is refused too: a GOD read and a run of a scheduled job (the audit of SDD-GOD-02, GO-9)", async () => {
    await withRollback(db, async () => {
      const subject = await f.person("Read Person"); const route = "/api/v1/cron/export";
      for (const [op, code, kind, id] of [["god_read", "C-26", "users", subject], ["run_job", "job:scheduler_only", "job_route", route]] as const) {
        const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, '{}'::jsonb)) as s`, [op, kind, id]);
        const r = await rpc("propose_god_act", [op, JSON.stringify([code]), kind, id, s, "{}", null, null, holder, rid()]);
        await openWindow(); const before = await head();
        expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()])), op).toMatch(MAINT);
        expect(await actState(r.act_id), op).toBe("proposed"); expect(await head(), op).toBe(before);
        await closeWindow();
        expect(await rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()]), op).toMatchObject({ status: "applied" });
      }
    });
  });
  it("an unattended identity's proposal, applied at once, is refused during the window unless it names core:maintenance", async () => {
    await withRollback(db, async () => {
      await declareProbe();
      const person = await f.person("Answering Person");
      const nightly = (await rpc("register_service_identity", ["Nightly Job", person, true, later(86_400_000), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
      await rpc("grant_god", [nightly, "Standing statement: the nightly job may run the probe.", U.stephen, rid(), "session"]);
      const s = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [person]))[0].s;
      const propose = (codes: string[]) => rpc("propose_god_act", ["probe", JSON.stringify(codes), "users", person, s, JSON.stringify({ p_target: person }), null, null, nightly, rid()]);
      await openWindow();
      const acts = Number((await q<{ n: number }>(`select count(*)::int as n from god_acts`))[0].n);
      expect(await refused(() => propose(["C-26"]))).toMatch(MAINT);
      expect(Number((await q<{ n: number }>(`select count(*)::int as n from god_acts`))[0].n)).toBe(acts);   // nothing stored
      expect(await propose(["C-26", "core:maintenance"])).toMatchObject({ status: "applied", result: { status: "probed" } });
      await closeWindow();
    });
  });
});

describe("an operation's status-form refusal inside an act (spec section 6 Applied; T-GOD02-04a review round 1, H4)", () => {
  it("is raised as its declared code before any entry: the act stays proposed, no entry is written and the record is unchanged", async () => {
    await withRollback(db, async () => {
      const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256)
        values ('H4 profile', 'cloud:anthropic', 'cloud', 'm-1', repeat('a', 64)) returning id`))[0].id;
      const args = JSON.stringify({ p_allowed: true, p_statement_sha256: null });
      const digest = (await q<{ d: string }>(`select god_act_subject_sha256('profiles', $1, god_operation_input('set_member_keys', $2::jsonb)) as d`, [profile, args]))[0].d;
      // the holder is a person holder, who decides for S (T-GOD03-10; D-083, REQ-KEY-02): set_member_keys answers {status: 'refused',
      // reason: 'core:statement_not_confirmed'} for an allow with no statement digest, which the act does not apply; the act names
      // another rule code and the session-only rule (REQ-CH-06, T-CH01-07), since one naming the code on this profile sets that refusal aside (T-GOD02-04b, tests/god_set_aside_core.test.ts)
      const r = await rpc("propose_god_act", ["set_member_keys", JSON.stringify(["C-26", "channel:approval_needs_session"]), "profiles", profile, digest, args, null, null, holder, rid()]);
      const before = await head();
      const [row] = await q(`select * from profiles where id = $1`, [profile]);
      expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, holder, rid()])))
        .toMatch(/^ERR_UNPROCESSABLE: \[core:statement_not_confirmed\] This is refused because members' own keys are allowed only once the statement/);
      expect(await actState(r.act_id)).toBe("proposed");
      expect(await head()).toBe(before);
      expect((await q(`select * from profiles where id = $1`, [profile]))[0]).toEqual(row);
    });
  });
});

describe("an override is a GOD act with the statement (REQ-J05-04; T-GOD02-04a review rounds 1, H1, 2, H-b, M-a, M-d, and 3, L3)", () => {
  /** A project whose approver holds GOD, and a ready revision of theirs: the override's subject. */
  async function overrideCase() {
    const p = await f.person("Override Holder");
    await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [p, U.stephen]);
    const { project, pkg } = await f.project(p);
    const rev = await f.revision(pkg, p);
    const digest = (await q<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [project]))[0].s;
    const propose = (codes: string[], rule: string, subjectId: string = project) => rpc("propose_god_act", ["record_override", JSON.stringify(codes), "projects", subjectId,
      digest, JSON.stringify({ p_rule: rule, p_subject_kind: "revision", p_subject_id: rev.id, p_subject_sha256: rev.sha, p_rationale: "by act" }), null, null, p, rid()]);
    const overrides = async () => Number((await q<{ n: string }>(`select count(*) as n from overrides where subject_id = $1`, [rev.id]))[0].n);
    return { p, project, rev, propose, overrides };
  }
  it("record_override called outside an applying act on its project is refused; proposed, nothing is recorded; approved, it is", async () => {
    await withRollback(db, async () => {
      const c = await overrideCase();
      expect(await refused(() => rpc("record_override", [c.project, "C-11", "revision", c.rev.id, c.rev.sha, "direct", c.p, rid()])))
        .toMatch(/^ERR_FORBIDDEN: \[god:statement_not_approved\] .*An override is recorded only by a GOD act on its project\.$/);
      const r = await c.propose(["C-11"], "C-11");
      expect(r).toMatchObject({ status: "proposed", statement: expect.any(String) });
      expect(await c.overrides()).toBe(0);
      const a = await rpc("approve_god_act", [r.act_id, r.statement_sha256, c.p, rid()]);
      expect(a).toMatchObject({ status: "applied", result: { status: "recorded", rule_id: "C-11", subject_id: c.rev.id } });
      expect((await q<{ e: string }>(`select operation as e from god_record where seq = $1`, [a.entry_seq]))[0].e).toBe("record_override");
    });
  });
  it("an override of a rule not among the act's codes is refused at the proposal (L3), and record_override's own gate refuses it too (M-a)", async () => {
    await withRollback(db, async () => {
      const c = await overrideCase();
      expect(await refused(() => c.propose(["C-11"], "C-12")))
        .toBe("ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule an override records is among the act's rule codes");
      const digest = (await q<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [c.project]))[0].s;
      expect(await refused(() => rpc("propose_god_act", ["record_override", JSON.stringify(["C-11"]), "projects", c.project, digest,
        JSON.stringify({ p_subject_kind: "revision", p_subject_id: c.rev.id, p_subject_sha256: c.rev.sha, p_rationale: "no rule" }), null, null, c.p, rid()])))
        .toBe("ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule an override records is among the act's rule codes");
      expect(await q(`select 1 from god_acts where holder = $1`, [c.p])).toHaveLength(0);
      // the proposal no longer lets such an act through; record_override's gate is kept: an act applying here for C-11 records no C-12
      const act = randomUUID();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, applying_txid, approved_by, request_id)
               values ($1, $2, 'fixture', 'record_override', array['C-11'], 'projects', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $5)`,
        [act, c.p, c.project, "0".repeat(64), rid()]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
      expect(await refused(() => rpc("record_override", [c.project, "C-12", "revision", c.rev.id, c.rev.sha, "fixture", c.p, rid()])))
        .toMatch(/^ERR_FORBIDDEN: \[god:statement_not_approved\] .*An override is recorded only by a GOD act on its project\.$/);
      await q(`select set_config('cyberos.god_act', '', true)`);
      expect(await c.overrides()).toBe(0);
    });
  });
  it("record_override's own closed list still refuses a declared code that is no overridable process rule (M-d)", async () => {
    await withRollback(db, async () => {
      const c = await overrideCase();
      const r = await c.propose(["core:not_owner"], "core:not_owner");   // a declared rule code, so the proposal stands
      expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, c.p, rid()])))
        .toBe("ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: rule core:not_owner is not an overridable process rule (C-32); an override act sets aside any other rule (REQ-J05-04)");
      expect(await actState(r.act_id)).toBe("proposed");
      expect(await c.overrides()).toBe(0);
    });
  });
  it("a record's id named in capitals is stored in its canonical form, so the act's gate, its entry and the screens' filters agree (H-b)", async () => {
    await withRollback(db, async () => {
      const c = await overrideCase();
      const r = await c.propose(["C-11"], "C-11", c.project.toUpperCase());
      expect(r.subject_id).toBe(c.project);
      expect((await q<{ s: string }>(`select subject_id as s from god_acts where id = $1`, [r.act_id]))[0].s).toBe(c.project);
      const a = await rpc("approve_god_act", [r.act_id, r.statement_sha256, c.p, rid()]);
      expect(a.result).toMatchObject({ status: "recorded" });
      expect((await q<{ s: string }>(`select subject_id as s from god_record where seq = $1`, [a.entry_seq]))[0].s).toBe(c.project);
    });
  });
});
