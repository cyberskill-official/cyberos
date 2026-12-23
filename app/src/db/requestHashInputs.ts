// How the hash of a write request is made (replay-args-hash; migration 0230). Only the route wrapper (handle in
// app/src/app/api/_lib.ts) and the tests import this file: it uses node:crypto, which the middleware cannot build (review H-1 of
// 3d3851524). The carrier of the hash is requestHash.ts.
//
// The hashed value is [HASH_FORM, method, served path, query, body], without the request id, in one canonical form.
// Limit of the form: a later change of HASH_FORM, of this form, of a route's path or of KEY_ROUTE_FIELDS makes a correct retry
// across that deploy a conflict (409), because the row keeps the hash of the old form. The window is the life of a request id:
// a browser tab until a reload or a success, or a runner process. Nothing expires the rows. So change HASH_FORM with such a
// change, and state the window in the release notes. Rows from before migration 0230 have no hash, so the first deploy is safe.
import { createHash } from "node:crypto";
import { servedPath } from "@/domain/modules";
import { runWithHash } from "./requestHash";

/** The version of the hashed value. Change it when the form below changes (see the limit above). */
export const HASH_FORM = "cyberos-request-v1";
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** The key routes (ADR-010 point 6: a key route writes its request body nowhere) and the body fields that hold a key. These fields
 *  are not in the hash (in the body and in the query), so the hash is not a value made from a key. On a key route, a body that is
 *  not a JSON object gives no hash: its bytes would hold the key. tests/replay_args_hash.test.ts holds this list against every
 *  route that saves a key, and saveKey refuses to run in a write request that is not on it (requireKeyLeftOut).
 *  Limit: on a key route the same request id with another key gets the first answer (the key is not an input of the hash), and
 *  the key stays as it was. The screens make a new id for each save; another client must do the same to replace a key. */
export const KEY_ROUTE_FIELDS: ReadonlyArray<{ path: RegExp; fields: readonly string[] }> = [
  { path: /^\/api\/v1\/keys$/, fields: ["key"] },
  { path: /^\/api\/v1\/admin\/profiles\/[^/]+\/organization-key$/, fields: ["key"] },
];
/** The key fields of the route at this served path, or null for a route that is not a key route. */
export const keyFields = (path: string): readonly string[] | null => KEY_ROUTE_FIELDS.find((k) => k.path.test(path))?.fields ?? null;

/** A JSON value with the keys of each object in order, so two bodies that differ only in key order give one text. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v !== null && typeof v === "object") {
    return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

const sha256 = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");

/** The hash of a write request's inputs, or null: for another method, and for a body of a key route that is not a JSON object.
 *  The request id (the top-level `requestId` of a JSON body, or the `requestId` of the query) is not an input. A body that is not
 *  a JSON object, or that is too deep for the canonical form, counts by the SHA-256 of its bytes. */
export function requestSha256(method: string, url: string, body: Uint8Array): string | null {
  const m = method.toUpperCase();
  if (!WRITE_METHODS.has(m)) return null;
  const u = new URL(url);
  const path = servedPath(url);
  const keys = keyFields(path);
  const left = new Set(["requestId", ...(keys ?? [])]);   // also a key in the address, which the key routes refuse
  const query = [...u.searchParams].filter(([k]) => !left.has(k)).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1));
  let parsed: unknown = undefined;
  if (body.length) {
    try { parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)); } catch { parsed = undefined; }
  }
  const isObject = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
  if (keys && body.length && !isObject) return null;
  const bytes = body.length ? { bytes_sha256: sha256(body) } : null;
  const inputs = isObject ? Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([k]) => !left.has(k))) : bytes;
  let text: string;
  try { text = canonicalJson([HASH_FORM, m, path, query, inputs]); }
  catch {   // a body too deep for the recursion (review L-5): its bytes, never a server error before the sign-in
    if (keys) return null;
    text = canonicalJson([HASH_FORM, m, path, query, bytes]);
  }
  return sha256(text);
}

/** Runs fn with the hash of the request for every database call it makes. */
export async function runWithRequestHash<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  const write = WRITE_METHODS.has(req.method.toUpperCase());
  const sha = write ? requestSha256(req.method, req.url, new Uint8Array(await req.clone().arrayBuffer())) : null;
  return runWithHash(sha, keyFields(servedPath(req.url)) !== null, fn);
}
