// T-GOD02-05 deciding evidence, the identity's queued inference and the directed read act (spec section 26 AC-GOD-04, the identity's
// queued inference part, and AC-GOD-02, read part; plan section 24 rows GOD-02 and GOD-01 as changed; ADR-016 points 1a and 4;
// revision v0.26.2, DEC-367, DEC-368; revision v0.26.3, DEC-370; migration god_change_delete). The operation queue_inference, run
// inside its act, creates the request and, for a local job, stores the SHA-256 of the material's exact JSON text and the act's id on
// the job, and answers the job id and no material. Its digest is that of its inputs; its statement names the draft versions the
// connector receives, each with its digest, and approval computes them again. The identity's claim uses the act once, reads the
// material by god_read inside that use and answers material_text only when its SHA-256 is the job's; else the job ends
// invalid_request and the claim answers none. create_inference_request refuses an identity a local job that needs an attestation,
// and the claim takes such a job only when the act that queued it names inference:identity_unattested (T-GOD03-05). A person may
// hold a queuing act (DEC-422 option 2, under DEC-427): the person's job carries no act fields and is a job like any other of theirs.
// A directed agent act's GOD read is delivered at the identity's next request on it, only while the subject's digest is the act's.
// Each case has a control that differs in the one fact the case is about. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./api/_harness";
import { U } from "./db";

vi.mock("@/db/server", () => serverMock());
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as proposeRoute } from "@/app/api/v1/god/acts/route";
import { GET as digestRoute } from "@/app/api/v1/god/subjects/[kind]/[id]/route";
import { POST as readRoute } from "@/app/api/v1/god/acts/[actId]/read/route";
import { POST as claimRoute } from "@/app/api/v1/connector/claim/route";
import { GOD_OPERATIONS, GOD_ROUTE_CODES, GOD_STATEMENT_TEXT, QUEUE_INFERENCE_MATERIAL_READ } from "@/domain/god";
import { AVAILABILITY_EVENTS } from "@/domain/inference";
import { QUEUE_RULE_CODES, QUEUE_UNATTESTED_CODE, queueAct, type ActProposal, type ServerClient } from "../connector/server.ts";

const rid = () => randomUUID();
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a database function
const rpc = async (fn: string, args: Record<string, unknown>): Promise<any> =>
  (await q<{ r: unknown }>(`select ${fn}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, Object.values(args)))[0].r;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a row read back
const job = async (id: string) => (await q<Record<string, any>>(`select * from inference_jobs where id = $1`, [id]))[0];
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
/** A route called with a bearer and no session, at its own address, so the sign-in and the module guard read it as in use. */
async function bearerCall(token: string, handler: (r: Request, c: never) => Promise<Response>, path: string, opts: { method?: string; body?: unknown; params?: Record<string, string> } = {}) {
  as(null);
  try {
    const r = new Request(`http://test.local${path}`, { method: opts.method ?? "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
    return await res(handler(r, ctx(opts.params ?? {}) as never));
  } finally { as(U.stephen); }
}
/** The SHA-256 of a job's material in its exact JSON text, as the server computes it. */
const materialDigest = async (jobId: string) =>
  (await q<{ s: string }>(`select encode(sha256(convert_to(god_canonical_json(connector_material($1)), 'UTF8')), 'hex') as s`, [jobId]))[0].s;

const STANDING = "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).";
let unattended: { id: string; credential: string };
let directed: { id: string; credential: string };
let draft: string; let contextDraft: string; let local: string; let attested: string; let cloud: string;

const register1 = async (name: string, unattendedFlag: boolean) => {
  const r = await res(register(new Request("http://test.local/api/v1/admin/identities", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, answerableUserId: U.stephen, unattended: unattendedFlag, expiresAt: later(30 * 864e5), requestId: rid() }) })));
  const id = r.body.identity_id as string;
  expect((await res(grants(new Request("http://test.local/api/v1/admin/god/grants", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: id, standingStatement: STANDING, requestId: rid() }) })))).status).toBe(201);
  return { id, credential: r.body.credential as string };
};
/** A new open conversation on the draft, with the other draft selected as context. */
async function conversation(): Promise<string> {
  const conv = (await rpc("start_conversation", { p_project: state.project, p_draft: draft, p_intent: "c", p_actor: U.demo, p_request_id: rid() })).conversation_id as string;
  await rpc("select_context", { p_conversation: conv, p_ref_type: "draft", p_ref_id: contextDraft, p_actor: U.demo, p_request_id: rid() });
  return conv;
}
const queueArgs = (profile: string, queueRequest = rid()) =>
  ({ p_profile: profile, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_queue_request_id: queueRequest });
