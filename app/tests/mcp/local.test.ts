// T-CH01-04 deciding evidence, local MCP's part (plan §6 row CH-01, CLI and local MCP; spec §27 REQ-CH-02, REQ-CH-05, REQ-CH-06;
// ADR-017 points 3 and 5; AC-CH-01): `cyberos mcp` answers the protocol over stdio; its tool list is the person's GET
// /api/v1/tools at each listing, with no approval among them; a tool call is a call of the tool's route with the paired
// credential, so a refusal is the route's own; a revoked credential is refused at its next call. Security-sensitive (sign-in and
// access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { PassThrough } from "node:stream";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boot, as, res, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as authorize } from "@/app/connect/authorize/route";
import { GET as tools } from "@/app/api/v1/tools/route";
import { installationFetch, memoryKeychain, ORIGIN } from "../cli/_installation";
import { apiClient, login, readSettings, type Api } from "../../cli/lib.mjs";
import { handleMessage, PROTOCOL_VERSIONS, serveStdio, type McpResult } from "../../cli/mcp.mjs";

async function paired(person: string): Promise<{ api: Api; credential: string; credentialId: string }> {
  const keychain = memoryKeychain(), file = join(mkdtempSync(join(tmpdir(), "cyberos-mcp-")), "cli.json");
  const open = (url: string) => { void (async () => {
    const u = new URL(url);
    as(person);
    const r = await res(authorize(new Request(`${ORIGIN}/connect/authorize`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: u.searchParams.get("client_id"), redirectUri: u.searchParams.get("redirect_uri"), codeChallenge: u.searchParams.get("code_challenge"),
        codeChallengeMethod: "S256", state: u.searchParams.get("state"), deviceLabel: "mcp desk", requestId: randomUUID() }) })));
    as(U.stephen);
    await fetch(r.body.redirect);
  })(); };
  const s = await login({ installation: ORIGIN, keychain, fetchImpl: installationFetch, open, say: () => undefined, settingsFile: file });
  return { api: await apiClient({ keychain, settings: readSettings(file), fetchImpl: installationFetch }), credential: keychain.items.get(ORIGIN)!, credentialId: s.credentialId! };
}
const rpc = (id: number, method: string, params?: unknown) => ({ jsonrpc: "2.0" as const, id, method, params });
/** The result of a message that has one; a failure of the test otherwise. */
async function resultOf(api: Api, msg: unknown): Promise<Required<McpResult>> {
  const r = await handleMessage(api, msg);
  if (!r?.result) throw new Error(`no result: ${JSON.stringify(r)}`);
  return r.result as Required<McpResult>;
}

beforeAll(boot);

describe("cyberos mcp over stdio (ADR-017 point 5)", () => {
  it("initializes with a supported protocol version and the tools capability", async () => {
    const { api } = await paired(U.demo);
    const r = await handleMessage(api, rpc(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } }));
    expect(r?.result).toMatchObject({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "cyberos" } });
    expect((await resultOf(api, rpc(2, "initialize", { protocolVersion: "1999-01-01" }))).protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
    expect(await handleMessage(api, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect((await handleMessage(api, rpc(3, "no/such")))?.error?.code).toBe(-32601);
  });
  it("lists the person's tools as GET /api/v1/tools lists them, and no approval is among them (REQ-CH-05, REQ-CH-06)", async () => {
    const { api } = await paired(U.demo);
    const listed = (await resultOf(api, rpc(4, "tools/list"))).tools;
    as(U.demo);
    const direct = (await res(tools(new Request(`${ORIGIN}/api/v1/tools`)))).body.tools as Array<{ name: string; summary: string; inputSchema: unknown }>;
    as(U.stephen);
    expect(listed.map((t) => [t.name, t.description, t.inputSchema])).toEqual(direct.map((t) => [t.name, t.summary, t.inputSchema]));
    for (const t of listed) expect(t.name).not.toMatch(/approv|accept|grant|decline|direction/);
  });
  it("a read tool answers the route's data; a write tool's refusal is the route's own, as an error result", async () => {
    const { api, credential } = await paired(U.demo);
    const turn = (await resultOf(api, rpc(5, "tools/call", { name: "my_turn", arguments: {} })));
    expect(turn.isError).toBeUndefined();
    expect(typeof turn.structuredContent.count).toBe("number");
    const write = (await resultOf(api, rpc(6, "tools/call", { name: "revision_ready", arguments: { revisionId: randomUUID(), subjectSha256: "a".repeat(64), requestId: randomUUID() } })));
    expect(write.isError).toBe(true);
    expect(write.content[0].text).toMatch(/^The installation refused the call \(HTTP 404\)/);
    const unknown = (await resultOf(api, rpc(7, "tools/call", { name: "approve_god_act", arguments: {} })));
    expect([unknown.isError, unknown.content[0].text]).toEqual([true, "No tool approve_god_act is open to you now."]);
    const bad = (await resultOf(api, rpc(8, "tools/call", { name: "my_turn", arguments: { extra: 1 } })));
    expect(bad.isError).toBe(true);
    // no answer, an error result neither, holds the credential (REQ-CH-08)
    for (const x of [turn, write, unknown, bad]) expect(JSON.stringify(x)).not.toContain(credential);
  });
  it("a revoked credential is refused at its next call (REQ-CH-03)", async () => {
    const { api, credential, credentialId } = await paired(U.demo);
    expect((await api.call("DELETE", `/connect/credentials/${credentialId}?requestId=${randomUUID()}`)).status).toBe(200);
    const r = await handleMessage(api, rpc(9, "tools/list"));
    expect(r?.error?.code).toBe(-32603);
    expect(r?.error?.message).toMatch(/channel:credential_invalid/);
    expect(JSON.stringify(r)).not.toContain(credential);
  });
  it("serves one message for each line and writes nothing else to standard output", async () => {
    const { api } = await paired(U.demo);
    const input = new PassThrough(), chunks: string[] = [];
    const done = serveStdio(api, input, { write: (s: string) => chunks.push(s) });
    input.write(JSON.stringify(rpc(10, "ping")) + "\n");
    input.write("not json\n");
    input.write(JSON.stringify(rpc(11, "tools/list")) + "\n");
    input.end();
    await done;
    const lines = chunks.join("").trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.map((l) => l.id).sort()).toEqual([10, 11, null].sort());
    expect(lines.find((l) => l.id === null).error.code).toBe(-32700);
  });
});
