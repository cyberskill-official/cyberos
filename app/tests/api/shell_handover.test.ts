// T-APPS01-01 deciding evidence, server part (REQ-APP-03, AC-76; ADR-011 point 4; plan section 6 row 76; migration 0120). The real
// routes /auth/shell/start, /auth/callback, /auth/shell/finish and /auth/shell/exchange run with the real @/db/server cookie code;
// Supabase Auth (PKCE exchange, user, logout, the admin API's user read and one-time sign-in link, the link's verification) is the
// harness's fake, and the service role's rpc runs the real migrations on PGlite. Checked: the start cookie's attributes (HttpOnly,
// SameSite=Lax, 10 minutes); no code before the confirmation click; a code only for a same-origin click with the start's challenge
// and a session; the browser's sign-in ended at the click; the exchange's refusals (reuse, lapse after 60 seconds, wrong or missing
// verifier, unknown code, another site, maintenance) start no session and change nothing; a good exchange starts a session for that
// user only and changes no admission (a non-admitted account stays not admitted, as in the browser); the SQL's states and refusal
// words are the ones the module declares; nobody but the service role reaches the table or its functions.
// "No identity added" is shown here only as far as a fake can show it: the exchange makes exactly the admin user read, the one-time
// link (magiclink) and its verification, and no sign-up or identity call. Whether the real Auth server adds an identity when it
// verifies that link is unproven until the exchange runs against a real Auth server (PRG-2282, pending apps01-realauth).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { stringFromBase64URL } from "@supabase/ssr";
import { AUTH_COOKIE, FakeAuth, authEnv, boot, cookieHeader, serverMock, state } from "./_harness";
import { asRole, U } from "../db";

vi.mock("@/db/server", async (orig) => {
  const actual = await orig<typeof import("@/db/server")>();
  // the real supabase-js service client (its Auth admin calls reach the fake through fetch), its rpc on PGlite
  return { ...actual, transitionClient: () => Object.assign(actual.transitionClient(), { rpc: serverMock().transitionClient().rpc }) };
});
import { LAST_USE_COOKIE, signLastUse } from "@/db/server";
import { GET as signin } from "@/app/auth/signin/route";
import { GET as callback } from "@/app/auth/callback/route";
import { GET as start } from "@/app/auth/shell/start/route";
import { GET as finishPage, POST as confirm } from "@/app/auth/shell/finish/route";
import { POST as exchange } from "@/app/auth/shell/exchange/route";
import { SHELL_CHALLENGE_COOKIE, SHELL_CODE_SECONDS, SHELL_EXCHANGE_REFUSALS, SHELL_FINISH_REFUSALS, SHELL_HANDOVER_STATES, SHELL_REFUSAL_CODES, challengeOf, codeHash } from "@/domain/shellHandover";

const ORIGIN = "https://sdd.example.test";
const EMAIL: Record<string, string> = { [U.stephen]: "approver.synthetic@example.test", [U.demo]: "reviewer.synthetic@example.test", [U.pending]: "pending.synthetic@example.test" };
const VERIFIER = "v".repeat(43);
let CHALLENGE = "";

/** The harness's fake Auth plus what the exchange calls: the admin read of a user, the one-time sign-in link and its verification.
 *  Identities are kept per user; nothing here adds one, and the test reads them before and after through the admin read. */
