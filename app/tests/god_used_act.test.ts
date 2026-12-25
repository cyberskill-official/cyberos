// T-GOD03-02 (revision v0.30, R7, Q7 A; DEC-512, DEC-517; spec REQ-GOD-11, AC-89; migration 0201): the used GOD act that the call
// names. approve_god_act and create_direction_token take p_god_act. For a channel that is not a browser session, and for
// create_direction_token an expiry past 90 days, the function uses the named act once, by use_god_act, in its own transaction,
// and god_set_aside then sets the code aside once. The use needs an applied, unused act whose holder is the caller, that names
// the code, and whose subject is the call's own: the act to approve (kind god_acts), or the token's person (kind users) with
// the digest of the person, the operation and the expiry. An act of another subject, holder or code is refused
// `god:act_not_usable`, and the call changes nothing. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";
import { rid } from "./team-fixtures";
import { GOD_USED_ACT_OPERATIONS } from "@/domain/god";
import { CHANNEL_RULE_CODES } from "@/domain/channels";

let db: Db;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const DAY = 86_400_000;
const NOT_USABLE = /ERR_FORBIDDEN: \[god:act_not_usable\]/;
const NEEDS_SESSION = /ERR_FORBIDDEN: \[channel:approval_needs_session\]/;
const TOO_FAR = /ERR_UNPROCESSABLE: \[god:direction_expiry_too_far\]/;

/** Inside the test's transaction: an expected refusal, the transaction kept usable. */
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}

/** Declares the probe operation in this transaction only: an act on a person's record that waits for its approver. */
async function declareProbe() {
  await db.exec(`
    alter function god_operations() rename to god_operations_declared;
    create function god_operations() returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
    language sql stable set search_path = public as $f$
      select * from god_operations_declared()
      union all values ('probe', 'god_probe', 'users', 'p_user', null::text, 'none', 'Probes the dispatcher.', 'Nothing to undo.')
    $f$;
    create function god_probe(p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'user_id', p_user, 'actor', p_actor) $f$;`);
}

let identity: string;   // a directed identity that answers to the holder
const holder = () => U.demo;   // a person who holds GOD

/** The holder's act, proposed and then approved by the holder in the browser session: applied, unused. */
async function usedAct(operation: "approve_god_act" | "create_direction_token", codes: string[], kind: string, id: string, args: Record<string, unknown> = {}, by = holder()) {
  const d = await rpc("god_subject_digest", [kind, id, by, operation, JSON.stringify(args)]);
  const p = await rpc("propose_god_act", [operation, JSON.stringify(codes), kind, d.subject_id, d.subject_sha256, JSON.stringify(args), null, null, by, rid()]);
  expect(p).toMatchObject({ status: "proposed", state: "proposed" });
  const a = await rpc("approve_god_act", [p.act_id, p.statement_sha256, by, rid()]);
  expect(a).toMatchObject({ status: "applied", state: "applied" });
  return p.act_id as string;
}
const useState = async (act: string) => (await q<{ s: string }>(`select god_act_use_state(a) as s from god_acts a where a.id = $1`, [act]))[0].s;
/** A proposed probe act of the holder on the organization owner's record: it waits for the holder's approval. */
const probeAct = async () => {
  const d = await rpc("god_subject_digest", ["users", U.stephen, holder(), "probe", "{}"]);
  return rpc("propose_god_act", ["probe", JSON.stringify(["C-26"]), "users", U.stephen, d.subject_sha256, "{}", null, null, holder(), rid()]);
};

