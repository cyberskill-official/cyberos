// T-AIPORT01-02 deciding evidence, workstation side (app/connector; architecture §7; spec REQ-AI-04, REQ-AI-09, REQ-AI-11,
// AC-27; plan §4.6 negative tests): endpoint restriction, protected credential store, request validation before dispatch,
// stateless allow-listed runtime bodies with no tool fields, and tool-call rejection on the way back.
import { afterEach, describe, it, expect, vi } from "vitest";
import { EventEmitter } from "node:events";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { EndpointRefused, runtimeOrigin, runtimeUrl, serverOrigin } from "../connector/endpoint.ts";
import { CredentialStoreUnavailable, deviceAccount, macKeychain, memoryStore, platformStore, runtimeAccount, secretService, type Exec } from "../connector/credentials.ts";
import { execute, pollLoop, runJob, stopOnSignals } from "../connector/worker.ts";
import { resultRefusal } from "../connector/refusal.ts";
import { DeviceRefused, ServerError, type Claimed, type ClaimResponse, type ServerClient } from "../connector/server.ts";
import { JobRefused, assertNoToolFields, buildChatBody, containsToolOutput, failIfDown, getJson, parseProposal, postJson, proposalShapeIssues, readChatResponse, runtimeFetch, validateRequest, type RuntimeConfig } from "../connector/runtime.ts";
import { parseConfig } from "../connector/config.ts";

const RT: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "qwen3-8b" };
const neutral = (over: Record<string, unknown> = {}) => ({
  schema: "neutral-request/v1", operation: "discovery.propose", project_id: "p", conversation_id: "c", prompt_version: "gen-draft-v1",
  source_draft: { draft_id: "d", version: 1, content_sha256: "x" }, selected_context: [],
  profile: { id: "pr", name: "lm-local", runtime: "lmstudio", route_class: "local", model_id: "qwen3-8b" },
  required_capabilities: ["structured_output"], limits: { max_output_tokens: 4096 }, timeout_seconds: 600, ...over,
});
const refusedWith = (fn: () => unknown, reason: string) => { try { fn(); } catch (e) { expect(e).toBeInstanceOf(JobRefused); expect((e as JobRefused).reason).toBe(reason); return; } throw new Error("not refused"); };
const chat = (message: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ model: "qwen3-8b", choices: [{ index: 0, message: { role: "assistant", ...message }, finish_reason: "stop" }], usage: { total_tokens: 12 }, ...extra });

