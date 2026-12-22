// AC-75 (server sender part; T-KEYS01-04; spec REQ-KEY-11, REQ-AI-02, REQ-AI-13; ADR-010 point 5; plan §6 row 75; migration 0114):
// an enabled cloud profile's queued job is never offered to a connector; the server claims it (device_id null, lease 180 s) through
// the same lifecycle; its result is validated and reconciled exactly as a workstation result (DEC-093): a tool-call output and a
// proposal without the draft's shape are refused and store nothing, a good one is stored as an editable proposal; a lapsed server
// lease is requeued like a workstation's; a failure releases the reservation and keeps only a code and an HTTP status; REQ-AI-13's
// conditions are checked again at the result. The request route schedules the send after its answer for a cloud job only, and the
// cron sweep stops claiming at its deadline.
import { describe, it, expect, vi, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { as, boot, req, res, serverMock, state } from "./api/_harness";
import { U } from "./db";

const deferred: Array<() => Promise<unknown>> = [];
vi.mock("@/db/server", () => serverMock());
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => Promise<unknown>) => { deferred.push(fn); } }));
const { POST: requestRoute } = await import("@/app/api/v1/inference/requests/route");
const { transitionClient } = await import("@/db/server");
const { placeholderResolveKey, sendCloudJob, sweepCloudJobs, SWEEP_DEADLINE_MS } = await import("@/domain/providers");

let project: string; let draft: string; let cloudProfile: string; let localProfile: string; let TOK: string;
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args);
const rpc = async <T = any>(fn: string, args: unknown[]): Promise<T> =>   // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read back from PGlite
  (await q<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const db = () => transitionClient() as unknown as SupabaseClient;
const h = (s: string) => createHash("sha256").update(s).digest("hex");
/** One request in flight per conversation: each request starts its own conversation on the same draft. */
const request = async (profile = cloudProfile) => {
  const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
  return rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]);
};
const job = async (id: string) => (await q<Record<string, any>>(`select * from inference_jobs where id = $1`, [id])).rows[0];   // eslint-disable-line @typescript-eslint/no-explicit-any -- a row read back
const reservation = async (id: string) => (await q<{ status: string }>(`select status from allowance_reservations where job_id = $1`, [id])).rows[0]?.status;
const T1 = { assurance: { tier: "T1" } };
const good = { proposal: { intent: "AI suggestion", title: "A title" }, usage: { prompt_tokens: 12, completion_tokens: 5 }, observed: { runtime: "cloud:anthropic" }, warnings: [] };

beforeAll(async () => {
  await boot(); ({ project } = state);
  draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  cloudProfile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ('cloud-anthropic', 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`)).rows[0].id;
  await q(`update org_policy set cap_usd = 1000 where id = 1`);   // room under the shared cap for the organization-key jobs below (DEC-318: a cloud profile is paid)
  localProfile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('ollama-gemma4', 'ollama', 'local', 'gemma4:e4b', true, 'T1') returning id`)).rows[0].id;
  // the organization's key for the cloud profile, so its requests queue (REQ-KEY-01; 0117); the sends below inject their own key
  await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [cloudProfile, U.stephen]);
  for (const p of [cloudProfile, localProfile]) await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, p, U.stephen]);
  const code = (await rpc("create_pairing_code", [U.demo, randomUUID()])).code; TOK = h("device-token-cloud-tests");
  await rpc("pair_device", [code, "Demo's workstation", TOK]);
});