class ShellAuth extends FakeAuth {
  identities = new Map<string, Array<{ provider: string; email: string }>>(Object.keys(EMAIL).map((id) => [id, [{ provider: "google", email: EMAIL[id] }]]));
  links = new Map<string, string>();   // hashed token → user id
  private seq = 0;
  private base: FakeAuth["fetch"] = (this as FakeAuth).fetch;   // the parent's handler, bound to this instance
  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
    const user = (id: string) => ({ id, aud: "authenticated", role: "authenticated", email: EMAIL[id], app_metadata: { provider: "google" }, user_metadata: {}, identities: this.identities.get(id), created_at: "2026-10-01T00:00:00Z" });
    const admin = /^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/.exec(url.pathname);
    if (admin && method === "GET") { this.calls.push(`GET /auth/v1/admin/users/:id`); return EMAIL[admin[1]] ? json(user(admin[1])) : json({ msg: "User not found" }, 404); }
    if (url.pathname === "/auth/v1/admin/generate_link" && method === "POST") {
      this.calls.push(`POST /auth/v1/admin/generate_link ${body.type}`);
      const id = Object.keys(EMAIL).find((k) => EMAIL[k] === body.email);
      if (!id || body.type !== "magiclink") return json({ msg: "not found" }, 404);
      const hashed = `h${++this.seq}`.padEnd(56, "0"); this.links.set(hashed, id);
      return json({ ...user(id), action_link: `${url.origin}/auth/v1/verify?token=${hashed}`, email_otp: "000000", hashed_token: hashed, redirect_to: "", verification_type: "magiclink" });
    }
    if (url.pathname === "/auth/v1/verify" && method === "POST") {
      this.calls.push(`POST /auth/v1/verify ${body.type}`);
      const id = this.links.get(body.token_hash);
      if (!id || body.type !== "magiclink") return json({ code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" }, 403);
      this.links.delete(body.token_hash);
      const s = this.issue(id, crypto.randomUUID());
      return json({ ...s, user: user(id) });
    }
    return this.base(input, init);
  };
}
let auth: ShellAuth;
beforeAll(async () => {
  authEnv(); process.env.GOOGLE_WORKSPACE_DOMAIN = "example.org"; process.env.ORGANIZATION_NAME = "Example Organization";
  await boot();
  await state.db!.exec(`insert into users (id, email) values ('${U.pending}', '${EMAIL[U.pending]}') on conflict (id) do nothing`);
  CHALLENGE = await challengeOf(VERIFIER);
});
beforeEach(() => { auth = new ShellAuth(); vi.stubGlobal("fetch", auth.fetch); });
afterAll(() => vi.unstubAllGlobals());

const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => state.db!.query<T>(sql, p).then((r) => r.rows);
const rows = () => q<{ code_hash: string; challenge: string; user_id: string; used_at: unknown; expires_at: Date; created_at: Date }>(`select * from shell_handovers order by created_at, id`);
function parseSetCookie(line: string) {
  const [pair, ...rest] = line.split(";").map((x) => x.trim()); const i = pair.indexOf("=");
  const attrs = new Map<string, string | true>();
  for (const a of rest) { const j = a.indexOf("="); attrs.set((j < 0 ? a : a.slice(0, j)).toLowerCase(), j < 0 ? true : a.slice(j + 1)); }
  return { name: pair.slice(0, i), value: decodeURIComponent(pair.slice(i + 1)), attrs };
}
const setCookies = (r: Response) => r.headers.getSetCookie().map(parseSetCookie);
const cookie = (r: Response, name: string) => setCookies(r).find((c) => c.name === name || c.name === `${name}.0`);
/** A browser session for `userId` within the idle bound, with the start's challenge cookie unless `challenge` is null. */
async function browser(userId: string, challenge: string | null = CHALLENGE) {
  const s = auth.issue(userId, crypto.randomUUID());
  const sid = JSON.parse(stringFromBase64URL(s.access_token.split(".")[1])).session_id as string;
  const cs = [{ name: AUTH_COOKIE, value: `base64-${Buffer.from(JSON.stringify(s)).toString("base64url")}` }, { name: LAST_USE_COOKIE, value: await signLastUse(sid, Date.now()) }];
  if (challenge) cs.push({ name: SHELL_CHALLENGE_COOKIE, value: challenge });
  return { sid, header: cookieHeader(cs) };
}
const page = (cookieHdr: string) => finishPage(new Request(`${ORIGIN}/auth/shell/finish`, { headers: { cookie: cookieHdr } }));
/** The click: it sends the person whom the page of this browser names, or `person`. */
const click = async (cookieHdr: string, origin: string | null = ORIGIN, person?: string | null) => {
  const named = person === undefined ? /name="person" value="([^"]+)"/.exec(await (await page(cookieHdr)).text())?.[1] : person;
  return confirm(new Request(`${ORIGIN}/auth/shell/finish`, { method: "POST", body: new URLSearchParams(named ? { person: named } : {}), headers: { cookie: cookieHdr, ...(origin ? { origin } : {}), "sec-fetch-site": origin === ORIGIN ? "same-origin" : "cross-site" } }));
};
const post = (fields: Record<string, string>, headers: Record<string, string> = {}) =>
  exchange(new Request(`${ORIGIN}/auth/shell/exchange`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(fields).toString() }));
