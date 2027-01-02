"use client";
export const rid = () => crypto.randomUUID();
export async function api(url: string, body?: unknown, method = body === undefined ? "GET" : "POST", headers?: Record<string, string>) {
  const payload = body === undefined ? undefined : JSON.stringify(body);   // outside the try: a body that cannot be serialized is a programming error and still throws
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the JSON body of this app's own routes; callers read its documented fields (error, message, ids)
  let data: any = null;
  let r: Response;
  // A request that got no answer (offline, a dropped connection) is a result with status 0, never a rejection: every caller's
  // not-ok branch then announces it and clears its busy state (REC-AUDIT-005 H12). @/ui/refusal words status 0.
  try { r = await fetch(url, { method, headers: { "content-type": "application/json", accept: "application/json", ...headers }, body: payload, cache: "no-store" }); }
  catch { return { ok: false, status: 0, data }; }
  try { data = await r.json(); } catch { /* no body */ }
  return { ok: r.ok, status: r.status, data };
}
/** What `api()` resolves to — the type the action components accept. */
export type ApiResult = Awaited<ReturnType<typeof api>>;
