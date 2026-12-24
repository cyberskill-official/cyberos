// /api/v1/mcp - remote MCP over streamable HTTP (T-CH01-05; spec section 27 REQ-CH-02, REQ-CH-04 to REQ-CH-06, AC-CH-02; ADR-017 point 6). A
// POST holds one JSON-RPC message and gets one JSON answer; a notification gets 202. The endpoint keeps no session and opens no
// stream, so a GET and a DELETE get 405. The checks, in this order:
//   1. The reader (_lib.ts remoteMcpGuard): S's switch, 403 [channel:remote_mcp_off] for every request while it is off; then the
//      origin, 403 [channel:foreign_origin] for a request that a page of another site sends.
//   2. The credential. The endpoint needs a valid paired credential or an agent's credential. A browser session is not accepted. A
//      401 names the address of the endpoint's metadata, where a client starts the authorization flow.
// A tool is a call of its route with the same credential (_tools.ts), so its route checks again. Nothing here logs a header or a
// body (REQ-CH-08). Security-sensitive (a public endpoint, credentials): reviewed at high effort.
import { NextResponse } from "next/server";
import { requestOriginFrom } from "@/config/installation";
import { channelRefusal } from "@/domain/channels";
import { DomainError } from "@/domain/errors";
import { answerMcp, REMOTE_PROTOCOL_VERSION, rpcFailure } from "@/domain/mcp";
import { GET as listTools } from "../tools/route";
import { actorIsBearer, handle, mcpAuthorization } from "../../_lib";
import { answerOf, callToolRoute } from "./_tools";

export const dynamic = "force-dynamic";

/** The Authorization header of a caller that a credential signed in. Any other caller, a browser session too, is refused 401. */
function credentialOnly(): string {
  const authorization = mcpAuthorization();
  if (!actorIsBearer() || authorization === null) throw new DomainError("UNAUTHENTICATED", channelRefusal("credential_invalid"));
  return authorization;
}

export const POST = (req: Request) => handle(req, async () => {
  const authorization = credentialOnly();
  let msg: unknown;
  try { msg = await req.json(); } catch { return NextResponse.json(rpcFailure(null, -32700, "Parse error"), { status: 400 }); }
  // the version header belongs to each request after initialize, which agrees the version
  const version = req.headers.get("mcp-protocol-version");
  if (version !== null && version !== REMOTE_PROTOCOL_VERSION && (msg as { method?: unknown } | null)?.method !== "initialize")
    return NextResponse.json(rpcFailure(null, -32600, `This endpoint speaks the protocol version ${REMOTE_PROTOCOL_VERSION}.`), { status: 400 });
  const origin = requestOriginFrom(req.headers);
  const answer = await answerMcp({
    list: async () => answerOf(await listTools(new Request(new URL("/api/v1/tools", origin), { headers: { authorization } }))),
    call: (c) => callToolRoute(c, { origin, authorization }),
  }, msg);
  return answer === null ? new NextResponse(null, { status: 202 }) : NextResponse.json(answer, { status: "error" in answer && answer.id === null ? 400 : 200 });
});

const noStream = () => {
  credentialOnly();
  return NextResponse.json({ error: "METHOD_NOT_ALLOWED", message: "This endpoint opens no stream and keeps no session. Send each message with POST." },
    { status: 405, headers: { allow: "POST" } });
};
export const GET = (req: Request) => handle(req, async () => noStream());
export const DELETE = (req: Request) => handle(req, async () => noStream());
