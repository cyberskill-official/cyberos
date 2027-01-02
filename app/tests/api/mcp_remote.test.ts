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
const pageHeaders = vi.hoisted(() => ({ now: {} as Record<string, string> }));
vi.mock("next/headers", async (orig) => ({ ...(await orig<object>()), headers: async () => new Headers(pageHeaders.now) }));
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
import { REDIRECT_URIS_LENGTH_MAX, redirectUriFault, redirectUrisFault, clientNameFault } from "@/domain/remoteMcp";
import { mcpApprovalBody } from "@/app/connect/ConnectActions";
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
      body: JSON.stringify({ ...mcpApprovalBody({ clientId: p.client_id, label: "", clientName: "", redirectUri: p.redirect_uri, codeChallenge: p.code_challenge,
        codeChallengeMethod: p.code_challenge_method as "S256", state: p.state ?? null, resource: p.resource ?? null }), person: person ?? undefined, requestId: randomUUID() }) })));
  } finally { as(U.stephen); }
}
async function turnSwitch(s: unknown, who: string | null = U.stephen, o: { id?: string; headers?: Record<string, string> } = {}) {
  as(who);
  try { return await res(setSwitch(new Request(`${ORIGIN}/api/v1/admin/remote-mcp`, { method: "PUT", headers: { ...JSON_TYPE, ...o.headers }, body: JSON.stringify({ state: s, requestId: o.id ?? randomUUID() }) }))); }
  finally { as(U.stephen); }
}

