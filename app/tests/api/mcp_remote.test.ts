// T-CH01-05 deciding evidence, the endpoint's part (plan section 6 row CH-02, remote MCP; spec section 27 REQ-CH-02, REQ-CH-04 to REQ-CH-06,
// REQ-CH-08, AC-CH-02, AC-CH-04; ADR-017 points 2, 3, 4 and 6; migration mcp_clients). An MCP client test double starts from the
// endpoint's address alone. It finds the authorization server, registers, sends the person to /connect/mcp, exchanges the code with
// its PKCE verifier and calls the tools. While S's switch is off, every request answers remote_mcp_off. While it is on, a client
// that is not paired is refused. The off state refuses the next request of a paired client. The switch and the approval are given
// only in a browser session. Security-sensitive (a public endpoint, sign-in, credentials): reviewed at high effort.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, res, rpcCalls, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import * as Mcp from "@/app/api/v1/mcp/route";
import { TOOL_ROUTES } from "@/app/api/v1/mcp/_tools";
import { GET as serverMetadata } from "@/app/.well-known/oauth-authorization-server/route";
import { GET as resourceMetadata } from "@/app/.well-known/oauth-protected-resource/api/v1/mcp/route";
import { POST as register } from "@/app/connect/mcp/register/route";
import { POST as authorize } from "@/app/connect/authorize/route";
import { POST as token } from "@/app/connect/token/route";
import { PUT as setSwitch } from "@/app/api/v1/admin/remote-mcp/route";
import { GET as listTools } from "@/app/api/v1/tools/route";
import { GET as turn } from "@/app/api/v1/me/turn/route";
import ConnectMcpPage from "@/app/connect/mcp/page";
import { CHANNEL_CODES, channelRefusal } from "@/domain/channels";
import { credentialDigest, newCredential } from "@/domain/identities";
import { approvalMark, isApprovalRoute, MODULES } from "@/domain/modules";
import { CLI_CLIENT_ID } from "@/domain/pairing";
import { redirectUriFault, clientNameFault } from "@/domain/remoteMcp";
import { answerMcp, toolRequest, type McpApi } from "@/domain/mcp";
import { handleMessage } from "../../cli/mcp.mjs";
import { toolRequest as cliToolRequest, type Api } from "../../cli/lib.mjs";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const ORIGIN = "https://cyberos.example.test";
const ENDPOINT = `${ORIGIN}/api/v1/mcp`;
const CALLBACK = "https://client.example.test/callback?tenant=a";
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const JSON_TYPE = { "content-type": "application/json" };

// ---------- the installation as a client on another machine sees it: no browser session ----------
type Handler = (req: Request) => Promise<Response>;
const ROUTES: Record<string, Handler> = {
  "POST /api/v1/mcp": Mcp.POST, "GET /api/v1/mcp": Mcp.GET, "DELETE /api/v1/mcp": Mcp.DELETE, "GET /api/v1/me/turn": turn,
  "GET /.well-known/oauth-authorization-server": serverMetadata, "GET /.well-known/oauth-protected-resource/api/v1/mcp": resourceMetadata,
  "POST /connect/mcp/register": register, "POST /connect/token": token,
};
async function outside(method: string, url: string, init: { headers?: Record<string, string>; body?: string } = {}): Promise<Response> {
  const h = ROUTES[`${method} ${new URL(url).pathname}`];
  if (!h) throw new Error(`no route ${method} ${url}`);
  as(null);
  try { return await h(new Request(url, { method, ...init })); } finally { as(U.stephen); }
}
const body = async (r: Response) => JSON.parse(await r.text());

