// Sign-out: revokes the session at Supabase Auth and clears the session cookies and the last-use marker, all written
// with the shared session-cookie options (T-SEC01-01, AC-37). POST only, from the same-origin sign-out control in the page chrome (ui/SignOut.tsx, through the action hook): a GET
// (a link, a prefetch, a cross-site navigation, which SameSite=Lax cookies accompany) signs nobody out; Next.js answers it 405
// (REC-AUDIT-004 F-039). The redirect is 303 so the browser follows it with a GET.
import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
export async function POST(req: Request) {
  const { supabase, origin, withCookies, clearLastUse } = authClient(req);
  await supabase.auth.signOut();
  clearLastUse();
  return withCookies(NextResponse.redirect(`${origin}/`, 303));
}
