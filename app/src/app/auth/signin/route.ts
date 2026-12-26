// T-GUI01-01 — Google work-account sign-in through Supabase Auth (REQ-ACC-01). Authentication only: admission and
// membership are checked separately on every protected action. Real-provider check is blocked on F-02 (OAuth client, provider).
// The PKCE code-verifier cookie is written with the shared session-cookie options (T-SEC01-01, AC-37).
// The Workspace domain (`hd`) is the installation's configured sign-in domain, with no default (T-DIST01-01, REQ-DIST-05):
// without a valid one the route refuses, naming the variable, and starts nothing.
// A sign-in that starts on /connect/cli or /connect/mcp keeps the page's pairing request in a cookie for 10 minutes, so that the
// callback goes back to it (T-CH01-06; domain/connectReturn.ts). No other address is kept. Every other sign-in removes that cookie:
// another person who signs in on the same browser never lands on a request that he did not start (review of 19a48b65f, M-1).
import { NextResponse } from "next/server";
import { authClient, parseCookieHeader, sessionCookieOptions } from "@/db/server";
import { CONNECT_RETURN_COOKIE, CONNECT_RETURN_SECONDS, connectReturnPath } from "@/domain/connectReturn";
import { InstallationConfigError, signInDomain } from "@/config/installation";
import { notConfigured } from "@/security/notConfigured";
export async function GET(req: Request) {
  let hd: string;
  try { hd = signInDomain(); } catch (e) {
    if (e instanceof InstallationConfigError) return notConfigured(req, e, "sign-in");   // a page for a browser that follows the link
    throw e;
  }
  const { supabase, origin, withCookies } = authClient(req);
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback`, queryParams: { hd, prompt: "select_account" } } });
  if (error || !data.url) return withCookies(NextResponse.json({ error: "UNAVAILABLE", message: error?.message ?? "sign-in unavailable" }, { status: 503 }));
  const res = withCookies(NextResponse.redirect(data.url));
  const kept = new URL(req.url).searchParams.get("connect");
  if (kept && connectReturnPath(kept) !== null) res.cookies.set(CONNECT_RETURN_COOKIE, kept, { ...sessionCookieOptions(origin), maxAge: CONNECT_RETURN_SECONDS });
  else if (parseCookieHeader(req.headers.get("cookie")).some((c) => c.name === CONNECT_RETURN_COOKIE)) res.cookies.set(CONNECT_RETURN_COOKIE, "", sessionCookieOptions(origin, { remove: true }));
  return res;
}
