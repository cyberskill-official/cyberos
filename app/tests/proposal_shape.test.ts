// Finding DR-1 (EVAL-DRYRUN-2026-10-06, migration 0033): an AI proposal keeps the draft's fields and types. The connector refuses
// any other shape as invalid_output (parseProposal, tested in connector_client.test.ts); the server refuses it on the posted
// result as well, against the draft at the job's base version, and stores nothing. Treatment chosen by Stephen in session on
// 2026-10-06: refused as invalid_output. The server's rule and the connector's rule give the same issues.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildChatBody, proposalSchema, proposalShapeIssues, type NeutralRequest } from "../connector/runtime.ts";
import { open, seed, U, type Db } from "./db";

const T1 = { assurance: { tier: "T1" } };
const NINE = { title: "Seat reservation", intent: "Reserve study seats", answered_questions: [], open_questions: [], assumptions: [], requirements: [],
  acceptance_criteria: [], plan_tasks: [], non_goals: [] };
let db: Db; let project: string; let draft: string; let local: string; const TOK = createHash("sha256").update("shape-device").digest("hex");
const rpc = async <T = Record<string, unknown>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
type Claim = { status: string; job_id: string; claim_id: string };
const claimJob = async (): Promise<Claim> => {
  const conv = (await rpc<{ conversation_id: string }>("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
  await rpc("create_inference_request", [conv, local, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]);
  return rpc<Claim>("connector_claim", [TOK]);
};
const post = (c: Claim, proposal: unknown) => rpc<{ status: string; proposal_id: string }>("connector_result", [TOK, c.job_id, c.claim_id, JSON.stringify({ observed: T1, proposal }), randomUUID()]);
const proposals = async () => Number((await db.query<{ n: string }>(`select count(*) as n from proposals where project_id = $1`, [project])).rows[0].n);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc<{ draft_id: string }>("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify(NINE), U.demo, randomUUID()]);
  local = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('ollama-gemma4', 'ollama', 'local', 'gemma4:e4b', true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, local, U.stephen]);
  const code = await rpc<{ code: string }>("create_pairing_code", [U.demo, randomUUID()]);
  await rpc("pair_device", [code.code, "Demo's MacBook", TOK]);
});

