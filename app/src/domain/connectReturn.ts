// The pairing request that waits for a sign-in (T-CH01-06, audit CH-3; spec AC-CH-02; ADR-017 points 5 and 6). A client opens
// /connect/cli or /connect/mcp in the person's browser. When no person is signed in, the sign-in link of that page gives the
// request to /auth/signin, which keeps it in an HttpOnly, SameSite=Lax cookie for 10 minutes. After the sign-in, /auth/callback
// goes back to the page. The link and the cookie hold one value: the name of the page and the values of NAMES, in base64url. This
// file builds the path from its own list each time it reads that value, so no other place can be the target. The value is encoded
// because Next.js writes `localhost` for the first 127.0.0.1 in the address that a route or the middleware reads (NextURL), also
// inside a parameter: a redirect address in plain text would arrive changed.
// The cookie belongs to one sign-in: a sign-in that does not start on one of the pages removes it, and the callback always does.
// The request holds no one-time code: a code exists only after the approval. The page checks each value again.
// The middleware imports this file too, so it has no import that the edge runtime does not have.
import type { FlowParams } from "./pairing";

const PAGES = { cli: "/connect/cli", mcp: "/connect/mcp" } as const;
export type ConnectPageName = keyof typeof PAGES;
/** Whether a path is one of the two pages that take a pairing request. */
export const isConnectPage = (path: string): boolean => Object.values<string>(PAGES).includes(path);
/** The values that the two pages read (pairing.ts pairingRequestOf, remoteMcp.ts mcpPairingRequestOf). */
const NAMES = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "device", "resource"] as const;

export const CONNECT_RETURN_COOKIE = "cyberos-connect-return";
export const CONNECT_RETURN_SECONDS = 10 * 60;
/** The longest cookie value that is kept. A browser keeps at most 4096 bytes of name and value. */
const VALUE_MAX = 3900;

const encode = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function decode(v: string): string | null {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))); }
  catch { return null; }
}
/** The request's values in `q`, else null: a value that is there more than one time has no one meaning (RFC 6749 section 3.1). */
function requestIn(q: URLSearchParams): URLSearchParams | null {
  const out = new URLSearchParams();
  for (const n of NAMES) {
    const all = q.getAll(n);
    if (all.length > 1) return null;
    if (all.length === 1) out.set(n, all[0]);
  }
  return out.size > 0 ? out : null;
}
const pageOf = (name: string | null): ConnectPageName | null => (name !== null && Object.hasOwn(PAGES, name) ? name as ConnectPageName : null);

/** The path on this installation that a kept value names, else null. */
export function connectReturnPath(value: string | null | undefined): string | null {
  const text = value && value.length <= VALUE_MAX ? decode(value) : null, at = text?.indexOf("?") ?? -1;
  if (!text || at < 0) return null;
  const page = pageOf(text.slice(0, at)), request = page && requestIn(new URLSearchParams(text.slice(at + 1)));
  return request ? `${PAGES[page!]}?${request}` : null;
}
/** The request of the page's address for the sign-in screen: `connect` is the value that keeps it, or null when it cannot be kept.
 *  Undefined when the address has no value of a request, because then no device asks. */
export const waitingRequest = (page: ConnectPageName, p: FlowParams): { connect: string | null } | undefined =>
  (NAMES.some((n) => p[n] !== undefined) ? { connect: connectReturnValue(page, p) } : undefined);
/** The value that keeps the page's request through the sign-in, or null when it cannot be kept: the person then starts the
 *  pairing again. */
export function connectReturnValue(page: ConnectPageName, p: FlowParams): string | null {
  const q = new URLSearchParams();
  for (const n of NAMES) for (const v of [p[n] ?? []].flat()) q.append(n, v);
  const value = encode(`${page}?${q}`);
  return connectReturnPath(value) === null ? null : value;
}
