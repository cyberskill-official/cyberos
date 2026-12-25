// Remote MCP (T-CH01-05; spec section 27 REQ-CH-02, REQ-CH-04, REQ-CH-08; ADR-017 point 6; migration mcp_clients): S's switch, the
// registered clients, the metadata of the authorization flow and the pairing request of a client. The installation is its own
// authorization server (OAuth 2.1 with PKCE S256), so no outside identity service has a part. The parts:
//   metadata      /.well-known/oauth-protected-resource/api/v1/mcp (RFC 9728) and /.well-known/oauth-authorization-server (RFC 8414)
//   registration  POST /connect/mcp/register (RFC 7591): the client's name and its redirect addresses. It stores nothing: the client
//                 id itself carries the two, with a mac of the installation (migration mcp_clients)
//   approval      /connect/mcp, in the person's signed-in browser session; then POST /connect/authorize
//   token         POST /connect/token, which gives a paired credential of source remote_mcp once
//   endpoint      POST /api/v1/mcp
// While S's switch is off, each part refuses with [channel:remote_mcp_off].
import type { SupabaseClient } from "@supabase/supabase-js";
import { channelRefusal } from "./channels";
import { DomainError, fromPostgres } from "./errors";
import { CHALLENGE_SHAPE, one, repeatedParameter, STATE_MAX, type FlowParams } from "./pairing";

/** S's switch, as remote_mcp_state() gives it. */
export const REMOTE_MCP_STATES = ["on", "off"] as const;
export type RemoteMcpState = (typeof REMOTE_MCP_STATES)[number];
export const isRemoteMcpState = (s: unknown): s is RemoteMcpState => (REMOTE_MCP_STATES as readonly unknown[]).includes(s);
/** The endpoint's path. */
export const REMOTE_MCP_ENDPOINT = "/api/v1/mcp";

/** What S reads beside the switch: the public surface that remote MCP adds (R-58; REQ-CH-04). */
export const REMOTE_MCP_STATEMENT = "While remote MCP is on, this installation has a public address that programs on other machines can reach (risk R-58). "
  + "An MCP client can register there. It gets a credential only after an admitted person approves it in their signed-in browser session. "
  + "Each request needs a valid credential and gets the same checks as the API. A credential never approves anything.";
/** What the off state does, in the same place. */
export const REMOTE_MCP_OFF_STATEMENT = "When you turn it off, each credential made for a remote MCP client is refused at its next request. "
  + "If you turn it on again, a credential that is not expired and not revoked works again. To end one for good, revoke it on the People tab.";

/** S's switch as the database holds it. A read that fails throws: nothing guesses the state. */
export async function remoteMcpState(db: SupabaseClient): Promise<RemoteMcpState> {
  const { data, error } = await db.rpc("remote_mcp_state", {});
  if (error) throw fromPostgres(error);
  if (!isRemoteMcpState(data)) throw new Error("the state of remote MCP could not be read");
  return data;
}
/** The same for a screen: null when the read fails, which the screen shows as "not known". */
export const remoteMcpStateOrNull = (db: SupabaseClient): Promise<RemoteMcpState | null> => remoteMcpState(db).catch(() => null);
/** Refuses with [channel:remote_mcp_off] while the switch is off (REQ-CH-04). */
export async function requireRemoteMcpOn(db: SupabaseClient): Promise<void> {
  if (await remoteMcpState(db) === "off") throw new DomainError("FORBIDDEN", channelRefusal("remote_mcp_off"));
}

