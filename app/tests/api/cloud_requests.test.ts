// T-KEYS01-05 deciding evidence, end to end (spec REQ-KEY-01, REQ-KEY-05, REQ-KEY-06; AC-KEY-02, AC-KEY-04, AC-74; plan §6 rows KEY-02,
// KEY-04 and 74; ADR-010 point 4; migration 0117): the request route, the server's send with the routes' own resolver (the chosen row
// decrypted in memory) and the stub provider on 127.0.0.1, whose captured headers show which key went out. With member keys allowed
// and saved, a member's request goes with that member's key, reserves nothing and records the source and the reported usage; a
// member without a key uses the organization's key under the cap and is refused cap when it is spent; with neither, refused
// key_unavailable while manual work continues. Member B never uses member A's key. A provider's 401 marks the chosen key invalid and
// the job failed key_invalid, with no other source tried, and the next request is refused key_invalid; a 403 marks nothing. Synthetic
// keys only; no real provider.
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { as, boot, req, res, serverMock, state } from "./_harness";
import { U } from "../db";
import { startStubProvider, type StubProvider } from "@/domain/providers/stub";

const deferred: Array<() => Promise<unknown>> = [];
vi.mock("@/db/server", () => serverMock());
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => Promise<unknown>) => { deferred.push(fn); } }));
const { POST: requestRoute } = await import("@/app/api/v1/inference/requests/route");
const { POST: addProfileRoute } = await import("@/app/api/v1/admin/profiles/route");
const { transitionClient } = await import("@/db/server");
const { chosenKey, sendCloudJob } = await import("@/domain/providers");
const { saveKey } = await import("@/domain/keys");

