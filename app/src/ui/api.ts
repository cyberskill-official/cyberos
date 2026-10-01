"use client";
export const rid = () => crypto.randomUUID();
export async function api(url: string, body?: unknown, method = body === undefined ? "GET" : "POST") {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  let data: any = null; try { data = await r.json(); } catch { /* no body */ }
  return { ok: r.ok, status: r.status, data };
}