describe("a cloud job is the server's, never a connector's (AC-75, REQ-KEY-11)", () => {
  it("connector_claim never returns a queued cloud job, while it still takes a local one", async () => {
    const c = await request(); expect(c.status).toBe("queued");
    expect(await rpc("connector_claim", [TOK])).toEqual({ status: "none" });
    const l = await request(localProfile);
    expect(await rpc("connector_claim", [TOK])).toMatchObject({ status: "claimed", job_id: l.job_id, lease_seconds: 60 });
    expect((await job(c.job_id)).status).toBe("queued");
    expect((await rpc("inference_job_view", [c.job_id, U.demo])).state).toBe("waiting");   // not "no workstation": it needs none
    await rpc("cancel_inference_job", [c.job_id, U.demo, randomUUID()]); await rpc("cancel_inference_job", [l.job_id, U.demo, randomUUID()]);
  });

  it("the server claims it with device_id null, a 180-second lease and the request, material and profile; once only", async () => {
    const r = await request();
    const c = await rpc("cloud_claim", [r.job_id]);
    expect(c).toMatchObject({ status: "claimed", job_id: r.job_id, attempt: 1, lease_seconds: 180, request_sha256: r.request_sha256,
      profile: { id: cloudProfile, adapter: "anthropic", endpoint: "https://api.anthropic.com/v1/messages", model_id: "claude-model-for-tests" } });
    expect(c.material.source_draft).toEqual({ intent: "v1" });
    const j = await job(r.job_id);
    expect(j).toMatchObject({ status: "claimed", device_id: null, claim_id: c.claim_id, attempts: 1 });
    const lease = (new Date(j.lease_until).getTime() - Date.now()) / 1000; expect(lease).toBeGreaterThan(170); expect(lease).toBeLessThanOrEqual(181);
    expect(await rpc("cloud_claim", [r.job_id])).toEqual({ status: "none", job_id: r.job_id });
    expect(await rpc("connector_claim", [TOK])).toEqual({ status: "none" });
    expect((await rpc("cloud_renew", [r.job_id, c.claim_id])).lease_seconds).toBe(180);
    await expect(rpc("cloud_renew", [r.job_id, randomUUID()])).rejects.toThrow(/ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )lease not held/);
    await rpc("cancel_inference_job", [r.job_id, U.demo, randomUUID()]);
  });

  it("the server never claims a local job, and a connector's renew, result or fail cannot touch a server-held job", async () => {
    const l = await request(localProfile);
    expect(await rpc("cloud_claim", [l.job_id])).toEqual({ status: "none", job_id: l.job_id });
    await rpc("cancel_inference_job", [l.job_id, U.demo, randomUUID()]);
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]);
    await expect(rpc("connector_renew", [TOK, r.job_id, c.claim_id])).rejects.toThrow(/ERR_STALE/);
    await expect(rpc("connector_result", [TOK, r.job_id, c.claim_id, JSON.stringify({ observed: T1, proposal: { intent: "x" } }), randomUUID()])).rejects.toThrow(/ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )job not held by this device/);
    await expect(rpc("connector_fail", [TOK, r.job_id, c.claim_id, "runtime_error", null, randomUUID()])).rejects.toThrow(/ERR_STALE/);
    await rpc("cancel_inference_job", [r.job_id, U.demo, randomUUID()]);
  });
});

describe("its result is validated and reconciled as a workstation result (DEC-093)", () => {
  it("a tool-call output is refused and stores nothing; the job stays held", async () => {
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]);
    for (const bad of [{ ...good, proposal: { intent: "x", tool_calls: [{ name: "shell" }] } }, { ...good, observed: { content: [{ type: "tool_use", name: "shell" }] } }]) {
      await expect(rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(bad), randomUUID()])).rejects.toThrow(/tool-call outputs are rejected/);
    }
    expect((await job(r.job_id)).status).toBe("claimed");
    expect((await q(`select 1 from proposals where conversation_id = $1`, [(await job(r.job_id)).conversation_id])).rows).toHaveLength(0);
    await rpc("cancel_inference_job", [r.job_id, U.demo, randomUUID()]);
  });

  it("a proposal without the draft's shape is refused invalid_output and stores nothing", async () => {
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]);
    await expect(rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify({ ...good, proposal: { intent: 5 } }), randomUUID()]))
      .rejects.toThrow(/ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )invalid_output: proposal does not match the draft's fields: intent is a number, expected a string/);
    await expect(rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify({ ...good, extra: 1 }), randomUUID()])).rejects.toThrow(/unknown result field extra/);
    expect((await job(r.job_id)).status).toBe("claimed");
    await rpc("cancel_inference_job", [r.job_id, U.demo, randomUUID()]);
  });

  it("a good one is stored as an editable proposal, the job completed and its reservation settled; a replay answers the same", async () => {
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]); const rid = randomUUID();
    const a = await rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(good), rid]);
    expect(a).toMatchObject({ status: "stored", job_id: r.job_id, stale_draft: false, applied: false, assurance_tier: null });
    expect((await q(`select source, status, base_version, created_by from proposals where id = $1`, [a.proposal_id])).rows[0])
      .toEqual({ source: "ai", status: "proposed", base_version: 1, created_by: U.demo });
    expect(await job(r.job_id)).toMatchObject({ status: "completed", result_proposal_id: a.proposal_id, lease_until: null });
    expect(await reservation(r.job_id)).toBe("settled");   // a cloud profile is paid (DEC-318, 0121): its reservation is settled (0058)
    expect(await rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(good), rid])).toEqual(a);
    expect((await q(`select operation, actor_id from request_log where request_id = $1`, [rid])).rows).toEqual([{ operation: "cloud_result", actor_id: U.demo }]);
  });
});

