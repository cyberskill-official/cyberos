// Sign-out: revokes the session at Supabase Auth and clears the session cookies and the last-use marker, all written
// with the shared session-cookie options (T-SEC01-01, AC-37). The route accepts POST only. A GET signs nobody out: a link, a
// prefetch or a cross-site navigation sends a GET, and SameSite=Lax cookies go with it. Next.js answers a GET 405
// (REC-AUDIT-004 F-039).
// Two callers send the POST. The sign-out control in the page frame sends it through the intent sender with
// `Accept: application/json` (ui/SignOut.tsx). That caller gets 200 and `{"signed_out": true}` with the Set-Cookie that clears
// the session. The client counts a sign-out only on that body (T-STATE02-02 security review). The form fallback (no script)
// gets a 303 to "/", so the browser follows it with a GET. A repeated sign-out gets the same answer.
import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
/** True when the caller asks for a JSON answer (the intent sender), not for a page (the form). */
const wantsJson = (req: Request) => (req.headers.get("accept") ?? "").includes("application/json");
export async function POST(req: Request) {
  const { supabase, origin, withCookies, clearLastUse } = authClient(req);
  await supabase.auth.signOut();
  clearLastUse();
  if (wantsJson(req)) return withCookies(NextResponse.json({ signed_out: true }, { headers: { "cache-control": "no-store" } }));
  return withCookies(NextResponse.redirect(`${origin}/`, 303));
}