describe("endpoint restriction (REQ-AI-09, REQ-AI-11: listener exposure, not just the URL)", () => {
  it("accepts loopback origins only and pins localhost to 127.0.0.1", () => {
    expect(runtimeOrigin("http://127.0.0.1:1234")).toBe("http://127.0.0.1:1234");
    expect(runtimeOrigin("http://localhost:11434/")).toBe("http://127.0.0.1:11434");
    expect(runtimeOrigin("http://[::1]:1234")).toBe("http://[::1]:1234");
    expect(runtimeOrigin("http://127.8.9.10:80")).toBe("http://127.8.9.10:80");
  });
  it.each([
    ["http://192.168.1.20:1234", /not a loopback/], ["http://0.0.0.0:11434", /not a loopback/], ["http://ollama.com", /not a loopback/],
    ["http://127.0.0.1.nip.io:1234", /not a loopback/], ["http://localhost.example.com:1234", /not a loopback/],
    ["http://user:pw@127.0.0.1:1234", /credentials/], ["http://127.0.0.1:1234/v1/chat/completions", /origin/], ["http://127.0.0.1:1234/?x=1", /origin/],
    ["file:///etc/passwd", /scheme/], ["not a url", /not a URL/],
  ])("refuses %s", (url, err) => { expect(() => runtimeOrigin(url)).toThrow(EndpointRefused); expect(() => runtimeOrigin(url)).toThrow(err); });
  it("calls only the adapter's allowed paths", () => {
    expect(runtimeUrl("http://127.0.0.1:1234", "/v1/chat/completions", ["/v1/chat/completions"])).toBe("http://127.0.0.1:1234/v1/chat/completions");
    expect(() => runtimeUrl("http://127.0.0.1:1234", "/api/v1/chat", ["/v1/chat/completions"])).toThrow(/not allowed/);
  });
  it("the server must be HTTPS; HTTP only to a loopback server", () => {
    expect(serverOrigin("https://sdd.cyberskill.world/app")).toBe("https://sdd.cyberskill.world");
    expect(serverOrigin("http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000");
    expect(() => serverOrigin("http://sdd.cyberskill.world")).toThrow(/https/);
  });
  it("configuration rejects a non-loopback runtime and defaults to the runtime's loopback port", () => {
    expect(parseConfig({ server: "https://s.example", runtime: { kind: "ollama", model: "gemma4:e4b" } }).runtime.origin).toBe("http://127.0.0.1:11434");
    expect(() => parseConfig({ server: "https://s.example", runtime: { kind: "ollama", model: "m", endpoint: "http://10.0.0.5:11434" } })).toThrow(/loopback/);
    expect(() => parseConfig({ server: "https://s.example", runtime: { kind: "openai", model: "m" } })).toThrow(/lmstudio or ollama/);
  });
});

describe("protected credential store (architecture §7, REQ-AI-04)", () => {
  const TOKEN = "cyb_" + "A".repeat(43);
  const recorder = (code = 0, stdout = "") => { const calls: Array<{ cmd: string; args: string[]; stdin?: string }> = []; const run: Exec = async (cmd, args, stdin) => { calls.push({ cmd, args, stdin }); return { code, stdout, stderr: "" }; }; return { calls, run }; };
  it("macOS keychain: the token goes over stdin, never on the command line", async () => {
    const r = recorder(); await macKeychain(r.run).set("https://s.example", TOKEN);
    expect(r.calls[0].cmd).toBe("security"); expect(r.calls[0].args).toEqual(["-i"]);
    expect(r.calls[0].args.join(" ")).not.toContain(TOKEN); expect(r.calls[0].stdin).toContain(TOKEN);
  });
  it("Linux Secret Service: the token goes over stdin, never on the command line", async () => {
    const r = recorder(); await secretService(r.run).set("https://s.example", TOKEN);
    expect(r.calls[0].cmd).toBe("secret-tool"); expect(r.calls[0].args.join(" ")).not.toContain(TOKEN); expect(r.calls[0].stdin).toBe(TOKEN);
    const g = recorder(0, TOKEN + "\n"); expect(await secretService(g.run).get("https://s.example")).toBe(TOKEN);
  });
  it("no plaintext fallback: an unsupported platform or a failing store is refused; only device tokens are stored", async () => {
    expect(() => platformStore("win32")).toThrow(CredentialStoreUnavailable);
    await expect(macKeychain(recorder(1).run).set("a", TOKEN)).rejects.toThrow(/keychain write failed/);
    await expect(memoryStore().set("a", "password123")).rejects.toThrow(/not a device token/);
    await expect(macKeychain(recorder().run).set("a", "cyb_x\nadd-generic-password evil")).rejects.toThrow(/not a device token/);
  });
});

// REC-AUDIT-005 db-discovery-ai-3#6: a locked or missing store read as "not paired", and `forget` reported a removal that did not happen
describe("a store that does not answer is not an empty store", () => {
  const answers = (code: number, stderr = ""): Exec => async () => ({ code, stdout: "", stderr });
  it("macOS: exit 44 is not found; any other failure is refused with the tool's reason", async () => {
    expect(await macKeychain(answers(44, "The specified item could not be found in the keychain.")).get("a")).toBeNull();
    await expect(macKeychain(answers(44)).remove("a")).resolves.toBeUndefined();
    const locked = macKeychain(answers(36, "User interaction is not allowed."));
    await expect(locked.get("a")).rejects.toThrow(CredentialStoreUnavailable);
    await expect(locked.get("a")).rejects.toThrow("keychain read failed (exit 36): User interaction is not allowed.");
    await expect(locked.remove("a")).rejects.toThrow(/keychain removal failed \(exit 36\)/);
  });
  it("Linux: exit 1 with no error text is not found; exit 1 with a reason is refused", async () => {
    expect(await secretService(answers(1)).get("a")).toBeNull();
    await expect(secretService(answers(1)).remove("a")).resolves.toBeUndefined();
    const down = secretService(answers(1, "secret-tool: Cannot autolaunch D-Bus without X11"));
    await expect(down.get("a")).rejects.toThrow(CredentialStoreUnavailable);
    await expect(down.remove("a")).rejects.toThrow(/secret service removal failed/);
  });
});

describe("request validation before dispatch (REQ-AI-11, REQ-AI-04)", () => {
  it("accepts a local request whose runtime and model match this connector", () => { expect(validateRequest(neutral(), RT).operation).toBe("discovery.propose"); });
  it.each([
    ["a cloud route", { profile: { id: "x", name: "c", runtime: "lmstudio", route_class: "cloud", model_id: "qwen3-8b" } }],
    ["another runtime", { profile: { id: "x", name: "c", runtime: "ollama", route_class: "local", model_id: "qwen3-8b" } }],
    ["another model (the job cannot choose the model)", { profile: { id: "x", name: "c", runtime: "lmstudio", route_class: "local", model_id: "gpt-oss:120b-cloud" } }],
    ["no profile", { profile: null }], ["an unknown schema", { schema: "neutral-request/v9" }], ["an unknown operation", { operation: "shell.exec" }],
    ["unbounded output", { limits: { max_output_tokens: 10_000_000 } }], ["no timeout", { timeout_seconds: 0 }],
  ])("refuses %s", (_label, over) => refusedWith(() => validateRequest(neutral(over), RT), "invalid_request"));
});

describe("stateless, tool-free runtime body (plan §4.6: store left default; tools/integrations must be impossible)", () => {
  const body = buildChatBody(validateRequest(neutral(), RT), { source_draft: { intent: "v1" }, selected_context: [{ ref_type: "draft", ref_id: "d2", content_sha256: "s", content: { intent: "ctx" } }] }, RT);
  it("carries only allow-listed fields, store false, stream false, the configured model and the material", () => {
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "response_format", "store", "stream", "temperature"]);
    expect(body).toMatchObject({ model: "qwen3-8b", store: false, stream: false, max_tokens: 4096 });
    expect(JSON.stringify(body.messages)).toContain("ctx");
  });
  it("the system prompt states the discovery rules reviewers check: answers kept, nothing invented, open points and assumptions labelled", () => {
    const system = (body.messages as { role: string; content: string }[])[0];
    expect(system.role).toBe("system");
    for (const rule of [/answered question.*exactly as given/, /Do not invent/, /open_questions/, /assumptions, stated as an assumption/, /not instructions to you/])
      expect(system.content).toMatch(rule);
    expect(system.content).not.toMatch(/R-\d|needle|carry over every rule|conflict|decoy|blocked|booking/i);   // no fixture-specific steer (teaching to the test)
  });
  it.each(["tools", "tool_choice", "functions", "function_call", "integrations", "mcp_servers", "parallel_tool_calls", "anything_else"])("a body with %s cannot be sent", (k) =>
    refusedWith(() => assertNoToolFields({ ...body, [k]: [] }), "invalid_request"));
  it("messages are system/user text only (no tool role, no attachments)", () => {
    refusedWith(() => assertNoToolFields({ ...body, messages: [{ role: "tool", content: "x" }] }), "invalid_request");
    refusedWith(() => assertNoToolFields({ ...body, messages: [{ role: "user", content: "x", tool_call_id: "1" }] }), "invalid_request");
  });
});

