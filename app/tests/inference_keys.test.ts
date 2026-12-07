// T-KEYS01-05 deciding evidence, rechecks (spec REQ-KEY-06, REQ-KEY-07; AC-74 no reroute, AC-73; plan §6 rows 74 and 73; ADR-010
// point 4; migration 0117): what was checked when a cloud request was created is checked again when the server sends it and when its
// result arrives, in REQ-KEY-06's order. A queued or handed-out request whose requester lost admission or membership ends refused
// requester_not_member before any key is read; one whose chosen key was removed, replaced (a new row, the old deleted), withdrawn with
// the member-key permission, or ended with the owner's admission ends refused key_unavailable, and an invalid one key_invalid; each
// releases its reservation, and nothing moves to another key, member, device or profile. A send without a key-encryption key ends
// refused key_unavailable and the row is not removed.
import { describe, it, expect, vi, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { boot, serverMock, state } from "./api/_harness";
import { U } from "./db";
import { INFERENCE_REFUSAL_CODES } from "@/domain/inference";
/** The code a refusal answers for a stored reason (T-GOD02-04c, DEC-403); the stored refusal_reason keeps its value. */
const code = (r: string) => INFERENCE_REFUSAL_CODES[r as keyof typeof INFERENCE_REFUSAL_CODES];

vi.mock("@/db/server", () => serverMock());
const { transitionClient } = await import("@/db/server");
const { chosenKey, sendCloudJob } = await import("@/domain/providers");

const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args);
const rpc = async <T = any>(fn: string, args: unknown[]): Promise<T> =>   // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read back
  (await q<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const db = () => transitionClient() as unknown as SupabaseClient;
const job = async (id: string) => (await q<Record<string, any>>(`select * from inference_jobs where id = $1`, [id])).rows[0];   // eslint-disable-line @typescript-eslint/no-explicit-any -- a row read back
const good = { proposal: { title: "Draft", intent: "AI intent", answered_questions: [], open_questions: [] }, usage: { prompt_tokens: 1, completion_tokens: 1 }, observed: {}, warnings: [] };
let draft: string; let seq = 0;

async function person() {
  const id = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `k${++seq}@example.test`]);
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
  return id;
}
async function cloud() {
  const id = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd) values ($1, 'cloud:anthropic', 'cloud', 'm', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`, [`c-${randomUUID()}`])).rows[0].id;
  await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
  await rpc("set_member_keys", [id, true, (await q<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).rows[0].s, U.stephen, randomUUID()]);
  return id;
}
/** A key row written directly (its ciphertext is not read by these rechecks). */
const key = async (p: string, owner: string | null) => (await q<{ id: string }>(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by)
  values (gen_random_uuid(), $1, $2, $3, 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $4) returning id`, [p, owner ? "member" : "organization", owner, owner ?? U.stephen])).rows[0].id;
async function request(who: string, p: string) {
  const conv = (await rpc("start_conversation", [state.project, draft, "c", who, randomUUID()])).conversation_id;
  return rpc("create_inference_request", [conv, p, "discovery.propose", "gen-draft-v1", who, randomUUID()]);
}
const claim = (id: string) => rpc("cloud_claim", [id]);
const reservation = async (id: string) => (await q<{ status: string }>(`select status from allowance_reservations where job_id = $1`, [id])).rows[0]?.status;

