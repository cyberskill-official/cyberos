// T-GUI02-03 deciding evidence (profile interface over the neutral contract; unavailable/paused/capped states; connector):
// AC-07 outage/paused preserve manual work; REQ-AI-08 membership and pairing rechecked before dispatch and on result,
// revoked credentials refused, stale results not applied; REQ-AI-09 bounded jobs, per-device concurrency, expiry.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
// Synthetic fixtures run at tier T1 (DEC-019); the assurance rules themselves are tested in route_assurance.test.ts.
const T1 = { assurance: { tier: "T1" } };
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let draft: string; let conv: string; let local: string; let TOK: string; let TOK2: string;
// Since 0030 renew, result and fail name the claim they belong to. These older tests pass the job's current claim (looked up
// here) so they keep testing what they were written for; stale-claim rejection is tested in connector_availability.test.ts.
const OLD_ARITY: Record<string, number> = { connector_renew: 2, connector_result: 4, connector_fail: 5 };
async function withClaim(fn: string, args: unknown[]): Promise<unknown[]> {
  if (OLD_ARITY[fn] !== args.length) return args;
  const c = await db.query<{ claim_id: string | null }>(`select claim_id from inference_jobs where id = $1`, [args[1]]);
  return [args[0], args[1], c.rows[0]?.claim_id ?? null, ...args.slice(2)];
}
const rpc = async (fn: string, rawArgs: unknown[]) => { const args = await withClaim(fn, rawArgs); const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const h = (s: string) => createHash("sha256").update(s).digest("hex");
// One AI request in flight per conversation (0030): each request here starts its own conversation on the same draft.
const request = async (actor = U.demo) => {
  conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
  return rpc("create_inference_request", [conv, local, "discovery.propose", "gen-draft-v1", actor, randomUUID()]);
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
  local = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('ollama-gemma4', 'ollama', 'local', 'gemma4:e4b', true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, local, U.stephen]);
});

