// Sign-out: revokes the session at Supabase Auth and clears the session cookies and the last-use marker, all written
// with the shared session-cookie options (T-SEC01-01, AC-37). The route accepts POST only. The sign-out control in the page
// frame sends it (ui/SignOut.tsx, through the intent sender). A GET signs nobody out: a link, a prefetch or a cross-site
// navigation sends a GET, and SameSite=Lax cookies go with it. Next.js answers a GET 405 (REC-AUDIT-004 F-039). The redirect is 303 so the browser follows it with a GET.
import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
export async function POST(req: Request) {
  const { supabase, origin, withCookies, clearLastUse } = authClient(req);
  await supabase.auth.signOut();
  clearLastUse();
  return withCookies(NextResponse.redirect(`${origin}/`, 303));
}