describe("lease, failure and REQ-AI-13", () => {
  it("a lapsed server lease is requeued like a workstation's, the late result is stale, and the next claim is attempt 2", async () => {
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]);
    await q(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [r.job_id]);
    await rpc("expire_jobs", []);
    const j = await job(r.job_id);
    expect(j).toMatchObject({ status: "queued", device_id: null, claim_id: null });
    expect(j.availability.at(-1)).toMatchObject({ event: "lease_lapsed", device_id: null, detail: expect.stringMatching(/^the server's send ended without a result/) });
    await expect(rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(good), randomUUID()])).rejects.toThrow(/ERR_STALE/);
    expect((await rpc("cloud_claim", [r.job_id])).attempt).toBe(2);
    await q(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [r.job_id]);
    await rpc("expire_jobs", []);
    expect((await job(r.job_id)).availability.at(-1)).toMatchObject({ event: "expired_running", detail: "the job expired while the server held it" });
    // DEC-323 (0134): sent, outcome unknown: the lapse settled the first reservation, the second send took a new one, the expiry settled it
    expect((await q<{ status: string }>(`select status from allowance_reservations where job_id = $1 order by created_at, id`, [r.job_id])).rows.map((x) => x.status))
      .toEqual(["settled", "settled"]);
  });

  it("a failure releases the reservation and keeps the code and HTTP status, never a provider's text; unknown reasons are refused", async () => {
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]);
    expect(await reservation(r.job_id)).toBe("reserved");
    await expect(rpc("cloud_fail", [r.job_id, c.claim_id, "runtime_error", null, null, randomUUID()])).rejects.toThrow(/unknown failure reason/);
    const f = await rpc("cloud_fail", [r.job_id, c.claim_id, "provider_forbidden", 403, "provider said: secret text", randomUUID()]);
    expect(f).toEqual({ status: "failed", job_id: r.job_id, reason: "provider_forbidden", proposed: false });
    expect((await job(r.job_id)).failure).toEqual({ reason: "provider_forbidden", http_status: 403, detail: "HTTP 403" });
    expect(await reservation(r.job_id)).toBe("released");
    expect((await rpc("inference_job_view", [r.job_id, U.demo])).reason).toBe("provider_forbidden");
  });

  it("REQ-AI-13 at the result: paused after the claim, the result stores nothing and ends refused; the provider answered, so its reservation is settled (DEC-323)", async () => {
    const r = await request(); const c = await rpc("cloud_claim", [r.job_id]);
    await rpc("set_ai_pause", [project, true, "audit", U.stephen, randomUUID()]);
    const a = await rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(good), randomUUID()]);
    expect(a).toEqual({ status: "refused", job_id: r.job_id, reason: "sdd:ai_paused", proposed: false });
    expect(await job(r.job_id)).toMatchObject({ status: "refused", refusal_reason: "paused", result_proposal_id: null });
    expect(await reservation(r.job_id)).toBe("settled");
    await rpc("set_ai_pause", [project, false, null, U.stephen, randomUUID()]);
  });

  it("REQ-AI-13 at hand-out: a disabled profile's queued job is ended, never claimed", async () => {
    const r = await request();
    await q(`select set_config('sdd.profile_enable', 'on', false)`);
    await q(`update profiles set enabled = false where id = $1`, [cloudProfile]);
    expect(await rpc("cloud_claim", [r.job_id])).toEqual({ status: "none", job_id: r.job_id });
    expect(await job(r.job_id)).toMatchObject({ status: "refused", refusal_reason: "profile_unavailable" });
    // REC-AUDIT-006 DB1-7 (0154): expire_jobs ends it with an end time, as every other path that ends a job refused
    const ended = await job(r.job_id); expect(ended.completed_at).not.toBeNull();
    expect(Math.abs(Date.parse(ended.completed_at) - Date.now())).toBeLessThan(60_000);
    await q(`update profiles set enabled = true where id = $1`, [cloudProfile]);
    await q(`select set_config('sdd.profile_enable', '', false)`);
  });
});

