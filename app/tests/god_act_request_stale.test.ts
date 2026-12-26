// The state audit of GOD, M-2 (revision v0.48 item H; REQ-INB-03; ADR-019 point 3; DEC-248 clause 2; migration god_act_request_stale): a
// request for a GOD act that nobody can approve now reads stale in the inbox, in the waiting count of the email and in the request's
// own answers, as My work does. Nothing is stored, so the request waits again when the act can be approved again.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { withSessionCode } from "./_session_code";
import { open, seed, U, withRollback, type Db } from "./db";
let db: Db; let holder: string; let director: string; let agent: string;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const rid = () => randomUUID(); const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const person = async (name: string) => { const id = rid(); await q(`insert into users (id, email, display_name, admitted_at, admitted_by) values ($1, $2, $3, now(), $4)`, [id, `${id.slice(0, 8)}@example.test`, name, U.stephen]); return id; };
const raise = async (act: string) => (await rpc("raise_request", ["god_act", null, JSON.stringify({ act }), "Why.", "It runs.", "It does not run.", agent, rid()])).request.id as string;
const propose = async (who: string, direction: [string, string] | [null, null] = [null, null], display = "New name", target = holder) => {
  const args = JSON.stringify({ p_fields: { display_name: display } });
  const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256('god_change', 'users', $1, god_operation_input('god_change', $2::jsonb, $1)) as s`, [target, args]);
  return rpc("propose_god_act", ["god_change", JSON.stringify(await withSessionCode(q, "god_change", ["god:not_owner"], "users", target, JSON.parse(args), who)), "users", target, s, args, ...direction, who, rid()]);
};
/** What each place says of the request: the state, the code, the inbox and the count of the person who approves, My work, and the stored state. */
const seen = async (id: string, act: string, who: string) => {
  const [r] = await q<{ state: string; code: string | null; stored: string }>(`select request_state(r) as state, request_stale_code(r) as code, r.state as stored from approval_requests r where id = $1`, [id]);
  const inbox = ((await rpc("requests_view", [who])).inbox as { id: string; state: string }[]).find((x) => x.id === id)?.state;
  const work = (await q<{ n: boolean }>(`select god_act_awaits(a, $2) as n from god_acts a where id = $1`, [act, who]))[0].n;
  return { ...r, inbox, count: await rpc("requests_waiting", [who]), work };
};
const WAITS = { state: "pending", code: null, stored: "pending", inbox: "pending", count: 1, work: true };
const STALE = { state: "stale", code: "agent:request_stale", stored: "pending", inbox: "stale", count: 0, work: false };
const directed = async () => {
  const token = sha(rid()); const t = (await rpc("create_direction_token", [agent, "session-1", later(3_600_000), token, director, rid()])).token_id as string;
  const a = await propose(agent, [token, "session-1"]); return { t, act: a.act_id as string, id: await raise(a.act_id) };
};

beforeAll(async () => {
  db = await open(); await seed(db); holder = await person("Holder Person"); director = await person("Director Person"); await rpc("grant_god", [holder, U.stephen, rid()]);
  agent = (await rpc("register_service_identity", ["Agent", director, false, "agent", later(86_400_000), sha(rid()), U.stephen, rid(), "session"])).identity_id;
  await rpc("grant_god", [agent, "The agent may act.", U.stephen, rid(), "session"]);
}, 120_000);

describe("a request for a GOD act that nobody can approve now", () => {
  it("the token is revoked: stale in each place", () => withRollback(db, async () => {
    const { t, act, id } = await directed(); expect(await seen(id, act, director)).toEqual(WAITS);
    await rpc("revoke_direction_token", [t, director, rid()]); expect(await seen(id, act, director)).toEqual(STALE);
  }));
  it("the holding changed: stale in each place", () => withRollback(db, async () => {
    const { act, id } = await directed(); await rpc("revoke_god", [agent, U.stephen, rid()]); expect(await seen(id, act, director)).toEqual(STALE);
  }));
  it("an input holds a secret value: stale in each place", () => withRollback(db, async () => {
    const { act, id } = await directed();
    await q(`alter table god_acts disable trigger user`); await q(`update god_acts set subject_kind = 'provider_keys', args = '{"p_fields":{"ciphertext":"x"}}' where id = $1`, [act]); await q(`alter table god_acts enable trigger user`);
    expect((await q<{ s: string }>(`select god_act_approval_state(a, $2) as s from god_acts a where id = $1`, [act, director]))[0].s).toBe("secret_in_input");
    expect((await seen(id, act, director)).count).toBe(0);
  }));
  it("another person answers for the agent, and later the first one again: the request waits again, also after a decline and a withdrawal that changed nothing", () => withRollback(db, async () => {
    const { act, id } = await directed(); await rpc("set_answerable_person", [agent, holder, U.stephen, rid()]); expect(await seen(id, act, director)).toEqual(STALE);
    expect(await rpc("decline_request", [id, director, rid()])).toMatchObject({ status: "unchanged", request: { state: "stale", stale_code: "agent:request_stale" } });
    expect(await rpc("withdraw_request", [id, agent, rid()])).toMatchObject({ status: "unchanged", request: { state: "stale" } });
    expect(await seen(id, act, director)).toEqual(STALE);
    await rpc("set_answerable_person", [agent, director, U.stephen, rid()]); expect(await seen(id, act, director)).toEqual(WAITS);
    expect(await rpc("decline_request", [id, director, rid()])).toMatchObject({ status: "declined" });
  }));
  it("a cause that does not end is stored as before: the raiser can no longer raise it", () => withRollback(db, async () => {
    const { t, id } = await directed(); await rpc("revoke_direction_token", [t, director, rid()]);
    await q(`alter table service_credentials disable trigger user`); await q(`update service_credentials set ended_at = now() where identity = $1`, [agent]);
    expect(await rpc("decline_request", [id, director, rid()])).toMatchObject({ status: "unchanged", request: { state: "stale" } });
    expect(await q(`select state from approval_requests where id = $1`, [id])).toEqual([{ state: "stale" }]);
  }));
  it("an act that ended keeps its own outcome", () => withRollback(db, async () => {
    const { t, act, id } = await directed(); await rpc("revoke_direction_token", [t, director, rid()]); await rpc("cancel_god_act", [act, director, rid()]);
    expect((await seen(id, act, director)).state).toBe("declined");
  }));
});
