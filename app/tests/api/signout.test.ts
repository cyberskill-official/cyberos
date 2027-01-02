// REC-AUDIT-004 F-039: sign-out was a GET with SameSite=Lax cookies, so any site could end a session by a top-level navigation (and a
// prefetch once did, PRG-267). Sign-out is a same-origin POST through the action hook now; a GET signs nobody out.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { AUTH_COOKIE, FakeAuth, authEnv, cookieHeader, sessionCookie } from "./_harness";
import { PERSON_HEADER } from "@/domain/channels";
import { LAST_USE_COOKIE, signLastUse } from "@/db/server";
import * as signoutRoute from "@/app/auth/signout/route";
import { Shell } from "@/ui/Shell";
import { signOutSaid } from "@/ui/SignOut";
import { DEVICE_SIGNED_OUT, NOT_CONFIRMED, SIGNED_OUT, signOutAddress, signOutNotice } from "@/ui/signOutText";
import { SignInScreen } from "@/ui/Shell";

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
  it("the sign-out of a page of another person ends nothing: 403, no revocation, and the cookies stay; its own person, in each letter case, signs out", async () => {
    const post = async (person: string, form = false) => { const plain = await request("POST"); return routes.POST!(new Request(plain.url, { method: "POST",
      headers: { cookie: plain.headers.get("cookie")!, [PERSON_HEADER]: person, ...(form ? {} : { accept: "application/json", "content-type": "application/json" }) }, body: form ? null : "{}" })); };
    const res = await post("99999999-9999-4999-8999-999999999999");
    expect([res.status, (await res.json()).reason]).toEqual([403, "channel:person_changed"]); expect(auth.calls).not.toContain("POST /auth/v1/logout"); expect(res.headers.getSetCookie()).toEqual([]);
    for (const p of [DEMO, DEMO.toUpperCase()]) { expect((await post(p)).status).toBe(200); expect(auth.calls).toContain("POST /auth/v1/logout"); }
    // an old access token: the check renews the session of the account of now, and the answer gives it back
    auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch); const old = auth.issue(DEMO, SID, -60);
    const renewed = await routes.POST!(new Request(`${origin}/auth/signout`, { method: "POST", headers: { cookie: cookieHeader([sessionCookie(old)]), accept: "application/json", [PERSON_HEADER]: "99999999-9999-4999-8999-999999999999" }, body: "{}" }));
    expect(renewed.status).toBe(403); expect(auth.calls).toContain("POST /auth/v1/token?grant_type=refresh_token"); expect(renewed.headers.getSetCookie().join("\n")).toMatch(new RegExp(`${AUTH_COOKIE}=base64-`));
    // the account service does not answer: the device is cleared, as without the name
    const plain = await request("POST"); auth.logoutFail = true; const served = auth.fetch;
    vi.stubGlobal("fetch", (async (u: RequestInfo | URL, o?: RequestInit) => /\/auth\/v1\/user/.test(String(u instanceof Request ? u.url : u)) ? new Response("{}", { status: 500 }) : served(u as never, o as never)) as typeof fetch);
    const down = await routes.POST!(new Request(plain.url, { method: "POST", headers: { cookie: plain.headers.get("cookie")!, accept: "application/json", [PERSON_HEADER]: DEMO }, body: "{}" }));
    expect(down.status).toBe(503); expect((await down.json()).device_cleared).toBe(true);
  });
  it("a failing auth server: the hook gets 503, signed_out false and device_cleared, the form still gets 303; both expire every session cookie by name (round 4, M-2)", async () => {
    for (const json of [true, false]) {
      const plain = await request("POST"); auth.logoutFail = true;
      // the session in chunks, as a large token is stored, and a stale code verifier
      const cookie = `${plain.headers.get("cookie")!}; ${AUTH_COOKIE}.0=part; ${AUTH_COOKIE}.1=part; ${AUTH_COOKIE}-code-verifier=v; other=keep`;
      const res = await routes.POST!(new Request(plain.url, { method: "POST", headers: { cookie, ...(json ? { accept: "application/json", "content-type": "application/json" } : {}) }, body: json ? "{}" : undefined }));
      expect(auth.calls).toContain("POST /auth/v1/logout");
      if (json) { expect(res.status).toBe(503); const body = await res.json(); expect(body).toEqual({ signed_out: false, device_cleared: true }); expect(res.headers.get("cache-control")).toBe("no-store");
        expect(signOutSaid({ ok: false, status: 503, data: body })).toBe(NOT_CONFIRMED); }
      else { expect(res.status).toBe(303); expect(res.headers.get("location")).toBe(`${origin}/?signout=unconfirmed`); }
      const set = res.headers.getSetCookie().join("\n");
      for (const name of [AUTH_COOKIE, `${AUTH_COOKIE}.0`, `${AUTH_COOKIE}.1`, `${AUTH_COOKIE}-code-verifier`, LAST_USE_COOKIE])
        expect(set, name).toMatch(new RegExp(`(^|\\n)${name.replace(/[.]/g, "\\.")}=;[^\\n]*Max-Age=0`, "i"));
      expect(set).not.toMatch(/(^|\n)other=/);
    }
  });
  it("after a failed revocation, the second click has no session cookie: 200 with had_session false, which the screen does not read as a revocation (round 5, M-1)", async () => {
    const plain = await request("POST"); auth.logoutFail = true;
    const headers = { accept: "application/json", "content-type": "application/json" };
    const first = await routes.POST!(new Request(plain.url, { method: "POST", headers: { ...headers, cookie: `${plain.headers.get("cookie")!}; other=keep` }, body: "{}" }));
    expect(first.status).toBe(503);
    // the browser keeps only the cookies that the first answer did not expire
    const expired = new Set(first.headers.getSetCookie().filter((c) => /Max-Age=0/i.test(c)).map((c) => c.slice(0, c.indexOf("="))));
    const kept = `${plain.headers.get("cookie")!}; other=keep`.split("; ").filter((c) => !expired.has(c.slice(0, c.indexOf("=")))).join("; ");
    expect(kept).toBe("other=keep");
    const calls = auth.calls.length;
    const second = await routes.POST!(new Request(plain.url, { method: "POST", headers: { ...headers, cookie: kept }, body: "{}" }));
    expect(second.status).toBe(200);
    const body = await second.json(); expect(body).toEqual({ signed_out: true, had_session: false });
    expect(auth.calls.slice(calls)).not.toContain("POST /auth/v1/logout");   // nothing to revoke
    expect(signOutSaid({ ok: true, status: 200, data: body })).toBe(DEVICE_SIGNED_OUT);
    expect(signOutSaid({ ok: true, status: 200, data: body })).not.toBe(SIGNED_OUT);
  });
  it("the client reads only the route's three answers; a 500, a 403, another 503 or no answer is a refusal (security review, round 5)", () => {
    expect(signOutSaid({ ok: true, status: 200, data: { signed_out: true } })).toBe(SIGNED_OUT);
    expect(signOutSaid({ ok: true, status: 200, data: { signed_out: true, had_session: false } })).toBe(DEVICE_SIGNED_OUT);
    expect(signOutSaid({ ok: false, status: 503, data: { signed_out: false, device_cleared: true } })).toBe(NOT_CONFIRMED);
    expect(signOutSaid({ ok: true, status: 200, data: null })).toBeNull();              // a 200 with another body (the home page after a 303)
    expect(signOutSaid({ ok: false, status: 500, data: { signed_out: true } })).toBeNull();
    expect(signOutSaid({ ok: false, status: 500, data: { error: "INTERNAL" } })).toBeNull();
    expect(signOutSaid({ ok: false, status: 403, data: { error: "FORBIDDEN" } })).toBeNull();
    expect(signOutSaid({ ok: false, status: 503, data: { error: "UNAVAILABLE" } })).toBeNull();   // a 503 from elsewhere
    expect(signOutSaid({ ok: false, status: 503, data: { signed_out: false } })).toBeNull();      // no device_cleared
    expect(signOutSaid({ ok: false, status: 0, data: null })).toBeNull();               // no answer
  });
  it("the form: no session cookie gets a 303 to /?signout=device; a revocation gets a 303 to / (round 7, M-1)", async () => {
    auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch);
    for (const cookie of [undefined, `${AUTH_COOKIE}-code-verifier=v`]) {
      const res = await routes.POST!(new Request(`${origin}/auth/signout`, { method: "POST", headers: cookie ? { cookie } : {} }));
      expect(res.status).toBe(303); expect(res.headers.get("location"), String(cookie)).toBe(`${origin}/?signout=device`);
    }
    expect(auth.calls).not.toContain("POST /auth/v1/logout");
    const res = await routes.POST!(await request("POST"));
    expect(res.status).toBe(303); expect(res.headers.get("location")).toBe(`${origin}/`);
  });
  it("a request with only the code verifier has no session: 200 with had_session false, and the verifier is expired (round 6, L-2)", async () => {
    auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch);
    const res = await routes.POST!(new Request(`${origin}/auth/signout`, { method: "POST", headers: { cookie: `${AUTH_COOKIE}-code-verifier=v`, accept: "application/json", "content-type": "application/json" }, body: "{}" }));
    expect(res.status).toBe(200); expect(await res.json()).toEqual({ signed_out: true, had_session: false });
    expect(auth.calls).not.toContain("POST /auth/v1/logout");
    expect(res.headers.getSetCookie().join("\n")).toMatch(new RegExp(`${AUTH_COOKIE}-code-verifier=;[^\\n]*Max-Age=0`, "i"));
  });
  it("the control goes to an address that names the result; the signed-out frame shows its fixed sentence and ignores any other value (round 6, M-1)", () => {
    expect(signOutAddress(SIGNED_OUT)).toBe("/?signout=done");
    expect(signOutAddress(DEVICE_SIGNED_OUT)).toBe("/?signout=device");
    expect(signOutAddress(NOT_CONFIRMED)).toBe("/?signout=unconfirmed");
    const notice = (v?: string) => /<p role="status"[^>]*>([^<]*)<\/p>/.exec(renderToStaticMarkup(SignInScreen({ signout: v })))?.[1] ?? null;
    expect(notice("device")).toBe(DEVICE_SIGNED_OUT);
    expect(notice("unconfirmed")).toBe(NOT_CONFIRMED);
    // a confirmed sign-out shows the same page as the home address alone
    expect(renderToStaticMarkup(SignInScreen({ signout: "done" }))).toBe(renderToStaticMarkup(SignInScreen({})));
    for (const v of [undefined, "", "done", "revoked", "<b>made-up</b>", "constructor", "__proto__", "Device"]) {
      expect(notice(v), String(v)).toBeNull();
      expect(signOutNotice(v)).toBeNull();
      if (v) expect(renderToStaticMarkup(SignInScreen({ signout: v }))).not.toContain(v.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
    }
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "page.tsx"), "utf8");
    expect(src).toMatch(/<Gate state="signed-out" signin=\{[^}]*\} signout=\{typeof signout === "string" \? signout : undefined\} \/>/);
  });
  it("the Apple shell knows each address of a sign-out", () => {
    const rules = readFileSync(join(__dirname, "..", "..", "apple", "Shell", "ShellRules.swift"), "utf8");
    const values = /static let values: Set<String> = \[([^\]]*)\]/.exec(rules)?.[1].match(/[a-z]+/g) ?? [];
    expect(values.map((v) => `/?signout=${v}`).sort()).toEqual([SIGNED_OUT, DEVICE_SIGNED_OUT, NOT_CONFIRMED].map(signOutAddress).sort());
  });
  it("a GET (a cross-site link or a prefetch) signs nobody out", async () => {
    expect(routes.GET).toBeUndefined();   // Next.js answers 405 for a method the route does not export
  });
  it("the sign-out control is a same-origin POST through the action hook (T-STATE02-02 review round 2)", () => {
    const html = renderToStaticMarkup(Shell({ children: null }));
    // the form is a fallback without the script; with the script, its submit goes through the hook (round 3, L-1)
    const form = /<form[^>]*>/.exec(html)?.[0] ?? "";
    expect(form).toContain(`method="post"`); expect(form).toContain(`action="/auth/signout"`); expect(form).toContain("data-sign-out");
    expect(html).not.toMatch(/<a[^>]*href="\/auth\/signout"/);
    const src = readFileSync(join(__dirname, "..", "..", "src", "ui", "SignOut.tsx"), "utf8");
    expect(src).toMatch(/const r = await send\(\{ url: "\/auth\/signout", body: \{\}, person \}\);[\s\S]*?const said = signOutSaid\(r\);\s*if \(said\) \{ if \(person\) \{ keptText\.drop\(person\); tellSignedOut\(person\); \} s\.say\(said\); window\.location\.assign\(signOutAddress\(said\)\); return; \}[^\n]*\n\s*s\.fail\(refusal\(r, "Not signed out: "\)\); setBusy\(false\);/);
    expect(src).toMatch(/onSubmit=\{\(e\) => \{ e\.preventDefault\(\); void signOut\(\); \}\}/);
    expect(src).toMatch(/const send = useIntentSend\(\); const s = useActionStatus\(\);/);
    expect(src).not.toMatch(/fetch\(/);
  });
});