/** The digest the identity names, asked of the digest route with its credential, as the connector asks it. */
const digestOf = async (who: { credential: string }, conv: string, args: Record<string, unknown>) => {
  const r = await bearerCall(who.credential, digestRoute as never,
    `/api/v1/god/subjects/conversations/${conv}?operation=queue_inference&args=${encodeURIComponent(JSON.stringify(args))}`,
    { method: "GET", params: { kind: "conversations", id: conv } });
  expect(r.status).toBe(200);
  return r.body.subject_sha256 as string;
};
/** The identity proposes queue_inference through the act route with its credential, as the connector's queue command does. */
async function queue(who: { credential: string }, conv: string, profile: string, o: { codes?: string[]; token?: string; session?: string } = {}) {
  const args = queueArgs(profile);
  return bearerCall(who.credential, proposeRoute as never, "/api/v1/god/acts", { body: { operation: "queue_inference", ruleCodes: o.codes ?? ["C-06-membership"],
    subjectKind: "conversations", subjectId: conv, subjectSha256: await digestOf(who, conv, args), args, directionToken: o.token, sessionId: o.session, requestId: rid() } });
}
const directionToken = async (session: string) => {
  const t = `cyos_dir_${randomUUID()}`;
  await rpc("create_direction_token", { p_identity: directed.id, p_session_id: session, p_expires_at: later(3_600_000), p_token_sha256: sha(t), p_actor: U.stephen, p_request_id: rid() });
  return t;
};
const claimAs = (who: { credential: string }) => bearerCall(who.credential, claimRoute as never, "/api/v1/connector/claim");
/** The connector's outbound client, answered by the server's own routes with the identity's credential. */
const routeServer = (who: { credential: string }) => ({
  subjectDigest: async (kind: string, id: string, operation: string, args: Record<string, unknown>) => {
    const r = await bearerCall(who.credential, digestRoute as never,
      `/api/v1/god/subjects/${kind}/${id}?operation=${operation}&args=${encodeURIComponent(JSON.stringify(args))}`, { method: "GET", params: { kind, id } });
    expect(r.status).toBe(200);
    return r.body;
  },
  proposeAct: async (p: ActProposal) => {
    const r = await bearerCall(who.credential, proposeRoute as never, "/api/v1/god/acts", { body: p });
    expect([200, 201]).toContain(r.status);
    return r.body;
  },
}) as unknown as ServerClient;
/** The text of a database function as the database keeps it. */
const functionText = async (name: string) => {
  const rows = await q<{ d: string }>(`select pg_get_functiondef(p.oid) as d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                                        where n.nspname = 'public' and p.proname = $1`, [name]);
  expect(rows).toHaveLength(1);
  return rows[0].d;
};

beforeAll(async () => {
  await boot();
  unattended = await register1("queue agent", true);
  directed = await register1("directed agent", false);
  draft = (await rpc("create_draft", { p_project: state.project, p_title: "D", p_actor: U.demo, p_request_id: rid() })).draft_id;
  await rpc("save_draft", { p_project: state.project, p_draft: draft, p_expected_version: 0, p_content: JSON.stringify({ intent: "v1" }), p_actor: U.demo, p_request_id: rid() });
  contextDraft = (await rpc("create_draft", { p_project: state.project, p_title: "C", p_actor: U.demo, p_request_id: rid() })).draft_id;
  await rpc("save_draft", { p_project: state.project, p_draft: contextDraft, p_expected_version: 0, p_content: JSON.stringify({ intent: "context" }), p_actor: U.demo, p_request_id: rid() });
  const profile = async (name: string, tier: string) => (await q<{ id: string }>(
    `insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, $2) returning id`, [name, tier]))[0].id;
  local = await profile("local-t1", "T1"); attested = await profile("local-t2", "T2");
  cloud = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ('cloud-anthropic', 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`))[0].id;
  await q(`update org_policy set cap_usd = 1000 where id = 1`);
  await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [cloud, U.stephen]);
  for (const p of [local, attested, cloud]) await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, p, U.stephen]);
});
// each case ends with no job waiting or claimed, also when it fails, so a failed case cannot change the claims of the next one
afterEach(async () => {
  await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null, expires_at = null where status in ('queued', 'claimed')`);
});

