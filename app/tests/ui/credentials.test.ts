// T-CH01-02 deciding evidence (plan §6 row CH-01: revocation, expiry and re-pairing; spec §27 REQ-CH-03, REQ-CH-06, REQ-CH-08;
// ADR-017 points 2, 4 and 5): the person approves a CLI pairing on /connect/cli in the browser session; /connect/authorize gives
// the CLI's loopback address a one-time code and refuses any bearer; /connect/token exchanges the code and the PKCE verifier for
// the credential once, in the form of RFC 6749; the person's list on /connect and S's list on the Organization screen show each
// credential's device, times and state from the server, never the credential; the person and S revoke from them, and the
// credential is refused at its next request; an expired credential and a replaced one read as such. Security-sensitive (key
// handling, sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
import { CHANNEL_CODES } from "@/domain/channels";
import { CLI_CLIENT_ID, isLoopbackRedirect, pairingRequestOf, secretDigest, STATE_MAX } from "@/domain/pairing";
import { isApprovalRoute } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { POST as authorize } from "@/app/connect/authorize/route";
import { POST as token } from "@/app/connect/token/route";
import { DELETE as revoke } from "@/app/connect/credentials/[credentialId]/route";
import { GET as turn } from "@/app/api/v1/me/turn/route";
import ConnectPage from "@/app/connect/page";
import PairCliPage from "@/app/connect/cli/page";
import ConnectMcpPage from "@/app/connect/mcp/page";
import AdminPage from "@/app/admin/page";
import { ApprovePairing, RevokeCredential } from "@/app/connect/ConnectActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const BASE = "http://test.local";
const REDIRECT = "http://127.0.0.1:53682/callback";
const challengeOf = (verifier: string) => createHash("sha256").update(verifier, "utf8").digest("base64url");
const page = async (p: Promise<ReactElement> | ReactElement) => renderToStaticMarkup(await p);

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${BASE}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const form = (path: string, fields: Record<string, string>, headers: Record<string, string> = {}) =>
  new Request(`${BASE}${path}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(fields).toString() });
const withBearer = (credential: string, path = "/api/v1/me/turn", method = "GET") =>
  new Request(`${BASE}${path}`, { method, headers: { authorization: `Bearer ${credential}` } });

/** The approval in `person`'s browser session, as /connect/cli sends it. */
async function approve(person: string, o: { device?: string; verifier?: string; state?: string } = {}) {
  const verifier = o.verifier ?? randomBytes(32).toString("base64url");
  as(person);
  const r = await res(authorize(post("/connect/authorize", { clientId: CLI_CLIENT_ID, redirectUri: REDIRECT, codeChallenge: challengeOf(verifier),
    codeChallengeMethod: "S256", state: o.state ?? "st-1", person, deviceLabel: o.device ?? "laptop", requestId: randomUUID() })));
  as(U.stephen);
  return { r, verifier };
}
/** The CLI's exchange at the token endpoint, with no session. */
async function exchange(fields: Record<string, string>, headers: Record<string, string> = {}) {
  as(null);
  try {
    const x = await token(form("/connect/token", fields, headers));
    return { status: x.status, body: await x.json(), cache: x.headers.get("cache-control") };
  } finally { as(U.stephen); }
}
async function pair(person: string, device = "laptop") {
  const { r, verifier } = await approve(person, { device });
  const code = new URL(r.body.redirect).searchParams.get("code")!;
  const t = await exchange({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT });
  expect(t.status).toBe(200);
  return { credential: t.body.access_token as string, id: t.body.credential_id as string };
}
async function asBearer(credential: string, call: () => Promise<Response>) { as(null); try { return await res(call()); } finally { as(U.stephen); } }

beforeAll(boot);

describe("the authorization-code endpoint: the approval in the person's session (ADR-017 points 2, 4 and 5)", () => {
  it("answers the loopback address with a one-time code and the client's state; the database keeps only the code's hash", async () => {
    const { r } = await approve(U.demo, { state: "abc-123" });
    expect(r.status).toBe(200);
    const to = new URL(r.body.redirect);
    expect(`${to.origin}${to.pathname}`).toBe(REDIRECT);
    expect(to.searchParams.get("state")).toBe("abc-123");
    const code = to.searchParams.get("code")!;
    expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await q<{ code_sha256: string; user_id: string; source: string; client: string }>(`select code_sha256, user_id, source, client from pairing_authorizations where code_sha256 = $1`, [secretDigest(code)]);
    expect(rows).toEqual([{ code_sha256: secretDigest(code), user_id: U.demo, source: "cli", client: CLI_CLIENT_ID }]);
    expect(JSON.stringify(await q(`select to_jsonb(p) as p from pairing_authorizations p`))).not.toContain(code);
  });
  it("is an approval route: any bearer is refused 403 channel:approval_needs_session, and a signed-out request 401", async () => {
    expect(isApprovalRoute("POST", "/connect/authorize")).toBe(true);
    const { credential } = await pair(U.demo, "approver test");
    const r = await asBearer(credential, () => authorize(post("/connect/authorize", { clientId: CLI_CLIENT_ID }, { authorization: `Bearer ${credential}` })));
    expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    as(null);
    const anon = await res(authorize(post("/connect/authorize", { clientId: CLI_CLIENT_ID })));
    as(U.stephen);
    expect(anon.status).toBe(401);
  });
  it("refuses a request that is not the CLI's, a redirect that is not loopback, a challenge that is not S256 and an empty device name, 422", async () => {
    const good = { clientId: CLI_CLIENT_ID, redirectUri: REDIRECT, codeChallenge: challengeOf("v".repeat(43)), codeChallengeMethod: "S256", state: "s", person: U.demo, deviceLabel: "laptop" };
    as(U.demo);
    for (const change of [{ clientId: "other" }, { redirectUri: "https://evil.example/cb" }, { redirectUri: "http://127.0.0.1/cb" },
      { codeChallengeMethod: "plain" }, { codeChallenge: "short" }, { deviceLabel: " " }, { state: 7 }, { state: "x".repeat(501) }]) {
      const r = await res(authorize(post("/connect/authorize", { ...good, ...change, requestId: randomUUID() })));
      expect([r.status, r.body.reason], JSON.stringify(change)).toEqual([422, "core:input_shape"]);
    }
    as(U.stephen);
  });
  it("a loopback redirect is http on 127.0.0.1 or [::1] with a port, and nothing else: not localhost, a name (RFC 8252 section 8.3)", () => {
    for (const ok of ["http://127.0.0.1:1/x", "http://[::1]:5000/cb"]) expect(isLoopbackRedirect(ok), ok).toBe(true);
    for (const no of ["http://localhost:8080/", "https://127.0.0.1:1/x", "http://127.0.0.1/x", "http://example.com:80/", "http://u:p@127.0.0.1:1/", "http://127.0.0.1:1/#f", "nonsense"])
      expect(isLoopbackRedirect(no), no).toBe(false);
  });
});

describe("the token endpoint: the code and the verifier for the credential, once (RFC 6749 section 4.1.3, RFC 7636)", () => {
  it("answers a cyos_pat_ credential as the access token, never cached; it signs its person in; the code is used up", async () => {
    const { r, verifier } = await approve(U.demo, { device: "token test" });
    const code = new URL(r.body.redirect).searchParams.get("code")!;
    const fields = { grant_type: "authorization_code", code, code_verifier: verifier, client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT };
    const t = await exchange(fields);
    expect(t.status).toBe(200);
    expect(t.cache).toBe("no-store");
    expect(t.body.token_type).toBe("Bearer");
    expect(t.body.access_token).toMatch(/^cyos_pat_[A-Za-z0-9_-]{43}$/);
    expect(t.body.expires_in).toBeGreaterThan(89 * 86400);
    expect(t.body.expires_in).toBeLessThanOrEqual(90 * 86400);
    expect((await asBearer(t.body.access_token, () => turn(withBearer(t.body.access_token)))).status).toBe(200);
    const again = await exchange(fields);
    expect([again.status, again.body.error, again.body.error_description]).toEqual([400, "invalid_grant", `[channel:credential_invalid] ${CHANNEL_CODES.credential_invalid.sentence} ${CHANNEL_CODES.credential_invalid.clears}`]);
    expect(JSON.stringify(again.body)).not.toContain(t.body.access_token);
  });
  it("a wrong verifier, client or redirect address is invalid_grant and uses the code up; JSON is accepted too", async () => {
    for (const change of [{ code_verifier: "w".repeat(43) }, { client_id: "another" }, { redirect_uri: "http://127.0.0.1:1/other" }]) {
      const { r, verifier } = await approve(U.demo, { device: "bad exchange" });
      const code = new URL(r.body.redirect).searchParams.get("code")!;
      const fields = { grant_type: "authorization_code", code, code_verifier: verifier, client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT };
      const bad = await exchange({ ...fields, ...change });
      expect([bad.status, bad.body.error], JSON.stringify(change)).toEqual([400, "invalid_grant"]);
      const good = await exchange(fields);
      expect(good.body.error, "the code was used up").toBe("invalid_grant");
    }
    const { r, verifier } = await approve(U.demo, { device: "json exchange" });
    as(null);
    const x = await token(post("/connect/token", { grant_type: "authorization_code", code: new URL(r.body.redirect).searchParams.get("code"), code_verifier: verifier, client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT }));
    as(U.stephen);
    expect(x.status).toBe(200);
  });
  it("another grant type is unsupported_grant_type, a missing field invalid_request; a bearer on the endpoint plays no part", async () => {
    expect((await exchange({ grant_type: "refresh_token", refresh_token: "x" })).body.error).toBe("unsupported_grant_type");
    expect((await exchange({ grant_type: "authorization_code", code: "x" })).body.error).toBe("invalid_request");
    const { credential } = await pair(U.demo, "bearer on token");
    const { r, verifier } = await approve(U.demo, { device: "bearer on token 2" });
    const t = await exchange({ grant_type: "authorization_code", code: new URL(r.body.redirect).searchParams.get("code")!, code_verifier: verifier,
      client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT }, { authorization: `Bearer ${credential}` });
    expect(t.status).toBe(200);
  });
});

describe("the lists and the revocation (REQ-CH-03: the person and S revoke; S sees every credential by person and device)", () => {
  it("the person's list shows each credential's device, times and state from the server, never the credential or its hash", async () => {
    const { credential, id } = await pair(U.demo, "list desk");
    as(U.demo);
    const html = await page((ConnectPage as () => Promise<ReactElement>)());
    as(U.stephen);
    const item = html.slice(html.indexOf("<strong>list desk</strong>") - 40, html.indexOf("</li>", html.indexOf("<strong>list desk</strong>")));
    expect(item).toContain('data-credential-state="valid"');
    expect(item).toMatch(/through the CLI.*valid.*paired .*, expires .*, never used/);
    expect(item).toContain("Revoke the credential of list desk");
    expect(html).not.toContain(credential);
    expect(html).not.toContain(secretDigest(credential));
    const own = (await q<{ r: Array<Record<string, unknown>> }>(`select my_paired_credentials($1) as r`, [U.demo]))[0].r;
    expect(own.find((c) => c.id === id)).toMatchObject({ device_label: "list desk", source: "cli", state: "valid" });
    expect(JSON.stringify(own)).not.toMatch(/hash|[0-9a-f]{64}/);
    expect((await q<{ r: unknown[] }>(`select my_paired_credentials($1) as r`, [U.outsider]))[0].r.every((c) => (c as { id: string }).id !== id)).toBe(true);
  });
  it("the person revokes their own from the list's route; its next request is refused; another person is answered not found", async () => {
    const { credential, id } = await pair(U.demo, "revoke me");
    as(U.outsider);
    const other = await res(revoke(new Request(`${BASE}/connect/credentials/${id}?requestId=${randomUUID()}`, { method: "DELETE" }), ctx({ credentialId: id })));
    expect(other.status).toBe(404);
    as(U.demo);
    const own = await res(revoke(new Request(`${BASE}/connect/credentials/${id}?requestId=${randomUUID()}`, { method: "DELETE" }), ctx({ credentialId: id })));
    as(U.stephen);
    expect([own.status, own.body.status]).toEqual([200, "revoked"]);
    const next = await asBearer(credential, () => turn(withBearer(credential)));
    expect([next.status, next.body.reason]).toEqual([401, "channel:credential_invalid"]);
    as(U.demo);
    const html = await page((ConnectPage as () => Promise<ReactElement>)());
    as(U.stephen);
    const at = html.indexOf("<strong>revoke me</strong>");
    expect(html.slice(at - 40, html.indexOf("</li>", at))).toMatch(/data-credential-state="revoked".*revoked .* by reviewer\.synthetic@example\.test/);
    expect(html.slice(at, html.indexOf("</li>", at))).not.toContain("Revoke the credential");
  });
  it("a credential can revoke itself through the route (the CLI's logout)", async () => {
    const { credential, id } = await pair(U.demo, "self revoke");
    const r = await asBearer(credential, () => revoke(new Request(`${BASE}/connect/credentials/${id}?requestId=${randomUUID()}`,
      { method: "DELETE", headers: { authorization: `Bearer ${credential}` } }), ctx({ credentialId: id })));
    expect([r.status, r.body.status]).toEqual([200, "revoked"]);
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(401);
  });
  it("a bearer revokes only the credential that signs the request: not another of the same person, not another person's, not S's", async () => {
    const a = await pair(U.demo, "bearer a"), b = await pair(U.demo, "bearer b"), s = await pair(U.stephen, "bearer s");
    const del = (signer: string, id: string) => asBearer(signer, () => revoke(new Request(`${BASE}/connect/credentials/${id}?requestId=${randomUUID()}`,
      { method: "DELETE", headers: { authorization: `Bearer ${signer}` } }), ctx({ credentialId: id })));
    for (const [signer, target] of [[a.credential, b.id], [a.credential, s.id], [s.credential, a.id]] as const) {
      const r = await del(signer, target);
      expect([r.status, r.body.reason, r.body.message]).toEqual([403, "channel:credential_not_self", `[channel:credential_not_self] ${CHANNEL_CODES.credential_not_self.sentence}`]);
    }
    for (const c of [a, b, s]) expect((await asBearer(c.credential, () => turn(withBearer(c.credential)))).status).toBe(200);   // nothing was revoked
    // the browser session keeps the rules of 0173: S revokes the member's credential there
    as(U.stephen);
    expect((await res(revoke(new Request(`${BASE}/connect/credentials/${b.id}?requestId=${randomUUID()}`, { method: "DELETE" }), ctx({ credentialId: b.id })))).status).toBe(200);
  });
  it("the approval counts only for the person whom the page showed: for another person, or with nobody named, it makes no code", async () => {
    const body = { clientId: CLI_CLIENT_ID, redirectUri: REDIRECT, codeChallenge: challengeOf("p".repeat(43)), codeChallengeMethod: "S256", state: "s", deviceLabel: "laptop" };
    for (const [shown, now] of [[U.demo, U.stephen], [U.stephen, U.demo]]) {
      as(now); const r = await res(authorize(post("/connect/authorize", { ...body, person: shown, requestId: randomUUID() })));
      expect([r.status, r.body.reason, r.body.clears, r.body.redirect]).toEqual([403, "channel:person_changed", CHANNEL_CODES.person_changed.clears, undefined]);
    }
    as(U.demo); const none = await res(authorize(post("/connect/authorize", { ...body, requestId: randomUUID() }))); as(U.stephen); expect([none.status, none.body.redirect]).toEqual([422, undefined]);
  });
  it("a replayed approval (the same request id) is refused 409 with no redirect: a code the database does not hold is never shown", async () => {
    const requestId = randomUUID();
    const body = { clientId: CLI_CLIENT_ID, redirectUri: REDIRECT, codeChallenge: challengeOf(randomBytes(32).toString("base64url")), codeChallengeMethod: "S256",
      state: "st-r", person: U.demo, deviceLabel: "replay", requestId };
    as(U.demo);
    const first = await res(authorize(post("/connect/authorize", body)));
    const again = await res(authorize(post("/connect/authorize", body)));
    as(U.stephen);
    expect(first.status).toBe(200);
    expect(again.status).toBe(409);
    expect(again.body.redirect).toBeUndefined();
  });
  it("the token endpoint answers in the form of RFC 6749: 503 temporarily_unavailable in a maintenance window, 500 server_error for a fault", async () => {
    const { r, verifier } = await approve(U.demo, { device: "window" });
    const code = new URL(r.body.redirect).searchParams.get("code")!;
    const fields = { grant_type: "authorization_code", code, code_verifier: verifier, client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT };
    await state.db!.query(`select set_maintenance(true, 'token test', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      const t = await exchange(fields);
      expect([t.status, t.body.error, t.cache]).toEqual([503, "temporarily_unavailable", "no-store"]);
    } finally { await state.db!.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]); }
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await state.db!.query(`alter function redeem_pairing_code(text, text, text, text, text) rename to redeem_pairing_code_hidden`);
    try {
      const t = await exchange(fields);
      expect([t.status, t.body.error]).toEqual([500, "server_error"]);
      for (const c of errors.mock.calls) expect(JSON.stringify(c)).not.toContain(code);
    } finally {
      await state.db!.query(`alter function redeem_pairing_code_hidden(text, text, text, text, text) rename to redeem_pairing_code`);
      errors.mockRestore();
    }
  });
  it("S sees every credential by person and device on the Organization screen and revokes one; a member is refused the list", async () => {
    const { credential, id } = await pair(U.demo, "s list");
    as(U.stephen);
    const html = await page((AdminPage as unknown as () => Promise<ReactElement>)());
    const section = html.slice(html.indexOf('id="paired-credentials"'), html.indexOf('id="owner-handover"'));
    expect(section).toMatch(/reviewer\.synthetic@example\.test: <strong>s list<\/strong>/);
    expect(section).toContain("Revoke the credential of s list of reviewer.synthetic@example.test");
    expect(section).not.toContain(credential);
    await expect(q(`select paired_credentials_admin_view($1)`, [U.demo])).rejects.toThrow(/ERR_FORBIDDEN: \[core:not_owner\]/);
    const r = await res(revoke(new Request(`${BASE}/connect/credentials/${id}?requestId=${randomUUID()}`, { method: "DELETE" }), ctx({ credentialId: id })));
    expect([r.status, r.body.status]).toEqual([200, "revoked"]);
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(401);
    const all = (await q<{ r: Array<Record<string, unknown>> }>(`select paired_credentials_admin_view($1) as r`, [U.stephen]))[0].r;
    expect(all.find((c) => c.id === id)).toMatchObject({ email: "reviewer.synthetic@example.test", device_label: "s list", state: "revoked", revoked_by_email: "approver.synthetic@example.test" });
  });
  it("an expired credential is refused and listed as expired; pairing the device again replaces the earlier one", async () => {
    const old = await pair(U.demo, "expiry desk");
    await q(`update paired_credentials set created_at = now() - interval '91 days', expires_at = now() - interval '1 day' where id = $1`, [old.id]);
    expect((await asBearer(old.credential, () => turn(withBearer(old.credential)))).status).toBe(401);
    const own = (await q<{ r: Array<Record<string, unknown>> }>(`select my_paired_credentials($1) as r`, [U.demo]))[0].r;
    expect(own.find((c) => c.id === old.id)?.state).toBe("expired");
    const first = await pair(U.demo, "re-pair desk"), second = await pair(U.demo, "re-pair desk");
    expect((await asBearer(first.credential, () => turn(withBearer(first.credential)))).status).toBe(401);
    expect((await asBearer(second.credential, () => turn(withBearer(second.credential)))).status).toBe(200);
    const after = (await q<{ r: Array<Record<string, unknown>> }>(`select my_paired_credentials($1) as r`, [U.demo]))[0].r;
    expect([after.find((c) => c.id === first.id)?.state, after.find((c) => c.id === second.id)?.state]).toEqual(["revoked", "valid"]);
  });
});

