// Sign-out: revokes the session at Supabase Auth and clears the session cookies and the last-use marker, all written
// with the shared session-cookie options (T-SEC01-01, AC-37).
import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
export async function GET(req: Request) {
  const { supabase, origin, withCookies, clearLastUse } = authClient(req);
  await supabase.auth.signOut();
  clearLastUse();
  return withCookies(NextResponse.redirect(`${origin}/`));
}