beforeAll(async () => {
  db = await open(); await seed(db);
  await rpc("grant_god", [U.demo, U.stephen, rid()]);
  await rpc("grant_god", [U.stephen, U.stephen, rid()]);
  identity = (await rpc("register_service_identity", ["Directed Agent", U.demo, false, later(DAY), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
}, 120_000);

describe("the used-act operations are declared once (DEC-248 clause 1)", () => {
  it("god_used_act_operations() is GOD_USED_ACT_OPERATIONS, and no declared operation has the same name", async () => {
    const rows = await q<{ name: string; fn: string | null; subject_kind: string; id_arg: string | null; change: string; effect: string; undo: string }>(
      `select name, fn, subject_kind, id_arg, change, effect, undo from god_used_act_operations() order by name`);
    expect(rows).toEqual(Object.entries(GOD_USED_ACT_OPERATIONS).map(([name, o]) => ({ name, fn: o.fn, subject_kind: o.subjectKind, id_arg: o.idArg,
      change: o.change, effect: o.effect, undo: o.undo })));
    expect((await q(`select 1 from god_operations() o join god_used_act_operations() u using (name)`)).length).toBe(0);
  });
  it("paired_not_god is no rule code: no act names it, and god_rule_texts() has no text for it (revision v0.30, Q7 (ii))", async () => {
    expect(CHANNEL_RULE_CODES).not.toContain("paired_not_god");
    expect(await q(`select 1 from god_rule_texts() where code = 'channel:paired_not_god'`)).toEqual([]);
  });
});

describe("approve_god_act with a used act (REQ-GOD-11; ADR-017 point 4)", () => {
  it("a bearer's approval with no act is refused approval_needs_session; with the holder's act on that act it applies, the act used once", async () => {
    await withRollback(db, async () => {
      await declareProbe();
      const p = await probeAct();
      expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, holder(), rid(), null, "paired"]))).toMatch(NEEDS_SESSION);
      const act = await usedAct("approve_god_act", ["channel:approval_needs_session"], "god_acts", p.act_id);
      expect(await useState(act)).toBe("unused");
      const a = await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder(), rid(), act, "paired"]);
      expect(a).toMatchObject({ status: "applied", state: "applied", result: { status: "probed", user_id: U.stephen } });
      expect(await useState(act)).toBe("used");
      // the setting does not outlive the guard: the set-aside counts once in the transaction
      expect((await q<{ s: string }>(`select coalesce(current_setting('cyberos.god_used_act', true), '') as s`))[0].s).toBe("");
      // used once: a second approval with it is refused at the use
      const p2 = await probeAct();
      expect(await refused(() => rpc("approve_god_act", [p2.act_id, p2.statement_sha256, holder(), rid(), act, "paired"]))).toMatch(NOT_USABLE);
    });
  });
  it("an act of another subject, holder or code is refused act_not_usable; the act to approve stays proposed and the act unused", async () => {
    await withRollback(db, async () => {
      await declareProbe();
      const p = await probeAct(), other = await probeAct();
      const ofOther = await usedAct("approve_god_act", ["channel:approval_needs_session"], "god_acts", other.act_id);
      const ofS = await usedAct("approve_god_act", ["channel:approval_needs_session"], "god_acts", p.act_id, {}, U.stephen);
      const noCode = await usedAct("approve_god_act", ["core:maintenance"], "god_acts", p.act_id);
      for (const act of [ofOther, ofS, noCode])
        expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, holder(), rid(), act, "paired"])), act).toMatch(NOT_USABLE);
      expect((await q<{ state: string }>(`select state from god_acts where id = $1`, [p.act_id]))[0].state).toBe("proposed");
      for (const act of [ofOther, ofS, noCode]) expect(await useState(act)).toBe("unused");
      // an act of create_direction_token is of another operation: it does not let an approval through
      const token = await usedAct("create_direction_token", ["channel:approval_needs_session"], "users", holder(), { p_expires_at: later(DAY) });
      expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, holder(), rid(), token, "paired"]))).toMatch(NOT_USABLE);
    });
  });
  it("in the browser session the act is not used: the approval needs no act", async () => {
    await withRollback(db, async () => {
      await declareProbe();
      const p = await probeAct();
      const act = await usedAct("approve_god_act", ["channel:approval_needs_session"], "god_acts", p.act_id);
      expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder(), rid(), act, "session"])).toMatchObject({ status: "applied" });
      expect(await useState(act)).toBe("unused");
    });
  });
});

