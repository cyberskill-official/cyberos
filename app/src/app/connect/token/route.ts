// POST /connect/token - the token endpoint of pairing (T-CH01-02; spec REQ-CH-03, REQ-CH-08; ADR-017 points 2, 5 and 6; RFC 6749
// section 4.1.3, RFC 7636 section 4.5). The client gives the one-time code, its PKCE verifier, its client id and the redirect
// address of the approval. redeem_pairing_code checks them, uses the code up in every case and stores the new credential's
// SHA-256. The route gives the credential once, as the access token. No cache keeps the answer. The route reads the form
// encoding of RFC 6749 and JSON. No session and no bearer play a part (_lib.ts SIGN_IN_BY.none): the single-use code proves the approval.
// A registered remote MCP client (T-CH01-05) is refused while S's switch of remote MCP is off, before its code is used up: 400
// unauthorized_client with [channel:remote_mcp_off]. When it names the address of another server, it gets 400 invalid_target (RFC
// 8707). Any other client id goes to redeem_pairing_code, which refuses it and uses the code up.
// Errors are in the form of RFC 6749 section 5.2, so a standard client reads them: 400 invalid_request, unsupported_grant_type or
// invalid_grant (its description is the channel refusal [channel:credential_invalid]); 503 temporarily_unavailable while the
// installation cannot redeem (a maintenance window); 500 server_error for any other fault. Another refusal of the database
// keeps its own answer through handle().
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { channelRefusal } from "@/domain/channels";
import { DomainError } from "@/domain/errors";
import { CLI_CLIENT_ID, redeemPairingCode } from "@/domain/pairing";
import { isOwnResource, mcpClient, originOf, remoteMcpState } from "@/domain/remoteMcp";
import { handle } from "@/app/api/_lib";

const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };
const oauthError = (error: string, description: string, status = 400) =>
  NextResponse.json({ error, error_description: description }, { status, headers: NO_STORE });

/** The fields of the request: the form encoding of RFC 6749, else a JSON object. A body that is neither gives no fields. */
async function fields(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get("content-type") ?? "";
  if (type.startsWith("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(await req.text()));
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? b as Record<string, unknown> : {};
}
const text = (v: unknown) => (typeof v === "string" && v.length > 0 && v.length <= 2000 ? v : null);

export const POST = (req: Request) => handle(req, async () => {
  const f = await fields(req);
  if (f.grant_type !== "authorization_code") return oauthError("unsupported_grant_type", "Only the grant type authorization_code is accepted.");
  const code = text(f.code), codeVerifier = text(f.code_verifier), client = text(f.client_id), redirectUri = text(f.redirect_uri);
  if (!code || !codeVerifier || !client || !redirectUri) return oauthError("invalid_request", "The request gives code, code_verifier, client_id and redirect_uri.");
  try {
    if (client !== CLI_CLIENT_ID && await mcpClient(transitionClient(), client)) {
      if (await remoteMcpState(transitionClient()) === "off") return oauthError("unauthorized_client", channelRefusal("remote_mcp_off"));
      if (!isOwnResource(f.resource, originOf(req))) return oauthError("invalid_target", "The request names the address of another server.");
    }
    const r = await redeemPairingCode(transitionClient(), { code, codeVerifier, client, redirectUri });
    const expiresIn = Math.max(0, Math.floor((new Date(r.expires_at).getTime() - Date.now()) / 1000));
    return NextResponse.json({ access_token: r.credential, token_type: "Bearer", expires_in: expiresIn, credential_id: r.credential_id, source: r.source },
      { headers: NO_STORE });
  } catch (e) {
    if (e instanceof DomainError && e.reason === "channel:credential_invalid") return oauthError("invalid_grant", channelRefusal("credential_invalid"));
    if (e instanceof DomainError && e.code === "UNAVAILABLE") return oauthError("temporarily_unavailable", e.message, 503);
    if (e instanceof DomainError) throw e;
    // only the kind of the fault is logged: the request holds a code and a verifier (REQ-CH-08)
    console.error(`internal error: POST /connect/token: ${e instanceof Error ? e.name : "unknown"}`);
    return oauthError("server_error", "The installation could not redeem the code. Run the pairing again.", 500);
  }
});