describe("the sending routes", () => {
  it("the request route schedules the send after its answer for a cloud job only; with no key-encryption key it answers the refusal key_unavailable and schedules nothing", async () => {
    deferred.length = 0; as(U.demo);
    const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
    const r = await res(requestRoute(req("POST", { conversationId: conv, profileId: localProfile, requestId: randomUUID() })));
    expect(r.status).toBe(202); expect(deferred).toHaveLength(0);
    await rpc("cancel_inference_job", [r.body.job_id, U.demo, randomUUID()]);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const rn = await res(requestRoute(req("POST", { conversationId: conv, profileId: cloudProfile, requestId: randomUUID() })));
    expect(rn.status).toBe(423); expect(rn.body.reason).toBe("sdd:key_unavailable"); expect(deferred).toHaveLength(0);
    expect((await job(rn.body.job_id))).toMatchObject({ status: "refused", refusal_reason: "key_unavailable", device_id: null, failure: null });
    expect(await reservation(rn.body.job_id)).toBe("released");
    // with a key-encryption key the answer comes first and the send after it; the slot's ciphertext here is not a real one, so the
    // send ends refused key_unavailable too, and nothing leaves the server
    vi.stubEnv("PROVIDER_KEY_ENCRYPTION_KEY_V1", Buffer.alloc(32, 5).toString("base64")); vi.stubEnv("PROVIDER_KEY_ENCRYPTION_KEY_CURRENT", "1");
    try {
      const rc = await res(requestRoute(req("POST", { conversationId: conv, profileId: cloudProfile, requestId: randomUUID() })));
      expect(rc.status).toBe(202); expect(deferred).toHaveLength(1);
      expect((await job(rc.body.job_id)).status).toBe("queued");
      await deferred[0]();
      expect((await job(rc.body.job_id))).toMatchObject({ status: "refused", refusal_reason: "key_unavailable", device_id: null, failure: null });
      expect(await reservation(rc.body.job_id)).toBe("released");
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); fetchSpy.mockRestore(); }
  });

  it("the sweep sends queued cloud jobs oldest first, claiming each just before sending, and stops claiming at its deadline", async () => {
    expect(SWEEP_DEADLINE_MS).toBe((300 - 120 - 30) * 1000);
    const a = await request(); const b = await request();
    let t = 0; const now = () => t;
    const resolveKey = vi.fn(async () => { t += SWEEP_DEADLINE_MS; return { ok: false as const, code: "key_unavailable" }; });   // the first send uses the time up
    const report = await sweepCloudJobs(db(), { resolveKey, now });
    expect(report).toEqual({ attempted: 1, outcomes: { refused: 1 }, stopped_at_deadline: true, errors: 0 });
    expect((await job(a.job_id)).status).toBe("refused"); expect((await job(b.job_id)).status).toBe("queued");
    expect((await sweepCloudJobs(db(), { resolveKey: placeholderResolveKey })).outcomes).toEqual({ refused: 1 });
    expect((await job(b.job_id)).status).toBe("refused");
    expect(await sendCloudJob(db(), b.job_id, { resolveKey: placeholderResolveKey })).toEqual({ status: "none", job_id: b.job_id });
  });

  // REC-AUDIT-006 DB1-2 (0153): a cloud-only installation has no connector_claim, and nobody opens the job, so before 0153 a send
  // that stopped after its claim stayed 'claimed' and blocked the conversation's next request until it expired
  it("a server send whose lease lapsed is requeued and sent again by the next sweep, with no other reader", async () => {
    const r = await request(); const first = await rpc("cloud_claim", [r.job_id]); expect(first.attempt).toBe(1);
    await q(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [r.job_id]);   // the send stopped
    const conv = (await job(r.job_id)).conversation_id;
    await expect(rpc("create_inference_request", [conv, cloudProfile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).rejects.toThrow(/ERR_CONFLICT/);
    expect(await rpc("cloud_queued_jobs", [50])).toEqual([r.job_id]);   // the only job the sweep has work for
    const resolveKey = vi.fn(async () => ({ ok: false as const, code: "key_unavailable" }));
    const report = await sweepCloudJobs(db(), { resolveKey });
    expect(report).toEqual({ attempted: 1, outcomes: { refused: 1 }, stopped_at_deadline: false, errors: 0 });
    expect(resolveKey).toHaveBeenCalledTimes(1);   // claimed again, as attempt 2, and sent
    const j = await job(r.job_id);
    expect(j).toMatchObject({ status: "refused", refusal_reason: "key_unavailable", attempts: 2, device_id: null });
    expect(j.availability.map((x: { event: string }) => x.event)).toContain("lease_lapsed");
    // the conversation is free again: the next request queues
    expect((await rpc("create_inference_request", [conv, cloudProfile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).status).toBe("queued");
    await rpc("cancel_inference_job", [(await q<{ id: string }>(`select id from inference_jobs where conversation_id = $1 and status = 'queued'`, [conv])).rows[0].id, U.demo, randomUUID()]);
  });

  it("a lapsed server send past its expiry is ended by the sweep's claim, and its reservation settled (DEC-323)", async () => {
    const r = await request(); await rpc("cloud_claim", [r.job_id]);
    await q(`update inference_jobs set lease_until = now() - interval '2 seconds', expires_at = now() - interval '1 second' where id = $1`, [r.job_id]);
    const report = await sweepCloudJobs(db(), { resolveKey: placeholderResolveKey });
    expect(report).toEqual({ attempted: 1, outcomes: { none: 1 }, stopped_at_deadline: false, errors: 0 });
    expect(await job(r.job_id)).toMatchObject({ status: "expired", lease_until: null, claim_id: null });
    expect((await job(r.job_id)).availability.at(-1)).toMatchObject({ event: "expired_running", detail: "the job expired while the server held it" });
    expect(await reservation(r.job_id)).toBe("settled");
    expect(await rpc("cloud_queued_jobs", [50])).toEqual([]);
  });

  it("the list never names a send whose lease is alive, a workstation's or an identity's job, or a local job", async () => {
    const r = await request(); await rpc("cloud_claim", [r.job_id]);
    expect(await rpc("cloud_queued_jobs", [50])).toEqual([]);   // held, lease alive
    const l = await request(localProfile); expect((await rpc("connector_claim", [TOK])).job_id).toBe(l.job_id);
    await q(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [l.job_id]);
    expect(await rpc("cloud_queued_jobs", [50])).toEqual([]);   // a workstation's lapsed lease is the connector's to requeue
    await rpc("cancel_inference_job", [r.job_id, U.demo, randomUUID()]); await rpc("cancel_inference_job", [l.job_id, U.demo, randomUUID()]);
  });

  it("cloud_queued_jobs stays a read (STABLE), and in maintenance the sweep stops before any job is requeued", async () => {
    expect((await q<{ v: string }>(`select provolatile v from pg_proc where proname = 'cloud_queued_jobs'`)).rows[0].v).toBe("s");
    const r = await request(); await rpc("cloud_claim", [r.job_id]);
    await q(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [r.job_id]);
    await rpc("set_maintenance", [true, "restore rehearsal", U.stephen, randomUUID()]);
    try {
      await expect(sweepCloudJobs(db(), { resolveKey: placeholderResolveKey })).rejects.toMatchObject({ code: "UNAVAILABLE" });
      expect((await job(r.job_id)).status).toBe("claimed");   // expire_jobs stays skipped in maintenance
    } finally { await rpc("set_maintenance", [false, "rehearsal done", U.stephen, randomUUID()]); }
    expect((await sweepCloudJobs(db(), { resolveKey: placeholderResolveKey })).outcomes).toEqual({ refused: 1 });
    expect((await job(r.job_id))).toMatchObject({ status: "refused", attempts: 2 });
  });
});