describe("create_direction_token with a used act (REQ-GOD-11, REQ-GOD-09)", () => {
  it("an expiry past 90 days is refused without an act; the holder's act with that expiry sets it aside once", async () => {
    await withRollback(db, async () => {
      const far = later(120 * DAY);
      expect(await refused(() => rpc("create_direction_token", [identity, "s-1", far, sha("t1"), holder(), rid()]))).toMatch(TOO_FAR);
      const act = await usedAct("create_direction_token", ["god:direction_expiry_too_far"], "users", holder(), { p_expires_at: far });
      const r = await rpc("create_direction_token", [identity, "s-1", far, sha("t1"), holder(), rid(), act]);
      expect(r).toMatchObject({ status: "created", identity_id: identity });
      expect(new Date(r.expires_at).getTime()).toBe(new Date(far).getTime());
      expect(await useState(act)).toBe("used");
      expect(await refused(() => rpc("create_direction_token", [identity, "s-2", far, sha("t2"), holder(), rid(), act]))).toMatch(NOT_USABLE);
    });
  });
  it("a bearer's token with the act naming approval_needs_session is made; an act of another expiry, holder or code is refused", async () => {
    await withRollback(db, async () => {
      const soon = later(DAY), far = later(120 * DAY);
      expect(await refused(() => rpc("create_direction_token", [identity, "s-3", soon, sha("t3"), holder(), rid(), null, "paired"]))).toMatch(NEEDS_SESSION);
      const otherExpiry = await usedAct("create_direction_token", ["channel:approval_needs_session"], "users", holder(), { p_expires_at: later(2 * DAY) });
      expect(await refused(() => rpc("create_direction_token", [identity, "s-3", soon, sha("t3"), holder(), rid(), otherExpiry, "paired"]))).toMatch(NOT_USABLE);
      const ofS = await usedAct("create_direction_token", ["channel:approval_needs_session"], "users", U.stephen, { p_expires_at: soon }, U.stephen);
      expect(await refused(() => rpc("create_direction_token", [identity, "s-3", soon, sha("t3"), holder(), rid(), ofS, "paired"]))).toMatch(NOT_USABLE);
      // the act names the 90-day code only: the bearer is still refused, and the act stays unused (the call changes nothing)
      const farOnly = await usedAct("create_direction_token", ["god:direction_expiry_too_far"], "users", holder(), { p_expires_at: soon });
      expect(await refused(() => rpc("create_direction_token", [identity, "s-3", soon, sha("t3"), holder(), rid(), farOnly, "paired"]))).toMatch(NEEDS_SESSION);
      expect(await useState(farOnly)).toBe("unused");
      // the act names the channel code only: an expiry past 90 days is still refused
      const chanOnly = await usedAct("create_direction_token", ["channel:approval_needs_session"], "users", holder(), { p_expires_at: far });
      expect(await refused(() => rpc("create_direction_token", [identity, "s-3", far, sha("t3"), holder(), rid(), chanOnly, "paired"]))).toMatch(TOO_FAR);
      const act = await usedAct("create_direction_token", ["channel:approval_needs_session"], "users", holder(), { p_expires_at: soon });
      expect(await rpc("create_direction_token", [identity, "s-3", soon, sha("t3"), holder(), rid(), act, "paired"])).toMatchObject({ status: "created" });
      expect(await useState(act)).toBe("used");
    });
  });
  it("a proposal of create_direction_token names a valid expiry and nothing else; approve_god_act takes no argument", async () => {
    await withRollback(db, async () => {
      // no expiry: no digest
      expect(await refused(() => rpc("god_subject_digest", ["users", holder(), holder(), "create_direction_token", "{}"]))).toMatch(/core:record_missing/);
      const s = (await rpc("god_subject_digest", ["users", holder(), holder(), "create_direction_token", JSON.stringify({ p_expires_at: later(DAY) })])).subject_sha256;
      for (const args of [{}, { p_expires_at: "not a time" }, { p_expires_at: later(DAY), p_identity: identity }])
        expect(await refused(() => rpc("propose_god_act", ["create_direction_token", JSON.stringify(["god:direction_expiry_too_far"]), "users", holder(), s, JSON.stringify(args), null, null, holder(), rid()])))
          .toMatch(/\[core:input_shape\]/);
      await declareProbe();
      const p = await probeAct();
      const ds = (await rpc("god_subject_digest", ["god_acts", p.act_id, holder(), "approve_god_act", "{}"])).subject_sha256;
      expect(await refused(() => rpc("propose_god_act", ["approve_god_act", JSON.stringify(["channel:approval_needs_session"]), "god_acts", p.act_id, ds, JSON.stringify({ p_statement_sha256: "x" }), null, null, holder(), rid()])))
        .toMatch(/\[core:input_shape\]/);
    });
  });
  // tasks v0.44: approval_needs_session of revoke_direction_token is set aside by the act that runs it, not by a used act
  it("a GOD act that runs revoke_direction_token sets its channel refusal aside; a bearer's own call is refused, and the token stays valid", async () => {
    await withRollback(db, async () => {
      const t = (await rpc("create_direction_token", [identity, "s-9", later(DAY), sha("t9"), U.stephen, rid()])).token_id as string;
      const state9 = async () => (await q<{ s: string }>(`select direction_token_state($1) as s`, [t]))[0].s;
      expect(await refused(() => rpc("revoke_direction_token", [t, U.stephen, rid(), "paired"]))).toMatch(NEEDS_SESSION);
      expect(await state9()).toBe("valid");
      const d = await rpc("god_subject_digest", ["god_direction_tokens", t, holder(), "revoke_direction_token", "{}"]);
      const p = await rpc("propose_god_act", ["revoke_direction_token", JSON.stringify(["channel:approval_needs_session", "god:not_token_revoker"]), "god_direction_tokens", t,
        d.subject_sha256, "{}", null, null, holder(), rid()]);
      expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder(), rid()])).toMatchObject({ status: "applied", result: { status: "revoked", token_id: t } });
      expect(await state9()).toBe("revoked");
    });
  });
  // the review of 50bfeead3, M-2: the helpers of revision v0.30 run only inside the functions that call them. No role runs them.
  it("the new helpers of migrations 0201, 0202 and 0205 have no EXECUTE for anon, authenticated or service_role", async () => {
    const fns = ["god_used_act_operations()", "god_act_operations()", "god_direction_token_subject_sha256(uuid, text)",
      "handover_keeps_owner_recovery()", "god_entry_approver(uuid)"];
    for (const fn of fns)
      expect([fn, await q(`select has_function_privilege(r, $1, 'execute') as x from unnest(array['anon', 'authenticated', 'service_role']) r`, [fn])])
        .toEqual([fn, [{ x: false }, { x: false }, { x: false }]]);
  });
});