/** The short id in a client id: the label of the client's credentials. */
const idOf = (clientId: string) => JSON.parse(Buffer.from(clientId.split(".")[1], "base64url").toString("utf8")).r as string;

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
    expect(html).toMatch(/on the <a [^>]*href="\/help[^>]*>Organization<\/a> screen/);   // the first use of a glossary term (REQ-DAY-08)
    expect(html).not.toContain("Approve the connection");
    const a = await approve(U.demo, pending.params);
    expect([a.status, a.body.reason]).toEqual([403, "channel:remote_mcp_off"]);
    const fields = { code, code_verifier: pending.verifier, client_id: pending.clientId, redirect_uri: pending.redirect };
    const t = await bare.exchange(fields);
    expect([t.status, t.body.error, t.body.error_description]).toEqual([400, "unauthorized_client", `${channelRefusal("remote_mcp_off")} ${CHANNEL_CODES.remote_mcp_off.clears}`]);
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
    const pkg = (await q<{ r: { package_id: string } }>(`select create_package($1, 'Remote tool', $2, $3) as r`, [state.project, U.demo, randomUUID()]))[0].r.package_id;
    const c = new McpClient(); await c.connect(U.demo);
    const r = (await c.call("tools/call", { name: "progress_report", arguments: { packageId: pkg, status: "in progress", note: "from a tool", requestId: randomUUID() } })).result;
    expect(r.isError, r.content[0].text).toBeUndefined();
    expect(await q(`select status, note, created_by from progress_reports where package_id = $1`, [pkg])).toEqual([{ status: "in progress", note: "from a tool", created_by: U.demo }]);
  });
  it("the tool's route checks the credential again: one that ends between the listing and the call is refused by the route (REQ-CH-02)", async () => {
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

describe("text that is not well-formed (review L-4)", () => {
  it("an input with a lone surrogate, in a value or in the path, is refused as an input and never fails the endpoint", async () => {
    const c = new McpClient(); await c.connect(U.demo);
    const lone = '"\\ud800"';   // the JSON text has the escape, so the parse gives a lone surrogate
    for (const [name, args] of [["revision_trace", `{"revisionId":${lone}}`], ["progress_report", `{"packageId":"${randomUUID()}","status":"blocked","note":${lone},"requestId":"${randomUUID()}"}`]]) {
      const r = await c.post(`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"${name}","arguments":${args}}}`);
      expect(r.status, name).toBe(200);
      const x = (await body(r)).result;
      expect([x.isError, x.content[0].text], name).toEqual([true, expect.stringMatching(/^\[core:input_shape\] The input "\w+" of the tool \w+ is not well-formed text\.$/)]);
    }
    const tool = MODULES.flatMap((m) => m.tools ?? []).find((t) => t.name === "progress_report") as unknown as Parameters<typeof toolRequest>[0];
    expect(toolRequest(tool, { packageId: "p", status: "blocked", requestId: "r", note: { deep: ["ok", "\udc00"] } })).toEqual({ invalid: 'The input "note" of the tool progress_report is not well-formed text.' });
    expect("invalid" in toolRequest(tool, { packageId: "p", status: "blocked", requestId: "r", note: "\ud83d\ude00 \u5ba2" })).toBe(false);   // a pair is well-formed
  });
});

describe("an agent account on the endpoint (REQ-CH-05; ADR-017 point 7; ADR-019 points 1 and 4)", () => {
  /** A client with the credential of a new agent account, a member of the seeded project or of none. */
  async function agent(inProject: boolean) {
    const credential = newCredential(), c = new McpClient();
    const id = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, 'agent', now() + interval '30 days', $3, $2, $4, 'session') as r`,
      [`Endpoint agent ${randomUUID().slice(0, 8)}`, U.stephen, credentialDigest(credential), randomUUID()]))[0].r.identity_id;
    if (inProject) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
    c.credential = credential;
    return { c, id };
  }
  const tools = async (c: McpClient) => ((await c.call("tools/list")).result.tools as Array<{ name: string }>).map((t) => t.name).sort();
  const declared = (kinds: string[]) => MODULES.flatMap((m) => m.tools ?? []).filter((t) => t.rights === "admitted" && kinds.includes(t.kind)).map((t) => t.name).sort();
  const report = (c: McpClient, pkg: string) => c.call("tools/call", { name: "progress_report", arguments: { packageId: pkg, status: "in progress", requestId: randomUUID() } });
  const newPackage = async () => (await q<{ r: { package_id: string } }>(`select create_package($1, 'Agent tool', $2, $3) as r`, [state.project, U.demo, randomUUID()]))[0].r.package_id;
  it("in a project: it initializes, lists the tools for its rights, and writes a record as itself", async () => {
    const { c, id } = await agent(true), pkg = await newPackage();
    expect((await c.call("initialize", { protocolVersion: "2025-06-18" })).result.serverInfo.name).toBe("cyberos");
    expect(await tools(c)).toEqual(declared(["read", "write"]));
    expect((await report(c, pkg)).result.isError).toBeUndefined();
    expect(await q(`select created_by from progress_reports where package_id = $1`, [pkg])).toEqual([{ created_by: id }]);
  });
  it("in no project: the same list, and the route refuses the project's record", async () => {
    const { c } = await agent(false), pkg = await newPackage();
    expect(await tools(c)).toEqual(declared(["read", "write"]));
    const r = (await report(c, pkg)).result;
    expect([r.isError, r.content[0].text]).toEqual([true, expect.stringMatching(/^The installation refused the call \(HTTP 404\)/)]);
    expect((await c.call("tools/call", { name: "projects_list", arguments: {} })).result.isError).toBeUndefined();
    expect(await q(`select 1 from progress_reports where package_id = $1`, [pkg])).toEqual([]);
  });
  it("with a stopped runner: the endpoint still answers, it lists the read tools only, and a write is refused", async () => {
    const { c, id } = await agent(true), pkg = await newPackage();
    const [{ id: profile }] = await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`endpoint-${randomUUID()}`]);
    await q(`update org_policy set cap_usd = 100000 where id = 1`);
    const [{ r: made }] = await q<{ r: { runner: { id: string } } }>(`select set_runner($1, 'Endpoint runner', $2, 10, 100, true, $3, $4, 'session') as r`, [id, profile, U.stephen, randomUUID()]);
    await q(`select set_runner_stop($1, $2, $3)`, [made.runner.id, U.stephen, randomUUID()]);
    expect((await c.call("initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion).toBe("2025-06-18");
    expect(await tools(c)).toEqual(declared(["read"]));
    expect((await c.call("tools/call", { name: "projects_list", arguments: {} })).result.isError).toBeUndefined();
    expect((await report(c, pkg)).result).toMatchObject({ isError: true });
    // the reader refuses the write itself, whatever the list says
    const direct = await outsideWrite(pkg, c.credential!);
    expect([direct.status, direct.body.reason]).toEqual([403, "agent:runner_stopped"]);
    expect(await q(`select 1 from progress_reports where package_id = $1`, [pkg])).toEqual([]);
  });
  async function outsideWrite(pkg: string, credential: string) {
    const route = await TOOL_ROUTES["/api/v1/packages/[packageId]/progress"]() as unknown as { POST: (r: Request, c: { params: Promise<{ packageId: string }> }) => Promise<Response> };
    as(null);
    try {
      return await res(route.POST(new Request(`${ORIGIN}/api/v1/packages/${pkg}/progress`, { method: "POST", headers: { ...JSON_TYPE, authorization: `Bearer ${credential}` },
        body: JSON.stringify({ status: "blocked", requestId: randomUUID() }) }), { params: Promise.resolve({ packageId: pkg }) }));
    } finally { as(U.stephen); }
  }
});

describe("the registration and the redirect address (ADR-017 point 6)", () => {
  const reg = async (b: unknown) => { const r = await outside("POST", `${ORIGIN}/connect/mcp/register`, { headers: JSON_TYPE, body: typeof b === "string" ? b : JSON.stringify(b) }); return { status: r.status, body: await body(r) }; };
  it("gives a public client: an id, its name and its addresses, and no secret", async () => {
    const r = await reg({ client_name: " Desk client ", redirect_uris: [CALLBACK, "http://localhost:3000/cb"], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "client_secret_post" });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ client_id: expect.stringMatching(/^mcp1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/), client_id_issued_at: expect.any(Number), client_name: "Desk client", redirect_uris: [CALLBACK, "http://localhost:3000/cb"],
      grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none" });
    expect(Math.abs(r.body.client_id_issued_at - Date.now() / 1000)).toBeLessThan(600);
  });
  it("many registrations store nothing, in no table (R-58; review H-1)", async () => {
    const sizes = () => q(`select relname, n from (select c.relname, (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.' || quote_ident(c.relname), false, true, '')))[1]::text as n
      from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'r') x order by relname`);
    const before = await sizes(), ids = new Set<string>();
    for (let i = 0; i < 30; i++) ids.add((await reg({ client_name: "Same", redirect_uris: [CALLBACK] })).body.client_id);
    expect(ids.size).toBe(30);
    expect(await sizes()).toEqual(before);
  });
  it("the largest registration goes through the page, the approval and the token endpoint, and the page's address is below 4 KB", async () => {
    const callback = "https://client.example.test/callback?tenant=a&path=".padEnd(500, "x"), rest = (n: number) => `https://client.example.test/${n}`.padEnd((REDIRECT_URIS_LENGTH_MAX - 500) / 4, "y");
    const c = new McpClient(), b = await c.begin();
    const r = await reg({ client_name: "\u{20000}".repeat(120), redirect_uris: [callback, rest(1), rest(2), rest(3), rest(4)] });
    expect(r.status).toBe(201);
    const params = { ...b.params, client_id: r.body.client_id as string, redirect_uri: callback, state: "s".repeat(500) };
    expect(`${ORIGIN}/connect/mcp?${new URLSearchParams(params)}`.length).toBeLessThan(4096);
    // the worst case is a name of 4 bytes for each character, and 500 characters that all need an escape in the address and in the
    // state: still below 8 KB
    const worst = "https://client.example.test/?".padEnd(500, "/");
    const w = await reg({ client_name: "\u{20000}".repeat(120), redirect_uris: [worst, rest(1), rest(2), rest(3), rest(4)] });
    expect(`${ORIGIN}/connect/mcp?${new URLSearchParams({ ...params, client_id: w.body.client_id, redirect_uri: worst, state: "/".repeat(500) })}`.length).toBeLessThan(8192);
    expect((await reg({ client_name: "\u{20000}".repeat(121), redirect_uris: [CALLBACK] })).body.error).toBe("invalid_client_metadata");
    expect(await page(U.demo, params)).toContain("Approve the connection of \u{20000}");
    const a = await approve(U.demo, params);
    const t = await c.exchange({ code: new URL(a.body.redirect).searchParams.get("code")!, code_verifier: b.verifier, client_id: params.client_id, redirect_uri: callback });
    expect([t.status, t.body.source]).toEqual([200, "remote_mcp"]);
  });
  it("answers 500, and no client id, when the installation has no key", async () => {
    const [{ k }] = await q<{ k: string }>(`delete from cyberos_private.mcp_client_key returning encode(key, 'hex') as k`);
    try {
      const r = await reg({ client_name: "No key", redirect_uris: [CALLBACK] });
      expect([r.status, r.body]).toEqual([500, { error: "INTERNAL" }]);
    } finally { await q(`insert into cyberos_private.mcp_client_key (key) values (decode($1, 'hex'))`, [k]); }
  });
  it("refuses a request with no name or with an address that is not https or on this device; nothing is stored", async () => {
    const n = (await q(`select 1 from mcp_clients`)).length;
    for (const b of ["no json", [], {}, { client_name: " ", redirect_uris: [CALLBACK] }, { client_name: "a\u202eb", redirect_uris: [CALLBACK] }, { client_name: "x".repeat(121), redirect_uris: [CALLBACK] }])
      expect([(await reg(b)).status, (await reg(b)).body.error], JSON.stringify(b)).toEqual([400, "invalid_client_metadata"]);
    for (const u of [undefined, [], Array(6).fill(CALLBACK), [[CALLBACK]], ["https:///x/cb"], Array(3).fill(CALLBACK.padEnd(400, "x")), ["https://\u4f8b.example.test/cb"], ["http://localhost:/cb"], ["http://client.example.test/cb"], ["javascript:alert(1)"], ["https://a.example.test/cb#x"], ["https://user:pw@a.example.test/"], ["custom:/cb"], [7], [CALLBACK, "x"]]) {
      const r = await reg({ client_name: "x", redirect_uris: u });
      expect([r.status, r.body.error], JSON.stringify(u)).toEqual([400, "invalid_redirect_uri"]);
    }
    expect((await q(`select 1 from mcp_clients`)).length).toBe(n);
  });
  it("the database keeps the same rule as the application", async () => {
    for (const u of [CALLBACK, "http://localhost/cb", "http://127.0.0.1:1/cb", "http://[::1]:80/cb", "https://a.example.test", "http://client.example.test/cb", "http://localhost.example.test/", "http://127.0.0.1.example.test/",
      "https://a.example.test/#f", "https://u@a.example.test/", "https://a.example.test/ b", "https://a.example.test\\@b", "ftp://a.example.test/", "",
      "https:///x/cb", "https:////x", "https:/a.example.test/cb", "HTTPS://a.example.test/cb", "https://?x", "http://localhost:/cb", "http://localhost:x/cb", "http://localhost:3000?x=1", "http://localhost:3000x/",
      "https://\u4f8b.example.test/cb", "https://a.example.test/\"cb", "https://a.example.test/{id}", "https://a.example.test/<cb>", "https://a.example.test/cb?a=1&b=%20;c=$(d),*'!@:[]~_",
      `https://a.example.test/${"x".repeat(477)}`, `https://a.example.test/${"x".repeat(478)}`])
      expect((await q<{ ok: boolean }>(`select mcp_redirect_uri_allowed($1) as ok`, [u]))[0].ok, u.slice(0, 60)).toBe(redirectUriFault(u) === null);
    for (const list of [[], Array(5).fill(CALLBACK), Array(6).fill(CALLBACK), ["https://a.example.test/".padEnd(500, "x"), "https://a.example.test/".padEnd(500, "x")], ["https://a.example.test/".padEnd(500, "x"), "https://a.example.test/".padEnd(499, "x"), "https://b"], ["x"]])
      expect((await q<{ ok: boolean }>(`select mcp_redirect_uris_allowed($1::text[]) as ok`, [list]))[0].ok, `${list.length}`).toBe(redirectUrisFault(list) === null);
    expect(clientNameFault("Client")).toBeNull();
    await expect(q(`select register_mcp_client('a', array['http://x.example.test/'])`)).rejects.toThrow("[core:input_shape]");
  });
  it("a name that a person cannot see is refused, and a name in any script is accepted", async () => {
    for (const no of ["\u3164", "\u2800", "\u115f\u1160", "a\u3164", "a\u200bb", "a\ufe0fb", "...", "- -"]) {
      expect(clientNameFault(no), JSON.stringify(no)).not.toBeNull();
      expect((await reg({ client_name: no, redirect_uris: [CALLBACK] })).body.error, JSON.stringify(no)).toBe("invalid_client_metadata");
    }
    for (const yes of ["Desk client", "Tr\u1ee3 l\u00fd", "\u5ba2\u6237\u7aef", "7", "C++ (dev)"]) expect(clientNameFault(yes), yes).toBeNull();
  });
  it("the page and the approval take only an address that is equal to a registered one, S256 and this server's address", async () => {
    const { params } = await new McpClient().begin();
    for (const [change, why] of [[{ redirect_uri: `${CALLBACK}&x=1` }, "not one that the client registered"], [{ redirect_uri: CALLBACK.replace("callback", "Callback") }, "not one that the client registered"],
      [{ client_id: randomUUID() }, "did not register the client"], [{ client_id: "nobody" }, "did not register the client"], [{ client_id: `${params.client_id.slice(0, -43)}${"A".repeat(43)}` }, "did not register the client"], [{ code_challenge_method: "plain" }, "S256"], [{ code_challenge: "short" }, "S256"],
      [{ state: "x".repeat(501) }, "state"], [{ state: "\u20ac" }, "printable ASCII"], [{ state: "a\nb" }, "printable ASCII"], [{ resource: "https://other.example.test/mcp" }, "another server"]] as Array<[Record<string, string>, string]>) {
      const p = { ...params, ...change }, html = await page(U.demo, p), a = await approve(U.demo, p);
      expect(html, JSON.stringify(change)).toContain('data-refusal="pairing_request_invalid"');
      expect(html).toContain(why); expect(html).not.toContain("Approve the connection");
      expect([a.status, a.body.reason], JSON.stringify(change)).toEqual([422, "core:input_shape"]);
    }
    expect(await page(U.demo, { ...params, response_type: "token" })).toContain("response type");
  });
  it("a request that gives a parameter more than once is refused on the page, at the approval and at the token endpoint; the code is not used up", async () => {
    const c = new McpClient(); const b = await c.begin();
    for (const key of Object.keys(b.params)) {
      const twice = { ...b.params, [key]: [b.params[key], b.params[key]] } as unknown as Record<string, string>;
      expect(await page(U.demo, twice), key).toContain("it gives a parameter more than once");
      if (key !== "response_type") expect((await approve(U.demo, twice)).status, key).toBe(422);
    }
    const code = new URL((await approve(U.demo, b.params)).body.redirect).searchParams.get("code")!;
    const fields = { grant_type: "authorization_code", code, code_verifier: b.verifier, client_id: b.clientId, redirect_uri: b.redirect, resource: b.params.resource };
    for (const [key, value] of Object.entries(fields)) {
      const form = new URLSearchParams(fields); form.append(key, value);
      const r = await outside("POST", `${ORIGIN}/connect/token`, { headers: { "content-type": "application/x-www-form-urlencoded" }, body: form.toString() });
      expect([r.status, (await body(r)).error], key).toEqual([400, "invalid_request"]);
    }
    expect((await c.exchange(fields)).status).toBe(200);
  });
  it("with no APP_ORIGIN, the page and the routes find one origin, and none believes a forwarded header", async () => {
    const { params } = await new McpClient().begin();
    vi.stubEnv("APP_ORIGIN", "");
    try {
      const h = { host: "cyberos.example.test", "x-forwarded-proto": "http", "x-forwarded-host": "other.example.test" };
      pageHeaders.now = h;
      expect(await page(U.demo, params)).toContain("Approve the connection");   // the resource is https://cyberos.example.test/api/v1/mcp
      const meta = await body(await outside("GET", `${ORIGIN}/.well-known/oauth-protected-resource/api/v1/mcp`, { headers: h }));
      expect(meta.resource).toBe(params.resource);
      expect((await approve(U.demo, params, h)).status).toBe(200);
    } finally { vi.stubEnv("APP_ORIGIN", ORIGIN); pageHeaders.now = {}; }
  });
});

describe("the approval and the code (REQ-CH-06, REQ-CH-08)", () => {
  it("/connect/mcp shows the client's name, its redirect host and both warnings to the signed-in person; the credential's label is the client's short id", async () => {
    const c = new McpClient("Desk <b>client</b>"); const b = await c.begin();
    const html = await page(U.demo, b.params);
    expect(html).toContain("<strong>Desk &lt;b&gt;client&lt;/b&gt;</strong>");
    expect(html).toContain("<code>client.example.test</code>");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Approve the connection of Desk &lt;b&gt;client&lt;\/b&gt;<\/button>/);
    expect(await page(null, b.params)).not.toContain("Approve the connection");
    expect(html).toContain("The client gave this name itself; CyberOS did not check it.");
    expect(html).toContain("If you did not start this connection just now, close this page.");
    expect(html).toContain("Approve only if you know this host.");
    expect(html).not.toContain("data-replaces");
    const { clientId } = await c.connect(U.demo);
    expect((await q(`select device_label, source, user_id from paired_credentials order by created_at desc limit 1`))[0]).toEqual({ device_label: idOf(clientId), source: "remote_mcp", user_id: U.demo });
  });
  it("an address on the person's device: the page says that the code goes to a program there", async () => {
    const b = await new McpClient("Local client").begin("http://127.0.0.1:4100/cb");
    const html = await page(U.demo, b.params);
    expect(html).toMatch(/goes to a program on this device, at <strong><code>127\.0\.0\.1:4100<\/code><\/strong>\. Approve only if you started that program\./);
    expect(html).not.toContain("Approve only if you know this host.");
  });
  /** Approves one request again, with a fresh code, and exchanges the code. */
  const again = async (c: McpClient, b: Awaited<ReturnType<McpClient["begin"]>>) => {
    const a = await approve(U.demo, b.params);
    const t = await c.exchange({ code: new URL(a.body.redirect).searchParams.get("code")!, code_verifier: b.verifier, client_id: b.clientId, redirect_uri: b.redirect });
    expect(t.status).toBe(200);
    return { credential: t.body.access_token as string, id: t.body.credential_id as string };
  };
  const works = async (credential: string) => (await outside("GET", `${ORIGIN}/api/v1/me/turn`, { headers: { authorization: `Bearer ${credential}` } })).status === 200;
  it("the page names the credential that the approval ends, and that credential does end; another client with the same name ends nothing (REQ-CH-03)", async () => {
    const c = new McpClient("Twin client"); const b = await c.connect(U.demo); const first = c.credential!;
    const other = new McpClient("Twin client"); const pending = await other.begin();
    const twin = await page(U.demo, pending.params);
    expect(twin).not.toContain("data-replaces");
    expect(twin).toMatch(/data-same-name="1">This approval does not end your other valid credentials of a client with this name: paired [^<;]+\. A client that registers again gets a new credential each time\. Revoke a credential that you do not use on <a href="\/connect">Connected devices<\/a>\./);
    expect(await page(U.stephen, pending.params)).not.toContain("data-same-name");
    expect(await page(U.stephen, b.params)).not.toContain("data-replaces");   // the credential is another person's
    await other.connect(U.demo);
    expect([await works(first), await works(other.credential!)]).toEqual([true, true]);
    const html = await page(U.demo, b.params);
    expect(html).toMatch(new RegExp(`data-replaces="${b.credentialId}">This client already has a valid credential of yours: <strong>Twin client</strong>, paired [^<]+\\. If you approve, the new credential replaces it, and the earlier one is revoked\\.`));
    expect(html).toContain('data-same-name="1"');   // the credential of the other client, and not the one that ends
    const second = await again(c, b);
    expect([await works(first), await works(second.credential), await works(other.credential!)]).toEqual([false, true, true]);
  });
  it("the page says that the credentials could not be read, and then names none", async () => {
    const c = new McpClient(); const b = await c.connect(U.demo);
    await q(`alter function my_paired_credentials(uuid) rename to my_paired_credentials_away`);
    try {
      const html = await page(U.demo, b.params);
      expect(html).toContain("Your paired credentials could not be read. If this client already has a credential of yours, the new one replaces it.");
      expect(html).not.toContain("data-replaces");
    } finally { await q(`alter function my_paired_credentials_away(uuid) rename to my_paired_credentials`); }
  });
  it("a changed id that names an approved client gets nothing more than that client: the name and the addresses come from the row", async () => {
    const c = new McpClient(); const b = await c.connect(U.demo);
    const [form, payload, mac] = b.params.client_id.split("."), j = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { n: string; u: string[] };
    const thief = "https://thief.example.test/cb", real = j.n;
    const client_id = `${form}.${Buffer.from(JSON.stringify({ ...j, n: "Forged name", u: [thief, ...j.u] })).toString("base64url")}.${mac}`;
    const html = await page(U.demo, { ...b.params, client_id });
    expect(html).toContain(`Approve the connection of ${real}`);
    const away = { ...b.params, client_id, redirect_uri: thief }, refused = await page(U.demo, away), a = await approve(U.demo, away);
    expect(refused).toContain("This request is not valid");
    expect([a.status, a.body.reason]).toEqual([422, "core:input_shape"]);
    for (const h of [html, refused]) expect(h).not.toContain("Forged name");
  });
  it("a client that this installation did not register: the page and the approval say to connect again, and nothing is stored", async () => {
    const { params } = await new McpClient().begin(), n = (await q(`select 1 from mcp_clients`)).length;
    const p = { ...params, client_id: params.client_id.replace(/^mcp1\../, "mcp1.A") };
    const html = await page(U.demo, p), a = await approve(U.demo, p);
    expect(html).toContain("This request is not valid: this installation did not register the client, or the client registered more than 24 hours ago and no person approved it. Start the connection again in the MCP client, so that it registers again.");
    expect([a.status, a.body.reason]).toEqual([422, "core:input_shape"]);
    expect((await q(`select 1 from mcp_clients`)).length).toBe(n);
  });
  it("the key of the client ids is new, as after a restore: an approved client gets a new credential, and one that no person approved connects again", async () => {
    const c = new McpClient("Before the restore"); const known = await c.connect(U.demo), fresh = await new McpClient().begin();
    const [{ key }] = await q<{ key: string }>(`select encode(key, 'hex') as key from cyberos_private.mcp_client_key`);
    await q(`update cyberos_private.mcp_client_key set key = sha256('another key')`);
    try {
      expect(await works(c.credential!)).toBe(true);
      expect(await works((await again(c, known)).credential)).toBe(true);
      expect(await page(U.demo, fresh.params)).toContain("did not register the client");
      expect((await approve(U.demo, fresh.params)).status).toBe(422);
    } finally { await q(`update cyberos_private.mcp_client_key set key = decode($1, 'hex')`, [key]); }
  });
  it("the page and the approval check the stored name and address again: a row that no route wrote is refused", async () => {
    const { params, clientId } = await new McpClient().connect(U.demo);
    await q(`update mcp_clients set client_name = $2 where id = $1`, [idOf(clientId), "\u2800\u3164"]);
    expect(await page(U.demo, params)).toContain('data-refusal="pairing_request_invalid"');
    expect((await approve(U.demo, params)).status).toBe(422);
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
    for (const wrong of [{ code_verifier: "v".repeat(43) }, { client_id: randomUUID() }, { client_id: "" + (await fresh()).client_id }, { redirect_uri: "https://client.example.test/other" }, { client_id: CLI_CLIENT_ID }])
      expect((await c.exchange({ ...(await fresh()), ...wrong })).body.error, JSON.stringify(wrong)).toBe("invalid_grant");
    const short = await fresh();
    expect((await c.exchange({ ...short, client_id: idOf(short.client_id) })).body.error).toBe("invalid_grant");   // the short id is no client id
    expect((await c.exchange({ ...(await fresh()), resource: "https://other.example.test/mcp" })).body.error).toBe("invalid_target");
  });
  it("no log line holds the code, the verifier or the credential", async () => {
    const lines: string[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(" ")); }));
    const c = new McpClient(); const { code, verifier, clientId } = await c.connect(U.demo);
    await c.call("tools/call", { name: "my_turn", arguments: {} }); await c.post("bad json");
    spies.forEach((s) => s.mockRestore());
    const [{ key }] = await q<{ key: string }>(`select encode(key, 'hex') as key from cyberos_private.mcp_client_key`);
    for (const secret of [code, verifier, c.credential!, key, clientId]) expect(lines.join("\n")).not.toContain(secret);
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
  it("during a maintenance window S turns it off, and the client's next request is refused; on and a registration are refused (DEC-592)", async () => {
    const c = new McpClient(); await c.connect(U.stephen);
    await q(`select set_maintenance(true, 'test', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      expect((await outside("POST", `${ORIGIN}/connect/mcp/register`, { headers: JSON_TYPE, body: JSON.stringify({ client_name: "x", redirect_uris: [CALLBACK] }) })).status).toBe(503);
      expect(await turnSwitch("off")).toMatchObject({ status: 200, body: { status: "set", state: "off" } });
      const next = await outside("GET", `${ORIGIN}/api/v1/me/turn`, { headers: { authorization: `Bearer ${c.credential!}` } });
      expect([next.status, (await body(next)).reason]).toEqual([403, "channel:remote_mcp_off"]);
      const on = await turnSwitch("on");
      expect([on.status, on.body.reason]).toEqual([503, "core:maintenance"]);
      expect((await q<{ s: string }>(`select remote_mcp_state() as s`))[0].s).toBe("off");
    } finally { await q(`select set_maintenance(false, 'done', $1, $2)`, [U.stephen, randomUUID()]); }
    await turnSwitch("on");
  });
  it("each code of the endpoint has a sentence and what clears it", () => {
    for (const c of ["remote_mcp_off", "foreign_origin"] as const) expect(CHANNEL_CODES[c].clears).toMatch(/\.$/);
  });
});