describe("queue_inference: declared once, its digest that of its inputs (ADR-016 point 1a)", () => {
  it("the database's row is god.ts's entry, with the profile it reads", async () => {
    const [row] = await q<Record<string, string | null>>(`select * from god_operations() where name = 'queue_inference'`);
    const e = GOD_OPERATIONS.queue_inference;
    expect(row).toEqual({ name: "queue_inference", fn: e.fn, subject_kind: e.subjectKind, id_arg: e.idArg, kind_arg: null, change: e.change, effect: e.effect, undo: e.undo });
    expect((await q(`select reads from god_operation_extras() where name = 'queue_inference'`))[0]).toEqual({ reads: e.reads });
  });
  it("the subject digest is the SHA-256 of the canonical inputs with the conversation; another request id is another digest (control)", async () => {
    const conv = await conversation();
    const args = queueArgs(local);
    const canonical = JSON.stringify(Object.fromEntries(Object.entries({ ...args, p_conversation: conv }).sort(([a], [b]) => (a < b ? -1 : 1))));
    expect(await digestOf(unattended, conv, args)).toBe(sha(canonical));
    expect(await digestOf(unattended, conv, { ...args, p_queue_request_id: rid() })).not.toBe(sha(canonical));
  });
  it("outside its act it is refused, whatever the caller; nothing is queued", async () => {
    const conv = await conversation();
    await expect(rpc("queue_inference", { p_conversation: conv, ...queueArgs(local), p_actor: unattended.id, p_request_id: rid() }))
      .rejects.toThrow(/^ERR_FORBIDDEN: \[core:invariant\] .*queue_inference runs only inside the GOD act that names its conversation/);
    expect(await q(`select id from inference_jobs where conversation_id = $1`, [conv])).toEqual([]);
  });
});

