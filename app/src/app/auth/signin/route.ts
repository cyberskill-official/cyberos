// T-GUI01-01 — Google work-account sign-in through Supabase Auth (REQ-ACC-01). Authentication only: admission and
// membership are checked separately on every protected action. Real-provider check is blocked on F-02 (OAuth client, provider).
// The PKCE code-verifier cookie is written with the shared session-cookie options (T-SEC01-01, AC-37).
// The Workspace domain (`hd`) is the installation's configured sign-in domain, with no default (T-DIST01-01, REQ-DIST-05):
// without a valid one the route refuses, naming the variable, and starts nothing.
import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
import { InstallationConfigError, signInDomain } from "@/config/installation";
export async function GET(req: Request) {
  let hd: string;
  try { hd = signInDomain(); } catch (e) {
    if (e instanceof InstallationConfigError) return NextResponse.json({ error: "CONFIGURATION", message: `sign-in is not configured: ${e.message}` }, { status: 503 });
    throw e;
  }
  const { supabase, origin, withCookies } = authClient(req);
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback`, queryParams: { hd, prompt: "select_account" } } });
  if (error || !data.url) return withCookies(NextResponse.json({ error: "UNAVAILABLE", message: error?.message ?? "sign-in unavailable" }, { status: 503 }));
  return withCookies(NextResponse.redirect(data.url));
}
