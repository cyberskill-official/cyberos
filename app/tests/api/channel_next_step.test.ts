// T-CH01-06 (audit CH-1 and CH-6; spec REQ-CH-03, REQ-CH-05, REQ-CH-06, AC-CH-03; DEC-248 clause 4): each channel refusal gives its
// declared next step in the API, in the CLI and in the two MCP forms. The reader's two refusals that had no code have one. A tool
// of a module that is off, or not entitled, gives the refusal of its route in the CLI and in the two MCP forms.
// Security-sensitive (sign-in): reviewed at high effort.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { boot, as, res, serverMock, state } from "./_harness";
import { entitleModules, U, withRollback } from "../db";
vi.mock("@/db/server", () => serverMock());
import { handle } from "@/app/api/_lib";
import { GET as turn } from "@/app/api/v1/me/turn/route";
import { GET as listTools } from "@/app/api/v1/tools/route";
import { GET as projects } from "@/app/api/v1/projects/route";
import { POST as mcp } from "@/app/api/v1/mcp/route";
import { POST as token } from "@/app/connect/token/route";
import { CHANNEL_CODES, channelRefusal, type ChannelCode } from "@/domain/channels";
import { DomainError } from "@/domain/errors";
import { newCredential } from "@/domain/identities";
import { answerMcp, type McpApi, type RouteAnswer } from "@/domain/mcp";
import { CLI_CLIENT_ID, newPairedCredential, secretDigest } from "@/domain/pairing";
import { installationFetch, memoryKeychain, ORIGIN } from "../cli/_installation";
import { writeSettings, type Api } from "../../cli/lib.mjs";
import { handleMessage } from "../../cli/mcp.mjs";
import { main } from "../../cli/cyberos.mjs";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const CODES = Object.keys(CHANNEL_CODES) as ChannelCode[];
const get = (headers: Record<string, string>, path = "/api/v1/me/turn") => new Request(`${ORIGIN}${path}`, { headers });
const call = (name: string) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } });
const LISTED = { tools: [{ name: "my_turn", module: "core", kind: "read", method: "GET", route: "/api/v1/me/turn", summary: "", inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false } }], off: [] };