describe("the queuing act stores the material's digest and its own id on a local job, and answers no material (DEC-367)", () => {
  it("unattended: applied at proposal; the job carries queue_act_id and the SHA-256 of the material's exact JSON text", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, local);
    expect(r).toMatchObject({ status: 200, body: { status: "applied", result: { status: "queued" } } });
    const jobId = r.body.result.job_id as string;
    expect(Object.keys(r.body.result).sort()).toEqual(["job_id", "queue_request_id", "reason", "status"]);   // no material, no request
    const j = await job(jobId);
    expect(j).toMatchObject({ status: "queued", created_by: unattended.id, queue_act_id: r.body.act_id, conversation_id: conv });
    expect(j.material_sha256).toBe(await materialDigest(jobId));
    // the statement names the draft versions the connector receives, each with its digest, and the profile it reads
    const [act] = await q<{ statement: string; operation_input: { reads: Array<{ arg: string; kind: string; id: string; sha256: string }> } }>(
      `select statement, operation_input from god_acts where id = $1`, [r.body.act_id]);
    const material = act.operation_input.reads.filter((x) => x.arg === QUEUE_INFERENCE_MATERIAL_READ.arg);
    const rows = await q<{ id: string; draft_id: string }>(`select id, draft_id from draft_versions where id = any($1::uuid[])`, [material.map((x) => x.id)]);
    expect(rows.map((x) => x.draft_id).sort()).toEqual([draft, contextDraft].sort());   // the source draft's version and the context's
    for (const m of material) {
      expect(m.kind).toBe(QUEUE_INFERENCE_MATERIAL_READ.kind);
      expect(act.statement).toContain(`- draft_versions ${m.id}: ${m.sha256}`);
    }
    expect(act.statement).toContain(GOD_OPERATIONS.queue_inference.effect);
    expect(act.statement).not.toContain(GOD_STATEMENT_TEXT.queueUnattested);
    await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null, expires_at = null where id = $1`, [jobId]);   // the claims below take their own
  });
  it("control: a cloud job carries neither a digest nor the act's id; the server sends its content", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, cloud);
    expect(r.body).toMatchObject({ status: "applied", result: { status: "queued" } });
    expect(await job(r.body.result.job_id)).toMatchObject({ queue_act_id: null, material_sha256: null });
  });
  it("directed: the person approves; a draft saved between proposal and approval makes the act stale, nothing queued (control: unchanged applies)", async () => {
    const session = `s-${randomUUID()}`;
    const conv = await conversation();
    const stale = await queue(directed, conv, local, { token: await directionToken(session), session });
    expect(stale).toMatchObject({ status: 201, body: { status: "proposed" } });
    // the source draft's new version is a row the job would name in place of the one the statement names
    await rpc("save_draft", { p_project: state.project, p_draft: draft, p_expected_version: 1, p_content: JSON.stringify({ intent: "v2" }), p_actor: U.demo, p_request_id: rid() });
    expect(await rpc("approve_god_act", { p_act: stale.body.act_id, p_statement_sha256: stale.body.statement_sha256, p_actor: U.stephen, p_request_id: rid() }))
      .toMatchObject({ status: "stale" });
    expect(await q(`select id from inference_jobs where conversation_id = $1`, [conv])).toEqual([]);
    // control: the same act on a conversation whose material did not change since the proposal
    const conv2 = await conversation();
    const ok = await queue(directed, conv2, local, { token: await directionToken(session), session });
    const applied = await rpc("approve_god_act", { p_act: ok.body.act_id, p_statement_sha256: ok.body.statement_sha256, p_actor: U.stephen, p_request_id: rid() });
    expect(applied).toMatchObject({ status: "applied", result: { status: "queued" } });
    expect(Object.hasOwn(applied.result, "material")).toBe(false);   // the approver receives no material
    expect(await job(applied.result.job_id)).toMatchObject({ queue_act_id: ok.body.act_id, created_by: directed.id });
  });
});

describe("the identity's claim uses the act once and answers material_text only when its digest is the job's (DEC-368)", () => {
  it("claimed: material_text hashes to material_sha256 and parses to the material; the act is used once", async () => {
    const conv = await conversation();
    const jobId = (await queue(unattended, conv, local)).body.result.job_id as string;
    const c = await claimAs(unattended);
    expect(c.body).toMatchObject({ status: "claimed", job_id: jobId });
    expect(sha(c.body.material_text)).toBe(c.body.material_sha256);
    expect(c.body.material_sha256).toBe((await job(jobId)).material_sha256);
    expect(JSON.parse(c.body.material_text)).toEqual(await rpc("connector_material", { p_job: jobId }));
    const [a] = await q<{ used: boolean }>(`select used_at is not null as used from god_acts where id = (select queue_act_id from inference_jobs where id = $1)`, [jobId]);
    expect(a.used).toBe(true);
    await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = $1`, [jobId]);
  });
  it("a material that is not the queued one ends the job invalid_request, nothing proposed, and the claim answers none", async () => {
    const conv = await conversation();
    const jobId = (await queue(unattended, conv, local)).body.result.job_id as string;
    await q(`update inference_jobs set material_sha256 = $2 where id = $1`, [jobId, sha("another material")]);
    expect(await claimAs(unattended)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await job(jobId)).toMatchObject({ status: "failed", result_proposal_id: null,
      failure: { reason: "invalid_request", detail: "the material is not the material the GOD act queued" } });
  });
  it("an act that cannot be used (already used) ends the job invalid_request; any other refusal is not swallowed", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, local);
    const jobId = r.body.result.job_id as string;
    await state.db!.exec("begin");
    await rpc("use_god_act", { p_act: r.body.act_id, p_operation: "queue_inference", p_subject_kind: "conversations", p_subject_id: conv, p_actor: unattended.id });
    await state.db!.exec("commit");
    expect(await claimAs(unattended)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await job(jobId)).toMatchObject({ status: "failed", failure: { reason: "invalid_request", detail: "the GOD act that queued the job cannot be used" } });
  });
  it("a local job with no queuing act, claimed by the identity, ends invalid_request and the claim answers none", async () => {
    const conv = await conversation();
    const jobId = (await rpc("create_inference_request", { p_conversation: conv, p_profile: local, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1",
      p_actor: U.demo, p_request_id: rid() })).job_id as string;
    await q(`update inference_jobs set created_by = $2 where id = $1`, [jobId, unattended.id]);
    expect(await claimAs(unattended)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await job(jobId)).toMatchObject({ status: "failed", failure: { reason: "invalid_request" } });
  });
  it("god_read answers a material row only inside the act's use, and no row its job's material does not name", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, local);
    const [{ reads }] = await q<{ reads: Array<{ arg: string; id: string }> }>(`select operation_input->'reads' as reads from god_acts where id = $1`, [r.body.act_id]);
    const row = reads.find((x) => x.arg === "material")!.id;
    const [{ other }] = await q<{ other: string }>(`select id as other from draft_versions where id <> all($1::uuid[]) order by id limit 1`, [reads.map((x) => x.id)]);
    const read = async (id: string) => (await q<{ r: unknown }>(`select god_read('draft_versions', $1, $2) as r`, [id, unattended.id]))[0].r;
    await state.db!.exec("begin");
    try {
      // the act named for the transaction, but not used in it: nothing
      await q(`select set_config('cyberos.god_act', $1, true)`, [r.body.act_id]);
      expect(await read(row)).toBeNull();
      await q(`select set_config('cyberos.god_act', '', true)`);
      await rpc("use_god_act", { p_act: r.body.act_id, p_operation: "queue_inference", p_subject_kind: "conversations", p_subject_id: conv, p_actor: unattended.id });
      expect(await read(row)).toMatchObject({ kind: "draft_versions", id: row });
      expect(await read(other)).toBeNull();                                    // a row the material does not name
    } finally { await state.db!.exec("rollback"); }
    await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null, expires_at = null where id = $1`, [r.body.result.job_id]);
  });
});

describe("create_inference_request refuses an identity a local job that needs an attestation (REQ-AI-14; ADR-016 point 1a)", () => {
  it("refused [inference:identity_unattested] without the code; a person's same request is queued (control)", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, attested);
    expect(r).toMatchObject({ status: 403, body: { reason: "inference:identity_unattested" } });
    expect(await q(`select id from inference_jobs where conversation_id = $1`, [conv])).toEqual([]);
    const person = await rpc("create_inference_request", { p_conversation: conv, p_profile: attested, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1",
      p_actor: U.demo, p_request_id: rid() });
    expect(person.status).toBe("queued");
    await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = $1`, [person.job_id]);
  });
  it("set aside by the act, the job is queued, its statement says the agent's connector may claim it, and the claim takes it with its material (T-GOD03-05)", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, attested, { codes: ["C-06-membership", "inference:identity_unattested"] });
    expect(r.body).toMatchObject({ status: "applied", result: { status: "queued" } });
    expect((await q<{ statement: string }>(`select statement from god_acts where id = $1`, [r.body.act_id]))[0].statement).toContain(GOD_STATEMENT_TEXT.queueUnattested);
    const c = await claimAs(unattended);
    expect(c.body).toMatchObject({ status: "claimed", job_id: r.body.result.job_id, assurance: { required_tier: "T2", attestation: null } });
    expect(sha(c.body.material_text)).toBe((await job(r.body.result.job_id)).material_sha256);
    expect((await q<{ used: boolean }>(`select used_at is not null as used from god_acts where id = $1`, [r.body.act_id]))[0].used).toBe(true);
  });
  it("the claim filter is a rule: a job that comes to need an attestation is not claimed when its act does not name the code; the same job is claimed when the act names it (control)", async () => {
    // a T1 profile of its own, made T2 after the act queued the job, so create_inference_request did not refuse the job
    const switched = async () => {
      const id = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`,
        [`local-switch-${randomUUID()}`]))[0].id;
      await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
      return id;
    };
    const run = async (codes: string[]) => {
      const profile = await switched();
      const r = await queue(unattended, await conversation(), profile, { codes });
      expect(r.body).toMatchObject({ status: "applied", result: { status: "queued" } });
      await q(`update profiles set tier = 'T2' where id = $1`, [profile]);
      return { jobId: r.body.result.job_id as string, actId: r.body.act_id as string, claim: await claimAs(unattended) };
    };
    const without = await run(["C-06-membership"]);
    expect(without.claim).toMatchObject({ status: 200, body: { status: "none" } });
    expect((await job(without.jobId)).status).toBe("queued");
    expect((await q<{ used: boolean }>(`select used_at is not null as used from god_acts where id = $1`, [without.actId]))[0].used).toBe(false);
    await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null, expires_at = null where id = $1`, [without.jobId]);
    const named = await run(["C-06-membership", "inference:identity_unattested"]);
    expect(named.claim.body).toMatchObject({ status: "claimed", job_id: named.jobId });
  });
  it("the availability events are declared once: the events expire_jobs writes are AVAILABILITY_EVENTS", async () => {
    expect(AVAILABILITY_EVENTS).toContain("lease_lapsed_used_act");
    const written = [...(await functionText("expire_jobs")).matchAll(/'event',\s*'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...new Set(written)].sort()).toEqual([...AVAILABILITY_EVENTS].sort());
  });
  it("the effect text's job life is the life create_inference_request gives a job", async () => {
    const words: Record<string, number> = { five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, sixty: 60 };
    const said = /The job lives (\w+) minutes/.exec(GOD_OPERATIONS.queue_inference.effect);
    expect(said).not.toBeNull();
    const given = [...(await functionText("create_inference_request")).matchAll(/interval '(\d+) minutes'/g)].map((m) => Number(m[1]));
    expect(given).toEqual([words[said![1]]]);
  });
});

