// Remote MCP (T-CH01-05; spec section 27 REQ-CH-02, REQ-CH-04, REQ-CH-08; ADR-017 point 6; migration mcp_clients): S's switch, the
// registered clients, the metadata of the authorization flow and the pairing request of a client. The installation is its own
// authorization server (OAuth 2.1 with PKCE S256), so no outside identity service has a part. The parts:
//   metadata      /.well-known/oauth-protected-resource/api/v1/mcp (RFC 9728) and /.well-known/oauth-authorization-server (RFC 8414)
//   registration  POST /connect/mcp/register (RFC 7591): the client's name and its redirect addresses
//   approval      /connect/mcp, in the person's signed-in browser session; then POST /connect/authorize
//   token         POST /connect/token, which gives a paired credential of source remote_mcp once
//   endpoint      POST /api/v1/mcp
// While S's switch is off, each part refuses with [channel:remote_mcp_off].
import type { SupabaseClient } from "@supabase/supabase-js";
import { configuredAppOrigin } from "@/config/installation";
import { channelRefusal } from "./channels";
import { DomainError, fromPostgres } from "./errors";
import { CHALLENGE_SHAPE, STATE_MAX, type FlowParams } from "./pairing";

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
/** The installation's own origin: APP_ORIGIN, else the request's (a local run). */
export const originOf = (req: Request): string => configuredAppOrigin() ?? new URL(req.url).origin;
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
export type McpClient = { client_id: string; client_name: string; redirect_uris: string[] };
export const CLIENT_NAME_MAX = 120;
export const REDIRECT_URIS_MAX = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The local hosts of a client on the person's own device. The MCP authorization flow permits http only for these. */
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** Why a client cannot register this redirect address, or null when it can. */
export function redirectUriFault(uri: unknown): string | null {
  if (typeof uri !== "string" || uri.length < 1 || uri.length > 2000) return "a redirect address has 1 to 2000 characters";
  let u: URL;
  try { u = new URL(uri); } catch { return "a redirect address is not an address"; }
  if (/[\s\\#\p{C}]/u.test(uri)) return "a redirect address has no fragment, no space and no backslash";
  if (u.username || u.password || /^[a-z]+:\/\/[^/?]*@/i.test(uri)) return "a redirect address has no user name and no password";
  // the database keeps the same rule (mcp_redirect_uri_allowed), with the scheme and the local host in lower case
  if (uri.startsWith("https://") || (uri.startsWith("http://") && LOCAL_HOSTS.includes(u.hostname) && uri.startsWith(`http://${u.hostname}`))) return null;
  return "a redirect address uses https, or http on this device (localhost, 127.0.0.1 or [::1])";
}
/** Why a client cannot have this name, or null. The approval screen shows the name, so it has no control character and no
 *  character that changes the direction of the text. */
export function clientNameFault(name: unknown): string | null {
  if (typeof name !== "string" || name.trim().length < 1 || name.trim().length > CLIENT_NAME_MAX) return `client_name has 1 to ${CLIENT_NAME_MAX} characters`;
  return /[\p{C}\p{Zl}\p{Zp}]/u.test(name.trim()) ? "client_name has no control character" : null;
}

/** Registers a client (register_mcp_client). The database refuses while S's switch is off. */
export async function registerMcpClient(db: SupabaseClient, a: { name: string; redirectUris: string[] }): Promise<McpClient & { created_at: string }> {
  const { data, error } = await db.rpc("register_mcp_client", { p_client_name: a.name.trim(), p_redirect_uris: a.redirectUris });
  if (error) throw fromPostgres(error);
  const r = data as { status: "registered" | "refused" } & McpClient & { created_at: string };
  if (r.status !== "registered") throw new DomainError("FORBIDDEN", channelRefusal("remote_mcp_off"));
  return { client_id: r.client_id, client_name: r.client_name, redirect_uris: r.redirect_uris, created_at: r.created_at };
}
/** The registered client with this id, else null. A value that is no id is never sent to the database. */
export async function mcpClient(db: SupabaseClient, clientId: unknown): Promise<McpClient | null> {
  if (typeof clientId !== "string" || !UUID.test(clientId)) return null;
  const { data, error } = await db.rpc("mcp_client", { p_client: clientId });
  if (error) throw fromPostgres(error);
  return (data as McpClient | null) ?? null;
}

// ---------- the pairing request ----------
/** What the approval of a remote MCP client sends. The credential's label is the client's name (ADR-017 point 6), so the request
 *  has no device name. */
export type McpPairingRequest = { clientId: string; clientName: string; redirectUri: string; codeChallenge: string; codeChallengeMethod: "S256";
  state: string | null; resource: string | null };
const one = (p: FlowParams, k: string): string | null => (typeof p[k] === "string" ? p[k] as string : null);
/** The pairing request that the address of /connect/mcp gives, or the reason it is not valid. The page and /connect/authorize
 *  both ask this function, so the page never offers an approval that the route refuses. The redirect address is equal to a
 *  registered one, character by character. */
export function mcpPairingRequestOf(p: FlowParams, client: McpClient | null, origin: string): McpPairingRequest | { invalid: string } {
  const redirectUri = one(p, "redirect_uri"), codeChallenge = one(p, "code_challenge"), state = one(p, "state"), resource = one(p, "resource");
  if (!client || one(p, "client_id") !== client.client_id) return { invalid: "the client is not registered on this installation" };
  if (!redirectUri || !client.redirect_uris.includes(redirectUri)) return { invalid: "the address that gets the code is not one that the client registered" };
  if (one(p, "response_type") !== "code") return { invalid: "the response type is not code" };
  if (one(p, "code_challenge_method") !== "S256" || !codeChallenge || !CHALLENGE_SHAPE.test(codeChallenge)) return { invalid: "the request has no S256 PKCE challenge" };
  if (state !== null && (state.length < 1 || state.length > STATE_MAX)) return { invalid: `the state does not have 1 to ${STATE_MAX} characters` };
  if (!isOwnResource(resource, origin)) return { invalid: "the request names the address of another server" };
  return { clientId: client.client_id, clientName: client.client_name, redirectUri, codeChallenge, codeChallengeMethod: "S256", state, resource };
}
