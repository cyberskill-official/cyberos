// T-AGT01-01 deciding evidence, the routes (plan §6 row AGT-01; spec SPEC v0.23 §31 REQ-AGT-01, REQ-AGT-02, AC-AGT-01; ADR-019
// point 1): S adds an agent account to a project through the members route. The agent account then works there by its credential,
// `Authorization: Bearer cyos_svc_...`, and every act it makes is recorded under it. It is refused on another project. With its
// credential, the routes of correct_god_entry, set_answerable_person and revoke_direction_token refuse it and change nothing (AC-96,
// AC-97, AC-99, the agent account's part). The request reader of T-CH01-01 refuses the bearer on these approval routes by the
// declared code, 403 `channel:approval_needs_session`. The functions refuse the channel agent too: approval_needs_session, or
// god:session_only for S's acts.
// Security-sensitive (key handling, sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { vi } from "vitest";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { credentialDigest, newCredential } from "@/domain/identities";
import { AGENT_CODES } from "@/domain/agents";
import { GOD_INSTALLATION_ID, GOD_INSTALLATION_KIND } from "@/domain/god";
vi.mock("@/db/server", () => serverMock());
import { POST as addMember } from "@/app/api/v1/projects/[projectId]/members/route";
import { POST as createDraft } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as setAnswerable } from "@/app/api/v1/admin/identities/[identityId]/answerable/route";
import { POST as revokeToken } from "@/app/api/v1/god/direction-tokens/[tokenId]/revocation/route";
import { POST as correct } from "@/app/api/v1/god/record/corrections/route";

const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const bearer = (credential: string) => ({ authorization: `Bearer ${credential}` });
/** A call as the agent account: no session, its credential on the request. */
async function asAgent<T>(call: () => Promise<T>): Promise<T> {
  as(null);
  try { return await call(); } finally { as(U.stephen); }
}

let agent: { id: string; credential: string };
let other: string;

beforeAll(async () => {
  await boot();
  const credential = newCredential();
  const r = await rpc("register_service_identity", ["Synthetic agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  agent = { id: r.identity_id, credential };
  other = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen]))[0].id;
});