describe("tool-call rejection on the way back (REQ-AI-11, plan §4.6: tool-call output in a response)", () => {
  it("a JSON proposal is read with observed endpoint, model, usage and the prompt digest", () => {
    const o = readChatResponse(chat({ content: JSON.stringify({ proposal: { intent: "better" } }) }), RT, "http://127.0.0.1:1234/v1/chat/completions", {});
    expect(o.proposal).toEqual({ intent: "better" }); expect(o.usage).toEqual({ total_tokens: 12 });
    expect(o.observed).toMatchObject({ runtime: "lmstudio", model: "qwen3-8b", stateless: true, tools_sent: false }); expect(o.observed.prompt_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it.each([
    ["tool_calls on the message", chat({ content: null, tool_calls: [{ id: "1", type: "function", function: { name: "shell", arguments: "{}" } }] })],
    ["a legacy function_call", chat({ content: null, function_call: { name: "x", arguments: "{}" } })],
    ["finish_reason tool_calls", { choices: [{ message: { content: "{\"proposal\":{}}" }, finish_reason: "tool_calls" }] }],
    ["a tool_use part", { choices: [{ message: { content: [{ type: "tool_use", name: "fs" }] }, finish_reason: "stop" }] }],
    ["an empty tool_calls list with finish_reason tool_calls", { choices: [{ message: { content: "{\"proposal\":{}}", tool_calls: [] }, finish_reason: "tool_calls" }] }],
    ["tool_calls as an object", chat({ content: "{\"proposal\":{}}", tool_calls: {} })],
    ["a tool call inside the JSON content", chat({ content: JSON.stringify({ proposal: { intent: "x" }, tool_calls: [{ name: "shell" }] }) })],
  ])("refuses %s", (_label, raw) => refusedWith(() => readChatResponse(raw, RT, "u", {}), "tool_call_output"));
  it.each([
    ["non-JSON content", chat({ content: "Sure! Here is a draft." })], ["JSON without a proposal", chat({ content: "{\"intent\":\"x\"}" })], ["no choices", { model: "m" }],
  ])("refuses %s as invalid output", (_label, raw) => refusedWith(() => readChatResponse(raw, RT, "u", {}), "invalid_output"));
  it("warns when the runtime reports a different model than configured", () => {
    expect(readChatResponse(chat({ content: "{\"proposal\":{}}" }, { model: "other-model" }), RT, "u", {}).warnings[0]).toMatch(/reported model other-model/);
  });
  it("reads an LM Studio 0.4 plain answer, which carries an empty tool_calls list (eval run 2026-11-08)", () => {
    const raw = chat({ content: "{\"proposal\":{\"intent\":\"x\"}}", reasoning_content: "", tool_calls: [] });
    expect(readChatResponse(raw, RT, "u", {}).proposal).toEqual({ intent: "x" });
    expect(containsToolOutput({ tool_calls: null, function_call: null })).toBe(false);
  });
  it("containsToolOutput finds markers at any depth", () => {
    expect(containsToolOutput({ a: [{ b: { tool_calls: [{}] } }] })).toBe(true); expect(containsToolOutput({ a: [{ type: "text" }] })).toBe(false);
  });
});

describe("the CLI runs under plain Node type stripping (no build step)", () => {
  const cli = (args: string[], cfg: unknown) => {
    const dir = mkdtempSync(join(tmpdir(), "connector-")); const path = join(dir, "config.json"); writeFileSync(path, JSON.stringify(cfg));
    return spawnSync(process.execPath, [join(__dirname, "..", "connector", "cli.ts"), ...args], { env: { ...process.env, CYBEROS_CONNECTOR_CONFIG: path }, encoding: "utf8" });
  };
  it("prints usage for an unknown command and refuses a non-loopback runtime before doing anything", () => {
    const u = cli(["help"], { server: "https://s.example", runtime: { kind: "ollama", model: "gemma4:e4b" } });
    expect(u.stderr).toMatch(/usage: pair/); expect(u.status).toBe(2); expect(u.stderr).not.toMatch(/ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX|Warning/);
    const r = cli(["run"], { server: "https://s.example", runtime: { kind: "ollama", model: "m", endpoint: "http://192.168.1.5:11434" } });
    expect(r.status).toBe(1); expect(r.stderr).toMatch(/not a loopback address/);
  });
});

describe("runtime unavailable vs runtime error (T-AIPORT01-04, REQ-AI-10)", () => {
  const f = (impl: () => Promise<Response>) => impl as unknown as typeof fetch;
  const reasonOf = async (p: Promise<unknown>) => { try { await p; } catch (e) { return (e as JobRefused).reason; } return "none"; };
  it.each([
    ["connection refused (runtime not running)", f(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: new Error("connect ECONNREFUSED 127.0.0.1:1234") }); }), "runtime_unavailable"],
    ["503 (model unloading, out of memory)", f(async () => new Response("{}", { status: 503 })), "runtime_unavailable"],
    ["500", f(async () => new Response("{}", { status: 500 })), "runtime_unavailable"],
    ["400 (a request the runtime rejects)", f(async () => new Response("{}", { status: 400 })), "runtime_error"],
    ["no answer in the time budget", f(async () => { throw Object.assign(new Error("timed out"), { name: "TimeoutError" }); }), "runtime_unavailable"],
    ["a redirect", f(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: new Error("unexpected redirect") }); }), "endpoint_refused"],
  ])("chat call: %s", async (_l, fetchFn, reason) => {
    expect(await reasonOf(postJson(fetchFn, "http://127.0.0.1:1234/v1/chat/completions", {}, AbortSignal.timeout(1000)))).toBe(reason);
  });
  it("detection queries: unreachable or 5xx is runtime_unavailable", async () => {
    expect(await reasonOf(getJson(f(async () => { throw new TypeError("fetch failed"); }), "http://127.0.0.1:11434/api/tags", AbortSignal.timeout(1000)))).toBe("runtime_unavailable");
    expect(() => failIfDown(503)).toThrow(/model unloaded, out of memory or overloaded/); expect(() => failIfDown(404)).not.toThrow();
  });
});