/** A confirmed hand-over for `userId`: the code the shell receives. */
async function handedOver(userId: string, challenge = CHALLENGE) {
  const r = await click((await browser(userId, challenge)).header);
  expect(r.status).toBe(303);
  return new URL(r.headers.get("location")!).searchParams.get("code")!;
}
const identities = async (id: string) => (await (await auth.fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users/${id}`)).json()).identities;

describe("AC-76 /auth/shell/start", () => {
  it("keeps the challenge in an HttpOnly, SameSite=Lax cookie that lapses after 10 minutes (Secure off localhost) and runs the ordinary sign-in", async () => {
    for (const origin of [ORIGIN, "http://localhost:3000"]) {
      const r = await start(new Request(`${origin}/auth/shell/start?challenge=${CHALLENGE}`));
      expect(r.status).toBe(307);
      expect(r.headers.get("location")).toBe(`${origin}/auth/signin`);
      const c = cookie(r, SHELL_CHALLENGE_COOKIE)!;
      expect(c.value).toBe(CHALLENGE);
      expect(c.attrs.get("httponly")).toBe(true);
      expect(String(c.attrs.get("samesite")).toLowerCase()).toBe("lax");
      expect(c.attrs.get("max-age")).toBe("600");
      expect(c.attrs.get("path")).toBe("/");
      expect(c.attrs.get("secure")).toBe(origin === ORIGIN ? true : undefined);
    }
  });
  it("starts nothing without a well-formed challenge", async () => {
    for (const qs of ["", "?challenge=", "?challenge=short", `?challenge=${CHALLENGE}=`, `?challenge=${"+".repeat(43)}`]) {
      const r = await start(new Request(`${ORIGIN}/auth/shell/start${qs}`));
      expect(r.status, qs).toBe(422);
      expect(r.headers.getSetCookie()).toEqual([]);
    }
  });
});

describe("AC-76 the callback lands on the confirmation page only for a sign-in the shell started", () => {
  it("with the challenge cookie: /auth/shell/finish; without it: / as before", async () => {
    for (const withShell of [true, false]) {
      const verifier = setCookies(await signin(new Request(`${ORIGIN}/auth/signin`))).find((c) => c.name === `${AUTH_COOKIE}-code-verifier`)!;
      const cs = [{ name: verifier.name, value: verifier.value }, ...(withShell ? [{ name: SHELL_CHALLENGE_COOKIE, value: CHALLENGE }] : [])];
      const r = await callback(new Request(`${ORIGIN}/auth/callback?code=test-code`, { headers: { cookie: cookieHeader(cs) } }));
      expect(r.headers.get("location")).toBe(withShell ? `${ORIGIN}/auth/shell/finish` : `${ORIGIN}/`);
    }
  });
});

describe("AC-76 /auth/shell/finish: no code before the confirmation click", () => {
  it("the page names the account and the installation and issues nothing; every answer is no-store", async () => {
    const before = await rows();
    const r = await page((await browser(U.demo)).header);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const html = await r.text();
    expect(html).toContain(`Open SDD on this device as ${U.demo.slice(-4)}@example.org`);   // the fake Auth's /user email
    expect(html).toContain("Example Organization"); expect(html).toContain(ORIGIN);
    expect(html).toContain(`<form method="post" action="/auth/shell/finish">`);
    expect(html).not.toMatch(/cyberos-sdd:|code=/);
    expect(r.headers.get("location")).toBeNull();
    expect(await rows()).toEqual(before);
    // the once-only guard is the page's one inline script, under the request's CSP nonce (none without it)
    expect(html).not.toContain("<script");
    const n = "AAAAAAAAAAAAAAAAAAAAAA==";
    const withNonce = await (await finishPage(new Request(`${ORIGIN}/auth/shell/finish`, { headers: { cookie: (await browser(U.demo)).header, "content-security-policy": `script-src 'self' 'nonce-${n}'` } }))).text();
    expect([...withNonce.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1])).toEqual([` nonce="${n}"`]);
  });
  it("without the start's challenge, without a session, or a session past the idle bound: refused, nothing issued", async () => {
    const before = await rows();
    const noChallenge = await browser(U.demo, null);
    const idle = await browser(U.demo); const stale = idle.header.replace(/cyberos-last-use=[^;]+/, `cyberos-last-use=${encodeURIComponent(await signLastUse(idle.sid, Date.now() - 8 * 86_400_000))}`);
    for (const [hdr, code] of [[noChallenge.header, "not-started"], [cookieHeader([{ name: SHELL_CHALLENGE_COOKIE, value: CHALLENGE }]), "not-signed-in"], [stale, "not-signed-in"]] as const) {
      for (const r of [await page(hdr), await click(hdr)]) {
        expect(r.status).toBe(SHELL_FINISH_REFUSALS[code].status); expect(r.headers.get("location")).toBeNull(); expect(r.headers.get("cache-control")).toBe("no-store");
        expect(await r.text()).toContain(`data-refusal="${code}"`);   // the state as a code (DEC-248 (4))
        expect(cookie(r, SHELL_CHALLENGE_COOKIE)?.attrs.get("max-age")).toBe("0");   // a later ordinary sign-in lands as before
      }
    }
    expect(await rows()).toEqual(before);
  });
  it("a click posted from another site is refused before anything is read", async () => {
    const before = await rows(); const b = await browser(U.demo);
    for (const o of ["https://evil.example.test", "null"]) {
      const x = await click(b.header, o);
      expect(x.status).toBe(403); expect(await x.text()).toContain(`data-refusal="cross-site"`); expect(x.headers.getSetCookie()).toEqual([]);
    }
    expect(await rows()).toEqual(before);
  });
  it("a click for the account that the page named does nothing when another person signed in meanwhile, or when it names nobody", async () => {
    const before = await rows(); const b = await browser(U.demo);
    for (const named of [U.stephen, null]) {
      const x = await click(b.header, ORIGIN, named); expect(x.status).toBe(403); expect(await x.text()).toContain(`data-refusal="person-changed"`); expect(x.headers.get("location")).toBeNull(); expect(cookie(x, SHELL_CHALLENGE_COOKIE)?.attrs.get("max-age")).toBe("0");
    }
    expect(await rows()).toEqual(before); expect(auth.revoked.has(b.sid)).toBe(false);   // the session of the other person goes on
  });
  it("the click issues one code bound to the challenge (60 seconds), ends the browser's sign-in, and redirects only to the fixed scheme", async () => {
    const before = await rows(); const b = await browser(U.demo);
    const r = await click(b.header);
    expect(r.status).toBe(303);
    const loc = new URL(r.headers.get("location")!);
    expect(`${loc.protocol}//${loc.host}${loc.pathname}`).toBe("cyberos-sdd://signed-in");
    const code = loc.searchParams.get("code")!;
    expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const added = (await rows()).slice(before.length);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ code_hash: await codeHash(code), challenge: CHALLENGE, user_id: U.demo, used_at: null });
    expect(added[0].code_hash).not.toContain(code);
    expect(new Date(added[0].expires_at).getTime() - new Date(added[0].created_at).getTime()).toBe(60_000);
    expect(auth.revoked.has(b.sid)).toBe(true);   // the browser's session is ended at Auth
    for (const n of [AUTH_COOKIE, LAST_USE_COOKIE, SHELL_CHALLENGE_COOKIE]) expect(cookie(r, n)?.attrs.get("max-age"), n).toBe("0");
  });
});