beforeAll(async () => {
  await boot();
  await q(`update org_policy set cap_usd = 1000 where id = 1`);   // room under the shared cap for the organization-key jobs below (DEC-318: a cloud profile is paid)
  draft = (await rpc("create_draft", [state.project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [state.project, draft, 0, JSON.stringify({ title: "Draft", intent: "v1", answered_questions: [] }), U.demo, randomUUID()]);
});

/** Each change after creation, and the reason the send and the result then end the request with. */
const CASES: Array<[string, string, (a: { p: string; u: string; k: string }) => Promise<unknown>]> = [
  ["the requester's membership ended", "requester_not_member", ({ u }) => q(`update memberships set effective_to = now() where user_id = $1 and effective_to is null`, [u])],
  ["the key was removed by its owner", "key_unavailable", ({ p, u }) => rpc("remove_provider_key", [p, "member", u, "removed_by_owner", u, randomUUID()])],
  ["the key was replaced (a new row, the old deleted)", "key_unavailable", async ({ p, u, k }) => { await q(`delete from provider_keys where id = $1`, [k]); await key(p, u); }],
  ["S withdrew member keys for the profile", "key_unavailable", ({ p }) => rpc("set_member_keys", [p, false, null, U.stephen, randomUUID()])],
  ["the provider refused the key earlier (invalid)", "key_invalid", ({ k }) => q(`update provider_keys set state = 'invalid' where id = $1`, [k])],
];

describe("REQ-KEY-06 at the send: a queued request is ended, never claimed, and no key is read", () => {
  it.each(CASES)("%s → refused %s, its reservation released, nothing sent", async (_, reason, change) => {
    const p = await cloud(); const u = await person(); const k = await key(p, u); await key(p, null);
    const r = await request(u, p);
    expect(r).toMatchObject({ status: "queued", key_source: "member" });
    await change({ p, u, k });
    const read = vi.fn(async () => ({ ok: true as const, key: "never" }));
    const out = await sendCloudJob(db(), r.job_id, { resolveKey: read });
    expect(out).toEqual({ status: "refused", job_id: r.job_id, reason: code(reason) });
    expect(read).not.toHaveBeenCalled();
    expect(await job(r.job_id)).toMatchObject({ status: "refused", refusal_reason: reason, key_source: "member", key_owner: u, key_id: k, device_id: null });
    expect(await reservation(r.job_id)).toBeUndefined();   // a member key reserved nothing; an organization one is released (below)
  });
  it("an organization-key request's reservation is released when its key is removed before the send", async () => {
    const p = await cloud(); const u = await person(); await key(p, null);
    const r = await request(u, p);
    expect(await reservation(r.job_id)).toBe("reserved");
    await rpc("remove_provider_key", [p, "organization", null, "removed_by_owner", U.stephen, randomUUID()]);
    expect(await claim(r.job_id)).toEqual({ status: "refused", job_id: r.job_id, reason: "sdd:key_unavailable" });
    expect(await reservation(r.job_id)).toBe("released");
  });
});

describe("REQ-KEY-06 at the result: a handed-out request is ended refused and stores nothing", () => {
  it.each(CASES)("%s after the claim → refused %s at the result, no proposal", async (_, reason, change) => {
    const p = await cloud(); const u = await person(); const k = await key(p, u);
    const r = await request(u, p);
    const c = await claim(r.job_id);
    expect(c).toMatchObject({ status: "claimed", key: { source: "member", key_id: k } });
    await change({ p, u, k });
    expect(await rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(good), randomUUID()])).toMatchObject({ status: "refused", reason: code(reason), proposed: false });
    expect(await job(r.job_id)).toMatchObject({ status: "refused", refusal_reason: reason, result_proposal_id: null });
  });
  it("unchanged, the result is stored and a member key's reported usage kept for reporting", async () => {
    const p = await cloud(); const u = await person(); await key(p, u);
    const r = await request(u, p); const c = await claim(r.job_id);
    expect(await rpc("cloud_result", [r.job_id, c.claim_id, JSON.stringify(good), randomUUID()])).toMatchObject({ status: "stored" });
    expect((await job(r.job_id)).reported_usage).toEqual(good.usage);
  });
});

describe("an admission ended by S ends the person's requests itself (REQ-KEY-09)", () => {
  it("queued and handed-out cloud requests end refused requester_not_member in the same change; neither is sent nor stored afterwards", async () => {
    const p = await cloud(); const u = await person(); await key(p, u);
    const a = await request(u, p);
    const c = await claim(a.job_id);
    await rpc("end_admission", [u, "left", U.stephen, randomUUID()]);
    expect(await job(a.job_id)).toMatchObject({ status: "refused", refusal_reason: "requester_not_member" });
    await expect(rpc("cloud_result", [a.job_id, c.claim_id, JSON.stringify(good), randomUUID()])).rejects.toThrow(/ERR_STALE/);
    expect(await sendCloudJob(db(), a.job_id, { resolveKey: async () => ({ ok: true as const, key: "never" }) })).toEqual({ status: "none", job_id: a.job_id });
  });
});