// ---------- the metadata ----------
// The origin of each function here is the installation's own, from requestOriginFrom (config/installation.ts). The pages and the
// routes both ask that one function.
/** The address of the endpoint: the `resource` of RFC 8707 that a client names. */
export const resourceOf = (origin: string): string => `${origin}${REMOTE_MCP_ENDPOINT}`;
/** The address of the endpoint's own metadata (RFC 9728 section 3.1), which the 401 of the endpoint names. */
export const resourceMetadataUrl = (origin: string): string => `${origin}/.well-known/oauth-protected-resource${REMOTE_MCP_ENDPOINT}`;
export const protectedResourceMetadata = (origin: string) => ({
  resource: resourceOf(origin), authorization_servers: [origin], bearer_methods_supported: ["header"], resource_name: "CyberOS",
});
export const authorizationServerMetadata = (origin: string) => ({
  issuer: origin, authorization_endpoint: `${origin}/connect/mcp`, token_endpoint: `${origin}/connect/token`,
  registration_endpoint: `${origin}/connect/mcp/register`, response_types_supported: ["code"], grant_types_supported: ["authorization_code"],
  code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
});
/** Whether the `resource` that a request names is this endpoint. A request that names none is accepted (RFC 8707 section 2). */
export const isOwnResource = (resource: unknown, origin: string): boolean => resource === undefined || resource === null || resource === resourceOf(origin);

// ---------- the clients ----------
/** A client as mcp_client() gives it. `client_id` is the long value that the client sends. `id` is its short id: the label of its
 *  credentials (REQ-CH-03). */
export type McpClient = { client_id: string; id: string; client_name: string; redirect_uris: string[] };
export const CLIENT_NAME_MAX = 120;
export const REDIRECT_URIS_MAX = 5;
export const REDIRECT_URI_LENGTH_MAX = 500;
/** All addresses of one client together. The client id carries them, so this keeps the address of /connect/mcp below 4 KB. */
export const REDIRECT_URIS_LENGTH_MAX = 1000;
/** The life of a client id that no person approved; mcp_client_open() has the same number. An approved client has no such end. */
export const MCP_CLIENT_UNAPPROVED_HOURS = 24;
/** Longer text is no client id; mcp_client_id_parts() has the same number. */
export const CLIENT_ID_MAX = 4000;
/** The addresses that a client can register, in the forms of mcp_redirect_uri_allowed: https with a host, or http on the person's own
 *  device. The MCP authorization flow permits http only there. */
const HTTPS_ADDRESS = /^https:\/\/[^/?@]+([/?]|$)/;
const LOCAL_ADDRESS = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?([/?]|$)/;
/** Whether the code goes to a program on the person's own device. */
export const isLocalRedirect = (uri: string): boolean => LOCAL_ADDRESS.test(uri);