describe("AC-76 /auth/shell/exchange", () => {
  it("code and verifier: a session for that user (cookies of REQ-SEC-01, redirect to /), the code marked used, no identity added", async () => {
    const code = await handedOver(U.demo);
    const before = await identities(U.demo);
    const r = await post({ code, verifier: VERIFIER });
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`${ORIGIN}/`);
    const s = cookie(r, AUTH_COOKIE)!;
    expect(JSON.parse(stringFromBase64URL(s.value.replace(/^base64-/, ""))).user.id).toBe(U.demo);
    expect(s.attrs.get("httponly")).toBe(true); expect(s.attrs.get("secure")).toBe(true);
    expect(cookie(r, LAST_USE_COOKIE)?.value).toMatch(/^v1\./);
    const h = await codeHash(code);
    expect((await rows()).find((x) => x.code_hash === h)?.used_at).not.toBeNull();
    expect(await identities(U.demo)).toEqual(before);
    expect(auth.calls.filter((c) => /admin|verify|signup|identit/.test(c))).toEqual(["GET /auth/v1/admin/users/:id", "GET /auth/v1/admin/users/:id", "POST /auth/v1/admin/generate_link magiclink", "POST /auth/v1/verify magiclink", "GET /auth/v1/admin/users/:id"]);
  });

  const refused = async (fields: Record<string, string>, reason: string, headers: Record<string, string> = {}) => {
    const before = await rows(); const calls = auth.calls.length;
    const r = await post(fields, headers);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`${ORIGIN}/?signin=shell-${reason}`);
    expect(setCookies(r).filter((c) => c.value !== "")).toEqual([]);   // no session
    expect(auth.calls.slice(calls).filter((c) => /admin|verify/.test(c))).toEqual([]);
    expect(await rows()).toEqual(before);   // nothing changed
  };
  it("a code used twice is refused and starts no session", async () => {
    const code = await handedOver(U.demo);
    expect((await post({ code, verifier: VERIFIER })).headers.get("location")).toBe(`${ORIGIN}/`);
    await refused({ code, verifier: VERIFIER }, "used");
  });
  it("no GOD act changes the person of an open handover or opens a used one: the exchange starts the session of the person whom the row names (REQ-GOD-05; migration god_kind_guards)", async () => {
    await q(`select grant_god($1, $2, $3)`, [U.demo, U.stephen, crypto.randomUUID()]);
    try {
      const code = await handedOver(U.demo); const [{ id }] = await q<{ id: string }>(`select id from shell_handovers where code_hash = $1`, [await codeHash(code)]);
      const act = async (fields: object) => {
        const [{ sha }] = await q<{ sha: string }>(`select god_subject_sha256('shell_handovers', $1) as sha`, [id]);
        const [{ p }] = await q<{ p: { act_id: string; statement_sha256: string } }>(`select propose_god_act('god_change', $1, 'shell_handovers', $2, $3, $4, null, null, $5, $6) as p`,
          [JSON.stringify(["C-26", "god:not_owner"]), id, sha, JSON.stringify({ p_fields: fields }), U.demo, crypto.randomUUID()]);
        return q(`select approve_god_act($1, $2, $3, $4)`, [p.act_id, p.statement_sha256, U.demo, crypto.randomUUID()]);
      };
      for (const user_id of [U.stephen, U.outsider]) await expect(act({ user_id })).rejects.toThrow(/core:invariant/);
      const r = await post({ code, verifier: VERIFIER }); expect(r.headers.get("location")).toBe(`${ORIGIN}/`);
      expect(JSON.parse(stringFromBase64URL(cookie(r, AUTH_COOKIE)!.value.replace(/^base64-/, ""))).user.id).toBe(U.demo);
      await expect(act({ used_at: null })).rejects.toThrow(/core:invariant/); await refused({ code, verifier: VERIFIER }, "used");
    } finally { await q(`select revoke_god($1, $2, $3)`, [U.demo, U.stephen, crypto.randomUUID()]); }
  });
  it("a code after 60 seconds is refused", async () => {
    const code = await handedOver(U.demo);
    await q(`update shell_handovers set created_at = created_at - interval '61 seconds', expires_at = expires_at - interval '61 seconds' where code_hash = $1`, [await codeHash(code)]);
    await refused({ code, verifier: VERIFIER }, "lapsed");
  });
  it("a wrong or missing verifier is refused and leaves the code usable by the shell that holds the verifier", async () => {
    const code = await handedOver(U.demo);
    await refused({ code, verifier: "w".repeat(43) }, "verifier");
    await refused({ code }, "verifier");
    await refused({ code, verifier: "short" }, "verifier");
    expect((await post({ code, verifier: VERIFIER })).headers.get("location")).toBe(`${ORIGIN}/`);
  });
  it("an unknown or malformed code is refused", async () => {
    await refused({ code: "u".repeat(43), verifier: VERIFIER }, "unknown");
    await refused({ code: "nope", verifier: VERIFIER }, "unknown");
    await refused({ verifier: VERIFIER }, "unknown");
  });
  it("during maintenance the confirmation and the exchange refuse with the code maintenance and change nothing", async () => {
    const code = await handedOver(U.demo);
    await q(`select set_maintenance(true, 'restore drill', $1, gen_random_uuid())`, [U.stephen]);
    try {
      const before = await rows();
      const r = await click((await browser(U.demo)).header);
      expect(r.status).toBe(503); expect(await r.text()).toContain(`data-refusal="maintenance"`);
      expect(await rows()).toEqual(before);
      await refused({ code, verifier: VERIFIER }, "maintenance");
    } finally { await q(`select set_maintenance(false, null, $1, gen_random_uuid())`, [U.stephen]); }
  });
  it("a post from another site is refused before the code is read", async () => {
    const code = await handedOver(U.demo);
    const before = await rows();
    for (const h of [{ origin: "https://evil.example.test" }, { "sec-fetch-site": "cross-site" }, { origin: "null" }, { origin: "null", "sec-fetch-site": "cross-site" },
      { origin: "null", "sec-fetch-site": "same-site" }, { origin: ORIGIN, "sec-fetch-site": "cross-site" }] as Array<Record<string, string>>)
      expect((await post({ code, verifier: VERIFIER }, h).then((r) => r.status)), JSON.stringify(h)).toBe(403);
    expect(await rows()).toEqual(before);
  });
  it("the shell's own load is let through: Origin null with Sec-Fetch-Site none (what WKWebView sends), or the installation's origin", async () => {
    for (const h of [{ origin: "null", "sec-fetch-site": "none" }, { origin: ORIGIN, "sec-fetch-site": "same-origin" }] as Array<Record<string, string>>) {
      const code = await handedOver(U.demo);
      expect((await post({ code, verifier: VERIFIER }, h)).headers.get("location"), JSON.stringify(h)).toBe(`${ORIGIN}/`);
    }
  });
  it("a non-admitted account gets the browser's answer: the session starts, admission and memberships are unchanged", async () => {
    const world = async () => ({ users: await q(`select id, admitted_at, admitted_by from users order by id`), memberships: await q(`select * from memberships order by id`) });
    const before = await world();
    const code = await handedOver(U.pending);
    const r = await post({ code, verifier: VERIFIER });
    expect(r.headers.get("location")).toBe(`${ORIGIN}/`);
    expect(JSON.parse(stringFromBase64URL(cookie(r, AUTH_COOKIE)!.value.replace(/^base64-/, ""))).user.id).toBe(U.pending);
    expect(await world()).toEqual(before);
    expect((await q<{ admitted_at: unknown }>(`select admitted_at from users where id = $1`, [U.pending]))[0].admitted_at).toBeNull();
  });
});

