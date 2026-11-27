// A stub provider on localhost for tests (T-KEYS01-04; plan §17 "Environments": no real provider is called and nothing is spent).
// An HTTP server on 127.0.0.1 with a port the system picks; it records each request's method, path, headers and body, and answers
// as the scenario says, in the shape of Anthropic's Messages API: success (the text set by the test), 401 authentication_error,
// 403, 500, slow (no answer before the caller's timeout), or a tool_use block. Its error bodies carry a marker text so a test can
// prove the provider's text is never stored. Used through SendOptions.testEndpoint, which only NODE_ENV=test honours.
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";

export type StubScenario = "success" | "unauthorized" | "forbidden" | "server_error" | "slow" | "tool_use";
export type StubRequest = { method: string; path: string; headers: IncomingHttpHeaders; body: string };
/** Text the stub puts in every error answer; it must never reach a record. */
export const STUB_ERROR_MARKER = "stub-provider-error-text-never-stored";

export type StubProvider = {
  url: string;                       // http://127.0.0.1:<port>/v1/messages
  requests: StubRequest[];
  scenario: StubScenario;
  /** The model's text for "success": by default one JSON object {"proposal": …}. */
  text: string;
  close(): Promise<void>;
};

export async function startStubProvider(): Promise<StubProvider> {
  const stub = { requests: [] as StubRequest[], scenario: "success" as StubScenario, text: JSON.stringify({ proposal: {} }) };
  const json = (res: import("node:http").ServerResponse, status: number, o: unknown) => {
    res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(o));
  };
  const error = (type: string) => ({ type: "error", error: { type, message: `${STUB_ERROR_MARKER}: ${type}` } });
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      stub.requests.push({ method: req.method ?? "", path: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks).toString("utf8") });
      const usage = { input_tokens: 120, output_tokens: 45 };
      switch (stub.scenario) {
        case "unauthorized": return json(res, 401, error("authentication_error"));
        case "forbidden": return json(res, 403, error("permission_error"));
        case "server_error": return json(res, 500, error("api_error"));
        case "slow": return void setTimeout(() => { if (!res.destroyed) json(res, 200, {}); }, 5_000).unref();
        case "tool_use": return json(res, 200, { id: "msg_stub", type: "message", role: "assistant", model: "claude-stub",
          content: [{ type: "tool_use", id: "toolu_stub", name: "shell", input: {} }], stop_reason: "tool_use", usage });
        default: return json(res, 200, { id: "msg_stub", type: "message", role: "assistant", model: requestedModel(stub.requests.at(-1)?.body),
          content: [{ type: "text", text: stub.text }], stop_reason: "end_turn", usage });
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return Object.assign(stub, {
    url: `http://127.0.0.1:${port}/v1/messages`,
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  });
}

/** The model the request named, echoed as the provider does. */
function requestedModel(body: string | undefined): string | null {
  try { const m = (JSON.parse(body ?? "{}") as { model?: unknown }).model; return typeof m === "string" ? m : null; } catch { return null; }
}