const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 5).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const ORG = "sk-test-" + "o".repeat(40), DEMO = "sk-test-" + "d".repeat(40), OTHER = "sk-test-" + "z".repeat(40);
const MEMBER2 = "00000000-0000-4000-8000-0000000000b2";
let stub: StubProvider; let draft: string;
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args);
const rpc = async <T = any>(fn: string, args: unknown[]): Promise<T> =>   // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read back
  (await q<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const db = () => transitionClient() as unknown as SupabaseClient;
const job = async (id: string) => (await q<Record<string, any>>(`select * from inference_jobs where id = $1`, [id])).rows[0];   // eslint-disable-line @typescript-eslint/no-explicit-any -- a row read back
async function cloud() {   // a cloud profile is paid with its estimate (DEC-318, 0121)
  const id = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ($1, 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`,
    [`c-${randomUUID()}`])).rows[0].id;
  await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
  return id;
}
const allow = async (p: string) => rpc("set_member_keys", [p, true, (await q<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).rows[0].s, U.stephen, randomUUID()]);
const save = (profileId: string, key: string, actorId: string, ownerKind: "organization" | "member") => saveKey(db(), { profileId, ownerKind, key, actorId, requestId: randomUUID() });
/** One request by `who` through the route; the deferred send run with the stub as its endpoint. */
async function ask(who: string, profileId: string, body: Record<string, unknown> = {}) {
  deferred.length = 0; as(who);
  const conv = (await rpc("start_conversation", [state.project, draft, "c", who, randomUUID()])).conversation_id;
  const r = await res(requestRoute(req("POST", { conversationId: conv, profileId, requestId: randomUUID(), ...body })));
  return r;
}
const sendNow = (jobId: string) => sendCloudJob(db(), jobId, { resolveKey: chosenKey(db()), testEndpoint: stub.url });
const sentKeys = () => stub.requests.map((r) => r.headers["x-api-key"]);
/** The shared cap set to what is already reserved or settled plus `room` (REQ-AI-07). */
const capRoom = (room: number) => q(`update org_policy set cap_usd = coalesce((select sum(amount_usd) from allowance_reservations where status in ('reserved', 'settled')), 0) + $1 where id = 1`, [room]);
const reservations = async (jobId: string) => (await q<{ status: string; amount_usd: string }>(`select status, amount_usd from allowance_reservations where job_id = $1`, [jobId])).rows;

beforeAll(async () => {
  await boot(); Object.assign(process.env, KEK); stub = await startStubProvider();
  await q(`insert into users (id, email, admitted_at) values ($1, 'member2@example.test', now())`, [MEMBER2]);
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, MEMBER2, U.stephen]);
  draft = (await rpc("create_draft", [state.project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [state.project, draft, 0, JSON.stringify({ title: "Draft", intent: "v1", answered_questions: [] }), U.demo, randomUUID()]);
  stub.text = JSON.stringify({ proposal: { title: "Draft", intent: "AI intent", answered_questions: [], open_questions: [] } });
  await capRoom(1000);   // room for the organization-key requests below; the cap's own tests set it themselves
});
afterAll(async () => { for (const k of Object.keys(KEK)) delete process.env[k]; await stub?.close(); });

describe("the source and the cap (REQ-KEY-01, REQ-KEY-05; AC-KEY-02)", () => {
  it("member keys allowed and saved: the member's request goes with that member's key, reserves nothing, records source and usage", async () => {
    const p = await cloud(); await allow(p);
    await save(p, ORG, U.stephen, "organization"); await save(p, DEMO, U.demo, "member");
    await capRoom(0);   // REQ-KEY-05: a member's key reserves nothing, so the spent cap does not refuse it
    const r = await ask(U.demo, p);
    expect(r).toMatchObject({ status: 202, body: { status: "queued", key_source: "member" } });
    stub.scenario = "success"; stub.requests.length = 0;
    expect(await sendNow(r.body.job_id)).toMatchObject({ status: "stored" });
    expect(sentKeys()).toEqual([DEMO]);
    expect(await job(r.body.job_id)).toMatchObject({ key_source: "member", key_owner: U.demo, reported_usage: expect.objectContaining({}) });
    expect((await job(r.body.job_id)).reported_usage).not.toBeNull();
    expect((await q(`select 1 from allowance_reservations where job_id = $1`, [r.body.job_id])).rows).toHaveLength(0);   // nothing reserved
    await capRoom(1000);
  });
  it("a member without a key uses the organization's key under the cap: each request reserves the profile's estimate, refused cap when the cap cannot cover it", async () => {
    const p = await cloud(); await allow(p);
    await save(p, ORG, U.stephen, "organization");
    await capRoom(0);
    expect(await ask(MEMBER2, p)).toMatchObject({ status: 402, body: { status: "refused", reason: "sdd:allowance_cap" } });   // org key, the cap spent
    await capRoom(0.05);
    const r = await ask(MEMBER2, p);
    expect(r.body).toMatchObject({ status: "queued", key_source: "organization", request: { cost_reservation_usd: 0.05 } });
    expect(await reservations(r.body.job_id)).toEqual([{ status: "reserved", amount_usd: "0.0500" }]);
    stub.scenario = "success"; stub.requests.length = 0;
    expect(await sendNow(r.body.job_id)).toMatchObject({ status: "stored" });
    expect(sentKeys()).toEqual([ORG]);
    expect(await job(r.body.job_id)).toMatchObject({ key_source: "organization", key_owner: null, reported_usage: null });
    expect(await ask(MEMBER2, p)).toMatchObject({ status: 402, body: { status: "refused", reason: "sdd:allowance_cap" } });   // the estimate used the room
    await capRoom(1000);
  });
  it("neither key: refused key_unavailable at creation, and manual work continues (the draft saves)", async () => {
    const p = await cloud();
    expect(await ask(U.demo, p)).toMatchObject({ status: 423, body: { status: "refused", reason: "sdd:key_unavailable" } });
    const v = (await q<{ current_version: number }>(`select current_version from drafts where id = $1`, [draft])).rows[0].current_version;
    expect((await rpc("save_draft", [state.project, draft, v, JSON.stringify({ title: "Draft", intent: "edited by hand", answered_questions: [] }), U.demo, randomUUID()])).status).toBeTruthy();
  });
});

describe("no key-encryption key (REQ-KEY-07; keys01-review-lows L3)", () => {
  it("a request on a cloud profile is refused sdd:key_unavailable in the answer: nothing is sent, the reservation is released, a repeat answers the same", async () => {
    const p = await cloud(); await save(p, ORG, U.stephen, "organization"); await capRoom(1000);
    for (const k of Object.keys(KEK)) delete process.env[k];
    try {
      stub.requests.length = 0; const requestId = randomUUID();
      // more open reservations than one answer of the Data API holds (review of N2b, L-4)
      await q(`insert into allowance_reservations (period, amount_usd, status, request_id, created_by) select current_period(), 0.001, 'reserved', gen_random_uuid(), $1 from generate_series(1, 1500)`, [U.stephen]);
      const reserved = async () => Number((await q<{ n: string }>(`select coalesce(sum(amount_usd), 0) as n from allowance_reservations where status = 'reserved' and period = current_period()`)).rows[0].n);
      const before = await reserved();
      const r = await ask(MEMBER2, p, { requestId });
      expect([Number(r.body.allowance.reserved_usd), await reserved()]).toEqual([before, before]);   // the answer's budget is the database's
      expect(r).toMatchObject({ status: 423, body: { status: "refused", reason: "sdd:key_unavailable" } });
      expect(deferred).toHaveLength(0);
      expect(stub.requests).toHaveLength(0);
      expect(await job(r.body.job_id)).toMatchObject({ status: "refused", refusal_reason: "key_unavailable" });
      expect((await reservations(r.body.job_id)).map((x) => x.status)).toEqual(["released"]);
      const again = await res(requestRoute(req("POST", { conversationId: r.body.request.conversation_id, profileId: p, requestId })));
      expect(again).toMatchObject({ status: 423, body: { status: "refused", reason: "sdd:key_unavailable", job_id: r.body.job_id } });
      expect((await q(`select 1 from provider_keys where profile_id = $1 and state = 'saved'`, [p])).rows).toHaveLength(1);   // the saved key stays
      as(U.pending);   // the database's own checks come first: a person who is not a member learns nothing
      expect((await res(requestRoute(req("POST", { conversationId: r.body.request.conversation_id, profileId: p, requestId: randomUUID() })))).status).toBe(404);
    } finally { Object.assign(process.env, KEK); }
  });
});

describe("isolation (REQ-KEY-01, REQ-KEY-06; AC-KEY-04)", () => {
  it("member B never uses member A's key: B has none and the organization has none, so B is refused; with the organization's, B uses that", async () => {
    const p = await cloud(); await allow(p);
    await save(p, DEMO, U.demo, "member");
    expect(await ask(MEMBER2, p)).toMatchObject({ body: { status: "refused", reason: "sdd:key_unavailable" } });
    await save(p, ORG, U.stephen, "organization");
    const r = await ask(MEMBER2, p);
    stub.scenario = "success"; stub.requests.length = 0;
    await sendNow(r.body.job_id);
    expect(sentKeys()).toEqual([ORG]);
  });
  it("member A and member B both have a key: each request is sent with its own member's key (keys01-delivery-lows EV1-09)", async () => {
    const p = await cloud(); await allow(p);
    await save(p, ORG, U.stephen, "organization"); await save(p, DEMO, U.demo, "member"); await save(p, OTHER, MEMBER2, "member");
    stub.scenario = "success";
    for (const [who, key] of [[MEMBER2, OTHER], [U.demo, DEMO]] as const) {
      const r = await ask(who, p);
      expect(r).toMatchObject({ status: 202, body: { key_source: "member" } });
      stub.requests.length = 0;
      expect(await sendNow(r.body.job_id)).toMatchObject({ status: "stored" });
      expect(stub.requests).toHaveLength(1);
      expect(sentKeys()[0] === key, `the key of ${who === MEMBER2 ? "member B" : "member A"}`).toBe(true);
      expect(await job(r.body.job_id)).toMatchObject({ key_source: "member", key_owner: who });
    }
  });
  it("a request names a profile, never a key, provider, model or endpoint: extra fields are ignored; a disabled or unselected profile is refused whatever keys exist", async () => {
    const p = await cloud(); await save(p, ORG, U.stephen, "organization");
    const r = await ask(U.demo, p, { key: OTHER, provider: "other", model: "other-model", endpoint: "https://evil.example/" });
    expect(r.body.request.profile).toMatchObject({ id: p, model_id: "claude-model-for-tests" });
    stub.scenario = "success"; stub.requests.length = 0;
    await sendNow(r.body.job_id);
    expect(sentKeys()).toEqual([ORG]);
    expect(JSON.parse(stub.requests[0].body).model).toBe("claude-model-for-tests");
    await q(`update profiles set enabled = false where id = $1`, [p]);
    expect(await ask(U.demo, p)).toMatchObject({ body: { status: "refused", reason: "sdd:profile_unavailable" } });
    const unselected = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, adapter, endpoint, paid, est_cost_usd) values ($1, 'cloud:anthropic', 'cloud', 'm', true, 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`, [`u-${randomUUID()}`])).rows[0].id;
    await save(unselected, ORG, U.stephen, "organization");
    expect(await ask(U.demo, unselected)).toMatchObject({ body: { status: "refused", reason: "sdd:profile_unavailable" } });
  });
});