/** The person's browser session on /connect/mcp: the page, and the approval as its control sends it. */
async function page(person: string | null, params: Record<string, string>): Promise<string> {
  as(person);
  try { return renderToStaticMarkup(await ConnectMcpPage({ searchParams: Promise.resolve(params) })); } finally { as(U.stephen); }
}
async function approve(person: string | null, p: Record<string, string>, headers: Record<string, string> = {}) {
  as(person);
  try {
    return await res(authorize(new Request(`${ORIGIN}/connect/authorize`, { method: "POST", headers: { ...JSON_TYPE, ...headers },
      body: JSON.stringify({ clientId: p.client_id, redirectUri: p.redirect_uri, codeChallenge: p.code_challenge, codeChallengeMethod: p.code_challenge_method,
        state: p.state ?? null, resource: p.resource ?? null, requestId: randomUUID() }) })));
  } finally { as(U.stephen); }
}
async function turnSwitch(s: unknown, who: string | null = U.stephen, o: { id?: string; headers?: Record<string, string> } = {}) {
  as(who);
  try { return await res(setSwitch(new Request(`${ORIGIN}/api/v1/admin/remote-mcp`, { method: "PUT", headers: { ...JSON_TYPE, ...o.headers }, body: JSON.stringify({ state: s, requestId: o.id ?? randomUUID() }) }))); }
  finally { as(U.stephen); }
}

