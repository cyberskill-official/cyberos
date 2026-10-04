// T-GUI01-01 — Google work-account sign-in through Supabase Auth (REQ-ACC-01). Authentication only: admission and
// membership are checked separately on every protected action. Real-provider check is blocked on F-02 (OAuth client, provider).
// The PKCE code-verifier cookie is written with the shared session-cookie options (T-SEC01-01, AC-37).
import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
export async function GET(req: Request) {
  const { supabase, origin, withCookies } = authClient(req);
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback`, queryParams: { hd: process.env.GOOGLE_WORKSPACE_DOMAIN ?? "cyberskill.world", prompt: "select_account" } } });
  if (error || !data.url) return withCookies(NextResponse.json({ error: "UNAVAILABLE", message: error?.message ?? "sign-in unavailable" }, { status: 503 }));
  return withCookies(NextResponse.redirect(data.url));
}