/** A stored paired credential of `person`. */
async function stored(person: string, source = "cli") {
  const credential = newPairedCredential();
  await q(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, $2, $3, $4, now() + interval '1 day')`, [person, `d-${randomUUID()}`, source, secretDigest(credential)]);
  return credential;
}
const revoke = (credential: string) => q(`update paired_credentials set revoked_at = now(), revoked_by = user_id where hash = $1`, [secretDigest(credential)]);
/** The CLI with this credential in its keychain. */
async function cli(credential: string, argv: string[], fetchImpl: typeof fetch = installationFetch) {
  const keychain = memoryKeychain(), file = join(mkdtempSync(join(tmpdir(), "cyberos-step-")), "cli.json"), out: string[] = [], err: string[] = [];
  keychain.items.set(ORIGIN, credential); writeSettings({ installation: ORIGIN, credentialId: randomUUID(), device: "d" }, file);
  const code = await main(argv, { keychain, fetch: fetchImpl, settingsFile: file, stdout: { write: (s) => out.push(s) }, stderr: { write: (s) => err.push(s) } });
  return { code, out: out.join(""), err: err.join("") };
}
const localApi = (fetchImpl: typeof fetch, credential: string) => ({ installation: ORIGIN, call: async (method: string, path: string) => {
  const r = await fetchImpl(`${ORIGIN}${path}`, { method, headers: { authorization: `Bearer ${credential}` } });
  return { status: r.status, ok: r.ok, data: await r.json() }; } }) as Api;
async function remote(credential: string, message: unknown) {
  as(null);
  try { return await res(mcp(new Request(`${ORIGIN}/api/v1/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${credential}` }, body: JSON.stringify(message) }))); }
  finally { as(U.stephen); }
}
const textOf = (m: unknown) => (m as { result: { isError?: boolean; content: { text: string }[] } }).result;

beforeAll(async () => {
  vi.stubEnv("APP_ORIGIN", ORIGIN); await boot();
  await q(`select set_remote_mcp('on', $1, $2)`, [U.stephen, randomUUID()]);
});
afterAll(() => vi.unstubAllEnvs());

describe("each channel refusal gives its declared next step (state rule clause 4)", () => {
  it.each(CODES)("%s: the API, the CLI, local MCP and remote MCP say it", async (code) => {
    const { sentence, clears } = CHANNEL_CODES[code];
    const api = await res(handle(new Request(`${ORIGIN}/api/v1/health`), async (): Promise<NextResponse> => { throw new DomainError("FORBIDDEN", channelRefusal(code)); }));
    expect(api).toEqual({ status: 403, body: { error: "FORBIDDEN", message: `[channel:${code}] ${sentence}`, reason: `channel:${code}`, clears } });
    // the same answer from the route of a tool, through each program
    const answers: typeof fetch = async (u) => String(u).endsWith("/api/v1/tools") ? Response.json(LISTED) : Response.json(api.body, { status: api.status });
    const line = `The installation refused the call (HTTP 403): channel:${code}: [channel:${code}] ${sentence} ${clears}`;
    const more = code === "credential_invalid" ? ` Run cyberos login ${ORIGIN}.` : "";
    expect(await cli(newPairedCredential(), ["call", "my_turn"], answers)).toEqual({ code: 1, out: "", err: `${line}${more}\n` });
    expect(textOf(await handleMessage(localApi(answers, "x"), call("my_turn")))).toEqual({ isError: true, content: [{ type: "text", text: `${line}${more}` }] });
    const reply: RouteAnswer = { status: api.status, ok: false, data: api.body };
    const far: McpApi = { list: async () => ({ status: 200, ok: true, data: LISTED }), call: async () => reply };
    expect(textOf(await answerMcp(far, call("my_turn")))).toEqual({ isError: true, content: [{ type: "text", text: line }] });
  });
  it("no other refusal gets the field, and a not-found answer has no code and no next step (DEC-160)", async () => {
    const answer = (e: DomainError) => res(handle(new Request(`${ORIGIN}/api/v1/health`), async (): Promise<NextResponse> => { throw e; }));
    expect((await answer(new DomainError("NOT_FOUND", channelRefusal("not_credential_party")))).body).not.toHaveProperty("clears");
    for (const m of ["[channel:no_such_code] x", "[core:input_shape] x", "x"]) expect((await answer(new DomainError("UNPROCESSABLE", m))).body, m).not.toHaveProperty("clears");
  });
});

describe("the refusals of the reader, at the routes", () => {
  it("a revoked credential: each program says how to pair again; the CLI names the command and the address", async () => {
    const paired = await stored(U.demo), far = await stored(U.demo, "remote_mcp");
    await revoke(paired); await revoke(far);
    const { clears } = CHANNEL_CODES.credential_invalid;
    for (const argv of [["tools"], ["call", "my_turn"]]) {
      const r = await cli(paired, argv);
      expect([r.code, r.out]).toEqual([1, ""]); expect(r.err).toContain(`${clears} Run cyberos login ${ORIGIN}.`); expect(r.err).not.toContain(paired);
    }
    const local = await handleMessage(localApi(installationFetch, paired), { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(local?.error?.message).toContain(`${clears} Run cyberos login ${ORIGIN}.`);
    expect(await remote(far, call("my_turn"))).toMatchObject({ status: 401, body: { reason: "channel:credential_invalid", clears } });
  });
  it("an agent credential that no identity holds, also one of a wrong form, gets a code and a next step, and no part of it comes back", async () => {
    const good = newCredential();
    for (const credential of [good, "cyos_svc_short", `${good}x`]) {
      as(null);
      const r = await res(turn(get({ authorization: `Bearer ${credential}` }))); as(U.stephen);
      expect(r).toEqual({ status: 401, body: { error: "UNAUTHENTICATED", reason: "channel:agent_credential_unknown", message: channelRefusal("agent_credential_unknown"), clears: CHANNEL_CODES.agent_credential_unknown.clears } });
    }
  });
  it("a credential together with a browser session gets a code and a next step", async () => {
    for (const credential of [await stored(U.demo), newCredential()]) {
      as(U.demo);
      const r = await res(turn(get({ authorization: `Bearer ${credential}` }))); as(U.stephen);
      expect(r).toEqual({ status: 401, body: { error: "UNAUTHENTICATED", reason: "channel:session_and_credential", message: channelRefusal("session_and_credential"), clears: CHANNEL_CODES.session_and_credential.clears } });
    }
  });
  it("the token endpoint says the next step in its description, because a standard client shows only that", async () => {
    as(null);
    const r = await res(token(new Request(`${ORIGIN}/connect/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: "c", code_verifier: "v", client_id: CLI_CLIENT_ID, redirect_uri: "http://127.0.0.1:1/callback" }).toString() })));
    as(U.stephen);
    expect(r).toEqual({ status: 400, body: { error: "invalid_grant", error_description: `${channelRefusal("credential_invalid")} ${CHANNEL_CODES.credential_invalid.clears}` } });
  });
});

