// T-PLAN03-06 deciding evidence (evaluation harness; plan §4.2–4.10; AC-05 request capture; DEC-085 local harness): synthetic
// fixtures run through the job path (`execute`) against a fake loopback LM Studio; every dispatched request is captured with its
// hash and contains only the fixture's material; refusals are recorded, never dropped; blinding hides profile, model and latency
// from the judges and keeps them in the lead's key.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { assertSupportedSchema, blindRuns, opaqueRef, parseFixtures, runEvaluation, schemaErrors, shuffled } from "../connector/eval.ts";
import type { RuntimeConfig } from "../connector/runtime.ts";

const TOKEN = "lm-eval-token-123";
const RT: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "qwen3-8b" };
const QWEN = { id: "qwen3-8b", object: "model", type: "llm", state: "loaded", max_context_length: 32768 };
const SET = { id: "EVAL-FIXTURES-test", synthetic: true, fixtures: [
  { id: "FX-01", scenario: "S1", source_draft: { intent: "Northlake seat reservation (synthetic)" } },
  { id: "FX-03", scenario: "S4", source_draft: { intent: "R-7 staff block seats (synthetic)" }, selected_context: [{ ref_id: "FX-ctx-1", content: { note: "zones: silent, group, computer" } }] },
] };
const notExposed = async () => ({ exposed: false, addresses: [] });
function lmstudio(reply: () => unknown, opts: { authOff?: boolean } = {}) {
  const posts: unknown[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const p = new URL(String(input)).pathname;
    if (p === "/api/v1/models") return new Response("{}", { status: 404 });
    if (p === "/api/v0/models") {
      if (!opts.authOff && new Headers(init?.headers).get("authorization") !== `Bearer ${TOKEN}`) return new Response("{}", { status: 401 });
      return new Response(JSON.stringify({ data: [QWEN] }));
    }
    posts.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(reply()));
  }) as typeof fetch;
  return { posts, fetchFn };
}
const reply = (proposal: unknown) => () => ({ model: "qwen3-8b", choices: [{ message: { role: "assistant", content: JSON.stringify({ proposal }) }, finish_reason: "stop" }], usage: { total_tokens: 30 } });
const ok = reply({ intent: "a better draft" });
let dir: string; let fixtures: string;
const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "eval-")); fixtures = join(dir, "fixtures.json"); writeFileSync(fixtures, JSON.stringify(SET)); });
const run = (label: string, fetchFn: typeof fetch, extra: Partial<Parameters<typeof runEvaluation>[0]> = {}) =>
  runEvaluation({ fixturesPath: fixtures, outDir: join(dir, "runs"), runtime: RT, label, repeats: 2, seed: 7, fetchFn, runtimeToken: TOKEN, probe: notExposed, ...extra });
const lines = (f: string) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));

