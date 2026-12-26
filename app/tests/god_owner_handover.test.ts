// T-GOD02-15 deciding evidence (REQ-GOD-01, REQ-DIST-14; AC-109; plan section 6 row 109; migration god_outgoing_owner). A handover
// makes no GOD holding for an outgoing owner who may not hold GOD: a person who is not admitted, or an identity that is retired.
// The handover goes through, and its answer and its decision row name the cause. Security-sensitive: who holds GOD.
import { createHash, randomUUID } from "node:crypto";
import { withSessionCode } from "./_session_code";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NO_HOLDING_CAUSES } from "@/domain/membership";
import { GOD_CODES } from "@/domain/god";
import { open, seed, U, withRollback, type Db } from "./db";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const rid = () => randomUUID(); const sha = (t: string) => createHash("sha256").update(t).digest("hex");
let db: Db; const accounts: string[] = [];
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args))[0].r;

beforeAll(async () => {
  db = await open(); await seed(db);
  if (!REMOTE) await db.exec(`create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
      is_anonymous boolean not null default false, role text default 'authenticated', encrypted_password text);
    create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
      user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`);
});
afterAll(async () => { if (REMOTE && accounts.length) await q(`delete from auth.users where id = any($1::uuid[])`, [accounts]); await db.close?.(); });