describe("a person may hold a queuing act (DEC-422 option 2, under DEC-427; T-GOD03-05)", () => {
  it("a person GOD holder's act is approved in their session; the job is the person's, with no act fields, and its statement has no agent sentence", async () => {
    await rpc("grant_god", { p_user: U.demo, p_actor: U.stephen, p_request_id: rid() });
    try {
      const conv = await conversation();
      const args = queueArgs(local);
      const { subject_sha256 } = await rpc("god_subject_digest", { p_kind: "conversations", p_id: conv, p_actor: U.demo, p_operation: "queue_inference", p_args: JSON.stringify(args) });
      // the act names inference:identity_unattested too: a person's act does not carry the agent's sentence (control: the identity's act above)
      const p = await rpc("propose_god_act", { p_operation: "queue_inference", p_rule_codes: JSON.stringify(["C-06-membership", "inference:identity_unattested"]), p_subject_kind: "conversations",
        p_subject_id: conv, p_subject_sha256: subject_sha256, p_args: JSON.stringify(args), p_direction_token_sha256: null, p_session_id: null, p_actor: U.demo, p_request_id: rid() });
      expect(p).toMatchObject({ status: "proposed" });
      const [act] = await q<{ statement: string }>(`select statement from god_acts where id = $1`, [p.act_id]);
      expect(act.statement).toContain(GOD_OPERATIONS.queue_inference.effect);
      expect(act.statement).not.toContain(GOD_STATEMENT_TEXT.queueUnattested);
      const a = await rpc("approve_god_act", { p_act: p.act_id, p_statement_sha256: p.statement_sha256, p_actor: U.demo, p_request_id: rid() });
      expect(a).toMatchObject({ status: "applied", result: { status: "queued" } });
      expect(await job(a.result.job_id)).toMatchObject({ status: "queued", created_by: U.demo, conversation_id: conv, queue_act_id: null, material_sha256: null });
      // the identity's claim never takes the person's job
      expect(await claimAs(unattended)).toMatchObject({ status: 200, body: { status: "none" } });
      expect((await job(a.result.job_id)).status).toBe("queued");
    } finally {
      await rpc("revoke_god", { p_user: U.demo, p_actor: U.stephen, p_request_id: rid() });
    }
  });
  it("queue_inference itself queues a person's job, inside an applying act that names its conversation, with no act fields", async () => {
    const conv = await conversation();
    await state.db!.exec("begin");
    try {
      const a = randomUUID();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, applying_txid, approved_by, request_id)
               values ($1, $2, 'owner:fixture', 'queue_inference', '{C-06-membership}', 'conversations', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $5)`,
        [a, U.demo, conv, "0".repeat(64), rid()]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      await q(`select set_config('cyberos.god_act', $1, true)`, [a]);
      const r = await rpc("queue_inference", { p_conversation: conv, ...queueArgs(local), p_actor: U.demo, p_request_id: rid() });
      expect(r).toMatchObject({ status: "queued" });
      expect(await job(r.job_id)).toMatchObject({ created_by: U.demo, queue_act_id: null, material_sha256: null });
    } finally { await state.db!.exec("rollback"); }
  });
  it("expire_jobs queues a person's lapsed claim again, as any job of theirs (lease_lapsed); an identity's job with an act ends (control, below)", async () => {
    const jobId = (await rpc("create_inference_request", { p_conversation: await conversation(), p_profile: local, p_operation: "discovery.propose",
      p_prompt_version: "gen-draft-v1", p_actor: U.demo, p_request_id: rid() })).job_id as string;
    await q(`update inference_jobs set status = 'claimed', lease_until = now() - interval '1 second', claim_id = gen_random_uuid() where id = $1`, [jobId]);
    await rpc("expire_jobs", {});
    const j = await job(jobId);
    expect(j.status).toBe("queued");
    expect((j.availability as Array<{ event: string }>).at(-1)!.event).toBe("lease_lapsed");
  });
  it("control: the identity's same act is applied and its job carries the act's id", async () => {
    const conv = await conversation();
    const r = await queue(unattended, conv, local);
    expect(r.body).toMatchObject({ status: "applied", result: { status: "queued" } });
    expect((await job(r.body.result.job_id)).queue_act_id).toBe(r.body.act_id);
  });
});

describe("expire_jobs: a lapsed claim of a job with a queuing act ends; it is never queued again (ADR-016 point 1a)", () => {
  it("with no identity on the job it also ends expired with lease_lapsed_used_act; an identity's job ends the same way (control)", async () => {
    const lapse = async (identity: string | null) => {
      const jobId = (await queue(unattended, await conversation(), local)).body.result.job_id as string;
      await q(`update inference_jobs set status = 'claimed', identity_id = $2, lease_until = now() - interval '1 second', claim_id = gen_random_uuid() where id = $1`, [jobId, identity]);
      await rpc("expire_jobs", {});
      const j = await job(jobId);
      const last = (j.availability as Array<{ event: string; detail: string; identity_id?: string }>).at(-1)!;
      return { status: j.status as string, event: last.event, detail: last.detail, identity_id: last.identity_id };
    };
    expect(await lapse(null)).toEqual({ status: "expired", event: "lease_lapsed_used_act", identity_id: undefined,
      detail: "the server's send ended without a result (stopped or timed out); the GOD act that queued the job was used, so the job is not queued again" });
    expect(await lapse(unattended.id)).toEqual({ status: "expired", event: "lease_lapsed_used_act", identity_id: unattended.id,
      detail: "the agent identity stopped renewing its lease; its GOD act was used at the claim, so the job is not queued again" });
  });
});

describe("queue names inference:identity_unattested when the server says the job needs an attested workstation (ADR-016 point 1a)", () => {
  const request = (conversation: string, profile: string) => ({ conversation, profile, operation: "discovery.propose", promptVersion: "gen-draft-v1" });
  it("a T2 profile: both codes, the act applies, its statement says the agent's connector may claim the job, and the claim takes it (T-GOD03-05)", async () => {
    expect(Object.keys(GOD_ROUTE_CODES)).toContain(QUEUE_UNATTESTED_CODE);   // the connector's code is a declared one
    const conv = await conversation();
    const r = await queueAct(routeServer(unattended), request(conv, attested), rid());
    expect(r.ruleCodes).toEqual([...QUEUE_RULE_CODES, QUEUE_UNATTESTED_CODE]);
    expect(r).toMatchObject({ status: "applied", result: { status: "queued" } });
    const [act] = await q<{ rule_codes: string[]; statement: string }>(`select rule_codes, statement from god_acts where id = $1`, [r.act_id]);
    expect(act.rule_codes).toEqual(["C-06-membership", "inference:identity_unattested"]);
    expect(act.statement).toContain(GOD_STATEMENT_TEXT.queueUnattested);
    expect(await claimAs(unattended)).toMatchObject({ status: 200, body: { status: "claimed", job_id: r.result!.job_id } });
    expect((await job(r.result!.job_id!)).status).toBe("claimed");
  });
  it("control: a T1 profile names the membership code only, and its statement does not say the job waits", async () => {
    const conv = await conversation();
    const r = await queueAct(routeServer(unattended), request(conv, local), rid());
    expect(r.ruleCodes).toEqual([...QUEUE_RULE_CODES]);
    expect(r).toMatchObject({ status: "applied", result: { status: "queued" } });
    expect((await q<{ statement: string }>(`select statement from god_acts where id = $1`, [r.act_id]))[0].statement).not.toContain(GOD_STATEMENT_TEXT.queueUnattested);
  });
});

describe("one rule decides that a job needs an attested workstation (REQ-AI-14; ADR-016 point 1a)", () => {
  it("job_required_tier is profile_required_tier; the digest's needs_attestation and create_inference_request's refusal agree", async () => {
    const untiered = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled) values ('local-no-tier', 'ollama', 'local', 'm', true) returning id`))[0].id;
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, untiered, U.stephen]);
    const odd = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('local-odd-tier', 'ollama', 'local', 'm', true, 'T9') returning id`))[0].id;
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, odd, U.stephen]);
    const cases: Array<[string, string, boolean]> = [[local, "T1", false], [attested, "T2", true], [untiered, "T2", true], [odd, "T9", true], [cloud, "T2", false]];
    for (const [profile, tier, needs] of cases) {
      const [{ t, n, u }] = await q<{ t: string; n: boolean; u: boolean }>(
        `select profile_required_tier($1) as t, profile_needs_attestation($1) as n, identity_job_unattested($1) as u`, [profile]);
      expect(t).toBe(tier);
      expect(u).toBe(needs);                                                   // the one rule the claim, the refusal and the digest ask
      // a person's job on the profile: job_required_tier reads the same tier
      const person = await rpc("create_inference_request", { p_conversation: await conversation(), p_profile: profile, p_operation: "discovery.propose",
        p_prompt_version: "gen-draft-v1", p_actor: U.demo, p_request_id: rid() });
      expect((await q<{ t: string }>(`select job_required_tier($1) as t`, [person.job_id]))[0].t).toBe(tier);
      // the digest tells the connector what the refusal decides
      const conv = await conversation();
      const d = await bearerCall(unattended.credential, digestRoute as never,
        `/api/v1/god/subjects/conversations/${conv}?operation=queue_inference&args=${encodeURIComponent(JSON.stringify(queueArgs(profile)))}`,
        { method: "GET", params: { kind: "conversations", id: conv } });
      expect(d.body.needs_attestation).toBe(needs);
      expect(needs).toBe(n && profile !== cloud);                              // a cloud job is the server's: no claim needs it
      const r = await queue(unattended, conv, profile);
      if (needs) expect(r).toMatchObject({ status: 403, body: { reason: "inference:identity_unattested" } });
      else expect(r.body).toMatchObject({ status: "applied", result: { status: "queued" } });
    }
    // an unknown profile fails closed: it needs T2
    expect((await q<{ t: string; n: boolean; u: boolean }>(`select profile_required_tier($1) as t, profile_needs_attestation($1) as n, identity_job_unattested($1) as u`,
      [randomUUID()]))[0]).toEqual({ t: "T2", n: true, u: true });
  });
});

describe("a directed agent act's GOD read, delivered at the identity's next request on it (revision v0.26.3, DEC-370)", () => {
  /** The directed identity's god_read act on the project, approved by the person directing its session. */
  async function approvedRead(): Promise<string> {
    const session = `s-${randomUUID()}`;
    const [{ s }] = await q<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [state.project]);
    const p = await bearerCall(directed.credential, proposeRoute as never, "/api/v1/god/acts", { body: { operation: "god_read", ruleCodes: ["C-26"],
      subjectKind: "projects", subjectId: state.project, subjectSha256: s, args: {}, directionToken: await directionToken(session), sessionId: session, requestId: rid() } });
    expect(p.status).toBe(201);
    expect(await rpc("approve_god_act", { p_act: p.body.act_id, p_statement_sha256: p.body.statement_sha256, p_actor: U.stephen, p_request_id: rid() }))
      .toMatchObject({ status: "applied" });
    return p.body.act_id as string;
  }
  const read = (who: { credential: string }, act: string) => bearerCall(who.credential, readRoute as never, `/api/v1/god/acts/${act}/read`, { params: { actId: act } });
  it("returned once with its digest; a second request is act_not_usable", async () => {
    const act = await approvedRead();
    const r = await read(directed, act);
    expect(r).toMatchObject({ status: 200, body: { status: "read", act_id: act, kind: "projects", id: state.project } });
    expect(r.body.record).toMatchObject({ id: state.project });
    expect(r.body.sha256).toBe((await q<{ s: string }>(`select subject_sha256 as s from god_acts where id = $1`, [act]))[0].s);
    expect(await read(directed, act)).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
  });
  it("a subject changed since the approval: act_not_usable with nothing returned, and the act stays used", async () => {
    const act = await approvedRead();
    await q(`update projects set name = name || ' (renamed)' where id = $1`, [state.project]);
    const r = await read(directed, act);
    expect(r).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
    expect(JSON.stringify(r.body)).not.toContain("renamed");
    expect((await q<{ used: boolean }>(`select used_at is not null as used from god_acts where id = $1`, [act]))[0].used).toBe(true);
  });
  it("another identity's credential, or an act of another operation, is act_not_usable and uses nothing (controls)", async () => {
    const act = await approvedRead();
    expect(await read(unattended, act)).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
    expect((await q<{ used: boolean }>(`select used_at is not null as used from god_acts where id = $1`, [act]))[0].used).toBe(false);
    const conv = await conversation();
    const queued = await queue(unattended, conv, local);
    expect(await read(unattended, queued.body.act_id)).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
    expect((await q<{ used: boolean }>(`select used_at is not null as used from god_acts where id = $1`, [queued.body.act_id]))[0].used).toBe(false);
    await q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null, expires_at = null where id = $1`, [queued.body.result.job_id]);
    expect(await read(directed, act)).toMatchObject({ status: 200 });          // the holder's own request still takes it
  });
  it("an unattended identity's read act carries no direction token: the trigger and use_god_act refuse its use", async () => {
    const [{ s }] = await q<{ s: string }>(`select god_subject_sha256('projects', $1) as s`, [state.project]);
    const p = await bearerCall(unattended.credential, proposeRoute as never, "/api/v1/god/acts", { body: { operation: "god_read", ruleCodes: ["C-26"],
      subjectKind: "projects", subjectId: state.project, subjectSha256: s, args: {}, requestId: rid() } });
    expect(p.body).toMatchObject({ status: "applied" });
    expect(await read(unattended, p.body.act_id)).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
  });
});
