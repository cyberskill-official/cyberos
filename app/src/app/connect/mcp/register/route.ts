// POST /connect/mcp/register - the registration of an MCP client (T-CH01-05; spec REQ-CH-04; ADR-017 point 6; RFC 7591). The client
// gives its name and its redirect addresses, and gets a client id. It has no sign-in, because a client registers before a person
// approves it. A registration gives no access. The client is public: it gets no secret, and PKCE binds each code to it. The answer
// states the values that this server uses, also where the client asked for others (RFC 7591 section 3.2.1).
// 201 · 400 invalid_client_metadata or invalid_redirect_uri · 403 [channel:remote_mcp_off] · 503 in a maintenance window.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { clientNameFault, REDIRECT_URIS_MAX, redirectUriFault, registerMcpClient, requireRemoteMcpOn } from "@/domain/remoteMcp";
import { handle } from "@/app/api/_lib";

const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };
const refused = (error: "invalid_client_metadata" | "invalid_redirect_uri", why: string) =>
  NextResponse.json({ error, error_description: `The registration is refused: ${why}.` }, { status: 400, headers: NO_STORE });

export const POST = (req: Request) => handle(req, async () => {
  const db = transitionClient();
  await requireRemoteMcpOn(db);
  const b: unknown = await req.json().catch(() => null);
  if (typeof b !== "object" || b === null || Array.isArray(b)) return refused("invalid_client_metadata", "the body is not a JSON object");
  const { client_name: name, redirect_uris: uris } = b as { client_name?: unknown; redirect_uris?: unknown };
  const nameFault = clientNameFault(name);
  if (nameFault) return refused("invalid_client_metadata", nameFault);
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > REDIRECT_URIS_MAX) return refused("invalid_redirect_uri", `redirect_uris has 1 to ${REDIRECT_URIS_MAX} addresses`);
  const uriFault = uris.map(redirectUriFault).find((f) => f !== null);
  if (uriFault) return refused("invalid_redirect_uri", uriFault);
  const c = await registerMcpClient(db, { name: name as string, redirectUris: uris as string[] });
  return NextResponse.json({ client_id: c.client_id, client_id_issued_at: Math.floor(new Date(c.created_at).getTime() / 1000), client_name: c.client_name,
    redirect_uris: c.redirect_uris, grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none" }, { status: 201, headers: NO_STORE });
});
