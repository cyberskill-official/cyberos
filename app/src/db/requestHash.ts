// The hash of a write request's inputs, carried to the database (replay-args-hash; migration 0230). The route wrapper (handle in
// app/src/app/api/_lib.ts) makes it once for each write request (requestHashInputs.ts). Each database call of the request then
// sends it in the header REQUEST_SHA256_HEADER. PostgREST gives the headers of the call to SQL as
// current_setting('request.headers'); replay, connector_replay and the trigger on request_log read the hash there. So a request id
// used again with other inputs is refused, and a correct retry (the same inputs) gets the first answer.
// Our code always sets this header (or removes it) on each call to the database, so a value from the client never reaches SQL.
// This file has no node:crypto and no domain import: the middleware reaches it through app/src/db/server.ts (review H-1 of
// 3d3851524; tests/api/headers.test.ts runs next build, which tsc does not replace).
import { AsyncLocalStorage } from "node:async_hooks";

export const REQUEST_SHA256_HEADER = "x-cyberos-request-sha256";
const current = new AsyncLocalStorage<{ sha256: string | null; keyRoute: boolean }>();

/** Runs fn with this hash (or none) for every database call it makes. `keyRoute`: the request is on KEY_ROUTE_FIELDS. */
export const runWithHash = <T>(sha256: string | null, keyRoute: boolean, fn: () => Promise<T>): Promise<T> => current.run({ sha256, keyRoute }, fn);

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

/** Fails closed for a key route that is not on KEY_ROUTE_FIELDS: a key is saved only in a write request whose hash left the key
 *  out, or outside a request (a script). Else it throws, so nothing is saved (500). */
export function requireKeyLeftOut(): void {
  const s = current.getStore();
  if (s?.sha256 && !s.keyRoute) throw new Error("a key route that is not on KEY_ROUTE_FIELDS: its request hash would be made from the key");
}
