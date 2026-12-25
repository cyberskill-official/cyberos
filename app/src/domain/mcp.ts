// The Model Context Protocol as the installation's endpoint speaks it (T-CH01-05; spec section 27 REQ-CH-02, REQ-CH-05, REQ-CH-06; ADR-017
// points 3 and 6). It answers one JSON-RPC message with the tools that GET /api/v1/tools lists for the caller at that moment. A call
// of a tool is a call of the route that the tool names, so the tool gets exactly the checks of its route. An approval has no tool.
// The CLI's local MCP (app/cli/mcp.mjs) gives the same answers over stdio. The CLI is not part of this build (plan section 25), so the code
// is here too, and tests/api/mcp_remote.test.ts holds the two equal.
import type { ListedTool, OffTool } from "@/app/api/v1/tools/route";

/** The protocol revision of the endpoint: streamable HTTP, one message in each POST. */
export const REMOTE_PROTOCOL_VERSION = "2025-06-18";
export const SERVER_INFO = { name: "cyberos", version: "0.1.0" };

/** The answer of a route: its status and its JSON body. */
export type RouteAnswer = { status: number; ok: boolean; data: unknown };
/** A request that a tool makes: the route and its path parameters, the address, and the body of a write. */
export type ToolCall = { method: ListedTool["method"]; route: string; params: Record<string, string>; path: string; body?: Record<string, unknown> };
/** How the endpoint reaches the installation's routes for the caller. */
export type McpApi = { list: () => Promise<RouteAnswer>; call: (c: ToolCall) => Promise<RouteAnswer> };

export type JsonRpcMessage = Record<string, unknown>;
const result = (id: unknown, r: unknown) => ({ jsonrpc: "2.0", id, result: r });
export const rpcFailure = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const text = (value: unknown) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A refusal in one line: its code, its message and its declared next step. */
function refusalText(r: RouteAnswer): string {
  const d = isObject(r.data) ? r.data : {};
  return [[d.reason ?? d.error ?? `HTTP ${r.status}`, d.message && d.message !== d.error ? d.message : null].filter(Boolean).join(": "), d.clears].filter(Boolean).join(" ");
}

/** Whether each text in an input is well-formed Unicode. A lone surrogate has no UTF-8 form, so no address can carry it. */
const wellFormed = (v: unknown): boolean => typeof v === "string" ? !/\p{Cs}/u.test(v)
  : typeof v !== "object" || v === null || Object.entries(v).every(([k, x]) => wellFormed(k) && wellFormed(x));

/** The request that a tool makes (ADR-017 point 3): each `[name]` of the route from the input, the other fields in the query of a
 *  GET and in the body of any other method. An input that the schema does not list is refused before any request. */
export function toolRequest(tool: ListedTool, input: Record<string, unknown>): ToolCall | { invalid: string } {
  for (const k of Object.keys(input)) if (!Object.hasOwn(tool.inputSchema.properties, k)) return { invalid: `The tool ${tool.name} takes no input "${k}".` };
  for (const [k, v] of Object.entries(input)) if (!wellFormed(v)) return { invalid: `The input "${k}" of the tool ${tool.name} is not well-formed text.` };
  for (const k of tool.inputSchema.required) if (input[k] === undefined) return { invalid: `The tool ${tool.name} needs "${k}".` };
  const rest = { ...input };
  const params: Record<string, string> = {};
  let path = tool.route;
  for (const [segment, name] of tool.route.matchAll(/\[([A-Za-z0-9_]+)\]/g)) {
    const v = rest[name]; delete rest[name];
    if (typeof v !== "string" || v === "") return { invalid: `The tool ${tool.name} needs "${name}".` };
    if (v === "." || v === "..") return { invalid: `The input "${name}" of the tool ${tool.name} is not a record's id.` };   // a dot segment would change the path
    params[name] = v;
    path = path.replace(segment, () => encodeURIComponent(v));
  }
  if (tool.method !== "GET") return { method: tool.method, route: tool.route, params, path, body: rest };
  const query = new URLSearchParams(Object.entries(rest).map(([k, v]) => [k, String(v)])).toString();
  return { method: "GET", route: tool.route, params, path: query ? `${path}?${query}` : path };
}

/** The tools that the caller may use now, and those of a module that is off, read again at each listing and at each call
 *  (REQ-CH-05), else the refusal. */
async function openTools(api: McpApi): Promise<{ tools: ListedTool[]; off: OffTool[] } | { refused: string }> {
  const r = await api.list();
  const d = isObject(r.data) ? r.data : {};
  return r.ok && Array.isArray(d.tools) && Array.isArray(d.off) ? { tools: d.tools as ListedTool[], off: d.off as OffTool[] } : { refused: refusalText(r) };
}

/** Answers one JSON-RPC message, or gives null for a notification and for a client's response, which get no answer. */
export async function answerMcp(api: McpApi, msg: unknown): Promise<Record<string, unknown> | null> {
  if (!isObject(msg) || msg.jsonrpc !== "2.0") return rpcFailure(isObject(msg) ? msg.id ?? null : null, -32600, "Invalid request");
  if (typeof msg.method !== "string") return "result" in msg || "error" in msg ? null : rpcFailure(msg.id ?? null, -32600, "Invalid request");
  if (!("id" in msg)) return null;
  const id = msg.id, params = isObject(msg.params) ? msg.params : {};
  switch (msg.method) {
    case "initialize":
      return result(id, { protocolVersion: REMOTE_PROTOCOL_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO,
        instructions: "The tools of a CyberOS installation, with the rights of the person or the agent account of the credential. An approval is never a tool: it stays in the person's browser session." });
    case "ping": return result(id, {});
    case "tools/list": {
      const open = await openTools(api);
      if ("refused" in open) return rpcFailure(id, -32603, open.refused);
      return result(id, { tools: open.tools.map((t) => ({ name: t.name, title: t.name, description: t.summary, inputSchema: t.inputSchema,
        annotations: { readOnlyHint: t.kind === "read" } })) });
    }
    case "tools/call": {
      const open = await openTools(api);
      if ("refused" in open) return rpcFailure(id, -32603, open.refused);
      const refused = (why: string) => result(id, { content: text(why), isError: true });
      const refusedCall = (r: RouteAnswer) => refused(`The installation refused the call (HTTP ${r.status}): ${refusalText(r)}`);
      const badInput = (why: string) => refused(`[core:input_shape] ${why}`);
      const tool = open.tools.find((t) => t.name === params.name);
      const off = open.off.find((t) => t.name === params.name);   // an older list of the client can still name it
      if (off) return refusedCall({ status: off.status, ok: false, data: off.refusal });
      if (!tool) return refused(`No tool ${typeof params.name === "string" ? params.name : "of that name"} is open to you now.`);
      if (params.arguments !== undefined && !isObject(params.arguments)) return badInput(`The tool ${tool.name} takes an object of inputs.`);
      const call = toolRequest(tool, isObject(params.arguments) ? params.arguments : {});
      if ("invalid" in call) return badInput(call.invalid);
      const r = await api.call(call);
      return r.ok ? result(id, { content: text(r.data), ...(isObject(r.data) ? { structuredContent: r.data } : {}) })
        : refusedCall(r);
    }
    default: return rpcFailure(id, -32601, `Method not found: ${msg.method}`);
  }
}
