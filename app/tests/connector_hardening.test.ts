// T-AIPORT01-02 deciding evidence, server side (migration 0028; architecture §7; spec REQ-AI-06, REQ-AI-08, REQ-AI-11, AC-27;
// plan §4.6 negative tests): the claim carries the source draft and selected same-project drafts only; renew, result and fail
// recheck pairing and membership; an idempotency key replays only its own job; result bodies are validated and tool-call
// markers anywhere are rejected; a refused job ends 'failed' with nothing proposed and its reservation released.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
// Synthetic fixtures run at tier T1 (DEC-019); the assurance rules themselves are tested in route_assurance.test.ts.
const T1 = { assurance: { tier: "T1" } };
import { open, seed, U, type Db } from "./db";

type Json = Record<string, unknown>;
let db: Db; let project: string; let other: string; let draft: string; let ctxDraft: string; let foreignDraft: string; let conv: string; let local: string; let TOK: string;
// Since 0030 renew, result and fail name the claim they belong to. These older tests pass the job's current claim (looked up
// here) so they keep testing what they were written for; stale-claim rejection is tested in connector_availability.test.ts.
const OLD_ARITY: Record<string, number> = { connector_renew: 2, connector_result: 4, connector_fail: 5 };
async function withClaim(fn: string, args: unknown[]): Promise<unknown[]> {
  if (OLD_ARITY[fn] !== args.length) return args;
  const c = await db.query<{ claim_id: string | null }>(`select claim_id from inference_jobs where id = $1`, [args[1]]);
  return [args[0], args[1], c.rows[0]?.claim_id ?? null, ...args.slice(2)];
}
const rpc = async (fn: string, rawArgs: unknown[]) => { const args = await withClaim(fn, rawArgs); const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const request = async () => (await rpc("create_inference_request", [conv, local, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
const claimFor = async (job: string) => { const c = await rpc("connector_claim", [TOK]); expect(c.job_id).toBe(job); return c; };
const jobRow = async (id: string) => (await db.query<{ status: string; failure: Json | null; result_proposal_id: string | null }>(`select status, failure, result_proposal_id from inference_jobs where id = $1`, [id])).rows[0];

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc("create_draft", [project, "Source", U.demo, randomUUID()])).draft_id as string;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "source v1" }), U.demo, randomUUID()]);
  ctxDraft = (await rpc("create_draft", [project, "Context", U.demo, randomUUID()])).draft_id as string;
  await rpc("save_draft", [project, ctxDraft, 0, JSON.stringify({ intent: "selected context" }), U.demo, randomUUID()]);
  await rpc("create_draft", [project, "Unselected", U.demo, randomUUID()]);
  other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen])).rows[0].id;
  await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2), ($1, $3, $2)`, [other, U.stephen, U.demo]);
  foreignDraft = (await rpc("create_draft", [other, "Foreign", U.demo, randomUUID()])).draft_id as string;
  await rpc("save_draft", [other, foreignDraft, 0, JSON.stringify({ intent: "other project" }), U.demo, randomUUID()]);
  conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id as string;
  await rpc("select_context", [conv, "draft", ctxDraft, U.demo, randomUUID()]);
  await expect(rpc("select_context", [conv, "draft", foreignDraft, U.demo, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
  local = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm-local', 'lmstudio', 'local', 'qwen3-8b', true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, local, U.stephen]);
  TOK = h("device-token-hardening");
  const c = await rpc("create_pairing_code", [U.demo, randomUUID()]);
  await rpc("pair_device", [c.code, "Demo's MacBook", TOK]);
});

describe("pairing input", () => {
  it("refuses a token hash that is not a sha256 digest and an empty device name; the code stays usable", async () => {
    const c = await rpc("create_pairing_code", [U.demo, randomUUID()]);
    await expect(rpc("pair_device", [c.code, "mac", "cyb_plaintext_token"])).rejects.toThrow(/sha256 hex digest/);
    await expect(rpc("pair_device", [c.code, "  ", h("y")])).rejects.toThrow(/device name/);
    expect((await rpc("pair_device", [c.code, "mac", h("z")])).status).toBe("paired");
  });
});

describe("claim material (REQ-AI-06)", () => {
  it("carries the source draft at the base version and the selected same-project draft; nothing unselected or foreign; lease and expiry bound the job", async () => {
    const job = await request(); const c = await claimFor(job);
    expect(c.lease_seconds).toBe(60); expect(c.expires_in_seconds).toBeGreaterThan(500); expect(c.expires_in_seconds).toBeLessThanOrEqual(600);
    const m = c.material as { source_draft: Json; selected_context: Json[] };
    expect(m.source_draft).toEqual({ intent: "source v1" });
    expect(m.selected_context).toHaveLength(1);
    expect(m.selected_context[0]).toMatchObject({ ref_type: "draft", ref_id: ctxDraft, content: { intent: "selected context" } });
    expect(JSON.stringify(c)).not.toMatch(/Unselected|other project/);
    await rpc("connector_result", [TOK, job, JSON.stringify({ observed: T1, proposal: { intent: "x" } }), randomUUID()]);
  });
  it("the source material is the request's base version even after the draft moved on", async () => {
    const job = await request();
    await rpc("save_draft", [project, draft, 1, JSON.stringify({ intent: "source v2" }), U.demo, randomUUID()]);
    const c = await claimFor(job);
    expect((c.material as { source_draft: Json }).source_draft).toEqual({ intent: "source v1" });
    const r = await rpc("connector_result", [TOK, job, JSON.stringify({ observed: T1, proposal: { intent: "on v1" } }), randomUUID()]);
    expect(r).toMatchObject({ stale_draft: true, applied: false });
  });
});

describe("result validation and idempotency (REQ-AI-11, plan §4.6)", () => {
  it("rejects tool-call markers anywhere, unknown fields and a missing proposal; the job stays held", async () => {
    const job = await request(); await claimFor(job);
    const bad = [
      [{ proposal: { intent: "x", tool_calls: [{ name: "shell" }] } }, /tool-call outputs are rejected/],
      [{ proposal: { parts: [{ type: "tool_use", name: "fs" }] } }, /tool-call outputs are rejected/],
      [{ proposal: {}, observed: { function_call: { name: "x" } } }, /tool-call outputs are rejected/],
      [{ proposal: {}, raw: "anything" }, /unknown result field raw/],
      [{ usage: { tokens: 1 } }, /proposal must be an object/],
      [{ proposal: "text" }, /proposal must be an object/],
    ] as const;
    for (const [body, err] of bad) await expect(rpc("connector_result", [TOK, job, JSON.stringify(body), randomUUID()])).rejects.toThrow(err);
    expect((await jobRow(job)).status).toBe("claimed");
    const ok = await rpc("connector_result", [TOK, job, JSON.stringify({ proposal: { intent: "fine" }, usage: { total_tokens: 9 }, observed: { model: "qwen3-8b", ...T1 }, warnings: [] }), randomUUID()]);
    expect(ok.status).toBe("stored");
  });
  it("a retried result with the same key returns the same answer and one proposal; the key cannot be reused for another job", async () => {
    const job = await request(); await claimFor(job);
    const key = randomUUID(); const body = JSON.stringify({ observed: T1, proposal: { intent: "once" } });
    const a = await rpc("connector_result", [TOK, job, body, key]); const b = await rpc("connector_result", [TOK, job, body, key]);
    expect(b).toEqual(a);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from proposals where content = $1::jsonb`, [JSON.stringify({ intent: "once" })])).rows[0].n).toBe(1);
    const job2 = await request(); await claimFor(job2);
    await expect(rpc("connector_result", [TOK, job2, body, key])).rejects.toThrow(/ERR_CONFLICT/);
    await expect(rpc("connector_fail", [TOK, job2, "runtime_error", "x", key])).rejects.toThrow(/ERR_CONFLICT/);
    await rpc("connector_fail", [TOK, job2, "runtime_error", "cleanup", randomUUID()]);
  });
});

