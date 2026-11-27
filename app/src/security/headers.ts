// Security response headers (T-SEC01-02; spec REQ-SEC-02, AC-38; ADR-008 §2) — the ONE place the policy text lives.
// The middleware (every page, API, attachment download, error and redirect response) and next.config.ts (static
// assets the middleware does not run on) set these headers; app/tests/api/headers.test.ts reads them from here and
// asserts them on real responses of the built app.
//
// Content-Security-Policy: scripts only from the own origin, inline scripts only with the per-request nonce (Next.js
// puts it on its own inline scripts when the request carries the policy); connections only to the application and the
// configured Supabase origin (installation configuration, T-DIST01-01; ADR-009 point 5); no framing, plugins or foreign base URIs. Named exceptions:
//   - style-src 'unsafe-inline': the UI uses inline style attributes (React `style={…}`), which a nonce cannot cover;
//     scripts are not affected.
//   - development only (`next dev`): script-src 'unsafe-eval' and connect-src ws: for React's debugging and hot reload.
// X-Robots-Tag: noindex, nofollow on every response (DEC-158).
// Strict-Transport-Security: one year, no preload (DEC-072), on every deployed origin, never on localhost.

// relative, not "@/": next.config.ts loads this file, and its loader does not resolve the alias from here
import { supabaseOrigin } from "../config/installation";

export const HSTS = "max-age=31536000";
export const REFERRER_POLICY = "strict-origin-when-cross-origin";
export const NOSNIFF = "nosniff";
/** An internal tool: no page, API answer or asset is indexed or followed (T-PILOT01-10, DEC-158 preview). */
export const ROBOTS = "noindex, nofollow";
/** Every answer to a signed-in session (T-APPS01-01; REQ-APP-05, ADR-011 point 5): kept out of browsers' and web views' caches. */
export const NO_STORE = "no-store";

/** Origins the browser may connect to besides the application itself: the installation's configured Supabase API (Auth,
 *  Data API) and nothing else. A missing or malformed NEXT_PUBLIC_SUPABASE_URL is refused by name (T-DIST01-01). */
export function declaredConnectOrigins(env: Record<string, string | undefined> = process.env): string[] {
  return [supabaseOrigin(env)];
}

export function isLocalHost(host: string): boolean {
  const h = host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".localhost");
}

/** The policy for HTML-capable responses; `nonce` is fresh per request. */
/** `formAction`: extra form-action sources; only the shell's confirmation page names its callback scheme (ADR-011 point 4), since a
 *  browser checks the redirect after a form post against form-action. */
export function contentSecurityPolicy(nonce: string, opts: { dev?: boolean; connect?: string[]; formAction?: string[] } = {}): string {
  const connect = opts.connect ?? declaredConnectOrigins();
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${opts.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${connect.length ? " " + connect.join(" ") : ""}${opts.dev ? " ws:" : ""}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self'${opts.formAction?.length ? " " + opts.formAction.join(" ") : ""}`,
  ].join("; ");
}

/** For static assets (scripts, styles, images served by Next.js): nothing may run in their context or frame them. */
export const STATIC_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/** All security headers for one response to `host` (the Host the client used). */
export function securityHeaders(opts: { nonce: string; host: string; dev?: boolean; connect?: string[]; formAction?: string[] }): Record<string, string> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(opts.nonce, opts),
    "X-Content-Type-Options": NOSNIFF,
    "Referrer-Policy": REFERRER_POLICY,
    "X-Robots-Tag": ROBOTS,
    ...(isLocalHost(opts.host) ? {} : { "Strict-Transport-Security": HSTS }),
  };
}

/** A fresh nonce: 128 random bits, base64. */
export function newNonce(): string {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b));
}

/** next.config.ts headers() for paths the middleware does not run on (static assets). HSTS by host: never localhost. */
export function staticAssetHeaderRules() {
  const base = [{ key: "Content-Security-Policy", value: STATIC_CSP }, { key: "X-Content-Type-Options", value: NOSNIFF }, { key: "Referrer-Policy", value: REFERRER_POLICY }, { key: "X-Robots-Tag", value: ROBOTS }];
  const local = "(localhost|127\\.0\\.0\\.1|\\[::1\\]|.+\\.localhost)(:\\d+)?";
  return ["/_next/static/:path*", "/_next/image", "/favicon.ico"].flatMap((source) => [
    { source, headers: base },
    { source, missing: [{ type: "host" as const, value: local }], headers: [{ key: "Strict-Transport-Security", value: HSTS }] },
  ]);
}
