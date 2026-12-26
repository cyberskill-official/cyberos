// The reading and the AC-37 check of a Set-Cookie line, shared by the tests of the cookies (T-SEC01-01; T-CH01-06).
import { SESSION_IDLE_SECONDS } from "@/db/server";

type Parsed = { name: string; value: string; attrs: Map<string, string | true> };
export function parseSetCookie(line: string): Parsed {
  const [pair, ...rest] = line.split(";").map((s) => s.trim());
  const i = pair.indexOf("=");
  const attrs = new Map<string, string | true>();
  for (const a of rest) { const j = a.indexOf("="); attrs.set((j < 0 ? a : a.slice(0, j)).toLowerCase(), j < 0 ? true : a.slice(j + 1)); }
  return { name: pair.slice(0, i), value: decodeURIComponent(pair.slice(i + 1)), attrs };
}
/** The AC-37 check for one Set-Cookie line; throws with the reason when the cookie is not compliant. */
export function assertSessionCookie(line: string, origin: string) {
  const c = parseSetCookie(line);
  const fail = (why: string) => { throw new Error(`Set-Cookie ${c.name} on ${origin}: ${why} — ${line}`); };
  if (c.attrs.get("httponly") !== true) fail("not HttpOnly");
  if (String(c.attrs.get("samesite") ?? "").toLowerCase() !== "lax") fail("SameSite is not Lax");
  if (c.attrs.get("path") !== "/") fail("Path is not /");
  const maxAge = Number(c.attrs.get("max-age"));
  if (!c.attrs.has("max-age") || !Number.isInteger(maxAge) || maxAge < 0 || maxAge > SESSION_IDLE_SECONDS) fail("lifetime not bounded by Max-Age ≤ 7 days");
  if (c.value === "" && maxAge !== 0) fail("a removal must have Max-Age=0");
  const local = new URL(origin).hostname === "localhost";
  if (!local && c.attrs.get("secure") !== true) fail("not Secure on a non-localhost origin");
  if (local && c.attrs.has("secure")) fail("Secure on localhost (expected without)");
  return c;
}
