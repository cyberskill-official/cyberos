// T-GOD02-02 deciding evidence, the identity as its own connector on the device routes (plan §6 row GOD-01; spec SPEC v0.20
// REQ-GOD-02, REQ-AI-08, REQ-KEY-06 as restated; ADR-016 point 1a; revision v0.26.2, DEC-366, DEC-367, DEC-368): a bearer starting
// `cyos_svc_` on a device route is a service credential and nothing else, never hashed as a device token; with a local job made the
// identity's by fixture with an applied queue_inference act of the identity, inserted by direct SQL with the material's digest (as
// T-GOD02-05 changes these fixtures; the act's own path is tests/god_identity_inference.test.ts), the identity claims, renews,
// completes and fails it, every device check applying (lease, claim id, envelope, result assurance, the proposal checked against
// the draft, replay, failure reasons); its jobs and a device's or the server's never match each other; a lapsed claim of a job
// whose act was used ends expired (`lease_lapsed_used_act`), and only a claimed job with no act is requeued with `identity_id`
// cleared, the job view naming it; its result is an editable proposal naming it; its claim carries the material as
// `material_text` with `material_sha256`; a job needing an attestation is not handed to it; a cloud job of the identity's is sent by the server while it holds GOD and refused `requester_not_member` after; once it no
// longer holds GOD each call is refused `not_god_holder`; pairing is a person's (`[connector:pair_person_only]`) and `pair` takes
// no bearer. Security-sensitive (key handling, sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, ctx, req, res, state, serverMock } from "./_harness";
import { U } from "../db";

/** Every rpc the routes make, with its arguments, through the harness's transition client. */
const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
vi.mock("@/db/server", () => {
  const base = serverMock();
  const wrap = <C extends { rpc: (fn: string, a: Record<string, unknown>) => Promise<unknown> }>(c: C): C =>
    ({ ...c, rpc: (fn: string, a: Record<string, unknown>) => { calls.push({ fn, args: a }); return c.rpc(fn, a); } });
  return { ...base, transitionClient: () => wrap(base.transitionClient()), sessionClient: async () => wrap(await base.sessionClient()) };
});
import { bearer, hashToken, newToken } from "@/domain/connector";
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as codes } from "@/app/api/v1/devices/pairing-codes/route";
import { POST as pair } from "@/app/api/v1/connector/pair/route";
import { POST as claim } from "@/app/api/v1/connector/claim/route";
import { POST as renew } from "@/app/api/v1/connector/jobs/[jobId]/renew/route";
import { POST as result } from "@/app/api/v1/connector/jobs/[jobId]/result/route";
import { POST as fail } from "@/app/api/v1/connector/jobs/[jobId]/fail/route";
import { GET as jobView } from "@/app/api/v1/inference/jobs/[jobId]/route";