describe("pairing", () => {
  it("member issues a one-time code; connector pairs once; the code cannot be reused; only the token hash is stored", async () => {
    const c = await rpc("create_pairing_code", [U.demo, randomUUID()]); expect(c.code).toMatch(/^[0-9A-F]{20}$/);
    TOK = h("device-token-1");
    const p = await rpc("pair_device", [c.code, "Demo's MacBook", TOK]); expect(p).toMatchObject({ status: "paired", user_id: U.demo });
    // refused, and returned rather than raised so the failed attempt is counted (0048, REC-AUDIT-004 F-034); the route answers 403
    expect(await rpc("pair_device", [c.code, "again", h("x")])).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    const c2 = await rpc("create_pairing_code", [U.demo, randomUUID()]); TOK2 = h("device-token-2"); await rpc("pair_device", [c2.code, "second device", TOK2]);
    await expect(rpc("create_pairing_code", [U.pending, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("claim, lease, result", () => {
  it("queued job is claimed by the owner's device with a 60 s lease; a second device sees none; the busy device cannot take a second job", async () => {
    const r = await request(); expect(r.status).toBe("queued");
    const r2 = await request(); expect(r2.status).toBe("queued");
    const c = await rpc("connector_claim", [TOK]); expect(c).toMatchObject({ status: "claimed", job_id: r.job_id, lease_seconds: 60 });
    expect(c.request.selected_context).toEqual([]); expect(c.request.source_draft.version).toBe(1);
    expect((await rpc("connector_claim", [TOK])).status).toBe("busy");
    const c2 = await rpc("connector_claim", [TOK2]); expect(c2).toMatchObject({ status: "claimed", job_id: r2.job_id });
    expect((await rpc("connector_renew", [TOK, c.job_id])).status).toBe("renewed");
    await expect(rpc("connector_renew", [TOK2, c.job_id])).rejects.toThrow(/lease not held/);
    const res = await rpc("connector_result", [TOK, c.job_id, JSON.stringify({ observed: T1, proposal: { intent: "AI suggestion" }, usage: { tokens: 10 } }), randomUUID()]);
    expect(res).toMatchObject({ status: "stored", stale_draft: false, applied: false });
    const prop = await db.query<{ source: string; status: string; base_version: number }>(`select source, status, base_version from proposals where id = $1`, [res.proposal_id]);
    expect(prop.rows[0]).toEqual({ source: "ai", status: "proposed", base_version: 1 });   // editable proposal, not applied
    const cur = await db.query<{ current_version: number }>(`select current_version from drafts where id = $1`, [draft]); expect(cur.rows[0].current_version).toBe(1);
    const res2 = await rpc("connector_result", [TOK2, c2.job_id, JSON.stringify({ observed: T1, proposal: { intent: "kept" } }), randomUUID()]); expect(res2.status).toBe("stored");
  });
  it("stale draft: a result for a moved-on draft is stored for reconciliation and flagged, never applied; applying it conflicts", async () => {
    const r = await request(); const c = await rpc("connector_claim", [TOK]); expect(c.job_id).toBe(r.job_id);
    await rpc("save_draft", [project, draft, 1, JSON.stringify({ intent: "human v2" }), U.demo, randomUUID()]);
    const res = await rpc("connector_result", [TOK, c.job_id, JSON.stringify({ observed: T1, proposal: { intent: "built on v1" } }), randomUUID()]);
    expect(res.stale_draft).toBe(true);
    const a = await rpc("apply_proposal", [res.proposal_id, null, U.demo, randomUUID()]); expect(a.proposal_status).toBe("conflicted");
  });
  it("tool-call outputs are rejected; result is idempotent by request id; a revoked device is refused", async () => {
    const r = await request(); const c = await rpc("connector_claim", [TOK]);
    await expect(rpc("connector_result", [TOK, c.job_id, JSON.stringify({ tool_calls: [{ name: "shell" }] }), randomUUID()])).rejects.toThrow(/tool-call outputs are rejected/);
    const req = randomUUID(); const a = await rpc("connector_result", [TOK, c.job_id, JSON.stringify({ observed: T1, proposal: { intent: "x" } }), req]); const b = await rpc("connector_result", [TOK, c.job_id, JSON.stringify({ observed: T1, proposal: { intent: "x" } }), req]);
    expect(b).toEqual(a);
    const dev = await db.query<{ id: string }>(`select id from devices where token_hash = $1`, [TOK2]);
    await rpc("revoke_device", [dev.rows[0].id, U.demo, randomUUID()]);
    await expect(rpc("connector_claim", [TOK2])).rejects.toThrow(/unknown or revoked device/);
    expect(r.status).toBe("queued");
  });
  it("membership rechecked before dispatch: a removed member's queued job is not claimable; expiry and lapsed leases return jobs to the queue", async () => {
    const r = await request();
    await db.query(`with u as (insert into users (id, email, admitted_at) values (gen_random_uuid(), 'extra.member@example.test', now()) returning id) insert into memberships (project_id, user_id, created_by) select $1, id, $2 from u`, [project, U.stephen]);   // a fourth current member: the removal below does not lower the case (REQ-TEAM-08)
    await rpc("remove_member", [project, U.demo, U.stephen, randomUUID()]);
    expect((await rpc("connector_claim", [TOK])).status).toBe("none");
    await rpc("add_member", [project, U.demo, U.stephen, randomUUID()]);
    const c = await rpc("connector_claim", [TOK]); expect(c.job_id).toBe(r.job_id);
    await db.query(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [r.job_id]);
    await rpc("expire_jobs", []);
    expect((await db.query<{ status: string }>(`select status from inference_jobs where id = $1`, [r.job_id])).rows[0].status).toBe("queued");
    await db.query(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [r.job_id]);
    await rpc("expire_jobs", []);
    expect((await db.query<{ status: string }>(`select status from inference_jobs where id = $1`, [r.job_id])).rows[0].status).toBe("expired");
  });
});

describe("§13 paused state", () => {
  it("A pauses AI for the project: requests are refused with reason paused; manual save still works; member cannot pause", async () => {
    await expect(rpc("set_ai_pause", [project, true, "x", U.demo, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
    const before = await request(); expect(before.status).toBe("queued");
    await rpc("set_ai_pause", [project, true, "evaluation pending", U.stephen, randomUUID()]);
    // REQ-AI-13, AC-57: the request queued before the pause ended refused in the same change and is never handed out
    expect((await db.query(`select status, refusal_reason from inference_jobs where id = $1`, [before.job_id])).rows[0]).toEqual({ status: "refused", refusal_reason: "paused" });
    expect((await rpc("connector_claim", [TOK])).status).toBe("none");
    expect(await request()).toMatchObject({ status: "refused", reason: "sdd:ai_paused" });
    const cur = (await db.query<{ current_version: number }>(`select current_version from drafts where id = $1`, [draft])).rows[0].current_version;
    expect((await rpc("save_draft", [project, draft, cur, JSON.stringify({ intent: "manual still fine" }), U.demo, randomUUID()])).status).toBe("saved");
    await rpc("set_ai_pause", [project, false, null, U.stephen, randomUUID()]);
    expect((await request()).status).toBe("queued");
  });
});
