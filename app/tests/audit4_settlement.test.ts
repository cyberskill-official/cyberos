// REC-AUDIT-004 F-094 (C-33 bug path; AC-07, REQ-AI-07, C-22): a completed job's reservation is settled in the same transaction
// as its result (a paid profile at the reported usage.cost_usd, or at its estimate when none is reported; a zero-cost profile is
// released), and the cap decision first expires overdue jobs, so an expired job's reservation no longer counts against the cap
// until someone happens to claim or view a job.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

type Json = Record<string, unknown>;
let db: Db; let project: string; let draft: string; let local: string; let paid: string; const TOK = createHash("sha256").update("settle-device").digest("hex");
const rpc = async (fn: string, args: unknown[]) => { const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const queue = async (profile: string) => {
  const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id as string;
  return rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]);
};
const complete = async (job: string, usage?: Json) => {
  const c = await rpc("connector_claim", [TOK]); expect(c).toMatchObject({ status: "claimed", job_id: job });
  const body = { proposal: { intent: "x" }, observed: { assurance: { tier: "T1" } }, ...(usage ? { usage } : {}) };
  expect((await rpc("connector_result", [TOK, job, c.claim_id, JSON.stringify(body), randomUUID()])).status).toBe("stored");
};
const reservations = async (job: string) =>
  (await db.query<{ status: string; amount_usd: string }>(`select status, amount_usd::text from allowance_reservations where job_id = $1`, [job])).rows;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id as string;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  local = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
  paid = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled, tier) values ('lm-paid', 'lmstudio', 'local', 'p', true, 0.05, true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3), ($1, $4, $3)`, [project, local, U.stephen, paid]);
  await db.query(`update org_policy set cap_usd = 0.06 where id = 1`);
  await rpc("pair_device", [(await rpc("create_pairing_code", [U.demo, randomUUID()])).code, "Demo's Mac", TOK]);
});

describe("F-094 a completed job's reservation is settled with its result", () => {
  it("a zero-cost profile: the reservation is released, nothing stays reserved", async () => {
    const job = (await queue(local)).job_id as string; await complete(job, { prompt_tokens: 10, completion_tokens: 20 });
    expect(await reservations(job)).toEqual([{ status: "released", amount_usd: "0.0000" }]);
  });
  it("a paid profile with a reported cost: settled at its estimate (DEC-128); allowance_status shows it settled, nothing reserved", async () => {
    const job = (await queue(paid)).job_id as string; await complete(job, { cost_usd: 0.02 });
    expect(await reservations(job)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    const st = await rpc("allowance_status", []);
    expect(Number(st.reserved_usd)).toBe(0); expect(Number(st.settled_usd)).toBeCloseTo(0.05);
  });
  it("a paid profile without a reported cost: settled at its estimate (never under-counted)", async () => {
    await db.query(`update org_policy set cap_usd = 1 where id = 1`);
    const job = (await queue(paid)).job_id as string; await complete(job);
    expect(await reservations(job)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
  });
});

describe("F-094 the cap decision does not wait for a claim or a job view to release expired reservations", () => {
  it("an expired job's reservation is released before the next reservation is counted", async () => {
    await db.query(`update org_policy set cap_usd = coalesce((select sum(amount_usd) from allowance_reservations where status in ('reserved', 'settled')), 0) + 0.06 where id = 1`);
    const first = (await queue(paid)).job_id as string;
    await db.query(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [first]);
    const second = await queue(paid);
    expect(second.status).toBe("queued");
    expect(await reservations(first)).toEqual([{ status: "released", amount_usd: "0.0000" }]);
    await db.query(`update org_policy set cap_usd = 0 where id = 1`);
  });
});