/** The MCP client test double. It knows the endpoint's address and nothing else of the installation. */
class McpClient {
  credential: string | null = null; id = 0; constructor(readonly name = "Test MCP client") {}
  post(message: unknown, headers: Record<string, string> = {}): Promise<Response> {
    return outside("POST", ENDPOINT, { headers: { ...JSON_TYPE, accept: "application/json, text/event-stream", ...(this.credential ? { authorization: `Bearer ${this.credential}` } : {}), ...headers },
      body: typeof message === "string" ? message : JSON.stringify(message) });
  }
  async call(method: string, params?: unknown) { return body(await this.post({ jsonrpc: "2.0", id: ++this.id, method, params }, { "mcp-protocol-version": "2025-06-18" })); }
  /** From the 401 of the endpoint to the metadata of its authorization server (RFC 9728, RFC 8414). */
  async discover() {
    const r = await this.post({ jsonrpc: "2.0", id: ++this.id, method: "initialize", params: { protocolVersion: "2025-06-18" } });
    expect(r.status).toBe(401);
    const at = /^Bearer resource_metadata="([^"]+)"$/.exec(r.headers.get("www-authenticate") ?? "")?.[1];
    const resource = await body(await outside("GET", at!));
    const server = await body(await outside("GET", `${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`));
    return { resource: resource.resource as string, server: server as Record<string, string> & { code_challenge_methods_supported: string[] } };
  }
  /** Registers and builds the address that the person's browser opens. */
  async begin(redirect = CALLBACK) {
    const { resource, server } = await this.discover();
    const reg = await outside("POST", server.registration_endpoint, { headers: JSON_TYPE, body: JSON.stringify({ client_name: this.name, redirect_uris: [redirect] }) });
    expect(reg.status).toBe(201);
    const clientId = (await body(reg)).client_id as string, verifier = randomBytes(32).toString("base64url");
    const params: Record<string, string> = { response_type: "code", client_id: clientId, redirect_uri: redirect, state: "s-1", resource,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" };
    expect(server.authorization_endpoint).toBe(`${ORIGIN}/connect/mcp`);
    return { server, clientId, verifier, params, redirect };
  }
  async exchange(f: Record<string, string>) {
    const r = await outside("POST", `${ORIGIN}/connect/token`, { headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", ...f }).toString() });
    return { status: r.status, body: await body(r) };
  }
  /** The whole flow. The person approves in their browser session. */
  async connect(person: string) {
    const b = await this.begin();
    const r = await approve(person, b.params);
    expect(r.status).toBe(200);
    const back = new URL(r.body.redirect);
    expect([back.origin + back.pathname, back.searchParams.get("tenant"), back.searchParams.get("state")]).toEqual(["https://client.example.test/callback", "a", "s-1"]);
    const t = await this.exchange({ code: back.searchParams.get("code")!, code_verifier: b.verifier, client_id: b.clientId, redirect_uri: b.redirect, resource: b.params.resource });
    expect([t.status, t.body.token_type, t.body.source]).toEqual([200, "Bearer", "remote_mcp"]);
    this.credential = t.body.access_token;
    return { ...b, credentialId: t.body.credential_id as string, code: back.searchParams.get("code")! };
  }
}

beforeAll(async () => { vi.stubEnv("APP_ORIGIN", ORIGIN); await boot(); });
afterAll(() => vi.unstubAllEnvs());
beforeEach(async () => { await turnSwitch("on"); });

describe("off, every request answers remote_mcp_off (REQ-CH-04)", () => {
  it("the installation starts with remote MCP off", async () => {
    await boot();
    expect((await q<{ s: string }>(`select remote_mcp_state() as s`))[0].s).toBe("off");
    expect((await new McpClient().post({ jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(403);
  });
  it("each part refuses: the endpoint with any method, credential or body, the metadata, the registration, the page, the approval and the token", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    const pending = await new McpClient("Late client").begin();
    const ok = await approve(U.demo, pending.params), code = new URL(ok.body.redirect).searchParams.get("code")!;
    await turnSwitch("off");
    const bare = new McpClient();
    for (const r of [await c.post({ jsonrpc: "2.0", id: 1, method: "tools/list" }), await bare.post({ jsonrpc: "2.0", id: 1, method: "ping" }), await bare.post("no json"),
      await bare.post({}, { authorization: "Bearer cybpair_unknown" }), await bare.post({}, { origin: "https://other.example.test" }), await outside("GET", ENDPOINT), await outside("DELETE", ENDPOINT),
      await outside("GET", `${ORIGIN}/.well-known/oauth-authorization-server`), await outside("GET", `${ORIGIN}/.well-known/oauth-protected-resource/api/v1/mcp`),
      await outside("POST", `${ORIGIN}/connect/mcp/register`, { headers: JSON_TYPE, body: JSON.stringify({ client_name: "x", redirect_uris: [CALLBACK] }) })]) {
      const b = await body(r);
      expect([r.status, b.reason, b.message]).toEqual([403, "channel:remote_mcp_off", channelRefusal("remote_mcp_off")]);
    }
    // the refusal comes before the check of the body, and the function refuses too
    expect((await body(await outside("POST", `${ORIGIN}/connect/mcp/register`, { headers: JSON_TYPE, body: "no json" }))).reason).toBe("channel:remote_mcp_off");
    const clients = (await q(`select 1 from mcp_clients`)).length;
    expect((await q<{ r: unknown }>(`select register_mcp_client('x', array[$1]) as r`, [CALLBACK]))[0].r).toEqual({ status: "refused", reason: "channel:remote_mcp_off" });
    expect((await q(`select 1 from mcp_clients`)).length).toBe(clients);
    const html = await page(U.demo, pending.params);
    expect(html).toContain('data-refusal="remote_mcp_off"');
    expect(html).not.toContain("Approve the connection");
    const a = await approve(U.demo, pending.params);
    expect([a.status, a.body.reason]).toEqual([403, "channel:remote_mcp_off"]);
    const fields = { code, code_verifier: pending.verifier, client_id: pending.clientId, redirect_uri: pending.redirect };
    const t = await bare.exchange(fields);
    expect([t.status, t.body.error, t.body.error_description]).toEqual([400, "unauthorized_client", channelRefusal("remote_mcp_off")]);
    // the refusal did not use the code up: after S turns it on again, the same code works in its ten minutes
    await turnSwitch("on");
    expect((await bare.exchange(fields)).status).toBe(200);
  });
  it("turning it off refuses the next request of the session's client, on the endpoint and on any route (AC-CH-02; ADR-017 point 2)", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    expect((await c.call("tools/list")).result.tools.length).toBeGreaterThan(0);
    const direct = () => outside("GET", `${ORIGIN}/api/v1/me/turn`, { headers: { authorization: `Bearer ${c.credential}` } });
    expect((await direct()).status).toBe(200);
    expect((await turnSwitch("off")).body).toMatchObject({ status: "set", state: "off" });
    for (const r of [await c.post({ jsonrpc: "2.0", id: 9, method: "tools/list" }), await direct()])
      expect([r.status, (await body(r)).reason]).toEqual([403, "channel:remote_mcp_off"]);
  });
});

describe("on, a client that is not paired is refused, and a paired one works (AC-CH-02)", () => {
  it("no credential, an unknown one and a browser session alone get 401 with the address of the metadata", async () => {
    const c = new McpClient();
    for (const headers of [{}, { authorization: "Bearer cybpair_unknown" }]) {
      const r = await c.post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, headers as Record<string, string>);
      expect([r.status, r.headers.get("www-authenticate"), r.headers.get("cache-control")]).toEqual([401, `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/api/v1/mcp"`, "no-store"]);
    }
    as(U.stephen);
    const s = await Mcp.POST(new Request(ENDPOINT, { method: "POST", headers: JSON_TYPE, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }));
    expect([s.status, (await body(s)).reason]).toEqual([401, "channel:credential_invalid"]);
  });
  it("the client runs the flow with PKCE against the installation, lists the person's tools and calls one", async () => {
    const c = new McpClient(); const { server } = await c.discover();
    expect(server).toMatchObject({ issuer: ORIGIN, token_endpoint: `${ORIGIN}/connect/token`, registration_endpoint: `${ORIGIN}/connect/mcp/register`,
      code_challenge_methods_supported: ["S256"], response_types_supported: ["code"], grant_types_supported: ["authorization_code"], token_endpoint_auth_methods_supported: ["none"] });
    await c.connect(U.demo);
    expect((await c.call("initialize", { protocolVersion: "2025-06-18", capabilities: {} })).result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "cyberos" } });
    expect((await c.post({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const listed = (await c.call("tools/list")).result.tools as Array<{ name: string; description: string; inputSchema: unknown }>;
    as(U.demo);
    const direct = (await res(listTools(new Request(`${ORIGIN}/api/v1/tools`)))).body.tools as Array<{ name: string; summary: string; inputSchema: unknown }>;
    as(U.stephen);
    expect(listed.map((t) => [t.name, t.description, t.inputSchema])).toEqual(direct.map((t) => [t.name, t.summary, t.inputSchema]));
    const mine = (await c.call("tools/call", { name: "my_turn", arguments: {} })).result;
    expect([mine.isError, typeof mine.structuredContent.count]).toEqual([undefined, "number"]);
  });
  it("a tool has the rights of the person and the refusal of its route; S's list is refused to a member", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    const w = (await c.call("tools/call", { name: "revision_ready", arguments: { revisionId: randomUUID(), subjectSha256: "a".repeat(64), requestId: randomUUID() } })).result;
    expect(w.isError).toBe(true);
    expect(w.content[0].text).toMatch(/^The installation refused the call \(HTTP 404\)/);
    const unknown = (await c.call("tools/call", { name: "approve_god_act", arguments: {} })).result;
    expect([unknown.isError, unknown.content[0].text]).toEqual([true, "No tool approve_god_act is open to you now."]);
    for (const x of [w, unknown]) expect(JSON.stringify(x)).not.toContain(c.credential!);
  });
  it("a tool's database calls carry the channel paired, and never the channel of the endpoint's own lookup", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    const from = rpcCalls.length;
    await c.call("tools/call", { name: "my_turn", arguments: {} });
    const calls = rpcCalls.slice(from);
    expect(calls.filter((x) => x.fn === "resolve_paired_credential").length).toBeGreaterThanOrEqual(3);   // the endpoint, the listing and the tool each sign in
    expect(calls.filter((x) => "p_channel" in x.args && x.args.p_channel !== "paired")).toEqual([]);
  });
  it("a revoked credential gets 401 at its next request (REQ-CH-03)", async () => {
    const c = new McpClient(); const { credentialId } = await c.connect(U.demo);
    await q(`update paired_credentials set revoked_at = now(), revoked_by = $2 where id = $1`, [credentialId, U.demo]);
    const r = await c.post({ jsonrpc: "2.0", id: 1, method: "ping" });
    expect([r.status, (await body(r)).reason, r.headers.has("www-authenticate")]).toEqual([401, "channel:credential_invalid", true]);
  });
});

describe("the protocol of the endpoint (ADR-017 point 6)", () => {
  it("answers the faults of the transport: no JSON, a batch, another version, a page of another site, GET and DELETE", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    const parse = await c.post("not json");
    expect([parse.status, (await body(parse)).error.code]).toEqual([400, -32700]);
    const batch = await c.post([{ jsonrpc: "2.0", id: 1, method: "ping" }]);
    expect([batch.status, (await body(batch)).error.code]).toEqual([400, -32600]);
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    expect((await c.post(ping, { "mcp-protocol-version": "1999-01-01" })).status).toBe(400);
    expect((await c.post({ ...ping, method: "initialize" }, { "mcp-protocol-version": "1999-01-01" })).status).toBe(200);   // initialize agrees the version
    const foreign = await c.post(ping, { origin: "https://other.example.test" });
    expect([foreign.status, (await body(foreign)).reason]).toEqual([403, "channel:foreign_origin"]);
    expect((await c.post(ping, { origin: ORIGIN })).status).toBe(200);
    const auth = { headers: { authorization: `Bearer ${c.credential}` } };
    for (const m of ["GET", "DELETE"]) { const r = await outside(m, ENDPOINT, auth); expect([r.status, r.headers.get("allow")]).toEqual([405, "POST"]); }
    expect((await c.call("no/such")).error.code).toBe(-32601);
  });
  it("gives the same answers as the CLI's local MCP, but for the version that each speaks", async () => {
    as(U.demo);
    const list = await res(listTools(new Request(`${ORIGIN}/api/v1/tools`)));
    as(U.stephen);
    const answer = { status: 200, ok: true, data: { count: 2 } }, no = { status: 403, ok: false, data: { error: "FORBIDDEN", reason: "core:x", message: "[core:x] No." } };
    for (const reply of [answer, no]) {
      const remote: McpApi = { list: async () => ({ status: 200, ok: true, data: list.body }), call: async () => reply };
      const local = { call: async (_m: string, p: string) => (p === "/api/v1/tools" ? { status: 200, ok: true, data: list.body } : reply) } as unknown as Api;
      for (const [method, params] of [["ping"], ["tools/list"], ["no/such"], ["tools/call", { name: "my_turn" }], ["tools/call", { name: "my_turn", arguments: { extra: 1 } }],
        ["tools/call", { name: "no_tool" }], ["tools/call", { name: "revision_trace", arguments: {} }]] as Array<[string, unknown?]>) {
        const m = { jsonrpc: "2.0", id: 5, method, params };
        // a bad input has the code of the program that refuses it: the CLI's, or the installation's
        expect(JSON.stringify(await answerMcp(remote, m))).toBe(JSON.stringify(await handleMessage(local, m)).replace("[cli:bad_input]", "[core:input_shape]"));
      }
    }
    // stricter than the CLI: an input that is no object, and a call that names no tool
    const strict: McpApi = { list: async () => ({ status: 200, ok: true, data: list.body }), call: async () => answer };
    const said = async (params: unknown) => JSON.stringify(await answerMcp(strict, { jsonrpc: "2.0", id: 5, method: "tools/call", params }));
    expect(await said({ name: "my_turn", arguments: 3 })).toContain("[core:input_shape] The tool my_turn takes an object of inputs.");
    expect(await said({})).toContain("No tool of that name is open to you now.");
    expect(await answerMcp(strict, { jsonrpc: "2.0", id: 1, result: {} })).toBeNull();   // a client's response gets no answer
    expect(await answerMcp(strict, null)).toMatchObject({ id: null, error: { code: -32600 } });   // a message of a POST always gets an answer
    for (const m of [{ jsonrpc: "2.0", method: "notifications/x" }, { id: 1, method: "ping" }])
      expect(await answerMcp({} as McpApi, m)).toEqual(await handleMessage({} as Api, m));
    const tools = MODULES.flatMap((m) => m.tools ?? []);
    for (const t of tools as unknown as Parameters<typeof toolRequest>[0][]) {
      const all = Object.fromEntries(Object.keys(t.inputSchema.properties).map((k) => [k, "a/b?c"]));
      for (const input of [all, {}, { ...all, other: 1 }, Object.fromEntries(Object.keys(all).map((k) => [k, ".."]))]) {
        const mine = toolRequest(t, input);
        if ("invalid" in mine) expect(() => cliToolRequest(t as never, input), t.name).toThrow(`[cli:bad_input] ${mine.invalid}`);
        else expect(cliToolRequest(t as never, input), t.name).toEqual({ method: mine.method, path: mine.path, body: mine.body });
      }
    }
  });
  it("each declared tool has the handler of its own route, and no approval route is among them (REQ-CH-02, REQ-CH-06)", async () => {
    const tools = MODULES.flatMap((m) => m.tools ?? []);
    expect(Object.keys(TOOL_ROUTES).sort()).toEqual([...new Set(tools.map((t) => t.route))].sort());
    for (const t of tools) {
      expect(typeof ((await TOOL_ROUTES[t.route]()) as Record<string, unknown>)[t.method], t.name).toBe("function");
      expect(isApprovalRoute(t.method, t.route), t.name).toBe(false);
    }
  });
  it("a tool that changes a record writes through its own route, as the paired person (REQ-CH-02)", async () => {
    // each of the 401, the switch and the runner check is made again by the tool's route: a credential that ends between the
    // listing and the call is refused by the route itself
    const c = new McpClient(); const { credentialId } = await c.connect(U.demo);
    const real = TOOL_ROUTES["/api/v1/me/turn"];
    const routes = TOOL_ROUTES as Record<string, () => Promise<Record<string, unknown>>>;
    routes["/api/v1/me/turn"] = async () => { await q(`update paired_credentials set revoked_at = now(), revoked_by = $2 where id = $1`, [credentialId, U.demo]); return real(); };
    try {
      const r = (await c.call("tools/call", { name: "my_turn", arguments: {} })).result;
      expect([r.isError, r.content[0].text]).toEqual([true, expect.stringMatching(/^The installation refused the call \(HTTP 401\): channel:credential_invalid/)]);
    } finally { routes["/api/v1/me/turn"] = real; }
  });
});

describe("the registration and the redirect address (ADR-017 point 6)", () => {
  const reg = async (b: unknown) => { const r = await outside("POST", `${ORIGIN}/connect/mcp/register`, { headers: JSON_TYPE, body: typeof b === "string" ? b : JSON.stringify(b) }); return { status: r.status, body: await body(r) }; };
  it("gives a public client: an id, its name and its addresses, and no secret", async () => {
    const r = await reg({ client_name: " Desk client ", redirect_uris: [CALLBACK, "http://localhost:3000/cb"], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "client_secret_post" });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ client_id: expect.stringMatching(/^[0-9a-f-]{36}$/), client_id_issued_at: expect.any(Number), client_name: "Desk client", redirect_uris: [CALLBACK, "http://localhost:3000/cb"],
      grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none" });
  });
  it("refuses a request with no name or with an address that is not https or on this device; nothing is stored", async () => {
    const n = (await q(`select 1 from mcp_clients`)).length;
    for (const b of ["no json", [], {}, { client_name: " ", redirect_uris: [CALLBACK] }, { client_name: "a\u202eb", redirect_uris: [CALLBACK] }, { client_name: "x".repeat(121), redirect_uris: [CALLBACK] }])
      expect([(await reg(b)).status, (await reg(b)).body.error], JSON.stringify(b)).toEqual([400, "invalid_client_metadata"]);
    for (const u of [undefined, [], Array(11).fill(CALLBACK), ["http://client.example.test/cb"], ["javascript:alert(1)"], ["https://a.example.test/cb#x"], ["https://user:pw@a.example.test/"], ["custom:/cb"], [7], [CALLBACK, "x"]]) {
      const r = await reg({ client_name: "x", redirect_uris: u });
      expect([r.status, r.body.error], JSON.stringify(u)).toEqual([400, "invalid_redirect_uri"]);
    }
    expect((await q(`select 1 from mcp_clients`)).length).toBe(n);
  });
  it("the database keeps the same rule as the application", async () => {
    for (const u of [CALLBACK, "http://localhost/cb", "http://127.0.0.1:1/cb", "http://[::1]:80/cb", "https://a.example.test", "http://client.example.test/cb", "http://localhost.example.test/", "http://127.0.0.1.example.test/",
      "https://a.example.test/#f", "https://u@a.example.test/", "https://a.example.test/ b", "https://a.example.test\\@b", "ftp://a.example.test/", "", "x".repeat(2001)])
      expect((await q<{ ok: boolean }>(`select mcp_redirect_uri_allowed($1) as ok`, [u]))[0].ok, u.slice(0, 60)).toBe(redirectUriFault(u) === null);
    expect(clientNameFault("Client")).toBeNull();
    await expect(q(`select register_mcp_client('a', array['http://x.example.test/'])`)).rejects.toThrow("[core:input_shape]");
  });
  it("the page and the approval take only an address that is equal to a registered one, S256 and this server's address", async () => {
    const { params } = await new McpClient().begin();
    for (const [change, why] of [[{ redirect_uri: `${CALLBACK}&x=1` }, "not one that the client registered"], [{ redirect_uri: CALLBACK.replace("callback", "Callback") }, "not one that the client registered"],
      [{ client_id: randomUUID() }, "not registered"], [{ client_id: "nobody" }, "not registered"], [{ code_challenge_method: "plain" }, "S256"], [{ code_challenge: "short" }, "S256"],
      [{ state: "x".repeat(501) }, "state"], [{ resource: "https://other.example.test/mcp" }, "another server"]] as Array<[Record<string, string>, string]>) {
      const p = { ...params, ...change }, html = await page(U.demo, p), a = await approve(U.demo, p);
      expect(html, JSON.stringify(change)).toContain('data-refusal="pairing_request_invalid"');
      expect(html).toContain(why); expect(html).not.toContain("Approve the connection");
      expect([a.status, a.body.reason], JSON.stringify(change)).toEqual([422, "core:input_shape"]);
    }
    expect(await page(U.demo, { ...params, response_type: "token" })).toContain("response type");
  });
});

describe("the approval and the code (REQ-CH-06, REQ-CH-08)", () => {
  it("/connect/mcp shows the client's name and its redirect host to the signed-in person; the credential's label is that name", async () => {
    const c = new McpClient("Desk <b>client</b>"); const b = await c.begin();
    const html = await page(U.demo, b.params);
    expect(html).toContain("<strong>Desk &lt;b&gt;client&lt;/b&gt;</strong>");
    expect(html).toContain("<code>client.example.test</code>");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Approve the connection of Desk &lt;b&gt;client&lt;\/b&gt;<\/button>/);
    expect(await page(null, b.params)).not.toContain("Approve the connection");
    await c.connect(U.demo);
    expect((await q(`select device_label, source, user_id from paired_credentials order by created_at desc limit 1`))[0]).toEqual({ device_label: "Desk <b>client</b>", source: "remote_mcp", user_id: U.demo });
  });
  it("only a signed-in browser session approves: no session, the client's own credential and a CLI's credential are refused", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    const { params } = await new McpClient("Second").begin();
    expect((await approve(null, params)).status).toBe(401);
    const n = (await q(`select 1 from pairing_authorizations`)).length;
    const r = await approve(null, params, { authorization: `Bearer ${c.credential}` });
    expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    expect((await q(`select 1 from pairing_authorizations`)).length).toBe(n);
  });
  it("the code works once, for its client, its address and its verifier; the token goes to no other server", async () => {
    const c = new McpClient();
    const fresh = async () => { const b = await c.begin(); const a = await approve(U.demo, b.params);
      return { code: new URL(a.body.redirect).searchParams.get("code")!, code_verifier: b.verifier, client_id: b.clientId, redirect_uri: b.redirect }; };
    const good = await fresh();
    expect((await c.exchange(good)).status).toBe(200);
    expect((await c.exchange(good)).body.error).toBe("invalid_grant");
    for (const wrong of [{ code_verifier: "v".repeat(43) }, { client_id: randomUUID() }, { redirect_uri: "https://client.example.test/other" }, { client_id: CLI_CLIENT_ID }])
      expect((await c.exchange({ ...(await fresh()), ...wrong })).body.error, JSON.stringify(wrong)).toBe("invalid_grant");
    expect((await c.exchange({ ...(await fresh()), resource: "https://other.example.test/mcp" })).body.error).toBe("invalid_target");
  });
  it("no log line holds the code, the verifier or the credential", async () => {
    const lines: string[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(" ")); }));
    const c = new McpClient(); const { code, verifier } = await c.connect(U.demo);
    await c.call("tools/call", { name: "my_turn", arguments: {} }); await c.post("bad json");
    spies.forEach((s) => s.mockRestore());
    for (const secret of [code, verifier, c.credential!]) expect(lines.join("\n")).not.toContain(secret);
  });
});