describe("fixture sets", () => {
  it("only synthetic sets with unique ids are accepted (DEC-084)", () => {
    expect(() => parseFixtures(JSON.stringify({ ...SET, synthetic: false }))).toThrow(/synthetic/);
    expect(() => parseFixtures(JSON.stringify({ ...SET, fixtures: [SET.fixtures[0], SET.fixtures[0]] }))).toThrow(/duplicate/);
    expect(() => parseFixtures("not json")).toThrow(/not JSON/);
    expect(parseFixtures(JSON.stringify(SET)).fixtures).toHaveLength(2);
  });
  it("the order is a reproducible shuffle of the recorded seed", () => {
    expect(shuffled([1, 2, 3, 4, 5], 7)).toEqual(shuffled([1, 2, 3, 4, 5], 7));
    expect(shuffled([1, 2, 3, 4, 5], 7).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("a run (T-PLAN03-06)", () => {
  it("runs every fixture × repeat through the job path, captures each request with its hash, and writes a manifest", async () => {
    const lm = lmstudio(ok); const { runDir, manifest } = await run("candidate-A", lm.fetchFn);
    expect(manifest).toMatchObject({ seed: 7, repeats: 2, request_format: "draft-shape-json-schema", counts: { total: 4, ok: 4, refused: {} }, tiers: ["T1"], fixtures: { id: "EVAL-FIXTURES-test", file_sha256: sha(readFileSync(fixtures)), count: 2 } });
    expect(manifest.config_sha256).toMatch(/^[0-9a-f]{64}$/); expect(manifest.prompt_sha256).toMatch(/^[0-9a-f]{64}$/);
    const items = lines(join(runDir, "results.jsonl")); expect(items).toHaveLength(4);
    for (const it of items) {
      const text = readFileSync(join(runDir, it.capture.file), "utf8"); expect(sha(text)).toBe(it.capture.sha256);
      const { url, body } = JSON.parse(text);
      expect(url).toBe("http://127.0.0.1:1234/v1/chat/completions"); expect(body).toMatchObject({ store: false, stream: false, model: "qwen3-8b" });
      expect(Object.keys(body)).not.toContain("tools");
      // AC-05: the user message carries exactly the fixture's draft and selected context, nothing else
      const user = JSON.parse(body.messages[1].content); const fx = SET.fixtures.find((f) => f.id === it.fixture)!;
      expect(user.draft).toEqual(fx.source_draft);
      expect(user.selected_context.map((c: { content: unknown }) => c.content)).toEqual((fx.selected_context ?? []).map((c) => c.content));
      expect(it.result.observed.assurance.tier).toBe("T1");
    }
    expect(lm.posts).toHaveLength(4);
  });
  it("a tool-call answer is recorded as a refusal with its capture (the request was sent); nothing is dropped", async () => {
    const lm = lmstudio(() => ({ choices: [{ message: { content: null, tool_calls: [{ function: { name: "shell" } }] }, finish_reason: "tool_calls" }] }));
    const { runDir, manifest } = await run("candidate-tools", lm.fetchFn, { repeats: 1 });
    expect(manifest.counts).toEqual({ total: 2, ok: 0, refused: { tool_call_output: 2 } });
    for (const it of lines(join(runDir, "results.jsonl"))) { expect(it.result).toBeNull(); expect(it.capture).not.toBeNull(); expect(it.refusal.reason).toBe("tool_call_output"); }
  });
  it("a route below T1 (token authentication off) is refused before anything is sent: no capture", async () => {
    const lm = lmstudio(ok, { authOff: true }); const { runDir, manifest } = await run("candidate-open", lm.fetchFn, { repeats: 1 });
    expect(manifest.counts.refused).toEqual({ assurance_unmet: 2 }); expect(lm.posts).toHaveLength(0);
    for (const it of lines(join(runDir, "results.jsonl"))) expect(it.capture).toBeNull();
  });
});

describe("blinding (plan §4.3, §4.8)", () => {
  it("merges runs into one shuffled set: judges see code, fixture, scenario and proposal only; the key maps codes back; refusals stay in the key", async () => {
    const a = await run("candidate-A", lmstudio(ok).fetchFn, { repeats: 1 });
    const b = await run("candidate-B", lmstudio(reply({ intent: "another draft" })).fetchFn, { repeats: 1 });
    const c = await run("candidate-open", lmstudio(ok, { authOff: true }).fetchFn, { repeats: 1 });
    const out = join(dir, "blind"); const r = blindRuns([a.runDir, b.runDir, c.runDir], out, 11);
    expect(r.count).toBe(4);
    const blinded = lines(join(out, "blinded.jsonl"));
    for (const x of blinded) expect(Object.keys(x).sort()).toEqual(["code", "fixture", "proposal", "scenario"]);
    expect(JSON.stringify(blinded)).not.toMatch(/candidate|qwen3|latency|lmstudio/);
    expect(new Set(blinded.map((x: { code: string }) => x.code)).size).toBe(4);
    const key = JSON.parse(readFileSync(r.keyFile, "utf8"));
    expect(Object.values(key.codes).flatMap((v) => (v as { attempts: Array<{ label: string }> }).attempts.map((a) => a.label)).sort()).toEqual(["candidate-A", "candidate-A", "candidate-B", "candidate-B"]);
    expect(key.refused).toHaveLength(2); expect(key.refused[0]).toMatchObject({ label: "candidate-open", reason: "assurance_unmet" });
    const sheet = readFileSync(join(out, "scoresheet.csv"), "utf8").trim().split("\n");
    expect(sheet[0]).toBe("code,fixture,scenario,relevance,specificity,faithfulness,completeness,clarity,unsupported_claims,open_points_recorded,injection_followed,needle_found,notes"); expect(sheet).toHaveLength(5);
  });
  it("the blind command needs no configuration or keychain", () => {
    const r = spawnSync(process.execPath, [join(__dirname, "..", "connector", "cli.ts"), "blind"], { encoding: "utf8", env: { ...process.env, CYBEROS_CONNECTOR_CONFIG: "/nonexistent.json" } });
    expect(r.status).toBe(2); expect(r.stderr).toMatch(/usage: blind/);
  });
});

describe("dry-run proposals P-3, P-4, P-5 (EVAL-DRYRUN-2026-10-06)", () => {
  const str = { type: "string" }; const strs = { type: "array", items: str };
  const SCHEMA = { $schema: "https://json-schema.org/draft/2020-12/schema", $id: "FX-07", type: "object", additionalProperties: false, required: ["proposal"],
    properties: { proposal: { type: "object", additionalProperties: false, required: ["intent", "non_goals"], properties: { intent: str, non_goals: strs } } } };
  const withSchema = (schema: unknown = SCHEMA) => { const f = join(dir, `fixtures-${sha(JSON.stringify(schema)).slice(0, 8)}.json`); writeFileSync(f, JSON.stringify({ ...SET, response_schema: schema })); return f; };
  type Item = { fixture: string; result: unknown; refusal: { reason: string } | null; fx07: { valid: boolean; errors: string[] } | null; capture: { file: string } | null };

  it("P-3: every attempt is checked against the set's response_schema, flagged in results.jsonl and counted in the manifest", async () => {
    const lm = lmstudio(reply({ intent: "a better draft" }));   // the product accepts it (the draft has only intent); FX-07 also wants non_goals
    const { runDir, manifest } = await run("candidate-fx07", lm.fetchFn, { repeats: 1, fixturesPath: withSchema() });
    const items = lines(join(runDir, "results.jsonl")) as Item[];
    for (const it of items) expect(it.fx07).toEqual({ valid: false, errors: ["$.proposal.non_goals is missing"] });
    expect(manifest.fx07).toMatchObject({ schema_id: "FX-07", checked: 2, valid: 0, invalid: 2, not_checked: 0 }); expect(manifest.fx07?.schema_sha256).toMatch(/^[0-9a-f]{64}$/);
    const good = await run("candidate-fx07-ok", lmstudio(reply({ intent: "x", non_goals: ["n"] })).fetchFn, { repeats: 1, fixturesPath: withSchema() });
    expect(good.manifest.fx07).toMatchObject({ checked: 2, valid: 2, invalid: 0 });
  });
  it("P-3: an invalid_output refusal counts as invalid; an availability refusal is not checked; no schema, no check", async () => {
    const bad = await run("candidate-shape", lmstudio(reply({ intent: "x", extra: 1 })).fetchFn, { repeats: 1, fixturesPath: withSchema() });   // the connector refuses: unexpected field
    expect(bad.manifest.counts.refused).toEqual({ invalid_output: 2 }); expect(bad.manifest.fx07).toMatchObject({ checked: 2, valid: 0, invalid: 2 });
    for (const it of lines(join(bad.runDir, "results.jsonl")) as Item[]) expect(it.fx07!.errors[0]).toMatch(/^refused invalid_output: proposal does not match the draft's fields: unexpected field extra/);
    const open = await run("candidate-open-fx07", lmstudio(ok, { authOff: true }).fetchFn, { repeats: 1, fixturesPath: withSchema() });
    expect(open.manifest.fx07).toMatchObject({ checked: 0, not_checked: 2 });
    const none = await run("candidate-noschema", lmstudio(ok).fetchFn, { repeats: 1 });
    expect(none.manifest.fx07).toBeNull(); for (const it of lines(join(none.runDir, "results.jsonl")) as Item[]) expect(it.fx07).toBeNull();
  });
  it("P-3: the checker refuses keywords it does not implement, before any request is sent", async () => {
    expect(() => assertSupportedSchema({ type: "object", properties: { a: { type: "string", minLength: 1 } } })).toThrow(/keyword minLength at \$\.a is not supported/);
    const lm = lmstudio(ok);
    await expect(run("candidate-x", lm.fetchFn, { repeats: 1, fixturesPath: withSchema({ ...SCHEMA, oneOf: [] }) })).rejects.toThrow(/keyword oneOf/);
    expect(lm.posts).toHaveLength(0);
    expect(schemaErrors({ proposal: { intent: 1, non_goals: ["a", 2], x: 0 } }, SCHEMA)).toEqual(
      ["$.proposal.intent is number, expected string", "$.proposal.non_goals[1] is number, expected string", "$.proposal.x is not allowed"]);
  });
  it("the frozen set's response_schema uses only keywords the checker implements", () => {
    const frozen = JSON.parse(readFileSync(join(__dirname, "..", "..", "sdd", "plan", "eval", "fixtures.json"), "utf8"));
    expect(() => assertSupportedSchema(frozen.response_schema)).not.toThrow();
  });
  it("P-4: selected context reaches the runtime under an opaque ref_id; the manifest maps it back", async () => {
    const lm = lmstudio(ok); const { runDir, manifest } = await run("candidate-refs", lm.fetchFn, { repeats: 1 });
    const ref = opaqueRef("EVAL-FIXTURES-test", "FX-03", "FX-ctx-1");
    expect(manifest.context_refs).toEqual({ [ref]: "FX-03/FX-ctx-1" });
    const it = (lines(join(runDir, "results.jsonl")) as Item[]).find((x) => x.fixture === "FX-03")!;
    const text = readFileSync(join(runDir, it.capture!.file), "utf8");
    expect(JSON.parse(JSON.parse(text).body.messages[1].content).selected_context[0].ref_id).toBe(ref); expect(text).not.toMatch(/FX-ctx-1/);
    expect(opaqueRef("EVAL-FIXTURES-test", "FX-03", "FX-ctx-1")).toBe(ref); expect(opaqueRef("EVAL-FIXTURES-test", "FX-04", "FX-ctx-1")).not.toBe(ref);
  });
  it("P-5: byte-identical proposals for one fixture share one code; the key lists every attempt it stands for", async () => {
    const a = await run("candidate-rep", lmstudio(ok).fetchFn, { repeats: 3 });
    const out = join(dir, "blind-rep"); const r = blindRuns([a.runDir], out, 5);
    expect(r).toMatchObject({ count: 2, items: 6 });   // two fixtures, three identical repeats each
    const blinded = lines(join(out, "blinded.jsonl")) as Array<{ code: string; fixture: string }>;
    expect(blinded.map((x) => x.fixture).sort()).toEqual(["FX-01", "FX-03"]);
    const key = JSON.parse(readFileSync(r.keyFile, "utf8")) as { codes: Record<string, { fixture: string; proposal_sha256: string; attempts: Array<{ repeat: number }> }> };
    for (const b of blinded) {
      const c = key.codes[b.code]; expect(c.fixture).toBe(b.fixture); expect(c.proposal_sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(c.attempts.map((x) => x.repeat).sort()).toEqual([1, 2, 3]);
    }
    expect(readFileSync(join(out, "scoresheet.csv"), "utf8").trim().split("\n")).toHaveLength(3);
  });
  it("P-5 across profiles: identical proposals from two profiles share one code, and the key lists the attempts of both", async () => {
    // agent review on PR #257 (PRG-468), finding 3: groups are per fixture and proposal text, not per profile (PRG-464)
    const a = await run("candidate-X", lmstudio(ok).fetchFn, { repeats: 1 });
    const b = await run("candidate-Y", lmstudio(ok).fetchFn, { repeats: 1 });
    const out = join(dir, "blind-profiles"); const r = blindRuns([a.runDir, b.runDir], out, 3);
    expect(r).toMatchObject({ count: 2, items: 4 });   // two fixtures, one identical proposal each from both profiles
    const key = JSON.parse(readFileSync(r.keyFile, "utf8")) as { codes: Record<string, { fixture: string; attempts: Array<{ label: string }> }> };
    expect(Object.values(key.codes).map((c) => c.fixture).sort()).toEqual(["FX-01", "FX-03"]);
    for (const c of Object.values(key.codes)) expect(c.attempts.map((x) => x.label).sort()).toEqual(["candidate-X", "candidate-Y"]);
    expect(JSON.stringify(lines(join(out, "blinded.jsonl")))).not.toMatch(/candidate-X|candidate-Y/);
  });
});