describe("AC-76 the declared states and refusals, and the privileges (ADR-008)", () => {
  it("the sign-in screen shows each exchange refusal's sentence with its code; an unknown value shows nothing", async () => {
    const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };   // as tests/result_file.test.ts
    const { SignInScreen } = await import("@/ui/Shell");
    for (const [k, v] of Object.entries(SHELL_EXCHANGE_REFUSALS)) {
      const html = renderToStaticMarkup(SignInScreen({ signin: `shell-${k}` }));
      expect(html).toContain(`data-refusal="shell-${k}"`); expect(html).toContain(`(code: shell-${k})`);
      expect(html).toContain(v.replace(/'/g, "&#x27;"));
    }
    expect(renderToStaticMarkup(SignInScreen({ signin: "shell-<b>made-up" }))).not.toContain("role=\"alert\"");
    // a key of Object.prototype is not a reason: nothing renders, and nothing throws (review round 7)
    for (const k of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      const html = renderToStaticMarkup(SignInScreen({ signin: k }));
      expect(html, k).not.toContain("role=\"alert\""); expect(html, k).not.toContain(k);
    }
  });
  it("the SQL states and refusal words are the module's", async () => {
    const states = await q<{ s: string }>(`select shell_handover_state(u, e) as s from (values (now(), now() + interval '1 minute'), (null, now() - interval '1 second'), (null, now() + interval '1 minute')) v(u, e)`);
    expect(states.map((r) => r.s)).toEqual(["used", "lapsed", "open"]);
    expect([...SHELL_HANDOVER_STATES].sort()).toEqual(["lapsed", "open", "used"]);
    const words = async (fn: string) => [...(await q<{ d: string }>(`select pg_get_functiondef('${fn}'::regprocedure) as d`))[0].d.matchAll(/'reason', '([a-z:_-]+)'/g)].map((m) => m[1]);
    const take = await words("shell_handover_take(text,text)"); const issue = await words("shell_handover_issue(uuid,text,text)");
    // each refusal answers its code (T-GOD02-04c, DEC-403); SHELL_REFUSAL_CODES gives the screen's word for each
    expect(take).toEqual(["core:handover_unknown", "core:handover_verifier"]); expect(issue).toEqual(["core:user_row_missing"]);
    expect(Object.keys(SHELL_REFUSAL_CODES).sort()).toEqual([...take, "core:handover_used", "core:handover_expired"].sort());
    for (const w of Object.values(SHELL_REFUSAL_CODES)) expect(Object.keys(SHELL_EXCHANGE_REFUSALS), w).toContain(w);
    expect(Object.keys(SHELL_FINISH_REFUSALS)).toContain("no-user-row");
  });
  it("the life of a code is one value: the SQL sets it and the refusal names it (state audit L-3)", async () => {
    const def = (await q<{ d: string }>(`select pg_get_functiondef('shell_handover_issue(uuid,text,text)'::regprocedure) as d`))[0].d;
    expect([...def.matchAll(/now\(\) \+ interval '([^']+)'/g)].map((m) => m[1])).toEqual([`${SHELL_CODE_SECONDS} seconds`]);
    expect(SHELL_EXCHANGE_REFUSALS.lapsed).toContain(`lapsed after ${SHELL_CODE_SECONDS} seconds`);
  });
  it("anon and authenticated reach neither the table nor the functions", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await expect(asRole(state.db!, role, () => state.db!.query(`select * from shell_handovers`), { sub: U.demo })).rejects.toThrow(/permission denied/);
      for (const call of [`select shell_handover_issue('${U.demo}', '${CHALLENGE}', '${"0".repeat(64)}')`, `select shell_handover_take('${"0".repeat(64)}', '${CHALLENGE}')`, `select shell_handover_state(null, now())`])
        await expect(asRole(state.db!, role, () => state.db!.query(call), { sub: U.demo }), `${role}: ${call}`).rejects.toThrow(/permission denied/);
    }
  });
});