describe("the server refuses a proposal without the draft's shape (DR-1, 0033)", () => {
  it("the dry-run shapes are refused as invalid_output and nothing is stored; the job stays held, so a proposal with the right shape is stored", async () => {
    const c = await claimJob(); expect(c.status).toBe("claimed");
    const before = await proposals();
    await expect(post(c, { ...NINE, requirements: [{ type: "functional", description: "book a seat", priority: "High" }] }))
      .rejects.toThrow(/ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )invalid_output: proposal does not match the draft's fields: requirements\[0\] is an object, expected a string/);
    const { non_goals: _dropped, ...fx04 } = { ...NINE, plan_tasks: [{ task: "T1", description: "zones", priority: "High" }] };
    await expect(post(c, fx04)).rejects.toThrow(/invalid_output: proposal does not match the draft's fields: .*missing non_goals/);
    expect(await proposals()).toBe(before);
    const ok = await post(c, { ...NINE, plan_tasks: ["T-1 seat map per zone"], non_goals: ["Payments (proposed)"] });
    expect(ok.status).toBe("stored"); expect(await proposals()).toBe(before + 1);
  });
});

describe("one rule in two places: the server's proposal_shape_issues and the connector's proposalShapeIssues agree", () => {
  // A fourth element pins what the rules decide, not only that they agree (agent review on PR #262, finding 3).
  const CASES: Array<[label: string, proposal: Record<string, unknown>, draft: unknown, expected?: string[]]> = [
    ["valid nine fields", { ...NINE, answered_questions: [{ question: "q", answer: "a" }], requirements: ["r"] }, NINE],
    ["list items as objects", { ...NINE, requirements: [{ a: 1 }, "ok", 3] }, NINE],
    ["dropped and added fields", { title: "t", intent: "i", notes: "n" }, NINE],
    ["wrong top-level types", { ...NINE, title: ["x"], intent: null, open_questions: "why?" }, NINE],
    ["answered_questions shapes", { ...NINE, answered_questions: [{ question: "q" }, { question: "q", answer: "a", extra: 1 }, "q", { question: 1, answer: "a" }] }, NINE],
    ["other fields keep the draft's type", { intent: "y", notes: ["more"], estimate: 5, flag: true }, { intent: "x", notes: "free", estimate: 3, flag: "yes" }],
    ["empty draft, discovery fields only", { intent: "first", requirements: ["r"], rationale: "added" }, null],
    ["empty draft object", { intent: 1 }, {}],
    // agent review on PR #257 (PRG-468), finding 1 (0034): an empty object is not a {question, answer} pair
    ["empty answered_questions item", { ...NINE, answered_questions: [{}] }, NINE, ["answered_questions[0] is not {question, answer} strings"]],
    // finding 2: Object.prototype names are fields like any other (own keys only), missing, unexpected or typed
    ["prototype names in the draft", { intent: "i" }, { intent: "x", constructor: "c", toString: "t", hasOwnProperty: 1 },
      ["missing constructor", "missing toString", "missing hasOwnProperty"]],
    ["prototype names in the proposal", { ...NINE, constructor: "c", valueOf: ["v"] }, NINE, ["unexpected field constructor", "unexpected field valueOf"]],
    ["__proto__ as an own field", JSON.parse('{"intent": "i", "__proto__": "p"}'), JSON.parse('{"intent": "x", "__proto__": ["q"]}'),
      ["__proto__ is a string, expected an array"]],
  ];
  it.each(CASES)("%s", async (_label, proposal, d, expected) => {
    const sql = await rpc<string[]>("proposal_shape_issues", [JSON.stringify(proposal), JSON.stringify(d)]);
    expect([...sql].sort()).toEqual([...proposalShapeIssues(proposal, d)].sort());
    if (expected) expect([...sql].sort()).toEqual([...expected].sort());
  });
});

// P-6 (decided 2026-11-05, EVAL-CONTRACT-v0.1 decision 2): the runtime is asked for the draft's shape as a JSON schema. For every
// draft of the frozen fixture set the schema is FX-07's response_schema, and anything it admits passes the shape rule.
describe("proposal schema sent to the runtime (P-6)", () => {
  const frozen = JSON.parse(readFileSync(join(__dirname, "..", "..", "sdd", "plan", "eval", "fixtures.json"), "utf8")) as { response_schema: Record<string, unknown>; fixtures: Array<{ source_draft: unknown }> };
  it("equals FX-07's response_schema for every frozen fixture draft", () => {
    const { $schema: _s, $id: _i, ...fx07 } = frozen.response_schema;
    for (const f of frozen.fixtures) expect(proposalSchema(f.source_draft)).toEqual(fx07);
  });
  it("other draft fields keep their JSON type; a discovery field the draft lacks may be added; the request carries it", () => {
    const s = proposalSchema({ intent: "x", notes: { a: 1 }, extra: null }) as { properties: { proposal: { required: string[]; properties: Record<string, unknown> } } };
    expect(s.properties.proposal.required).toEqual(["intent", "notes", "extra"]);
    expect(s.properties.proposal.properties).toMatchObject({ notes: { type: "object" }, extra: { type: "null" }, plan_tasks: { type: "array", items: { type: "string" } } });
    const p = (proposalSchema(JSON.parse('{"intent":"x","__proto__":1}')) as { properties: { proposal: { properties: Record<string, unknown> } } }).properties.proposal.properties;
    expect(Object.hasOwn(p, "__proto__")).toBe(true); expect(Object.getPrototypeOf(p)).toBe(Object.prototype);   // a field, not the prototype
    const body = buildChatBody({ limits: { max_output_tokens: 10 } } as NeutralRequest, { source_draft: { intent: "x" }, selected_context: [] }, { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "m" });
    expect(body.response_format).toEqual({ type: "json_schema", json_schema: { name: "discovery_proposal", schema: proposalSchema({ intent: "x" }) } });
  });
});