describe("a tool of a module that is off gives the refusal of its route (REQ-CH-05, AC-CH-03; audit CH-6)", () => {
  /** What each of the three programs says to a call of `name`, for a credential of `person`. */
  async function said(person: string, name: string) {
    const paired = await stored(person), far = await stored(person, "remote_mcp");
    const c = await cli(paired, ["call", name]);
    expect([c.code, c.out]).toEqual([1, ""]);
    return [c.err.trimEnd(), textOf(await handleMessage(localApi(installationFetch, paired), call(name))).content[0].text, textOf((await remote(far, call(name))).body).content[0].text];
  }
  const route = async () => { const r = await res(projects(get({}, "/api/v1/projects"))); return `The installation refused the call (HTTP ${r.status}): ${r.body.reason}: ${r.body.message}`; };
  it("SDD off: the CLI, local MCP and remote MCP say what the route says; the listing leaves the tools out and names them as off", async () => {
    await q(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      const want = await route();
      expect(want).toContain("[module:sdd:off]");
      expect(await said(U.demo, "projects_list")).toEqual([want, want, want]);
      as(U.demo);
      const list = await res(listTools(get({}, "/api/v1/tools"))); as(U.stephen);
      expect(list.body.tools.map((t: { module: string }) => t.module)).not.toContain("sdd");
      expect(list.body.off).toContainEqual({ name: "projects_list", status: 422, refusal: expect.objectContaining({ reason: "module:module_off", module: "sdd", state: "off" }) });
      // a right that the person does not have stays unsaid: the owner's tool is in no part of a member's answer
      expect(JSON.stringify(list.body)).not.toContain("attestations_list");
      for (const t of await said(U.demo, "attestations_list")) expect(t).toContain("No tool attestations_list is open to you now.");
    } finally { await q(`select set_module_state('sdd', 'on', $1, $2)`, [U.stephen, randomUUID()]); }
    expect((await res(listTools(get({}, "/api/v1/tools")))).body.off).toEqual([]);
  });
  it("SDD not entitled: the three programs give the entitlement's refusal and its reason, never the module-off one", async () => {
    await withRollback(state.db!, async () => {
      await entitleModules(state.db!, ["evolve"]);
      const want = await route();
      expect(want).toContain("entitlement:entitlement_missing");
      expect(await said(U.demo, "projects_list")).toEqual([want, want, want]);
    });
  });
  it("a name that is no tool still gets the plain answer", async () => {
    for (const t of await said(U.demo, "no_such_tool")) expect(t).toContain("No tool no_such_tool is open to you now.");
  });
});