describe("S's switch (REQ-CH-04, REQ-CH-06; ADR-017 point 4)", () => {
  it("S sets it in the session; the same state again writes nothing; a repeated request gets the first answer", async () => {
    const id = randomUUID();
    const first = await turnSwitch("off", U.stephen, { id });
    expect([first.status, first.body.status, first.body.state]).toEqual([200, "set", "off"]);
    const n = (await q(`select 1 from request_log`)).length;
    expect((await turnSwitch("off")).body).toEqual({ status: "unchanged", state: "off" });
    expect((await q(`select 1 from request_log`)).length).toBe(n);
    await turnSwitch("on");
    expect((await turnSwitch("off", U.stephen, { id })).body).toEqual(first.body);   // the first answer, and the state stays on
    // the first answer comes before the refusals: the same request again, when its sender is no longer the owner
    await q(`update org_admins set effective_to = now() where user_id = $1 and effective_to is null`, [U.stephen]);
    try {
      expect((await turnSwitch("off")).body.reason).toBe("core:not_owner");
      expect((await turnSwitch("off", U.stephen, { id })).body).toEqual(first.body);
    } finally { await q(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.stephen]); }
    const other = await turnSwitch("on", U.stephen, { id });   // the same id with another input is another request
    expect([other.status, other.body.reason]).toEqual([409, "core:invariant"]);
    expect((await q<{ s: string }>(`select remote_mcp_state() as s`))[0].s).toBe("on");
  });
  it("refuses anyone but S, no session and another state", async () => {
    const m = await turnSwitch("off", U.demo);
    expect([m.status, m.body.reason]).toEqual([403, "core:not_owner"]);
    expect((await turnSwitch("off", null)).status).toBe(401);
    for (const s of ["ON", null, true]) expect([(await turnSwitch(s)).status, (await turnSwitch(s)).body.reason], String(s)).toEqual([422, "core:input_shape"]);
    expect((await q<{ s: string }>(`select remote_mcp_state() as s`))[0].s).toBe("on");
  });
  it("no other channel sets it: S's own paired credential, an agent's credential, and the function on each channel", async () => {
    expect(MODULES.flatMap((m) => m.approvals ?? []).map((a) => approvalMark(a))).toContainEqual({ method: "PUT", pattern: "/api/v1/admin/remote-mcp" });
    const c = new McpClient(); await c.connect(U.stephen);
    const agent = newCredential();
    await q(`select register_service_identity('Switch agent', $1, false, 'agent', now() + interval '30 days', $2, $1, $3, 'session')`, [U.stephen, credentialDigest(agent), randomUUID()]);
    for (const credential of [c.credential!, agent]) {
      const r = await turnSwitch("off", null, { headers: { authorization: `Bearer ${credential}` } });
      expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    }
    for (const ch of ["paired", "agent", null]) await expect(q(`select set_remote_mcp('off', $1, $2, $3)`, [U.stephen, randomUUID(), ch])).rejects.toThrow("[channel:approval_needs_session]");
    expect((await q<{ s: string }>(`select remote_mcp_state() as s`))[0].s).toBe("on");
  });
  it("a maintenance window refuses the switch and a registration", async () => {
    await q(`select set_maintenance(true, 'test', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      expect((await turnSwitch("off")).status).toBe(503);
      expect((await outside("POST", `${ORIGIN}/connect/mcp/register`, { headers: JSON_TYPE, body: JSON.stringify({ client_name: "x", redirect_uris: [CALLBACK] }) })).status).toBe(503);
    } finally { await q(`select set_maintenance(false, 'done', $1, $2)`, [U.stephen, randomUUID()]); }
  });
  it("each code of the endpoint has a sentence and what clears it", () => {
    for (const c of ["remote_mcp_off", "foreign_origin"] as const) expect(CHANNEL_CODES[c].clears).toMatch(/\.$/);
  });
});
