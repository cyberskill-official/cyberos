// Middleware on every request but static assets (T-SEC01-01; AC-37; ADR-008 §1):
// - session refresh: a session within the idle bound is refreshed through the server client (an expired access token is
//   exchanged with Supabase Auth) and every cookie it writes takes the shared options (sessionCookieOptions);
// - idle bound: a session whose server-signed last-use marker is missing, forged or older than 7 days (DEC-072) is refused
//   whatever its cookie's lifetime — this browser's session (not the person's other devices) is revoked at Supabase Auth, the
//   cookies are cleared, pages are sent to sign-in and API calls get 401, saying why: a marker past the bound (or dated in the
//   future) "expired after 7 days without use", a missing or invalid one "ended"; otherwise the marker is renewed (last use = now).
// Authority is never taken from the cookie: membership is checked on every protected request by the transitions/views.
// Security headers (T-SEC01-02; AC-38; ADR-008 §2): every response leaving here — page, API, attachment download, error,
// redirect — carries the headers of src/security/headers.ts, with a fresh CSP nonce that the request also carries so
// Next.js puts it on its inline scripts.
// Application shells (T-APPS01-01; REQ-APP-05, ADR-011 points 4 and 5): every answer to a session within the idle bound carries
// `Cache-Control: no-store`, so signed-in pages stay out of disk caches; the shell's confirmation page may post-and-redirect to the
// shell's fixed scheme (form-action).
import { NextResponse, type NextRequest } from "next/server";
import {
  authCookieName, checkSessionIdle, cookieClient, sessionCookieOptions, signLastUse, LAST_USE_COOKIE, type CookieOptions, type CookieSink,
} from "@/db/server";
import { NO_STORE, newNonce, securityHeaders } from "@/security/headers";
import { isConnectPage } from "@/domain/connectReturn";
import { SHELL_SCHEME } from "@/domain/shellHandover";
import { InstallationConfigError, configuredAppOrigin } from "@/config/installation";

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const origin = req.nextUrl.origin;
  const path = req.nextUrl.pathname;
  const host = req.headers.get("host") ?? req.nextUrl.host;
  const dev = process.env.NODE_ENV === "development";
  let sec: Record<string, string>;
  const formAction = path === "/auth/shell/finish" ? [`${SHELL_SCHEME}:`] : undefined;
  try { sec = securityHeaders({ nonce: newNonce(), host, dev, formAction }); configuredAppOrigin(); } catch (e) {
    // a missing or malformed NEXT_PUBLIC_SUPABASE_URL, or a malformed APP_ORIGIN when set (T-DIST01-01): every response is refused 503 naming the variable,
    // with the same headers and a connect-src of the application only, never a bare 500
    if (!(e instanceof InstallationConfigError)) throw e;
    // a browser asking for a page gets a short page naming the variable, an API client the JSON (PR #361 review N2)
    const page = !path.startsWith("/api/") && (req.headers.get("accept") ?? "").includes("text/html");
    const res = page
      ? new NextResponse(`<!doctype html><meta charset="utf-8"><title>Not configured</title><p>This application is not configured yet: ${e.variable} is ${e.reason === "missing" ? "not set" : "malformed"}. Tell the person who runs it.</p>`,
          { status: 503, headers: { "content-type": "text/html; charset=utf-8" } })
      : NextResponse.json({ error: "CONFIGURATION", message: `the application is not configured: ${e.message}` }, { status: 503 });
    for (const [k, v] of Object.entries(securityHeaders({ nonce: newNonce(), host, dev, connect: [] }))) res.headers.set(k, v);
    return res;
  }
  const queued: Array<[string, string, CookieOptions]> = [];
  // writes go to the response (Set-Cookie) and to the request seen by the page or route handler downstream
  const sink: CookieSink = { set: (n, v, o) => { queued.push([n, v, o]); if (o.maxAge === 0) req.cookies.delete(n); else req.cookies.set(n, v); } };
  const finish = (res: NextResponse) => {
    for (const [n, v, o] of queued) res.cookies.set(n, v, o);
    for (const [k, v] of Object.entries(sec)) res.headers.set(k, v);
    return res;
  };
  const pass = (signedIn = false) => {
    if (signedIn) sec = { ...sec, "Cache-Control": NO_STORE };
    const forward = new Headers(req.headers);   // includes cookie changes made above
    forward.set("content-security-policy", sec["Content-Security-Policy"]);   // Next.js reads the nonce from here
    return finish(NextResponse.next({ request: { headers: forward } }));
  };

  if (path.startsWith("/auth/")) return pass();   // sign-in, callback and sign-out manage the session themselves
  const idle = await checkSessionIdle(req.cookies);
  if (idle.state === "none") return pass();

  const supabase = cookieClient(req.cookies, sink, origin);
  if (idle.state === "idle") {
    try { await supabase.auth.signOut({ scope: "local" }); } catch { /* revocation is best effort; the cookies are cleared below */ }
    const name = authCookieName();
    for (const c of req.cookies.getAll())
      if (c.name === LAST_USE_COOKIE || c.name === name || c.name.startsWith(`${name}.`)) sink.set(c.name, "", sessionCookieOptions(origin, { remove: true }));
    const expired = idle.reason === "expired";
    if (path.startsWith("/api/"))
      return finish(NextResponse.json({ error: "UNAUTHENTICATED", message: expired ? "session expired after 7 days without use; sign in again" : "session ended; sign in again", signin: "/auth/signin" }, { status: 401 }));
    // the two pages of a pairing keep their request: the page runs with no session and shows the sign-in that comes back to it
    // (T-CH01-06, audit CH-3). A redirect cannot keep it, because req.nextUrl holds a changed loopback address (domain/connectReturn.ts)
    if (isConnectPage(path)) return pass();
    return finish(NextResponse.redirect(new URL(expired ? "/?signin=expired" : "/?signin=ended", origin)));
  }

  // refreshes an expired access token (the refreshed cookies arrive through `sink`); a revoked session is cleared by it
  const { data } = await supabase.auth.getUser();
  if (data.user) sink.set(LAST_USE_COOKIE, await signLastUse(idle.binding, Date.now()), sessionCookieOptions(origin));
  return pass(true);   // a session within the idle bound: no-store whether or not Auth confirmed it just now
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