describe("connector_fail (REQ-AI-10: explicit, no silent fallback)", () => {
  it("ends the job 'failed' with its reason, proposes nothing, releases the reservation and is idempotent", async () => {
    const job = await request(); await claimFor(job);
    await expect(rpc("connector_fail", [TOK, job, "because", "x", randomUUID()])).rejects.toThrow(/unknown failure reason/);
    const key = randomUUID();
    const f = await rpc("connector_fail", [TOK, job, "tool_call_output", "runtime returned a tool call", key]);
    expect(f).toEqual({ status: "failed", job_id: job, reason: "tool_call_output", proposed: false });
    expect(await rpc("connector_fail", [TOK, job, "tool_call_output", "runtime returned a tool call", key])).toEqual(f);
    const row = await jobRow(job); expect(row.status).toBe("failed"); expect(row.result_proposal_id).toBeNull();
    expect(row.failure).toEqual({ reason: "tool_call_output", detail: "runtime returned a tool call" });
    const res = (await db.query<{ status: string }>(`select status from allowance_reservations where job_id = $1`, [job])).rows;
    expect(res.every((r) => r.status === "released")).toBe(true);
    await expect(rpc("connector_result", [TOK, job, JSON.stringify({ observed: T1, proposal: {} }), randomUUID()])).rejects.toThrow(/job not held/);
    expect((await rpc("connector_claim", [TOK])).status).toBe("none");   // a failed job is not retried silently
  });
  it("a lapsed lease or another device cannot fail the job", async () => {
    const job = await request(); await claimFor(job);
    const c2 = await rpc("create_pairing_code", [U.demo, randomUUID()]); const TOK2 = h("second-device"); await rpc("pair_device", [c2.code, "other", TOK2]);
    await expect(rpc("connector_fail", [TOK2, job, "runtime_error", "", randomUUID()])).rejects.toThrow(/job not held/);
    await db.query(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [job]);
    await expect(rpc("connector_fail", [TOK, job, "runtime_error", "", randomUUID()])).rejects.toThrow(/lease or job expired/);
    await db.query(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = $1`, [job]);
  });
});

describe("renew rechecks pairing and membership (REQ-AI-08)", () => {
  it("a removed member cannot renew; a revoked device cannot renew, post a result or fail", async () => {
    const job = await request(); await claimFor(job);
    await db.query(`with u as (insert into users (id, email, admitted_at) values (gen_random_uuid(), 'extra.member@example.test', now()) returning id) insert into memberships (project_id, user_id, created_by) select $1, id, $2 from u`, [project, U.stephen]);   // a fourth current member: the removal below does not lower the case (REQ-TEAM-08)
    await rpc("remove_member", [project, U.demo, U.stephen, randomUUID()]);
    await expect(rpc("connector_renew", [TOK, job])).rejects.toThrow(/membership no longer current/);
    await rpc("add_member", [project, U.demo, U.stephen, randomUUID()]);
    expect((await rpc("connector_renew", [TOK, job])).status).toBe("renewed");
    const dev = (await db.query<{ id: string }>(`select id from devices where token_hash = $1`, [TOK])).rows[0].id;
    await rpc("revoke_device", [dev, U.demo, randomUUID()]);
    await expect(rpc("connector_renew", [TOK, job])).rejects.toThrow(/unknown or revoked device/);
    await expect(rpc("connector_result", [TOK, job, JSON.stringify({ observed: T1, proposal: {} }), randomUUID()])).rejects.toThrow(/unknown or revoked device/);
    await expect(rpc("connector_fail", [TOK, job, "runtime_error", "", randomUUID()])).rejects.toThrow(/unknown or revoked device/);
  });

  it("a non-member's device gets the same ERR_STALE for an existing job as for a missing one on renew, result and fail (DEC-173, 0088)", async () => {
    await db.query(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where status in ('queued', 'claimed')`);   // the test above leaves one in flight
    const job = await request();
    const c = await rpc("create_pairing_code", [U.outsider, randomUUID()]); const OUT = h("outsider-device"); await rpc("pair_device", [c.code, "outsider", OUT]);
    const existing = rpc("connector_renew", [OUT, job, randomUUID()]).catch((e: Error) => e.message);
    const missing = rpc("connector_renew", [OUT, randomUUID(), randomUUID()]).catch((e: Error) => e.message);
    expect(await existing).toMatch(/ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )lease not held/);
    expect(await existing).toBe(await missing);
    for (const [fn, rest] of [["connector_result", [JSON.stringify({ observed: T1, proposal: {} }), randomUUID()]], ["connector_fail", ["runtime_error", "", randomUUID()]]] as const) {
      const e1 = await rpc(fn, [OUT, job, randomUUID(), ...rest]).catch((e: Error) => e.message);
      const e2 = await rpc(fn, [OUT, randomUUID(), randomUUID(), ...rest]).catch((e: Error) => e.message);
      expect(e1).toMatch(/ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )job not held by this device/);
      expect(e1).toBe(e2);   // connector_held_job: an existing job and a missing one answer alike (#335 review M1)
    }
    await db.query(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = $1`, [job]);
  });
});