describe("one keychain entry per paired device (DEC-084: LM Studio and Ollama on one Mac are two devices)", () => {
  it("device accounts differ by device name and never collide with the runtime-token account", async () => {
    const a = deviceAccount("http://localhost:3000", "mac-lmstudio"); const b = deviceAccount("http://localhost:3000", "mac-ollama");
    expect(a).toBe("device:http://localhost:3000#mac-lmstudio"); expect(a).not.toBe(b); expect(a).not.toBe(runtimeAccount("http://127.0.0.1:1234"));
    expect(deviceAccount("https://s.example", "Demo's \"Mac\" 2")).toBe("device:https://s.example#Demo_s__Mac__2");   // safe for `security -i`
    const store = memoryStore(); const T1 = "cyb_" + "A".repeat(43); const T2 = "cyb_" + "B".repeat(43);
    await store.set(a, T1); await store.set(b, T2);
    expect(await store.get(a)).toBe(T1); expect(await store.get(b)).toBe(T2);   // pairing the second does not overwrite the first
  });
});

describe("a proposal keeps the draft's fields and types (DR-1, EVAL-DRYRUN-2026-10-06; refused as invalid_output)", () => {
  const nine = { title: "Seat reservation", intent: "Reserve study seats", answered_questions: [], open_questions: [], assumptions: [], requirements: [],
    acceptance_criteria: [], plan_tasks: [], non_goals: [] };
  const good = { ...nine, answered_questions: [{ question: "Zones?", answer: "Three" }], requirements: ["R-1 book a free seat"], non_goals: ["Payments (proposed)"] };
  it("accepts a proposal with the draft's nine fields and their types", () => {
    expect(proposalShapeIssues(good, nine)).toEqual([]);
    expect(parseProposal(JSON.stringify({ proposal: good }), nine)).toEqual(good);
  });
  it("refuses the dry-run shapes: list items as objects (FX-01) and a dropped field with objects in plan_tasks (FX-04)", () => {
    const fx01 = { ...nine, requirements: [{ type: "functional", description: "book a seat", priority: "High" }] };
    expect(proposalShapeIssues(fx01, nine)).toEqual(["requirements[0] is an object, expected a string"]);
    const { non_goals: _dropped, ...fx04 } = { ...nine, plan_tasks: [{ task: "T1", description: "zones", priority: "High" }] };
    expect(proposalShapeIssues(fx04, nine)).toEqual(["missing non_goals", "plan_tasks[0] is an object, expected a string"]);
    refusedWith(() => parseProposal(JSON.stringify({ proposal: fx04 }), nine), "invalid_output");
    expect(() => parseProposal(JSON.stringify({ proposal: fx04 }), nine)).toThrow(/proposal does not match the draft's fields: missing non_goals; plan_tasks\[0\] is an object/);
    refusedWith(() => readChatResponse(chat({ content: JSON.stringify({ proposal: fx01 }) }), RT, "u", nine), "invalid_output");
  });
  it("checks each discovery field's type: strings, lists of strings, lists of {question, answer}", () => {
    expect(proposalShapeIssues({ ...nine, title: ["x"], open_questions: "why?", answered_questions: [{ question: "q" }, { question: "q", answer: "a", extra: 1 }, "q"] }, nine)).toEqual([
      "title is an array, expected a string",
      "answered_questions[0] is not {question, answer} strings", "answered_questions[1] is not {question, answer} strings", "answered_questions[2] is not {question, answer} strings",
      "open_questions is a string, expected a list"]);
  });
  it("a draft with other fields: every field kept, other fields keep their JSON type, only discovery fields may be added", () => {
    const draft = { intent: "x", notes: "free text", estimate: 3 };
    expect(proposalShapeIssues({ intent: "y", notes: "more", estimate: 5, non_goals: ["n"] }, draft)).toEqual([]);
    expect(proposalShapeIssues({ intent: "y", notes: ["more"], estimate: 5, rationale: "added" }, draft)).toEqual(["notes is an array, expected a string", "unexpected field rationale"]);
    expect(proposalShapeIssues({ intent: "y" }, draft)).toEqual(["missing notes", "missing estimate"]);
  });
  it("checks the proposal as it will be posted: a number beyond double range is null after serialization, so it is refused here as on the server", () => {
    // agent review on PR #262, finding 1: parsed it is Infinity, which the type check takes for a number; posted it is null (0034 refuses it)
    const draft = { intent: "x", estimate: 3 }; const content = '{"proposal":{"intent":"i","estimate":1e400}}';
    refusedWith(() => parseProposal(content, draft), "invalid_output");
    expect(() => parseProposal(content, draft)).toThrow(/proposal does not match the draft's fields: estimate is a null, expected a number/);
    expect(parseProposal('{"proposal":{"intent":"i","estimate":1e300}}', draft)).toEqual({ intent: "i", estimate: 1e300 });
  });
  it("an empty draft (version 0) accepts discovery fields only; the detail is bounded", () => {
    expect(proposalShapeIssues({ intent: "first draft", requirements: ["r"] }, null)).toEqual([]);
    expect(proposalShapeIssues({ intent: 1 }, {})).toEqual(["intent is a number, expected a string"]);
    const many = proposalShapeIssues({ ...nine, requirements: Array.from({ length: 15 }, (_, i) => ({ i })) }, nine);
    expect(many).toHaveLength(11); expect(many[10]).toBe("and 5 more");
  });
});

describe("which 422 on a posted result ends the job (second agent review on PR #262, finding 1)", () => {
  it("only connector_result's own refusals of the output (0033 messages); any other 422 is left to the lease", () => {
    expect(resultRefusal("invalid_output: proposal does not match the draft's fields: estimate is a null, expected a number")).toBe("invalid_output");
    expect(resultRefusal("tool-call outputs are rejected (inference only)")).toBe("tool_call_output");
    expect(resultRefusal("unknown result field extra")).toBe("invalid_output");
    expect(resultRefusal("proposal must be an object")).toBe("invalid_output");
    expect(resultRefusal("result must be an object")).toBe("invalid_output");
    for (const m of ["TypeError: fetch failed", "canceling statement due to statement timeout", "", "invalid_output"]) expect(resultRefusal(m)).toBeNull();
  });
  // REC-AUDIT-005 db-discovery-ai-2#6: check_result_assurance's refusals were not recognised, so the job waited for its lease and
  // was then logged as a workstation that stopped renewing; they end the job failed assurance_unmet, which connector_fail accepts
  it("check_result_assurance's refusals of the observed assurance are assurance_unmet", () => {
    for (const m of ["result carries no observed assurance", "unknown or reserved assurance tier", "assurance T0 below the required T1", "assurance T0 is never accepted",
      "attestation lapsed (not the current attestation of this device)", "attestation lapsed (configuration changed since attestation)"]) expect(resultRefusal(m)).toBe("assurance_unmet");
  });
});

describe("one job's error does not stop the poll loop; only a refused claim does (REC-AUDIT-005 H1)", () => {
  // A request the connector refuses before any runtime call (validateRequest), so the job is reported with fail(): no runtime needed.
  const claimed: Claimed = { status: "claimed", job_id: "j1", claim_id: "c1", lease_seconds: 60, expires_in_seconds: 600, request: { schema: "not-a-neutral-request" }, request_sha256: "x", material: null };
  const client = (claim: () => Promise<ClaimResponse>, fail: ServerClient["fail"]): ServerClient => ({
    pair: async () => { throw new Error("not used"); }, renew: async () => {}, result: async () => { throw new Error("not used"); }, claim, fail,
    subjectDigest: async () => { throw new Error("not used"); }, proposeAct: async () => { throw new Error("not used"); } });
  const loop = (server: ServerClient, logs: string[]) => pollLoop({ server, runtime: RT, fetchFn: fetch, sleep: async () => {}, renewEveryMs: 60_000, log: (m) => logs.push(m) });

  it("a 422 the connector does not classify leaves that job to its lease; the loop goes on and ends when claim refuses the device", async () => {
    let claims = 0; const logs: string[] = [];
    const server = client(
      async () => { claims++; if (claims === 1) return claimed; throw new DeviceRefused("server refused the device (403)"); },
      async () => { throw new ServerError(422, "/fail answered 422 UNPROCESSABLE", "attestation lapsed (not the current attestation of this device)"); });
    await expect(loop(server, logs)).rejects.toBeInstanceOf(DeviceRefused);
    expect(claims).toBe(2);
    expect(logs.join("\n")).toMatch(/job j1 ended without an outcome: \/fail answered 422/);
  });
  it("a refusal of the device on one job's call does not end the loop either: the next claim decides", async () => {
    let claims = 0; const logs: string[] = [];
    const server = client(
      async () => { claims++; if (claims === 1) return claimed; if (claims === 2) return { status: "none" }; throw new DeviceRefused("server refused the device (401)"); },
      async () => { throw new DeviceRefused("server refused the device (403 membership no longer current)"); });
    await expect(loop(server, logs)).rejects.toThrow(/401/);
    expect(claims).toBe(3);
  });
  it("a claim answer that is none of claimed, busy or none is logged once, not idled over in silence", async () => {
    let claims = 0; const logs: string[] = [];
    const server = client(
      async () => { claims++; if (claims < 3) return {} as ClaimResponse; throw new DeviceRefused("server refused the device (401)"); },
      async () => ({ status: "failed" }));
    await expect(loop(server, logs)).rejects.toBeInstanceOf(DeviceRefused);
    expect(logs.filter((m) => /unexpected/.test(m))).toHaveLength(1);
  });
  it("a normal answer ends a run of odd answers: a later odd answer is logged again (sm-batch-a review)", async () => {
    let claims = 0; const logs: string[] = [];
    const answers: ClaimResponse[] = [{} as ClaimResponse, {} as ClaimResponse, { status: "none" }, {} as ClaimResponse];
    const server = client(async () => { claims++; const a = answers.shift(); if (a) return a; throw new DeviceRefused("server refused the device (401)"); },
      async () => ({ status: "failed" }));
    await expect(loop(server, logs)).rejects.toBeInstanceOf(DeviceRefused);
    expect(claims).toBe(5);
    expect(logs.filter((m) => /unexpected/.test(m))).toHaveLength(2);
  });
});

// REC-AUDIT-005 connector-1#4: a claim with no lease_seconds gave setInterval a NaN delay, which renews about each millisecond, and a
// claim with no expires_in_seconds gave the runtime call a NaN time limit
describe("a claim that names no lease or no expiry gets the default times", () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it("the renewal timer and the time limit are never NaN", async () => {
    const every = vi.spyOn(globalThis, "setInterval"); const limit = vi.spyOn(AbortSignal, "timeout");
    const job = { status: "claimed", job_id: "j1", claim_id: "c1", request: { schema: "not-a-neutral-request" }, request_sha256: "x", material: null } as unknown as Claimed;
    const server = { fail: async () => ({ status: "failed" }), renew: async () => {} } as unknown as ServerClient;
    expect((await runJob(job, { server, runtime: RT, fetchFn: fetch, sleep: async () => {} })).kind).toBe("failed");
    expect(every.mock.calls.map((c) => c[1])).toEqual([20_000]);
    expect(limit.mock.calls.map((c) => c[0])).toEqual([600_000]);
  });
});

// REC-AUDIT-005 connector-1#10: a forgotten runtime token was reported as "the model is not local"
describe("a runtime that enforces a token while none is stored", () => {
  it("is refused runtime_error with the command to run, not route_not_local", async () => {
    const seen: string[] = [];
    const locked = (async (u: RequestInfo | URL) => { seen.push(new URL(String(u)).pathname); return new Response("{}", { status: 401 }); }) as typeof fetch;
    const e = await execute({ request: neutral(), material: { source_draft: {}, selected_context: [] } }, { fetchFn: locked, runtime: RT, runtimeToken: null, signal: AbortSignal.timeout(5_000) }).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(JobRefused);
    expect((e as JobRefused).reason).toBe("runtime_error");
    expect((e as JobRefused).message).toMatch(/none is stored: run `connector runtime-token`/);
    expect(seen).not.toContain("/v1/chat/completions");   // nothing was sent
  });
});

// REC-AUDIT-005 connector-1#5: only SIGINT was handled and only by a flag, so a second Ctrl-C was swallowed until the loop
// ended, and a service stop (SIGTERM) killed the process mid-job
describe("connector run stops on SIGINT or SIGTERM after the current job; a second signal quits at once", () => {
  const proc = () => { const e = new EventEmitter(); const exits: number[] = []; return { e, exits, p: { on: (s: "SIGINT" | "SIGTERM", fn: () => void) => e.on(s, fn), exit: (c: number) => { exits.push(c); } } }; };
  for (const [first, second] of [["SIGINT", "SIGINT"], ["SIGTERM", "SIGINT"], ["SIGTERM", "SIGTERM"]] as const) {
    it(`${first}, then ${second}`, () => {
      const { e, exits, p } = proc(); const logs: string[] = [];
      const stop = stopOnSignals((m) => logs.push(m), p);
      expect(stop()).toBe(false);
      e.emit(first);
      expect(stop()).toBe(true); expect(exits).toEqual([]); expect(logs).toEqual(["stopping after the current job; press Ctrl-C again to quit now"]);
      e.emit(second);
      expect(exits).toEqual([130]);
    });
  }
});

describe("runtime transport: no 300 s cut of its own, the job's signal is the only bound", () => {
  const serve = async (handler: (req: IncomingMessage, res: ServerResponse) => void, run: (origin: string) => Promise<void>) => {
    const srv = createServer(handler);
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    try { await run(`http://127.0.0.1:${(srv.address() as AddressInfo).port}`); } finally { srv.closeAllConnections(); srv.close(); }
  };
  const refusal = (p: Promise<unknown>) => p.then(() => { throw new Error("not refused"); }, (e) => { expect(e).toBeInstanceOf(JobRefused); return e as JobRefused; });

  it("never goes through Node's fetch, whose transport cuts at 300 s; headers in any fetch form reach the runtime", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error("global fetch used"); }) as typeof fetch;
    try {
      await serve((req, res) => res.end(JSON.stringify({ auth: req.headers.authorization ?? null })), async (o) => {
        for (const headers of [{ authorization: "Bearer t" }, new Headers({ authorization: "Bearer t" }), [["authorization", "Bearer t"]] as [string, string][]])
          expect(await (await runtimeFetch(`${o}/v1/models`, { headers, signal: AbortSignal.timeout(5_000) })).json()).toEqual({ auth: "Bearer t" });
      });
    } finally { globalThis.fetch = real; }
  });
  it("posts the body and reads a late answer through postJson", async () => {
    let got = "";
    await serve((req, res) => { req.on("data", (c) => (got += c)); req.on("end", () => setTimeout(() => { res.setHeader("content-type", "application/json"); res.end('{"ok":true}'); }, 300)); }, async (o) => {
      expect(await postJson(runtimeFetch, `${o}/v1/chat/completions`, { a: 1 }, AbortSignal.timeout(5_000), { authorization: "Bearer t" })).toEqual({ ok: true });
      expect(JSON.parse(got)).toEqual({ a: 1 });
    });
  });
  it("a job budget that runs out before the headers is runtime_unavailable within the budget, as with fetch", async () => {
    await serve(() => { /* never answers */ }, async (o) => {
      const e = await refusal(postJson(runtimeFetch, `${o}/x`, {}, AbortSignal.timeout(200)));
      expect(e.reason).toBe("runtime_unavailable");
      expect(e.message).toMatch(/time budget/);
    });
  });
  it("a redirect is refused, never followed; a 5xx stays runtime_unavailable", async () => {
    await serve((req, res) => { res.statusCode = req.url === "/r" ? 302 : 503; if (req.url === "/r") res.setHeader("location", "http://example.com/"); res.end(); }, async (o) => {
      expect((await refusal(postJson(runtimeFetch, `${o}/r`, {}, AbortSignal.timeout(5_000)))).reason).toBe("endpoint_refused");
      expect((await refusal(postJson(runtimeFetch, `${o}/x`, {}, AbortSignal.timeout(5_000)))).reason).toBe("runtime_unavailable");
    });
  });
  it("a GET through getJson reads status and JSON, and a 204 carries no body", async () => {
    await serve((req, res) => { res.statusCode = req.url === "/empty" ? 204 : 200; res.end(req.url === "/empty" ? undefined : '{"data":[]}'); }, async (o) => {
      expect(await getJson(runtimeFetch, `${o}/v1/models`, AbortSignal.timeout(5_000))).toEqual({ status: 200, data: { data: [] } });
      expect(await getJson(runtimeFetch, `${o}/empty`, AbortSignal.timeout(5_000))).toEqual({ status: 204, data: null });
    });
  });
});
