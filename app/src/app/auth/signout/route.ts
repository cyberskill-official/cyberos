// Sign-out: revokes the session at Supabase Auth and clears the session cookies and the last-use marker, all written
// with the shared session-cookie options (T-SEC01-01, AC-37). The route accepts POST only. A GET signs nobody out: a link, a
// prefetch or a cross-site navigation sends a GET, and SameSite=Lax cookies go with it. Next.js answers a GET 405
// (REC-AUDIT-004 F-039).
// Two callers send the POST. The sign-out control in the page frame sends it through the intent sender with
// `Accept: application/json` (ui/SignOut.tsx). The form fallback (no script) gets a 303 to "/", so the browser follows it with
// a GET. On each path the route expires every Supabase session cookie that the request carries, by name, and the last-use
// marker. It does this also when the revocation at Supabase Auth fails, because the client of Supabase then keeps the cookies
// (T-STATE02-02 review round 4, M-2). The JSON caller gets 200 and `{"signed_out": true}` only when the revocation succeeded.
// When it failed, the caller gets 503 and `{"signed_out": false}`: the session can still be live at Supabase Auth, so the
// screen says "Not signed out" and keeps the button. The form caller gets the 303 on both results. A repeated sign-out gets the
// same answer.
import { NextResponse } from "next/server";
import { authClient, authCookieName, parseCookieHeader, sessionCookieOptions } from "@/db/server";
/** True when the caller asks for a JSON answer (the intent sender), not for a page (the form). */
const wantsJson = (req: Request) => (req.headers.get("accept") ?? "").includes("application/json");
/** The names of the Supabase session cookies that the request carries: the auth token, its chunks (.0, .1, ...) and the code verifier. */
const sessionCookies = (req: Request) => {
  const base = authCookieName();
  return [...new Set(parseCookieHeader(req.headers.get("cookie")).map((c) => c.name).filter((n) => n === base || n.startsWith(`${base}.`) || n.startsWith(`${base}-`)))];
};
export async function POST(req: Request) {
  const { supabase, origin, withCookies, clearLastUse } = authClient(req);
  const { error } = await supabase.auth.signOut();
  clearLastUse();
  const expire = <R extends NextResponse>(res: R): R => {
    withCookies(res);
    for (const name of sessionCookies(req)) res.cookies.set(name, "", sessionCookieOptions(origin, { remove: true }));
    return res;
  };
  if (wantsJson(req)) {
    const headers = { "cache-control": "no-store" };
    return expire(error ? NextResponse.json({ signed_out: false }, { status: 503, headers }) : NextResponse.json({ signed_out: true }, { headers }));
  }
  return expire(NextResponse.redirect(`${origin}/`, 303));
}
