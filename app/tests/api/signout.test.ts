// REC-AUDIT-004 F-039: sign-out was a GET with SameSite=Lax cookies, so any site could end a session by a top-level navigation (and a
// prefetch once did, PRG-267). Sign-out is a same-origin POST through the action hook now; a GET signs nobody out.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { AUTH_COOKIE, FakeAuth, authEnv, cookieHeader, sessionCookie } from "./_harness";
import { LAST_USE_COOKIE, signLastUse } from "@/db/server";
import * as signoutRoute from "@/app/auth/signout/route";
import { Shell } from "@/ui/Shell";
import { signedOut } from "@/ui/SignOut";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const DEMO = "00000000-0000-4000-8000-000000000002"; const SID = "44444444-4444-4444-8444-444444444444";
const origin = "https://cyberos.cyberskill.world";
let auth: FakeAuth;
beforeAll(() => authEnv());
afterEach(() => vi.unstubAllGlobals());
const request = async (method: string) => {
  auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch);
  const s = auth.issue(DEMO, SID);
  const marker = { name: LAST_USE_COOKIE, value: await signLastUse(SID, Date.now()) };
  return new Request(`${origin}/auth/signout`, { method, headers: { cookie: cookieHeader([sessionCookie(s), marker]) } });
};
const routes = signoutRoute as Record<string, ((r: Request) => Promise<Response>) | undefined>;

describe("sign-out is a POST (audit4-F039)", () => {
  it("POST revokes the session, removes the cookies and redirects with 303", async () => {
    const res = await routes.POST!(await request("POST"));
    expect(res.status).toBe(303); expect(res.headers.get("location")).toBe(`${origin}/`);
    expect(auth.calls).toContain("POST /auth/v1/logout");
    const set = res.headers.getSetCookie().join("\n");
    for (const name of [AUTH_COOKIE, LAST_USE_COOKIE]) expect(set).toMatch(new RegExp(`${name}=;[^\\n]*Max-Age=0`, "i"));
  });
  it("the hook's POST (Accept: application/json) gets 200 and signed_out, clears the cookies, and a repeat gets the same (security review)", async () => {
    for (let i = 0; i < 2; i++) {
      const plain = await request("POST");
      const res = await routes.POST!(new Request(plain.url, { method: "POST", headers: { cookie: plain.headers.get("cookie")!, accept: "application/json", "content-type": "application/json" }, body: "{}" }));
      expect(res.status).toBe(200); expect(await res.json()).toEqual({ signed_out: true });
      expect(auth.calls).toContain("POST /auth/v1/logout");
      const set = res.headers.getSetCookie().join("\n");
      for (const name of [AUTH_COOKIE, LAST_USE_COOKIE]) expect(set).toMatch(new RegExp(`${name}=;[^\\n]*Max-Age=0`, "i"));
    }
  });
  it("a failing auth server: the hook gets 503 and signed_out false, the form still gets 303; both expire every session cookie by name (round 4, M-2)", async () => {
    for (const json of [true, false]) {
      const plain = await request("POST"); auth.logoutFail = true;
      // the session in chunks, as a large token is stored, and a stale code verifier
      const cookie = `${plain.headers.get("cookie")!}; ${AUTH_COOKIE}.0=part; ${AUTH_COOKIE}.1=part; ${AUTH_COOKIE}-code-verifier=v; other=keep`;
      const res = await routes.POST!(new Request(plain.url, { method: "POST", headers: { cookie, ...(json ? { accept: "application/json", "content-type": "application/json" } : {}) }, body: json ? "{}" : undefined }));
      expect(auth.calls).toContain("POST /auth/v1/logout");
      if (json) { expect(res.status).toBe(503); expect(await res.json()).toEqual({ signed_out: false }); expect(res.headers.get("cache-control")).toBe("no-store"); }
      else { expect(res.status).toBe(303); expect(res.headers.get("location")).toBe(`${origin}/`); }
      const set = res.headers.getSetCookie().join("\n");
      for (const name of [AUTH_COOKIE, `${AUTH_COOKIE}.0`, `${AUTH_COOKIE}.1`, `${AUTH_COOKIE}-code-verifier`, LAST_USE_COOKIE])
        expect(set, name).toMatch(new RegExp(`(^|\\n)${name.replace(/[.]/g, "\\.")}=;[^\\n]*Max-Age=0`, "i"));
      expect(set).not.toMatch(/(^|\n)other=/);
    }
    expect(signedOut({ ok: false, data: { signed_out: false } })).toBe(false);   // the 503: the screen says "Not signed out"
  });
  it("the client counts a sign-out only on 200 with signed_out; a 500, a 403 or no answer is not one (security review)", () => {
    expect(signedOut({ ok: true, data: { signed_out: true } })).toBe(true);
    expect(signedOut({ ok: true, data: null })).toBe(false);              // a 200 with another body (the home page after a 303)
    expect(signedOut({ ok: false, data: { signed_out: true } })).toBe(false);
    expect(signedOut({ ok: false, data: { error: "INTERNAL" } })).toBe(false);   // 500
    expect(signedOut({ ok: false, data: { error: "FORBIDDEN" } })).toBe(false);  // 403
    expect(signedOut({ ok: false, data: null })).toBe(false);             // status 0, no answer
  });
  it("a GET (a cross-site link or a prefetch) signs nobody out", async () => {
    expect(routes.GET).toBeUndefined();   // Next.js answers 405 for a method the route does not export
  });
  it("the sign-out control is a same-origin POST through the action hook (T-STATE02-02 review round 2)", () => {
    const html = renderToStaticMarkup(Shell({ crumbs: [], children: null }));
    // the form is a fallback without the script; with the script, its submit goes through the hook (round 3, L-1)
    const form = /<form[^>]*>/.exec(html)?.[0] ?? "";
    expect(form).toContain(`method="post"`); expect(form).toContain(`action="/auth/signout"`); expect(form).toContain("data-sign-out");
    expect(html).not.toMatch(/<a[^>]*href="\/auth\/signout"/);
    const src = readFileSync(join(__dirname, "..", "..", "src", "ui", "SignOut.tsx"), "utf8");
    expect(src).toMatch(/const r = await send\(\{ url: "\/auth\/signout", body: \{\} \}\);\s*if \(signedOut\(r\)\) \{ s\.say\("Signed out\."\); window\.location\.assign\("\/"\); return; \}[^\n]*\n\s*s\.fail\(refusal\(r, "Not signed out: "\)\); setBusy\(false\);/);
    expect(src).toMatch(/onSubmit=\{\(e\) => \{ e\.preventDefault\(\); void signOut\(\); \}\}/);
    expect(src).toMatch(/const send = useIntentSend\(\); const s = useActionStatus\(\);/);
    expect(src).not.toMatch(/fetch\(/);
  });
});