describe("S adds the agent account; it works on its project under its own name (AC-AGT-01)", () => {
  it("S adds it through the members route: 201 added, then 200 unchanged", async () => {
    as(U.stephen);
    const url = `/api/v1/projects/${state.project}/members`;
    const r = await res(addMember(post(url, { userId: agent.id, requestId: randomUUID() }), ctx({ projectId: state.project })));
    expect(r).toMatchObject({ status: 201, body: { status: "added", user_id: agent.id } });
    const again = await res(addMember(post(url, { userId: agent.id, requestId: randomUUID() }), ctx({ projectId: state.project })));
    expect(again).toMatchObject({ status: 200, body: { status: "unchanged" } });
  });
  it("with its credential it creates a draft on its project, recorded under it", async () => {
    const url = `/api/v1/projects/${state.project}/drafts`;
    const r = await asAgent(() => res(createDraft(post(url, { title: "Agent draft", requestId: randomUUID() }, bearer(agent.credential)), ctx({ projectId: state.project }))));
    expect(r.status).toBe(201);
    const [row] = await q<{ created_by: string }>(`select created_by from drafts where title = 'Agent draft'`);
    expect(row.created_by).toBe(agent.id);
  });
  it("it is refused on a project it is not a member of: 404, nothing written", async () => {
    const url = `/api/v1/projects/${other}/drafts`;
    const r = await asAgent(() => res(createDraft(post(url, { title: "Elsewhere draft", requestId: randomUUID() }, bearer(agent.credential)), ctx({ projectId: other }))));
    expect(r.status).toBe(404);
    expect(await q(`select 1 from drafts where title = 'Elsewhere draft'`)).toHaveLength(0);
  });
  it("it adds no member: an agent account is never the approver", async () => {
    const url = `/api/v1/projects/${state.project}/members`;
    const r = await asAgent(() => res(addMember(post(url, { userId: U.outsider, requestId: randomUUID() }, bearer(agent.credential)), ctx({ projectId: state.project }))));
    expect(r.status).toBe(403);
    expect(await q(`select 1 from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [state.project, U.outsider])).toHaveLength(0);
  });
});

describe("S cannot register an agent account that runs unattended (revision v0.27.4, DEC-459 (4); AC-AGT-01)", () => {
  it("purpose agent with unattended true: 403 agent:agent_unattended, no identity written; purpose job unattended and agent attended pass", async () => {
    const before = (await q<{ n: number }>(`select count(*)::int as n from service_identities`))[0].n;
    await expect(rpc("register_service_identity", ["Unattended agent", U.stephen, true, "agent", later(), credentialDigest(newCredential()), U.stephen, randomUUID(), "session"]))
      .rejects.toThrow(`[agent:agent_unattended] ${AGENT_CODES.agent_unattended}`);
    expect((await q<{ n: number }>(`select count(*)::int as n from service_identities`))[0].n).toBe(before);
    const job = await rpc("register_service_identity", ["Unattended job", U.stephen, true, "job", later(), credentialDigest(newCredential()), U.stephen, randomUUID(), "session"]);
    expect(job).toMatchObject({ purpose: "job" });
    const [row] = await q<{ unattended: boolean }>(`select unattended from service_identities where user_id = $1`, [job.identity_id]);
    expect(row.unattended).toBe(true);
    const attended = await rpc("register_service_identity", ["Attended agent", U.stephen, false, "agent", later(), credentialDigest(newCredential()), U.stephen, randomUUID(), "session"]);
    expect(attended).toMatchObject({ purpose: "agent" });
    expect((await q<{ unattended: boolean }>(`select unattended from service_identities where user_id = $1`, [attended.identity_id]))[0].unattended).toBe(false);
  });
  it("a GOD act of S that names agent:agent_unattended registers an unattended agent account (revision v0.27.4 Q1 A)", async () => {
    const args = JSON.stringify({ p_name: "Unattended agent by act", p_answerable: U.stephen, p_unattended: true, p_purpose: "agent",
      p_expires_at: later(), p_credential_sha256: credentialDigest(newCredential()) });
    const digest = (await q<{ d: string }>(`select god_act_subject_sha256($1, $2, god_operation_input('register_service_identity', $3::jsonb)) as d`,
      [GOD_INSTALLATION_KIND, GOD_INSTALLATION_ID, args]))[0].d;
    // register_service_identity is a session-only act, so its GOD act names channel:approval_needs_session too (revision v0.27.1)
    const act = await rpc("propose_god_act", ["register_service_identity", JSON.stringify(["agent:agent_unattended", "channel:approval_needs_session"]),
      GOD_INSTALLATION_KIND, GOD_INSTALLATION_ID, digest, args, null, null, U.stephen, randomUUID()]);
    const a = await rpc("approve_god_act", [act.act_id, act.statement_sha256, U.stephen, randomUUID()]);
    expect(a).toMatchObject({ status: "applied", result: { purpose: "agent" } });
    const [row] = await q<{ unattended: boolean; purpose: string }>(`select unattended, purpose from service_identities where user_id = $1`, [a.result.identity_id]);
    expect(row).toEqual({ unattended: true, purpose: "agent" });
  });
});

describe("the session-only acts of S refuse the agent account's credential (AC-96, AC-97, AC-99)", () => {
  it("set_answerable_person: refused, the answerable person unchanged (AC-97)", async () => {
    const url = `/api/v1/admin/identities/${agent.id}/answerable`;
    const r = await asAgent(() => res(setAnswerable(post(url, { personId: U.demo, requestId: randomUUID() }, bearer(agent.credential)), ctx({ identityId: agent.id }))));
    expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    expect((await q<{ a: string }>(`select answerable_user_id as a from service_identities where user_id = $1`, [agent.id]))[0].a).toBe(U.stephen);
  });
  it("revoke_direction_token: refused, the token not revoked (AC-99)", async () => {
    const t = `cyos_dir_${randomUUID()}`;
    const token = await rpc("create_direction_token", [agent.id, "session-agt", new Date(Date.now() + 60_000).toISOString(), sha(t), U.stephen, randomUUID()]);
    const url = `/api/v1/god/direction-tokens/${token.token_id}/revocation`;
    const r = await asAgent(() => res(revokeToken(post(url, { requestId: randomUUID() }, bearer(agent.credential)), ctx({ tokenId: token.token_id }))));
    expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    expect((await q<{ revoked_at: string | null }>(`select revoked_at from god_direction_tokens where id = $1`, [token.token_id]))[0].revoked_at).toBeNull();
  });
  it("correct_god_entry: refused, no entry appended (AC-96)", async () => {
    const before = (await q<{ n: number }>(`select count(*)::int as n from god_record`))[0].n;
    const r = await asAgent(() => res(correct(post("/api/v1/god/record/corrections", { seq: 1, reason: "agent correction", requestId: randomUUID() }, bearer(agent.credential)))));
    expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    expect((await q<{ n: number }>(`select count(*)::int as n from god_record`))[0].n).toBe(before);
  });
  it("the functions refuse the channel agent by the declared code, also without the route", async () => {
    const tok = await rpc("create_direction_token", [agent.id, "session-agt2", new Date(Date.now() + 60_000).toISOString(), sha(`cyos_dir_${randomUUID()}`), U.stephen, randomUUID()]);
    const refused = async (sql: string, args: unknown[]) => {
      try { await q(sql, args); return "no refusal"; } catch (e) { return /\[([a-z_]+:[a-z_]+)\]/.exec((e as Error).message)?.[1]; }
    };
    expect(await refused(`select revoke_direction_token($1, $2, $3, 'agent')`, [tok.token_id, agent.id, randomUUID()])).toBe("channel:approval_needs_session");
    expect(await refused(`select set_answerable_person($1, $2, $3, $4, 'agent')`, [agent.id, U.demo, agent.id, randomUUID()])).toBe("god:session_only");
    expect(await refused(`select correct_god_entry(1, 'agent correction', '{}'::jsonb, $1, $2, 'agent')`, [agent.id, randomUUID()])).toBe("god:session_only");
    expect(await refused(`select register_service_identity('Second agent', $1, false, 'agent', $2, $3, $1, $4, 'agent')`,
      [U.stephen, later(), sha("second-agent"), randomUUID()])).toBe("channel:approval_needs_session");
  });
});
