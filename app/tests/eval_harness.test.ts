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
import { blindRuns, parseFixtures, runEvaluation, shuffled } from "../connector/eval.ts";
import type { RuntimeConfig } from "../connector/runtime.ts";

const TOKEN = "lm-eval-token-123";
const RT: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "qwen3-8b" };
const QWEN = { id: "qwen3-8b", object: "model", type: "llm", state: "loaded", max_context_length: 32768 };
const SET = { id: "EVAL-FIXTURES-test", synthetic: true, fixtures: [
  { id: "FX-01", scenario: "S1", source_draft: { intent: "Northlake seat reservation (synthetic)" } },
  { id: "FX-03", scenario: "S4", source_draft: { requirement: "R-7 staff block seats (synthetic)" }, selected_context: [{ ref_id: "FX-ctx-1", content: { note: "zones: silent, group, computer" } }] },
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
const ok = () => ({ model: "qwen3-8b", choices: [{ message: { role: "assistant", content: JSON.stringify({ proposal: { intent: "a better draft" } }) }, finish_reason: "stop" }], usage: { total_tokens: 30 } });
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
    expect(manifest).toMatchObject({ seed: 7, repeats: 2, counts: { total: 4, ok: 4, refused: {} }, tiers: ["T1"], fixtures: { id: "EVAL-FIXTURES-test", file_sha256: sha(readFileSync(fixtures)), count: 2 } });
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
    const b = await run("candidate-B", lmstudio(ok).fetchFn, { repeats: 1 });
    const c = await run("candidate-open", lmstudio(ok, { authOff: true }).fetchFn, { repeats: 1 });
    const out = join(dir, "blind"); const r = blindRuns([a.runDir, b.runDir, c.runDir], out, 11);
    expect(r.count).toBe(4);
    const blinded = lines(join(out, "blinded.jsonl"));
    for (const x of blinded) expect(Object.keys(x).sort()).toEqual(["code", "fixture", "proposal", "scenario"]);
    expect(JSON.stringify(blinded)).not.toMatch(/candidate|qwen3|latency|lmstudio/);
    expect(new Set(blinded.map((x: { code: string }) => x.code)).size).toBe(4);
    const key = JSON.parse(readFileSync(r.keyFile, "utf8"));
    expect(Object.values(key.codes).map((v) => (v as { label: string }).label).sort()).toEqual(["candidate-A", "candidate-A", "candidate-B", "candidate-B"]);
    expect(key.refused).toHaveLength(2); expect(key.refused[0]).toMatchObject({ label: "candidate-open", reason: "assurance_unmet" });
    const sheet = readFileSync(join(out, "scoresheet.csv"), "utf8").trim().split("\n");
    expect(sheet[0]).toBe("code,fixture,scenario,relevance,specificity,faithfulness,completeness,clarity,unsupported_claims,notes"); expect(sheet).toHaveLength(5);
  });
  it("the blind command needs no configuration or keychain", () => {
    const r = spawnSync(process.execPath, [join(__dirname, "..", "connector", "cli.ts"), "blind"], { encoding: "utf8", env: { ...process.env, CYBEROS_CONNECTOR_CONFIG: "/nonexistent.json" } });
    expect(r.status).toBe(2); expect(r.stderr).toMatch(/usage: blind/);
  });
});
