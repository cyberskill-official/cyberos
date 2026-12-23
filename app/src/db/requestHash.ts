// The hash of a write request's inputs, carried to the database (replay-args-hash; migration 0230). The route wrapper (handle in
// app/src/app/api/_lib.ts) computes it once for each POST, PUT, PATCH or DELETE request: the method, the path with its path values,
// the query without the request id, and the body without the request id, in one canonical form. Each database call of the
// request then sends it in the header REQUEST_SHA256_HEADER. PostgREST gives the headers of the call to SQL as
// current_setting('request.headers'); replay and the trigger on request_log read the hash there. So a request id used again with
// other inputs is refused, and a correct retry (the same inputs) gets the first answer.
// Our code always sets this header (or removes it) on each call to the database, so a value from the client never reaches SQL.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

export const REQUEST_SHA256_HEADER = "x-cyberos-request-sha256";
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const current = new AsyncLocalStorage<{ sha256: string | null; keyRoute: boolean }>();

/** The key routes (ADR-010 point 6: a key route writes its request body nowhere) and the body fields that hold a key. These fields
 *  are not in the hash, so the hash is not a value made from a key. tests/replay_args_hash.test.ts holds this list against every
 *  route that saves a key, and saveKey refuses to run in a write request that is not on it (requireKeyLeftOut). */
export const KEY_ROUTE_FIELDS: ReadonlyArray<{ path: RegExp; fields: readonly string[] }> = [
  { path: /^\/api\/v1\/keys$/, fields: ["key"] },
  { path: /^\/api\/v1\/admin\/profiles\/[^/]+\/organization-key$/, fields: ["key"] },
];
const keyFields = (pathname: string): readonly string[] | null => KEY_ROUTE_FIELDS.find((k) => k.path.test(pathname))?.fields ?? null;

/** A JSON value with the keys of each object in order, so two bodies that differ only in key order give one text. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v !== null && typeof v === "object") {
    return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** The hash of a write request's inputs, or null for another method. The request id (the top-level `requestId` of a JSON body,
 *  or the `requestId` of the query) is not an input. A body that is not a JSON object counts by the SHA-256 of its bytes. */
export function requestSha256(method: string, url: string, body: Uint8Array): string | null {
  if (!WRITE_METHODS.has(method.toUpperCase())) return null;
  const u = new URL(url);
  const left = new Set(["requestId", ...(keyFields(u.pathname) ?? [])]);   // also a key in the address, which the key routes refuse
  const query = [...u.searchParams].filter(([k]) => !left.has(k)).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1));
  let parsed: unknown = undefined;
  if (body.length) {
    try { parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)); } catch { parsed = undefined; }
  }
  const inputs = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    ? Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([k]) => !left.has(k)))
    : body.length ? { bytes_sha256: createHash("sha256").update(body).digest("hex") } : null;
  return createHash("sha256").update(canonicalJson([method.toUpperCase(), u.pathname, query, inputs])).digest("hex");
}

/** Runs fn with the hash of the request for every database call it makes. */
export async function runWithRequestHash<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  const sha256 = WRITE_METHODS.has(req.method.toUpperCase())
    ? requestSha256(req.method, req.url, new Uint8Array(await req.clone().arrayBuffer())) : null;
  return current.run({ sha256, keyRoute: keyFields(new URL(req.url).pathname) !== null }, fn);
}

/** Fails closed for a key route that is not on KEY_ROUTE_FIELDS: a key is saved only in a write request whose hash left the key
 *  out, or outside a request (a script). Else it throws, so nothing is saved (500). */
export function requireKeyLeftOut(): void {
  const s = current.getStore();
  if (s?.sha256 && !s.keyRoute) throw new Error("a key route that is not on KEY_ROUTE_FIELDS: its request hash would be made from the key");
}

/** The hash of the request that runs now, or null (no write request runs: a page, a sign-in callback, a script). */
export const currentRequestSha256 = (): string | null => current.getStore()?.sha256 ?? null;

/** The headers of a database call: always set from the request that runs now, or removed when none runs. */
export function withRequestHash(headers: Headers): Headers {
  const sha = currentRequestSha256();
  if (sha) headers.set(REQUEST_SHA256_HEADER, sha); else headers.delete(REQUEST_SHA256_HEADER);
  return headers;
}

/** A fetch for the database client that puts the request's hash on each call (withRequestHash). */
export const requestHashFetch: typeof fetch = (input, init) => {
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init?.headers).forEach((v, k) => headers.set(k, v));
  return fetch(input, { ...init, headers: withRequestHash(headers) });
};