describe("the provider's refusal and no reroute (REQ-KEY-06; AC-74)", () => {
  it("401 marks the member's chosen key invalid and the job failed key_invalid; no other source is tried; the next request is refused key_invalid", async () => {
    const p = await cloud(); await allow(p);
    await save(p, ORG, U.stephen, "organization"); await save(p, DEMO, U.demo, "member");
    const r = await ask(U.demo, p);
    stub.scenario = "unauthorized"; stub.requests.length = 0;
    expect(await sendNow(r.body.job_id)).toEqual({ status: "failed", job_id: r.body.job_id, reason: "key_invalid", http_status: 401 });
    expect(sentKeys()).toEqual([DEMO]);   // once, with the member's key: the organization's is never tried (DEC-300)
    expect((await q(`select owner_kind, state from provider_keys where profile_id = $1 order by owner_kind`, [p])).rows)
      .toEqual([{ owner_kind: "member", state: "invalid" }, { owner_kind: "organization", state: "saved" }]);
    expect(await ask(U.demo, p)).toMatchObject({ body: { status: "refused", reason: "sdd:key_invalid" } });
    await save(p, DEMO, U.demo, "member");   // replaced: usable again
    expect((await ask(U.demo, p)).body).toMatchObject({ status: "queued", key_source: "member" });
  });
  it("403 is not a key failure: nothing is marked invalid", async () => {
    const p = await cloud(); await save(p, ORG, U.stephen, "organization");
    const r = await ask(U.demo, p);
    stub.scenario = "forbidden";
    expect(await sendNow(r.body.job_id)).toMatchObject({ status: "failed", reason: "provider_forbidden", http_status: 403 });
    expect((await q(`select state from provider_keys where profile_id = $1`, [p])).rows).toEqual([{ state: "saved" }]);
    expect(await q(`select 1 from provider_key_events where profile_id = $1 and event = 'marked_invalid'`, [p]).then((x) => x.rows)).toEqual([]);
  });
});