/** Why a client cannot register or use this redirect address, or null when it can. The registration and the approval both ask it. */
export function redirectUriFault(uri: unknown): string | null {
  if (typeof uri !== "string" || uri.length < 1 || uri.length > REDIRECT_URI_LENGTH_MAX) return `a redirect address has 1 to ${REDIRECT_URI_LENGTH_MAX} characters`;
  let u: URL;
  try { u = new URL(uri); } catch { return "a redirect address is not an address"; }
  if (!/^[A-Za-z0-9._~:/?@!$&'()*+,;=%[\]-]+$/.test(uri)) return "a redirect address has the characters of RFC 3986 only, and no fragment";
  if (u.username || u.password || /^[a-z]+:\/\/[^/?]*@/i.test(uri)) return "a redirect address has no user name and no password";
  if (HTTPS_ADDRESS.test(uri) || LOCAL_ADDRESS.test(uri)) return null;
  return "a redirect address uses https, or http on this device (localhost, 127.0.0.1 or [::1])";
}
/** Why a client cannot register this list, or null. */
export function redirectUrisFault(uris: unknown): string | null {
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > REDIRECT_URIS_MAX) return `redirect_uris has 1 to ${REDIRECT_URIS_MAX} addresses`;
  const fault = uris.map(redirectUriFault).find((f) => f !== null);
  return fault ?? (uris.join("").length > REDIRECT_URIS_LENGTH_MAX ? `redirect_uris has at most ${REDIRECT_URIS_LENGTH_MAX} characters in all addresses together` : null);
}
/** Why a client cannot have this name, or null. The approval screen shows the name, so a person must see it: it has a letter or a
 *  digit, no control character, no character that changes the direction of the text, and none that shows nothing. */
export function clientNameFault(name: unknown): string | null {
  if (typeof name !== "string" || name.trim().length < 1 || [...name.trim()].length > CLIENT_NAME_MAX) return `client_name has 1 to ${CLIENT_NAME_MAX} characters`;
  if (/[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u.test(name.trim())) return "client_name has no control character and no character that a person cannot see";
  return /[\p{L}\p{N}]/u.test(name) ? null : "client_name has a letter or a digit";
}

/** Registers a client (register_mcp_client): it gives the client id, and stores nothing. The database refuses while S's switch is
 *  off, 403. */
export async function registerMcpClient(db: SupabaseClient, a: { name: string; redirectUris: string[] }): Promise<Omit<McpClient, "id"> & { issued_at: number }> {
  const { data, error } = await db.rpc("register_mcp_client", { p_client_name: a.name.trim(), p_redirect_uris: a.redirectUris });
  if (error) throw fromPostgres(error);
  const r = data as { status: "registered" | "refused" } & Omit<McpClient, "id"> & { issued_at: number };
  if (r.status !== "registered") throw new DomainError("FORBIDDEN", channelRefusal("remote_mcp_off"));
  return { client_id: r.client_id, client_name: r.client_name, redirect_uris: r.redirect_uris, issued_at: r.issued_at };
}
/** The client of this client id, else null: no person approved it, and this installation did not issue the id in the last 24
 *  hours. Text that has not its form is never sent to the
 *  database. */
export async function mcpClient(db: SupabaseClient, clientId: unknown): Promise<McpClient | null> {
  if (typeof clientId !== "string" || clientId.length > CLIENT_ID_MAX || !/^mcp1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(clientId)) return null;
  const { data, error } = await db.rpc("mcp_client", { p_client_id: clientId });
  if (error) throw fromPostgres(error);
  return (data as McpClient | null) ?? null;
}

// ---------- the pairing request ----------
/** The pairing request of a remote MCP client. The label of its credential is the client's short id (REQ-CH-03: one credential for
 *  each person and device), because the client chooses its name. So the request has no device name. */
export type McpPairingRequest = { clientId: string; label: string; clientName: string; redirectUri: string; codeChallenge: string; codeChallengeMethod: "S256";
  state: string | null; resource: string | null };
/** The characters of a state (RFC 6749 appendix A.5). Each one is at most 3 characters in an address, so the page's address stays
 *  below 8 KB. */
const STATE_SHAPE = /^[\x20-\x7e]+$/;
/** The pairing request that the address of /connect/mcp gives, or the reason it is not valid. The page and /connect/authorize
 *  both ask this function, so the page never offers an approval that the route refuses. The redirect address is equal to a
 *  registered one, character by character. */
export function mcpPairingRequestOf(p: FlowParams, client: McpClient | null, origin: string): McpPairingRequest | { invalid: string } {
  const repeated = repeatedParameter(p);
  if (repeated) return { invalid: repeated };
  const redirectUri = one(p, "redirect_uri"), codeChallenge = one(p, "code_challenge"), state = one(p, "state"), resource = one(p, "resource");
  if (!client || one(p, "client_id") !== client.client_id)
    return { invalid: `this installation did not register the client, or the client registered more than ${MCP_CLIENT_UNAPPROVED_HOURS} hours ago and no person approved it` };
  if (!redirectUri || !client.redirect_uris.includes(redirectUri)) return { invalid: "the address that gets the code is not one that the client registered" };
  const fault = redirectUriFault(redirectUri) ?? clientNameFault(client.client_name);   // again at use, whoever wrote the row
  if (fault) return { invalid: fault };
  if (one(p, "response_type") !== "code") return { invalid: "the response type is not code" };
  if (one(p, "code_challenge_method") !== "S256" || !codeChallenge || !CHALLENGE_SHAPE.test(codeChallenge)) return { invalid: "the request has no S256 PKCE challenge" };
  if (state !== null && (!STATE_SHAPE.test(state) || state.length > STATE_MAX))
    return { invalid: `the state does not have 1 to ${STATE_MAX} characters, each a printable ASCII character` };
  if (!isOwnResource(resource, origin)) return { invalid: "the request names the address of another server" };
  return { clientId: client.client_id, label: client.id, clientName: client.client_name, redirectUri, codeChallenge, codeChallengeMethod: "S256", state, resource };
}