describe("the approval screen /connect/cli (ADR-017 point 5)", () => {
  const good = { client_id: CLI_CLIENT_ID, redirect_uri: REDIRECT, code_challenge: challengeOf("v".repeat(43)), code_challenge_method: "S256", state: "s1", device: "work laptop" };
  it("shows the device and where the code goes, with the approval as the primary action", async () => {
    as(U.demo);
    const html = await page(PairCliPage({ searchParams: Promise.resolve(good) }));
    as(U.stephen);
    expect(html).toContain("Device: <strong>work laptop</strong>");
    expect(html).toContain("<code>127.0.0.1:53682</code>");
    expect(html).toMatch(/data-primary-action[^>]*>Approve the pairing of work laptop/);
  });
  it("a request the route would refuse shows why and offers no approval; a signed-out person gets the sign-in screen", async () => {
    as(U.demo);
    const html = await page(PairCliPage({ searchParams: Promise.resolve({ ...good, redirect_uri: "https://evil.example/cb" }) }));
    expect(html).toContain('data-refusal="pairing_request_invalid"');
    expect(html).not.toContain("Approve the pairing");
    as(null);
    // signed out: the reason of a failed sign-in and the request that waits; no request, no word of a device (review L-2)
    for (const Page of [PairCliPage, ConnectMcpPage]) {
      const again = await page(Page({ searchParams: Promise.resolve({ ...good, signin: "wrong-domain" }) }));
      expect(again).toContain("not in this organization&#x27;s domain"); expect(again).toContain('data-waiting-request="kept"'); expect(again).toContain('href="/auth/signin?connect=');
      const none = await page(Page({ searchParams: Promise.resolve({}) }));
      expect(none).toContain('href="/auth/signin"'); expect(none).not.toContain("data-waiting-request");
    }
    as(U.stephen);
    expect(pairingRequestOf({ ...good, device: undefined })).toMatchObject({ deviceLabel: "CLI" });
  });
  it("names the valid credential that the approval replaces, before the approval (REQ-CH-03; T-CH01-06, audit CH-7)", async () => {
    const device = `desk ${randomUUID().slice(0, 8)}`, show = async (over: Record<string, string> = {}) => {
      as(U.demo);
      try { return await page(PairCliPage({ searchParams: Promise.resolve({ ...good, device, ...over }) })); } finally { as(U.stephen); }
    };
    expect(await show()).not.toContain("data-replaces");
    const { id } = await pair(U.demo, device);
    const html = await show({ device: ` ${device} ` });
    expect(html).toContain(`data-replaces="${device}"`);
    expect(html).toContain("the new credential replaces it, and the earlier one is revoked. If that device is another computer, give another name to keep both.");
    expect(html.indexOf("data-replaces")).toBeLessThan(html.indexOf("data-primary-action"));
    // only a credential of the CLI ends: a client of remote MCP with the same label stays
    await q(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, $2, 'remote_mcp', $3, now() + interval '1 day')`, [U.demo, `${device} mcp`, randomUUID().replaceAll("-", "").repeat(2)]);
    expect(await show({ device: `${device} mcp` })).not.toContain("data-replaces");
    // another name, another person's device of the same name and a credential that ended are not named
    expect(await show({ device: `${device} 2` })).not.toContain("data-replaces");
    const others = `${device} of S`; await pair(U.stephen, others);
    expect(await show({ device: others })).not.toContain("data-replaces");
    await q(`update paired_credentials set revoked_at = now(), revoked_by = user_id where id = $1`, [id]);
    expect(await show()).not.toContain("data-replaces");
    const req = pairingRequestOf(good);
    if ("invalid" in req) throw new Error(req.invalid);
    expect(renderToStaticMarkup(createElement(ApprovePairing, { person: U.demo, request: req, valid: null }))).toContain("Your paired credentials could not be read.");
    // a name that the person types with a space at an end is the same device: the approval sends it without the space
    expect(renderToStaticMarkup(createElement(ApprovePairing, { person: U.demo, request: { ...req, deviceLabel: " desk " }, valid: [{ label: "desk", paired: "today" }] }))).toContain('data-replaces="desk"');
  });
  it("says where the CLI comes from (ADR-017 point 5; audit CH-2)", async () => {
    as(U.demo);
    const html = await page(ConnectPage());
    as(U.stephen);
    expect(html).toContain("The CLI is the folder <code>cli</code> of the CyberOS release."); expect(html).toContain("npm install --global .");
  });
  it("a state of STATE_MAX + 1 characters shows why the request is not valid", async () => {
    as(U.demo);
    const html = await page(PairCliPage({ searchParams: Promise.resolve({ ...good, state: "s".repeat(STATE_MAX + 1) }) }));
    as(U.stephen);
    expect(html).toContain('data-refusal="pairing_request_invalid"');
    expect(html).toContain(`the state does not have 1 to ${STATE_MAX} characters`);
    expect(html).not.toContain("Approve the pairing");
  });
  it("the controls render with their labels (the shared action hook)", () => {
    const req = pairingRequestOf(good);
    if ("invalid" in req) throw new Error(req.invalid);
    expect(renderToStaticMarkup(createElement(ApprovePairing, { person: U.demo, request: req, valid: [] }))).toContain("Approve the pairing of work laptop");
    expect(renderToStaticMarkup(createElement(RevokeCredential, { credentialId: randomUUID(), device: "d", person: "p@example.test" }))).toContain("Revoke the credential of d of p@example.test");
  });
});