describe("audit finding inference/cloud-org-key-request-unpaid-bypasses-cap (DEC-318; REQ-AI-07)", () => {
  it("a cloud profile added through the product is paid with S's estimate; three organization-key requests under a cap below their estimates: the cap refuses the third", async () => {
    as(U.stephen);
    const added = await res(addProfileRoute(req("POST", { name: `audit-${randomUUID().slice(0, 8)}`, routeClass: "cloud", adapter: "anthropic",
      endpoint: "https://api.anthropic.com/v1/messages", modelId: "claude-model-for-tests", tier: "T2", estCostUsd: 0.05,
      evaluationRef: "sdd/records/evidence/eval/cloud-report.json", evaluationSha256: "c".repeat(64), evaluatedAt: "2026-11-20T00:00:00Z", requestId: randomUUID() })));
    expect(added.status).toBe(201);
    const p = added.body.profile_id as string;
    expect((await q(`select paid, est_cost_usd from profiles where id = $1`, [p])).rows).toEqual([{ paid: true, est_cost_usd: "0.0500" }]);
    await rpc("set_profile_enabled", [p, true, (await rpc("profile_catalog_view", [U.stephen])).conditions_sha256, U.stephen, randomUUID()]);
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, p, U.stephen]);
    await save(p, ORG, U.stephen, "organization");
    await capRoom(0.1);   // room for two of the three estimates
    const answers = [await ask(MEMBER2, p), await ask(MEMBER2, p), await ask(MEMBER2, p)];
    expect(answers.map((r) => r.body.status)).toEqual(["queued", "queued", "refused"]);
    expect(answers[2]).toMatchObject({ status: 402, body: { reason: "sdd:allowance_cap" } });
    for (const r of answers.slice(0, 2)) expect(await reservations(r.body.job_id)).toEqual([{ status: "reserved", amount_usd: "0.0500" }]);
    expect(await job(answers[2].body.job_id)).toMatchObject({ status: "refused", refusal_reason: "cap", key_source: null });
    await capRoom(1000);
  });
});