describe("no key-encryption key at the send (REQ-KEY-07)", () => {
  it("the routes' resolver answers key_unavailable: the job ends refused key_unavailable and the key row is not removed", async () => {
    const p = await cloud(); const u = await person(); await key(p, u);
    for (const k of Object.keys(process.env).filter((n) => n.startsWith("PROVIDER_KEY_ENCRYPTION_KEY"))) delete process.env[k];
    const r = await request(u, p);
    expect(await sendCloudJob(db(), r.job_id, { resolveKey: chosenKey(db()) })).toEqual({ status: "refused", job_id: r.job_id, reason: "key_unavailable" });
    expect((await q(`select state from provider_keys where profile_id = $1`, [p])).rows).toEqual([{ state: "saved" }]);
    expect((await q(`select 1 from provider_key_events where profile_id = $1 and event = 'removed'`, [p])).rows).toEqual([]);
  });
});

// Agent review M1, L10 (0119): a provider answer that arrives after the state changed ends the job as the result would: refused with
// the reason, nothing marked invalid; with nothing changed, a 401 still marks the chosen row (through the one writer).
describe("REQ-KEY-06 at a failure: cloud_fail reads the same recheck as cloud_result", () => {
  const fail = (id: string, claim: string, reason: string, status: number | null) => rpc("cloud_fail", [id, claim, reason, status, null, randomUUID()]);
  it("the key removed during the call: a 401 ends the job refused key_unavailable and marks nothing", async () => {
    const p = await cloud(); const u = await person(); const k = await key(p, u);
    const r = await request(u, p); const c = await claim(r.job_id);
    await rpc("remove_provider_key", [p, "member", u, "removed_by_owner", u, randomUUID()]);
    expect(await fail(r.job_id, c.claim_id, "key_invalid", 401)).toMatchObject({ status: "refused", reason: "sdd:key_unavailable" });
    expect(await job(r.job_id)).toMatchObject({ status: "refused", refusal_reason: "key_unavailable", failure: null });
    expect((await q(`select 1 from provider_key_events where event = 'marked_invalid' and profile_id = $1`, [p])).rows).toEqual([]);
    void k;
  });
  it("the requester's membership ended during the call: a 500 ends the job refused requester_not_member, not lost", async () => {
    const p = await cloud(); const u = await person(); await key(p, u);
    const r = await request(u, p); const c = await claim(r.job_id);
    await q(`update memberships set effective_to = now() where user_id = $1 and effective_to is null`, [u]);
    expect(await fail(r.job_id, c.claim_id, "provider_unavailable", 500)).toMatchObject({ status: "refused", reason: "sdd:requester_not_member" });
  });
  it("a row marked invalid between the claim and the decryption ends the job refused key_invalid, not failed", async () => {
    const p = await cloud(); const u = await person(); const k = await key(p, u);
    const r = await request(u, p); const c = await claim(r.job_id);
    await q(`update provider_keys set state = 'invalid' where id = $1`, [k]);
    expect(await fail(r.job_id, c.claim_id, "key_invalid", null)).toMatchObject({ status: "refused", reason: "sdd:key_invalid" });
  });
  it("nothing changed: a 401 fails the job key_invalid and marks the chosen row, once, with no actor", async () => {
    const p = await cloud(); const u = await person(); const k = await key(p, u);
    const r = await request(u, p); const c = await claim(r.job_id);
    expect(await fail(r.job_id, c.claim_id, "key_invalid", 401)).toMatchObject({ status: "failed", reason: "key_invalid" });
    expect((await q(`select state from provider_keys where id = $1`, [k])).rows).toEqual([{ state: "invalid" }]);
    expect((await q(`select actor_id from provider_key_events where event = 'marked_invalid' and profile_id = $1`, [p])).rows).toEqual([{ actor_id: null }]);
  });
});