/** An admitted person with a verified Google identity. */
async function person() {
  const id = rid(), email = `p.${id.slice(0, 8)}@outgoing.example.test`; accounts.push(id);
  await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
  await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
  await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, email]);
  return id;
}
const identity = async () => (await rpc("register_service_identity", [`agent ${rid().slice(0, 8)}`, U.stephen, false, new Date(Date.now() + 864e5).toISOString(), sha(rid()), U.stephen, rid()])).identity_id as string;
/** A holder of GOD who is not S. */
async function holder() { const id = await person(); await rpc("grant_god", [id, U.stephen, rid()]); return id; }
const OWNER_CODES = ["god:not_owner", "channel:approval_needs_session"];
async function act(actor: string, op: string, codes: string[], kind: string, id: string, args: object = {}) {
  const a = JSON.stringify(args);
  const [{ d }] = await q<{ d: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as d`, [op, kind, id, a]);
  const p = await rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, actor)), kind, id, d, a, null, null, actor, rid()]);
  return rpc("approve_god_act", [p.act_id, p.statement_sha256, actor, rid()]);
}
/** The two ways of a handover: by S as an ordinary act, and by a holder who is not S as a GOD act. */
const ways = {
  "by S": (_: string, s: string, to: string) => rpc("hand_over_org_admin", [to, s, rid()]),
  "by a GOD act": async (h: string, _: string, to: string) => {
    const r = await act(h, "hand_over_org_admin", OWNER_CODES, "users", to); expect(r).toMatchObject({ status: "applied" }); return r.result;
  },
};
const holds = async (u: string) => rpc("is_current_god", [u]);
const rows = (u: string) => q(`select 1 from god_holders where user_id = $1 and effective_to is null`, [u]);
const grants = (u: string) => q(`select seq from god_record where entry_kind = 'grant' and holder_id = $1`, [u]);
const cause = async (decision: string) => (await q<{ c: string | null }>(`select no_holding_cause as c from installation_decisions where id = $1`, [decision]))[0].c;

describe("the holding of an outgoing owner (AC-109)", () => {
  for (const [how, handOver] of Object.entries(ways)) {
    it(`${how}: an owner who is not admitted gets no holding, the cause is named, and a later admission gives no GOD`, async () => {
      await withRollback(db, async () => {
        const h = await holder(), next = await person();
        await q(`update users set admitted_at = null where id = $1`, [U.stephen]);
        const before = (await grants(U.stephen)).length;
        const r = await handOver(h, U.stephen, next);
        expect(r).toMatchObject({ status: "moved", from_user_id: U.stephen, to_user_id: next, no_holding_cause: "god:holder_not_admitted" });
        expect(await cause(r.decision_id)).toBe("god:holder_not_admitted");
        expect(await rows(U.stephen)).toEqual([]); expect(await grants(U.stephen)).toHaveLength(before);
        expect(await holds(next)).toBe(true); expect(await holds(U.stephen)).toBe(false);
        expect(await rpc("admit_user", [U.stephen, "approver.synthetic@example.test", next, rid()])).toMatchObject({ status: "admitted" });
        expect(await holds(U.stephen)).toBe(false);
        // a grant is the way to get GOD again
        expect(await rpc("grant_god", [U.stephen, next, rid()])).toMatchObject({ status: "granted" }); expect(await holds(U.stephen)).toBe(true);
      });
    });
    if (how === "by a GOD act") it("the statement of a handover act says who keeps no GOD, so the approver approves the effect that comes (REQ-GOD-04)", async () => {
      await withRollback(db, async () => {
        const h = await holder(), next = await person();
        const [{ d }] = await q<{ d: string }>(`select god_act_subject_sha256('hand_over_org_admin', 'users', $1, god_operation_input('hand_over_org_admin', '{}'::jsonb, $1)) as d`, [next]);
        const p = await rpc("propose_god_act", ["hand_over_org_admin", JSON.stringify(OWNER_CODES), "users", next, d, "{}", null, null, h, rid()]);
        expect(p.statement).toContain("The outgoing owner keeps GOD as a holder until it is revoked. An outgoing owner who is not admitted, or who is a retired agent or service identity, keeps none.");
      });
    });
    it(`${how}: a retired identity gets no holding, the cause is named`, async () => {
      await withRollback(db, async () => {
        const h = await holder(), next = await person(), id = await identity();
        expect(await act(h, "hand_over_org_admin", OWNER_CODES, "users", id)).toMatchObject({ status: "applied" });
        await q(`update service_identities set retired_at = now(), retired_by = $2 where user_id = $1`, [id, h]);
        const r = await handOver(h, id, next);
        expect(r).toMatchObject({ status: "moved", from_user_id: id, to_user_id: next, no_holding_cause: "god:identity_retired" });
        expect(await cause(r.decision_id)).toBe("god:identity_retired");
        expect(await rows(id)).toEqual([]); expect(await holds(next)).toBe(true); expect(await holds(id)).toBe(false);
      });
    });
    it(`${how}: an admitted owner keeps the holding, and no cause is named`, async () => {
      await withRollback(db, async () => {
        const h = await holder(), next = await person();
        const r = await handOver(h, U.stephen, next);
        expect(r.status).toBe("moved"); expect(r).not.toHaveProperty("no_holding_cause"); expect(await cause(r.decision_id)).toBeNull();
        expect(await rows(U.stephen)).toHaveLength(1); expect(await holds(U.stephen)).toBe(true);
      });
    });
    it(`${how}: an identity that is not retired and has no standing statement is still refused, and stays S`, async () => {
      await withRollback(db, async () => {
        const h = await holder(), next = await person(), id = await identity();
        await act(h, "hand_over_org_admin", OWNER_CODES, "users", id);
        await db.query("savepoint s");
        await expect(handOver(h, id, next)).rejects.toThrow("[god:standing_statement_missing]");
        await db.query("rollback to savepoint s");
        expect(await q(`select user_id from org_admins where effective_to is null`)).toEqual([{ user_id: id }]);
      });
    });
  }
  it("an owner whose holding as S was revoked before gets no holding for that reason, so no cause is named", async () => {
    await withRollback(db, async () => {
      const h = await holder(), next = await person();
      await act(h, "revoke_god", ["god:not_owner", "god:session_only"], "users", U.stephen);
      await q(`update users set admitted_at = null where id = $1`, [U.stephen]);
      const r = await ways["by S"](h, U.stephen, next);
      expect(r).toMatchObject({ status: "moved" }); expect(r).not.toHaveProperty("no_holding_cause"); expect(await rows(U.stephen)).toEqual([]);
    });
  });
  it("the causes are declared one time, each a declared code, and only a handover's decision can have one", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'installation_decisions_no_holding_cause_check'`))[0].d;
    expect([...def.matchAll(/'(god:[a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual([...NO_HOLDING_CAUSES].sort());
    for (const c of NO_HOLDING_CAUSES) expect(Object.keys(GOD_CODES)).toContain(c.slice(4));
    await withRollback(db, async () => {
      await expect(q(`insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user, no_holding_cause) values ('admission-ended', $1, 'x@outgoing.example.test', $2, 'x', $1, 'god:identity_retired')`,
        [U.stephen, rid()])).rejects.toThrow(/installation_decisions_no_holding_cause_check/);
    });
  });
});
