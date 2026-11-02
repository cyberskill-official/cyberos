// Agent review 6130228167 medium 4: 0058 settled a paid job at whatever usage.cost_usd the connector reported, from 0 to
// 99999999. A report above the estimate settled at that amount and locked the whole organization out at the cap until the
// period reset; settled rows have no correcting function. Since 0063 a reported cost is recorded as reported
// (allowance_reservations.reported_cost_usd) and the reservation settles at least(greatest(reported, 0), estimate): never
// above what the cap admitted. With no report it settles at the estimate (DEC-125). The three probes of the review:
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

type Json = Record<string, unknown>;
let db: Db; let project: string; let draft: string; let paid: string; let nextJob = ""; const TOK = createHash("sha256").update("review4-settle").digest("hex");
const rpc = async (fn: string, args: unknown[]) => { const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const queue = async () => {
  const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id as string;
  return rpc("create_inference_request", [conv, paid, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]);
};
const complete = async (job: string, usage?: Json) => {
  const c = await rpc("connector_claim", [TOK]); expect(c).toMatchObject({ status: "claimed", job_id: job });
  const body = { proposal: { intent: "x" }, observed: { assurance: { tier: "T1" } }, ...(usage ? { usage } : {}) };
  expect((await rpc("connector_result", [TOK, job, c.claim_id, JSON.stringify(body), randomUUID()])).status).toBe("stored");
};
const row = async (job: string) => (await db.query<{ status: string; amount_usd: string; reported: string | null }>(
  `select r.status, r.amount_usd::text, to_jsonb(r) ->> 'reported_cost_usd' as reported from allowance_reservations r where r.job_id = $1`, [job])).rows;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id as string;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  paid = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled, tier) values ('lm-paid', 'lmstudio', 'local', 'p', true, 0.05, true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, paid, U.stephen]);
  await db.query(`update org_policy set cap_usd = 0.2 where id = 1`);
  await rpc("pair_device", [(await rpc("create_pairing_code", [U.demo, randomUUID()])).code, "Demo's Mac", TOK]);
});

describe("review4 M4: the connector's reported cost is bounded by the estimate", () => {
  it("probe 1, 99999999 reported: settled at the estimate, the report recorded, and the next request is not refused at the cap", async () => {
    const job = (await queue()).job_id as string; await complete(job, { cost_usd: 99999999 });
    expect(await row(job)).toEqual([{ status: "settled", amount_usd: "0.0500", reported: "99999999.0000" }]);
    const next = await queue(); expect(next.status).toBe("queued"); nextJob = next.job_id as string;
  });
  it("probe 2, 0 reported: settled at the estimate (DEC-128: a paid job always settles at its estimate), the report recorded", async () => {
    const job = nextJob; await complete(job, { cost_usd: 0 });
    expect(await row(job)).toEqual([{ status: "settled", amount_usd: "0.0500", reported: "0.0000" }]);
  });
  it("probe 3, none reported: settled at the estimate, nothing recorded as reported", async () => {
    const job = (await queue()).job_id as string; await complete(job);
    expect(await row(job)).toEqual([{ status: "settled", amount_usd: "0.0500", reported: null }]);
  });
  it("a negative report changes nothing: settled at the estimate (DEC-128), never a credit", async () => {
    const job = (await queue()).job_id as string; await complete(job, { cost_usd: -5 });
    expect(await row(job)).toEqual([{ status: "settled", amount_usd: "0.0500", reported: "-5.0000" }]);
  });
});
