// Local MCP (T-CH01-04; spec §27 REQ-CH-02, REQ-CH-05, REQ-CH-06; ADR-017 points 3 and 5): `cyberos mcp` serves the Model Context
// Protocol over stdio, one JSON-RPC message on each line. Its tools are the ones GET /api/v1/tools lists for the paired person at
// each listing, and a call of a tool is a call of the route that the tool names, with the paired credential. So a tool passes
// exactly the checks of its route, and an approval has no tool (the installation lists none). Nothing is written to standard
// output but the protocol's messages; a refusal of the installation comes back as the tool's error result, with its code.
import { createInterface } from "node:readline";
import { CliError, findTool, listTools, refusalText, toolRequest } from "./lib.mjs";

export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
export const SERVER_INFO = { name: "cyberos", version: "0.1.0" };

const result = (id, r) => ({ jsonrpc: "2.0", id, result: r });
const failure = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
const text = (value) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }];

/** Answers one JSON-RPC message; null for a notification. `api` is the CLI's API client (lib.mjs apiClient). */
export async function handleMessage(api, msg) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return msg && "id" in msg ? failure(msg.id ?? null, -32600, "Invalid request") : null;
  const notification = !("id" in msg);
  const id = msg.id;
  try {
    switch (msg.method) {
      case "initialize": {
        const asked = msg.params?.protocolVersion;
        return result(id, { protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0], capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO, instructions: "The tools of a CyberOS installation, with the paired person's rights. An approval is never a tool: it stays in the person's browser session." });
      }
      case "ping": return notification ? null : result(id, {});
      case "tools/list": {
        const tools = await listTools(api);
        return result(id, { tools: tools.map((t) => ({ name: t.name, title: t.name, description: t.summary, inputSchema: t.inputSchema,
          annotations: { readOnlyHint: t.kind === "read" } })) });
      }
      case "tools/call": {
        const name = msg.params?.name, input = msg.params?.arguments ?? {};
        const refusedCall = (r) => result(id, { content: text(`The installation refused the call (HTTP ${r.status}): ${refusalText(r, api.installation)}`), isError: true });
        const { tool, refused } = await findTool(api, name);
        if (refused) return refusedCall(refused);
        if (!tool) return result(id, { content: text(`No tool ${name} is open to you now.`), isError: true });
        let req;
        try { req = toolRequest(tool, input); } catch (e) { if (e instanceof CliError) return result(id, { content: text(e.message), isError: true }); throw e; }
        const r = await api.call(req.method, req.path, req.body);
        if (!r.ok) return refusedCall(r);
        return result(id, { content: text(r.data), structuredContent: r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : undefined });
      }
      default:
        return notification ? null : failure(id, -32601, `Method not found: ${msg.method}`);
    }
  } catch (e) {
    if (notification) return null;
    return failure(id, -32603, e instanceof CliError ? e.message : "The CLI could not reach the installation.");
  }
}

/** Serves MCP over the streams until the input ends. Each line is one message; a line that is not JSON is a parse error. */
export function serveStdio(api, input = process.stdin, output = process.stdout) {
  const rl = createInterface({ input, crlfDelay: Infinity });
  const send = (m) => { if (m) output.write(JSON.stringify(m) + "\n"); };
  const pending = new Set();   // the answers not yet sent; the server ends after the last one
  rl.on("line", (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { send(failure(null, -32700, "Parse error")); return; }
    const p = handleMessage(api, msg).then(send).finally(() => pending.delete(p));
    pending.add(p);
  });
  return new Promise((resolve) => rl.on("close", () => { void Promise.all([...pending]).then(() => resolve(undefined)); }));
}