/** A route handler, whatever its params (each is called with the params its path names). */
type Handler = (r: Request, c: never) => Promise<Response>;
const rid = () => randomUUID();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args);
/** A database function called in named notation, as the routes call it. */
const rpc = async <T = any>(fn: string, args: Record<string, unknown>): Promise<T> =>   // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read back from PGlite
  (await q<{ r: T }>(`select ${fn}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, Object.values(args))).rows[0].r;
const job = async (id: string) => (await q<Record<string, any>>(`select * from inference_jobs where id = $1`, [id])).rows[0];   // eslint-disable-line @typescript-eslint/no-explicit-any -- a row read back
const post = (token: string | null, body?: unknown, url = "http://test.local/x") => new Request(url, { method: "POST",
  headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
/** The path each device route is served at, so the sign-in and module guard read it as they would in use. */
const PATHS = new Map<unknown, (p: Record<string, string>) => string>();
/** A device route called with a bearer and no session: the identity's credential, or a device's token. */
async function call(token: string, handler: Handler, body?: unknown, params: Record<string, string> = {}) {
  as(null);
  try { return await res(handler(post(token, body, `http://test.local${PATHS.get(handler)!(params)}`), ctx(params) as never)); } finally { as(U.stephen); }
}
const T1 = { assurance: { tier: "T1" } };
const STATEMENT = "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).";

let identity: string; let credential: string; let device: string; let draft: string;
let local: string; let attested: string; let cloud: string; let disabled: string;
/** A device owned by the identity, inserted by direct SQL (no route pairs one: pair_person_only), with its token. */
let agentDevice: string; let agentDeviceId: string;
/** Every console line of the suite, read by the last check: the credential appears in none (row GOD-01). */
const lines: string[] = [];
const consoleOriginals = new Map<string, (...a: unknown[]) => void>();
afterAll(() => { for (const [m, f] of consoleOriginals) (console as unknown as Record<string, unknown>)[m] = f; });

/** An applied queue_inference act of the identity on the conversation, inserted by direct SQL as a restore loads it (the act's own
 *  proposal and approval are tests/god_identity_inference.test.ts's). Once the identity holds no GOD, the act names no holding. */
async function queuingAct(conversation: string): Promise<string> {
  const act = rid();
  await state.db!.exec("begin");
  try {
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
               unattended, state, applying_txid, approved_by, decided_at, request_id)
             values ($1, $2, coalesce(god_holding_ref($2), 'fixture:no-holding'), 'queue_inference', '{C-06-membership}', 'conversations', $3, $4, 's', encode(sha256('s'::bytea), 'hex'),
               true, 'applied', txid_current(), $2, now(), $5)`, [act, identity, conversation, "0".repeat(64), rid()]);
    await state.db!.exec("commit");
  } catch (e) { await state.db!.exec("rollback"); throw e; }
  return act;
}
/** A job queued by demo, then made the identity's by fixture: a local job carries an applied queue_inference act of the identity and
 *  the SHA-256 of its material's exact JSON text, as queue_inference stores them (T-GOD02-05); a cloud job carries neither. */
async function identityJob(profile = local): Promise<string> {
  const conv = (await rpc("start_conversation", { p_project: state.project, p_draft: draft, p_intent: "c", p_actor: U.demo, p_request_id: rid() })).conversation_id;
  const r = await rpc("create_inference_request", { p_conversation: conv, p_profile: profile, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_actor: U.demo, p_request_id: rid() });
  if (profile === cloud) {
    await q(`update inference_jobs set created_by = $2 where id = $1`, [r.job_id, identity]);
  } else {
    await q(`update inference_jobs set created_by = $2, queue_act_id = $3,
               material_sha256 = encode(sha256(convert_to(god_canonical_json(connector_material($1)), 'UTF8')), 'hex') where id = $1`,
      [r.job_id, identity, await queuingAct(conv)]);
  }
  return r.job_id as string;
}
/** A job queued by demo and left demo's: a workstation's. */
async function deviceJob(): Promise<string> {
  const conv = (await rpc("start_conversation", { p_project: state.project, p_draft: draft, p_intent: "c", p_actor: U.demo, p_request_id: rid() })).conversation_id;
  return (await rpc("create_inference_request", { p_conversation: conv, p_profile: local, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_actor: U.demo, p_request_id: rid() })).job_id;
}
const cancel = (id: string) => rpc("cancel_inference_job", { p_job: id, p_actor: U.demo, p_request_id: rid() });
/** Ends an identity's job by fixture: only its requester cancels it, and the identity's cancel is not this task's. */
const end = (id: string) => q(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = $1`, [id]);

beforeAll(async () => {
  // every console line from the first, before boot() and the identity's registration (review round 2, B-L2)
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    const orig = console[m] as (...a: unknown[]) => void; consoleOriginals.set(m, orig);
    console[m] = (...a: unknown[]) => { lines.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };
  }
  PATHS.set(claim, () => "/api/v1/connector/claim");
  for (const [h, x] of [[renew, "renew"], [result, "result"], [fail, "fail"]] as const) PATHS.set(h, (p) => `/api/v1/connector/jobs/${p.jobId}/${x}`);
  PATHS.set(codes, () => "/api/v1/devices/pairing-codes");
  await boot();
  const r = await res(register(post(null, { name: "connector agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 30 * 864e5).toISOString(), requestId: rid() }, "http://test.local/api/v1/admin/identities")));
  identity = r.body.identity_id; credential = r.body.credential;
  expect((await res(grants(post(null, { userId: identity, standingStatement: STATEMENT, requestId: rid() }, "http://test.local/api/v1/admin/god/grants")))).status).toBe(201);
  draft = (await rpc("create_draft", { p_project: state.project, p_title: "D", p_actor: U.demo, p_request_id: rid() })).draft_id;
  await rpc("save_draft", { p_project: state.project, p_draft: draft, p_expected_version: 0, p_content: JSON.stringify({ intent: "v1" }), p_actor: U.demo, p_request_id: rid() });
  const profile = async (name: string, tier: string) => (await q<{ id: string }>(
    `insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, $2) returning id`, [name, tier])).rows[0].id;
  local = await profile("local-t1", "T1"); attested = await profile("local-t2", "T2"); disabled = await profile("local-t1-disabled", "T1");
  cloud = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ('cloud-anthropic', 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`)).rows[0].id;
  await q(`update org_policy set cap_usd = 1000 where id = 1`);
  await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [cloud, U.stephen]);
  for (const p of [local, attested, cloud, disabled]) await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, p, U.stephen]);
  as(U.demo);
  const code = (await res(codes(req("POST", { requestId: rid() })))).body.code;
  device = (await res(pair(req("POST", { code, deviceName: "demo's workstation" })))).body.device_token;
  as(U.stephen);
  agentDevice = newToken();
  agentDeviceId = (await q<{ id: string }>(`insert into devices (user_id, name, token_hash) values ($1, 'agent device by fixture', $2) returning id`, [identity, hashToken(agentDevice)])).rows[0].id;
});
/** A job held by the identity's own device, set by fixture: no claim of that device ever takes the identity's job. */
async function heldByAgentDevice(id: string): Promise<string> {
  const claimId = rid();
  await q(`update inference_jobs set status = 'claimed', device_id = $2, claim_id = $3, lease_until = now() + interval '60 seconds', attempts = attempts + 1 where id = $1`,
    [id, agentDeviceId, claimId]);
  return claimId;
}

describe("the credential on a device route is a service credential and nothing else (ADR-016 point 1a)", () => {
  it("the device routes call the p_actor overload with the identity's id: no token hash, no device lookup", async () => {
    calls.length = 0;
    expect(await call(credential, claim)).toMatchObject({ status: 200, body: { status: "none" } });
    // the credential's lookup by digest, the reader's runner check (T-RUN01-01), the module's state, the claim: never
    // device_token_valid nor a p_token_hash
    expect(calls.map((c) => c.fn)).toEqual(["resolve_service_credential", "runner_write_check", "module_state", "connector_claim"]);
    expect(calls[3].args).toEqual({ p_actor: identity });
    expect(JSON.stringify(calls)).not.toContain(credential.slice("cyos_svc_".length));
  });
  it("bearer() refuses a prefixed value before hashing it: it is never looked up as a device token", () => {
    expect(() => bearer(post(credential))).toThrow(/device token required/);
    expect(() => bearer(post(device))).not.toThrow();
  });
  it("an unknown prefixed bearer on a device route is 401, never 403 `unknown or revoked device`", async () => {
    const r = await call(`cyos_svc_${"A".repeat(43)}`, claim);
    expect(r.status).toBe(401);
  });
});

describe("the identity claims, renews, completes and fails its own job, every device check applying (DEC-367)", () => {
  it("its claim carries the material as material_text with its digest, uses the act once, and holds the job as the identity's", async () => {
    const id = await identityJob();
    expect(await call(device, claim)).toMatchObject({ body: { status: "none" } });   // a device's claim never takes an identity's job
    const c = await call(credential, claim);
    const digest = (await job(id)).material_sha256 as string;
    expect(c.body).toMatchObject({ status: "claimed", job_id: id, attempt: 1, lease_seconds: 60, material_sha256: digest,
      assurance: { required_tier: "T1", attestation: null } });
    expect(sha(c.body.material_text)).toBe(digest);
    expect(JSON.parse(c.body.material_text)).toMatchObject({ source_draft: { intent: "v1" }, selected_context: [] });
    expect(Object.hasOwn(c.body, "material")).toBe(false);
    expect((await q(`select used_at is not null as used from god_acts where id = $1`, [(await job(id)).queue_act_id])).rows).toEqual([{ used: true }]);
    expect(await job(id)).toMatchObject({ status: "claimed", identity_id: identity, device_id: null, claim_id: c.body.claim_id });
    expect(await call(credential, claim)).toMatchObject({ body: { status: "busy" } });   // one active job per claimant
    // renew: its claim only
    expect(await call(credential, renew, { claimId: c.body.claim_id }, { jobId: id })).toMatchObject({ status: 200, body: { status: "renewed", lease_seconds: 60 } });
    expect((await call(credential, renew, { claimId: rid() }, { jobId: id })).status).toBe(412);
    // result: envelope, assurance and the draft's shape checked as a device's
    const send = (body: Record<string, unknown>) => call(credential, result, { requestId: rid(), claimId: c.body.claim_id, ...body }, { jobId: id });
    expect((await send({ proposal: { intent: "x" } })).status).toBe(422);                                     // no observed assurance
    expect((await send({ observed: { assurance: { tier: "T0" } }, proposal: { intent: "x" } })).status).toBe(422);
    expect((await send({ observed: { assurance: { tier: "T2", attestation_id: rid() } }, proposal: { intent: "x" } })).status).toBe(422);   // never attested
    expect((await send({ observed: T1, proposal: { intent: 5 } })).status).toBe(422);                          // not the draft's shape
    expect((await send({ observed: T1, proposal: { intent: "x" }, tool_calls: [{ name: "t" }] })).status).toBe(422);
    const requestId = rid();
    const ok = await call(credential, result, { requestId, claimId: c.body.claim_id, observed: T1, proposal: { intent: "from the identity" } }, { jobId: id });
    expect(ok).toMatchObject({ status: 200, body: { status: "stored", applied: false, stale_draft: false, assurance_tier: "T1" } });
    // stored as an editable proposal naming it
    expect((await q(`select source, created_by, content from proposals where id = $1`, [ok.body.proposal_id])).rows[0])
      .toEqual({ source: "ai", created_by: identity, content: { intent: "from the identity" } });
    expect((await q(`select actor_id from request_log where request_id = $1`, [requestId])).rows).toEqual([{ actor_id: identity }]);
    // replay answers the same; a new request on the ended claim is stale
    expect(await call(credential, result, { requestId, claimId: c.body.claim_id, observed: T1, proposal: { intent: "from the identity" } }, { jobId: id }))
      .toMatchObject({ status: 200, body: ok.body });
    expect((await send({ observed: T1, proposal: { intent: "again" } })).status).toBe(412);
  });
  it("a result made against an earlier draft version is stored stale", async () => {
    const id = await identityJob();
    const c = await call(credential, claim);
    await rpc("save_draft", { p_project: state.project, p_draft: draft, p_expected_version: 1, p_content: JSON.stringify({ intent: "v2" }), p_actor: U.demo, p_request_id: rid() });
    const r = await call(credential, result, { requestId: rid(), claimId: c.body.claim_id, observed: T1, proposal: { intent: "late" } }, { jobId: id });
    expect(r.body).toMatchObject({ status: "stored", stale_draft: true });
  });
  it("its failure names a declared reason; the job ends failed, nothing proposed", async () => {
    const id = await identityJob();
    const c = await call(credential, claim);
    expect((await call(credential, fail, { requestId: rid(), claimId: c.body.claim_id, reason: "bored" }, { jobId: id })).status).toBe(422);
    expect((await call(credential, fail, { requestId: rid(), claimId: rid(), reason: "runtime_error" }, { jobId: id })).status).toBe(412);
    const f = await call(credential, fail, { requestId: rid(), claimId: c.body.claim_id, reason: "runtime_error", detail: "stopped" }, { jobId: id });
    expect(f).toMatchObject({ status: 200, body: { status: "failed", job_id: id, reason: "runtime_error", proposed: false } });
    expect(await job(id)).toMatchObject({ status: "failed", result_proposal_id: null });
  });
});

describe("an identity's jobs and a device's or the server's never match each other", () => {
  it("the identity never claims a device's job, nor a device the identity's; neither renews, completes or fails the other's", async () => {
    const mine = await identityJob(); const theirs = await deviceJob();
    const d = await call(device, claim); expect(d.body).toMatchObject({ status: "claimed", job_id: theirs });
    const i = await call(credential, claim); expect(i.body).toMatchObject({ status: "claimed", job_id: mine });
    expect((await call(credential, renew, { claimId: d.body.claim_id }, { jobId: theirs })).status).toBe(412);
    expect((await call(device, renew, { claimId: i.body.claim_id }, { jobId: mine })).status).toBe(412);
    expect((await call(credential, result, { requestId: rid(), claimId: d.body.claim_id, observed: T1, proposal: { intent: "x" } }, { jobId: theirs })).status).toBe(412);
    expect((await call(device, result, { requestId: rid(), claimId: i.body.claim_id, observed: T1, proposal: { intent: "x" } }, { jobId: mine })).status).toBe(412);
    expect((await call(device, fail, { requestId: rid(), claimId: i.body.claim_id, reason: "runtime_error" }, { jobId: mine })).status).toBe(412);
    // the server's functions touch neither
    expect(await rpc("cloud_claim", { p_job: mine })).toEqual({ status: "none", job_id: mine });
    await expect(rpc("cloud_result", { p_job: mine, p_claim: i.body.claim_id, p_result: { proposal: { intent: "x" } }, p_request_id: rid() })).rejects.toThrow(/ERR_STALE/);
    await end(mine); await cancel(theirs);
  });
  it("a job needing an attestation is not handed to it", async () => {
    const id = await identityJob(attested);
    expect(await call(credential, claim)).toMatchObject({ body: { status: "none" } });
    expect((await job(id)).status).toBe("queued");
    await end(id);
  });
});

describe("a device owned by an identity never takes the identity's job (ADR-016 point 1a; DEC-368; review round 1, M1)", () => {
  it("its claim answers none and leaves the job queued; its claim and renew pass inference_admitted while the identity holds GOD", async () => {
    const id = await identityJob();
    // the token form's own condition (created_by is the device's owner) holds here: only the filter on a service creator refuses it
    expect((await job(id)).created_by).toBe(identity);
    expect(await call(agentDevice, claim)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await job(id)).toMatchObject({ status: "queued", device_id: null, identity_id: null, claim_id: null });
    const claimId = await heldByAgentDevice(id);
    expect(await call(agentDevice, renew, { claimId }, { jobId: id })).toMatchObject({ status: 200, body: { status: "renewed", lease_seconds: 60 } });
    await end(id);
  });
});

describe("the identity's overloads make a device's other checks too (review round 1, L6)", () => {
  it("REQ-AI-13: a job whose profile is no longer enabled for the project is not handed out; it ends refused", async () => {
    const id = await identityJob(disabled);
    await q(`update profiles set enabled = false where id = $1`, [disabled]);
    expect(await call(credential, claim)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await job(id)).toMatchObject({ status: "refused", refusal_reason: "profile_unavailable", identity_id: null });
  });
  it("REQ-AI-13: a job whose profile is no longer selected for the project is not handed out; it ends refused (review round 3, B-L1)", async () => {
    // a profile of its own, enabled and selected, so only the deselection refuses the job (the disabled one above stays disabled)
    const deselected = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier)
      values ('local-t1-deselected', 'ollama', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, deselected, U.stephen]);
    const id = await identityJob(deselected);
    await q(`delete from project_profiles where project_id = $1 and profile_id = $2`, [state.project, deselected]);
    try {
      expect(await call(credential, claim)).toMatchObject({ status: 200, body: { status: "none" } });
      expect(await job(id)).toMatchObject({ status: "refused", refusal_reason: "profile_unavailable", identity_id: null });
    } finally { await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, deselected, U.stephen]); }
  });
  it("REQ-AI-13: a job of a project whose AI is paused is not handed out; it ends refused paused (review round 2, B-L3)", async () => {
    const id = await identityJob();
    await q(`insert into project_settings (project_id, ai_paused, paused_reason) values ($1, true, 'paused for the test')
      on conflict (project_id) do update set ai_paused = true, paused_reason = excluded.paused_reason`, [state.project]);
    try {
      expect(await call(credential, claim)).toMatchObject({ status: 200, body: { status: "none" } });
      expect(await job(id)).toMatchObject({ status: "refused", refusal_reason: "paused", identity_id: null, claim_id: null });
    } finally { await q(`update project_settings set ai_paused = false, paused_reason = null where project_id = $1`, [state.project]); }
  });
  it("an expired queued job is not handed out; it ends expired, the event saying the identity did not claim it", async () => {
    const id = await identityJob();
    await q(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [id]);
    expect(await call(credential, claim)).toMatchObject({ body: { status: "none" } });
    const j = await job(id);
    expect(j.status).toBe("expired");
    expect(j.availability.at(-1)).toMatchObject({ event: "expired_waiting", detail: "the agent identity did not claim the job before it expired" });
  });
  it("a job that expires while the identity holds it ends expired_running, naming the identity", async () => {
    const id = await identityJob();
    const c = await call(credential, claim);
    expect(c.body).toMatchObject({ status: "claimed", job_id: id });
    await q(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [id]);
    await rpc("expire_jobs", {});
    const j = await job(id);
    expect(j).toMatchObject({ status: "expired", claim_id: null });
    expect(j.availability.at(-1)).toMatchObject({ event: "expired_running", identity_id: identity, device_id: null,
      detail: "the job expired while the agent identity held it" });
  });
  it("the identity's renew, result or fail on a cloud job the server holds is refused stale, and the server's claim stays", async () => {
    const id = await identityJob(cloud);
    const c = await rpc("cloud_claim", { p_job: id });
    expect(c).toMatchObject({ status: "claimed", job_id: id });
    expect((await call(credential, renew, { claimId: c.claim_id }, { jobId: id })).status).toBe(412);
    expect((await call(credential, result, { requestId: rid(), claimId: c.claim_id, observed: T1, proposal: { intent: "x" } }, { jobId: id })).status).toBe(412);
    expect((await call(credential, fail, { requestId: rid(), claimId: c.claim_id, reason: "runtime_error" }, { jobId: id })).status).toBe(412);
    expect(await job(id)).toMatchObject({ status: "claimed", claim_id: c.claim_id, device_id: null, identity_id: null, result_proposal_id: null });
    await end(id);
  });
});

describe("a lapsed claim of a job whose act was used ends expired; only a claimed job with no act is requeued (T-GOD02-05; DEC-368)", () => {
  it("held, the view names the identity; lapsed, the job ends expired, the event lease_lapsed_used_act naming the identity", async () => {
    const id = await identityJob();
    as(U.demo);
    const queued = (await res(jobView(req("GET"), ctx({ jobId: id })))).body;
    expect(queued).toMatchObject({ status: "queued", state: "waiting", held_by: null, waiting_for: "identity", identity: { identity_id: identity, name: "connector agent" } });
    const c = await call(credential, claim);
    expect(c.body).toMatchObject({ status: "claimed", job_id: id });
    as(U.demo);
    expect((await res(jobView(req("GET"), ctx({ jobId: id })))).body).toMatchObject({ state: "running", held_by: "identity", identity: { identity_id: identity } });
    as(U.stephen);
    await q(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [id]);
    await rpc("expire_jobs", {});
    const j = await job(id);
    expect(j).toMatchObject({ status: "expired", identity_id: identity, device_id: null, claim_id: null, lease_until: null });
    expect(j.availability.at(-1)).toMatchObject({ event: "lease_lapsed_used_act", identity_id: identity,
      detail: "the agent identity stopped renewing its lease; its GOD act was used at the claim, so the job is not queued again" });
    expect((await call(credential, renew, { claimId: c.body.claim_id }, { jobId: id })).status).toBe(412);
    as(U.demo);
    expect((await res(jobView(req("GET"), ctx({ jobId: id })))).body).toMatchObject({ state: "expired" });
    as(U.stephen);
    expect(await call(credential, claim)).toMatchObject({ body: { status: "none" } });   // never handed out twice
  });
  it("control: a claimed job with no act, set by direct SQL, is requeued with identity_id cleared; the identity's next claim ends it invalid_request", async () => {
    const conv = (await rpc("start_conversation", { p_project: state.project, p_draft: draft, p_intent: "c", p_actor: U.demo, p_request_id: rid() })).conversation_id;
    const id = (await rpc("create_inference_request", { p_conversation: conv, p_profile: local, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_actor: U.demo, p_request_id: rid() })).job_id;
    const claimId = rid();
    await q(`update inference_jobs set created_by = $2, status = 'claimed', identity_id = $2, claim_id = $3, lease_until = now() - interval '1 second', attempts = 1
             where id = $1`, [id, identity, claimId]);
    expect((await job(id)).queue_act_id).toBeNull();
    await rpc("expire_jobs", {});
    const j = await job(id);
    expect(j).toMatchObject({ status: "queued", identity_id: null, device_id: null, claim_id: null });
    expect(j.availability.at(-1)).toMatchObject({ event: "lease_lapsed", device_id: null, identity_id: identity,
      detail: "the agent identity stopped renewing its lease; the job waits for its next claim" });
    expect((await call(credential, renew, { claimId }, { jobId: id })).status).toBe(412);
    as(U.demo);
    expect((await res(jobView(req("GET"), ctx({ jobId: id })))).body).toMatchObject({ state: "waiting", waiting_for: "identity" });
    as(U.stephen);
    // no act covers its material: the claim ends it invalid_request, nothing proposed, and answers that no job is waiting
    expect(await call(credential, claim)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await job(id)).toMatchObject({ status: "failed", result_proposal_id: null, failure: { reason: "invalid_request" } });
  });
});

describe("pairing is a person's: the identity is its own connector", () => {
  it("create_pairing_code refuses it `[connector:pair_person_only]`; its route, an approval route, refuses its credential first", async () => {
    // the route is an approval route (REQ-CH-06; revision v0.27.1, DEC-448): any bearer is refused before anything runs
    const r = await call(credential, codes, { requestId: rid() });
    expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "channel:approval_needs_session" } });
    // the function itself, in a session, refuses the identity: only a person pairs a workstation
    await expect(q(`select create_pairing_code($1, $2)`, [identity, rid()])).rejects.toThrow(/^ERR_FORBIDDEN: \[connector:pair_person_only\]/);
    expect((await q(`select count(*)::int as n from pairing_codes where user_id = $1`, [identity])).rows[0]).toEqual({ n: 0 });
  });
  it("pair_device refuses a code owned by an identity `[connector:pair_person_only]` (a code inserted by fixture)", async () => {
    await q(`insert into pairing_codes (code_sha256, user_id, expires_at) values (encode(sha256(convert_to('0123456789ABCDEF0123', 'UTF8')), 'hex'), $1, now() + interval '10 minutes')`, [identity]);
    as(null);
    const r = await res(pair(req("POST", { code: "0123456789ABCDEF0123", deviceName: "agent box" })));
    as(U.stephen);
    expect(r).toMatchObject({ status: 403, body: { reason: "connector:pair_person_only" } });
    expect((await q(`select count(*)::int as n from devices where user_id = $1 and name = 'agent box'`, [identity])).rows[0]).toEqual({ n: 0 });
  });
  it("pair takes no bearer: the credential on it plays no part and is removed; the device is the code's person's", async () => {
    as(U.demo);
    const code = (await res(codes(req("POST", { requestId: rid() })))).body.code;
    as(null); calls.length = 0;
    const request = post(credential, { code, deviceName: "second workstation" }, "http://test.local/api/v1/connector/pair");
    const r = await res(pair(request));
    as(U.stephen);
    expect(r.status).toBe(201);
    expect(request.headers.get("authorization")).toBeNull();
    expect(calls.map((c) => c.fn)).not.toContain("resolve_service_credential");
    expect((await q(`select user_id from devices where name = 'second workstation'`)).rows).toEqual([{ user_id: U.demo }]);
  });
});

describe("a cloud job of the identity's: the server sends it while the identity holds GOD (REQ-KEY-06 as restated)", () => {
  it("the server claims it, stores its result as a proposal naming the identity", async () => {
    const id = await identityJob(cloud);
    expect(await call(credential, claim)).toMatchObject({ body: { status: "none" } });   // the server's, never a connector's
    const c = await rpc("cloud_claim", { p_job: id });
    expect(c).toMatchObject({ status: "claimed", job_id: id, created_by: identity });
    const r = await rpc("cloud_result", { p_job: id, p_claim: c.claim_id,
      p_result: { proposal: { intent: "AI suggestion" }, usage: { prompt_tokens: 1, completion_tokens: 1 }, observed: { runtime: "cloud:anthropic" }, warnings: [] }, p_request_id: rid() });
    expect(r).toMatchObject({ status: "stored" });
    expect((await q(`select created_by from proposals where id = $1`, [r.proposal_id])).rows).toEqual([{ created_by: identity }]);
  });
});

describe("once it no longer holds GOD, each call is refused `not_god_holder` (ADR-016 point 1a)", () => {
  it("claim, renew, result and fail; its cloud job refused `requester_not_member`", async () => {
    const held = await identityJob();
    const c = await call(credential, claim); expect(c.body.status).toBe("claimed");
    const sent = await identityJob(cloud);
    expect((await rpc("revoke_god", { p_user: identity, p_actor: U.stephen, p_request_id: rid() })).status).toBe("revoked");
    const refused = { status: 403, body: { error: "FORBIDDEN", reason: "god:not_god_holder" } };
    expect(await call(credential, claim)).toMatchObject(refused);
    expect(await call(credential, renew, { claimId: c.body.claim_id }, { jobId: held })).toMatchObject(refused);
    expect(await call(credential, result, { requestId: rid(), claimId: c.body.claim_id, observed: T1, proposal: { intent: "x" } }, { jobId: held })).toMatchObject(refused);
    expect(await call(credential, fail, { requestId: rid(), claimId: c.body.claim_id, reason: "runtime_error" }, { jobId: held })).toMatchObject(refused);
    // the revocation itself ended both requests (T-GOD03-11)
    for (const id of [held, sent]) expect(await job(id)).toMatchObject({ status: "refused", refusal_reason: "requester_not_member", result_proposal_id: null });
    expect(await rpc("cloud_claim", { p_job: sent })).toEqual({ status: "none", job_id: sent });
    expect((await job(sent)).status).toBe("refused");
    // the identity's own device: its claim and renew no longer pass inference_admitted (review round 1, M1). The refusal is that
    // check's plain ERR_FORBIDDEN, so it alone decides: job_renew's membership check after it would name not_god_holder (round 2, B-L1)
    const boxJob = await identityJob();
    // since T-GOD02-04c that check answers its code, core:not_admitted
    const plain = { status: 403, body: { error: "FORBIDDEN", reason: "core:not_admitted", message: "[core:not_admitted] Only an admitted person does this." } };
    const boxClaim = await call(agentDevice, claim);
    expect(boxClaim).toMatchObject(plain);
    const claimId = await heldByAgentDevice(boxJob);
    const boxRenew = await call(agentDevice, renew, { claimId }, { jobId: boxJob });
    expect(boxRenew).toMatchObject(plain);
    expect(await job(boxJob)).toMatchObject({ status: "claimed", device_id: agentDeviceId, claim_id: claimId });
  });
});

describe("the credential is never logged (row GOD-01)", () => {
  it("no request_log row and no console line of the suite holds the credential or its secret part", async () => {
    const log = JSON.stringify((await q(`select * from request_log`)).rows);
    expect(log.includes(credential)).toBe(false);
    expect(log.includes(credential.slice("cyos_svc_".length))).toBe(false);
    expect(lines.filter((l) => l.includes(credential.slice("cyos_svc_".length)))).toEqual([]);
  });
});
