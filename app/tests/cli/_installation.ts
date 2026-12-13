// The installation as the CLI and local MCP see it in tests (T-CH01-04): a fetch that sends each request to the real route handler
// over PGlite (tests/api/_harness.ts), with no session, as a request from another machine has none; and a keychain in memory. A
// test file mocks @/db/server with serverMock() before it imports this file.
import { as } from "../api/_harness";
import { U } from "../db";
import { pathMatches } from "@/domain/modules";
import { POST as token } from "@/app/connect/token/route";
import { DELETE as revoke } from "@/app/connect/credentials/[credentialId]/route";
import { GET as tools } from "@/app/api/v1/tools/route";
import { GET as turn } from "@/app/api/v1/me/turn/route";
import { GET as projects } from "@/app/api/v1/projects/route";
import { POST as ready } from "@/app/api/v1/revisions/[revisionId]/ready/route";
import { GET as trace } from "@/app/api/v1/revisions/[revisionId]/trace/route";
import { GET as deliveryView } from "@/app/api/v1/deliveries/[deliveryId]/route";
import { GET as godAct } from "@/app/api/v1/god/acts/[actId]/route";
import type { Keychain } from "../../cli/lib.mjs";

export const ORIGIN = "https://cyberos.example.test";
type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTES: Array<[string, string, Handler]> = [
  ["POST", "/connect/token", token as unknown as Handler], ["DELETE", "/connect/credentials/[credentialId]", revoke as unknown as Handler],
  ["GET", "/api/v1/tools", tools as unknown as Handler], ["GET", "/api/v1/me/turn", turn as unknown as Handler], ["GET", "/api/v1/projects", projects as unknown as Handler],
  ["POST", "/api/v1/revisions/[revisionId]/ready", ready as unknown as Handler], ["GET", "/api/v1/revisions/[revisionId]/trace", trace as unknown as Handler],
  ["GET", "/api/v1/deliveries/[deliveryId]", deliveryView as unknown as Handler], ["GET", "/api/v1/god/acts/[actId]", godAct as unknown as Handler],
];
/** The route of a request and its parameters, else undefined. */
function route(method: string, path: string) {
  for (const [m, pattern, h] of ROUTES) {
    if (m !== method || !pathMatches(pattern, path)) continue;
    const names = pattern.split("/"), parts = path.split("/");
    const params = Object.fromEntries(names.flatMap((n, i) => (n.startsWith("[") ? [[n.slice(1, -1), decodeURIComponent(parts[i])]] : [])));
    return { h, params };
  }
  return undefined;
}

/** Every request the CLI made, as the installation got it: its method, address and headers. */
export const seen: Array<{ method: string; url: string; authorization: string | null }> = [];

/** The fetch the CLI uses: a request to ORIGIN goes to its route handler with no session; anything else is refused. */
export const installationFetch: typeof fetch = async (input, init) => {
  const req = new Request(input as string, init);
  const u = new URL(req.url);
  seen.push({ method: req.method, url: req.url, authorization: req.headers.get("authorization") });
  if (u.origin !== ORIGIN) throw new Error(`the CLI asked another host: ${u.origin}`);
  const r = route(req.method, u.pathname);
  if (!r) return new Response(JSON.stringify({ error: "NOT_FOUND" }), { status: 404 });
  as(null);
  try { return await r.h(req, { params: Promise.resolve(r.params) }); } finally { as(U.stephen); }
};

/** A keychain in memory, with what each call got. */
export function memoryKeychain(): Keychain & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return { items, get: async (a) => items.get(a) ?? null, set: async (a, c) => { items.set(a, c); }, remove: async (a) => { items.delete(a); } };
}
