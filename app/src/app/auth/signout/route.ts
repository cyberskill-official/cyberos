// Sign-out: revokes the session at Supabase Auth and clears the session cookies and the last-use marker, all written
// with the shared session-cookie options (T-SEC01-01, AC-37). The route accepts POST only. A GET signs nobody out: a link, a
// prefetch or a cross-site navigation sends a GET, and SameSite=Lax cookies go with it. Next.js answers a GET 405
// (REC-AUDIT-004 F-039).
// Two callers send the POST. The sign-out control in the page frame sends it through the intent sender with
// `Accept: application/json` (ui/SignOut.tsx). The form fallback (no script) gets a 303 to "/", so the browser follows it with
// a GET. On each path but one, the route expires every Supabase session cookie that the request carries, by name, and the
// last-use marker. It does this also when the revocation at Supabase Auth fails, because the client of Supabase then keeps the
// cookies (T-STATE02-02 review round 4, M-2). The one path is the 403 below, which ends nothing and expires nothing.
// The JSON caller gets one of four answers (review round 5, M-1):
// - 200 and `{"signed_out": true}`: the request had a session, and Supabase Auth revoked it.
// - 200 and `{"signed_out": true, "had_session": false}`: the request had no session cookie, so there was nothing to revoke.
//   A second click after a failed revocation gets this answer, so the screen cannot read it as a revocation.
// - 503 and `{"signed_out": false, "device_cleared": true}`: the revocation failed. This device has no session cookie now, but
//   the session can stay live at Supabase Auth until it expires. The screen says so and offers no retry.
// - 403 and `channel:person_changed`: the control names the person of its page (PERSON_HEADER), and the session is of another person.
//   No session ends and no cookie expires. When the check renewed the session, the answer brings the new cookies.
// A request that names no person signs out as before, and so does one whose session Supabase Auth does not name: nobody is kept
// from a sign-out.
// The form caller gets a 303 to the home address. Its address names the same result for the signed-out frame (review round 7,
// M-1): "/" after a revocation, "/?signout=device" when the request had no session cookie, and "/?signout=unconfirmed" when
// the revocation failed.
import { NextResponse } from "next/server";
import { channelClears, channelRefusal, PERSON_HEADER, samePerson } from "@/domain/channels";
import { authClient, authCookieName, parseCookieHeader, sessionCookieOptions } from "@/db/server";
/** True when the caller asks for a JSON answer (the intent sender), not for a page (the form). */
const wantsJson = (req: Request) => (req.headers.get("accept") ?? "").includes("application/json");
/** The names of the Supabase cookies that the request carries: the auth token, its chunks (.0, .1, ...) and the code verifier
 *  (`-code-verifier`). The route expires all of them. Only the token and its chunks hold a session (review round 6, L-2). */
const authCookies = (req: Request) => {
  const base = authCookieName();
  const names = [...new Set(parseCookieHeader(req.headers.get("cookie")).map((c) => c.name).filter((n) => n === base || n.startsWith(`${base}.`) || n.startsWith(`${base}-`)))];
  return { names, hadSession: names.some((n) => n === base || n.startsWith(`${base}.`)) };
};
export async function POST(req: Request) {
  const { supabase, origin, withCookies, clearLastUse } = authClient(req);
  const { names, hadSession } = authCookies(req);
  const named = req.headers.get(PERSON_HEADER);
  if (named !== null && hadSession) {
    const { data } = await supabase.auth.getUser();
    if (data.user && !samePerson(named, data.user.id)) return withCookies(NextResponse.json({ error: "FORBIDDEN", reason: "channel:person_changed",
      message: channelRefusal("person_changed"), clears: channelClears("channel:person_changed") }, { status: 403, headers: { "cache-control": "no-store" } }));
  }
  const { error } = await supabase.auth.signOut();
  clearLastUse();
  const expire = <R extends NextResponse>(res: R): R => {
    withCookies(res);
    for (const name of names) res.cookies.set(name, "", sessionCookieOptions(origin, { remove: true }));
    return res;
  };
  if (wantsJson(req)) {
    const headers = { "cache-control": "no-store" };
    if (error) return expire(NextResponse.json({ signed_out: false, device_cleared: true }, { status: 503, headers }));
    return expire(NextResponse.json(hadSession ? { signed_out: true } : { signed_out: true, had_session: false }, { headers }));
  }
  return expire(NextResponse.redirect(`${origin}/${error ? "?signout=unconfirmed" : hadSession ? "" : "?signout=device"}`, 303));
}
