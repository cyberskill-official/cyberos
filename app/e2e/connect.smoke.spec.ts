// Connected devices (T-CH01-06, audit CH-10; plan section 6 rows CH-01 and CH-02; spec section 27 REQ-CH-03, REQ-CH-04, AC-CH-01,
// AC-CH-02; REQ-UI-03, REQ-UI-04, AC-68, AC-70): the three pages of pairing, each with the structure, the wording and the
// accessibility check. Each walk starts with no session. The sign-in screen says that the request waits, and the sign-in route keeps
// the request in a cookie. The sign-in itself is the harness's, because no test signs in at Google:
// tests/api/connect_return.test.ts runs the callback, which goes back to the page. Then the person approves the pairing, a program on
// the loopback address gets the one-time code and exchanges it, and the credential acts until the person revokes it. For remote MCP,
// the organization owner turns the switch on for the walk and off again at its end, so the other specs see it off.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { request as outside, type Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { E2E } from "./support/env";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";

const structure = async (p: Page, act: boolean) => [...structureProblems(await pageStructure(p), act, { trail: false }), ...wordingProblems(await pageWording(p))];

/** A program on the loopback address, as the CLI is: it keeps the address of each request that has a code. */
async function loopback() {
  const got: URL[] = [];
  const server = createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1");
    if (u.searchParams.has("code")) got.push(u);
    res.writeHead(200, { "content-type": "text/html" }); res.end("<!doctype html><title>Paired</title><p>Go back to the terminal.</p>");
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return { got, redirect: `http://127.0.0.1:${(server.address() as AddressInfo).port}/callback`, close: () => server.close() };
}
/** The values of one authorization request, with the verifier that only the program holds. */
function flow(redirect: string) {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, params: { redirect_uri: redirect, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: `st&te ${randomUUID()}` } };
}
/** The signed-out visit: one sign-in screen that says the request waits, whose link keeps the request. */
async function signedOutVisit(page: Page, address: string) {
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.locator('[data-waiting-request="kept"]')).toBeVisible();
  const link = page.locator("[data-primary-action]");
  await expect(link).toHaveCount(1);
  const start = await page.request.get(await link.getAttribute("href") ?? "", { maxRedirects: 0 });
  expect(start.status()).toBe(307);
  const kept = (await page.context().cookies()).find((c) => c.name === "cyberos-connect-return");
  expect(kept).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect(Buffer.from(kept!.value, "base64url").toString("utf8")).toContain(encodeURIComponent("http://127.0.0.1:"));
}
/** The program's exchange of the code, from another machine's view: no cookie of the browser. */
async function exchange(form: Record<string, string>) {
  const api = await outside.newContext({ baseURL: E2E.baseURL });
  try {
    const r = await api.post("/connect/token", { form: { grant_type: "authorization_code", ...form } });
    expect(r.status()).toBe(200);
    return (await r.json() as { access_token: string }).access_token;
  } finally { await api.dispose(); }
}
async function turnStatus(credential: string) {
  const api = await outside.newContext({ baseURL: E2E.baseURL, extraHTTPHeaders: { authorization: `Bearer ${credential}` } });
  try { return (await api.get("/api/v1/me/turn")).status(); } finally { await api.dispose(); }
}

test("connect the CLI: from no session to the approval, the credential, its second pairing and the revocation", async ({ page, harness }) => {
  test.setTimeout(180_000);
  await harness.people("developer"); await harness.signOut();
  const program = await loopback(), device = `laptop ${Date.now().toString(36)}`;
  try {
    const first = flow(program.redirect), address = `/connect/cli?${new URLSearchParams({ client_id: "cyberos-cli", ...first.params, device })}`;
    await signedOutVisit(page, address);
    await harness.shot(page, "cli-signed-out");

    await harness.signInAs("developer");
    await page.goto(address);
    await expect(page.locator("h1")).toHaveText("Pair the CLI");
    await expect(page.getByLabel("Device name")).toHaveValue(device);
    await expect(page.locator("[data-replaces]")).toHaveCount(0);
    expect.soft(await structure(page, true)).toEqual([]);
    await harness.shot(page, "cli-approve");
    await page.getByRole("button", { name: `Approve the pairing of ${device}` }).click();
    await page.waitForURL((u) => u.href.startsWith(program.redirect));
    expect(program.got.map((u) => u.searchParams.get("state"))).toEqual([first.params.state]);
    const credential = await exchange({ client_id: "cyberos-cli", redirect_uri: program.redirect, code: program.got[0].searchParams.get("code")!, code_verifier: first.verifier });
    expect(await turnStatus(credential)).toBe(200);

    // the same device name again: the page names the credential that the approval ends, and not for another name
    await page.goto(`/connect/cli?${new URLSearchParams({ client_id: "cyberos-cli", ...flow(program.redirect).params, device })}`);
    await expect(page.locator("[data-replaces]")).toContainText(device);
    await harness.shot(page, "cli-replaces");
    await page.getByLabel("Device name").fill(`${device} two`);
    await expect(page.locator("[data-replaces]")).toHaveCount(0);
    // a request that is not valid offers no approval
    await page.goto("/connect/cli?client_id=cyberos-cli&redirect_uri=https%3A%2F%2Fexample.org%2F");
    await expect(page.locator('[data-refusal="pairing_request_invalid"]')).toBeVisible();
    await expect(page.locator("[data-primary-action]")).toHaveCount(0);
    expect.soft(await structure(page, false)).toEqual([]);

    // the list: the device, and its revocation, which refuses the credential at its next request
    await page.goto("/connect");
    await expect(page.locator("h1")).toHaveText("Connected devices");
    const row = page.locator("[data-credential-state]").filter({ hasText: device });
    await expect(row).toHaveAttribute("data-credential-state", "valid");
    expect.soft(await structure(page, false)).toEqual([]);
    expect(await page.content()).not.toContain(credential);
    await harness.shot(page, "connected-devices");
    await row.getByRole("button", { name: `Revoke the credential of ${device}` }).click();
    await expect(row).toHaveAttribute("data-credential-state", "revoked");
    expect(await turnStatus(credential)).toBe(401);
    await harness.shot(page, "device-revoked");
  } finally { program.close(); }
});

test("connect an MCP client: off, then from no session to the approval, the tools and the revocation", async ({ page, harness }) => {
  test.setTimeout(180_000);
  await harness.people("approver", "developer"); await harness.signOut();
  const turn = (state: "on" | "off") => harness.rpc("set_remote_mcp", { p_state: state, p_actor: harness.id("approver"), p_request_id: randomUUID(), p_channel: "session" });
  const program = await loopback(), name = `Walk client ${Date.now().toString(36)}`, anyone = await outside.newContext({ baseURL: E2E.baseURL });
  try {
    await turn("off");
    await harness.signInAs("developer");
    await page.goto("/connect/mcp");
    await expect(page.locator('[data-refusal="remote_mcp_off"]')).toBeVisible();
    expect.soft(await structure(page, false)).toEqual([]);
    await harness.shot(page, "mcp-off");
    await turn("on");
    const registered = await anyone.post("/connect/mcp/register", { data: { client_name: name, redirect_uris: [program.redirect] } });
    expect(registered.status()).toBe(201);
    const client = (await registered.json() as { client_id: string }).client_id, f = flow(program.redirect);
    const address = `/connect/mcp?${new URLSearchParams({ response_type: "code", client_id: client, ...f.params })}`;
    await harness.signOut();
    await signedOutVisit(page, address);
    await harness.shot(page, "mcp-signed-out");

    await harness.signInAs("developer");
    await page.goto(address);
    await expect(page.locator("h1")).toHaveText("Connect an MCP client");
    expect.soft(await structure(page, true)).toEqual([]);
    await harness.shot(page, "mcp-approve");
    await page.getByRole("button", { name: `Approve the connection of ${name}` }).click();
    await page.waitForURL((u) => u.href.startsWith(program.redirect));
    const credential = await exchange({ client_id: client, redirect_uri: program.redirect, code: program.got[0].searchParams.get("code")!, code_verifier: f.verifier });
    const list = await anyone.post("/api/v1/mcp", { headers: { authorization: `Bearer ${credential}` }, data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
    expect((await list.json() as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name)).toContain("my_turn");

    await page.goto("/connect");
    const row = page.locator("[data-credential-state]").filter({ hasText: name });
    await row.getByRole("button", { name: new RegExp(`^Revoke the credential of ${name}`) }).click();
    await expect(row).toHaveAttribute("data-credential-state", "revoked");
    expect(await turnStatus(credential)).toBe(401);
  } finally { await turn("off").catch(() => undefined); await anyone.dispose(); program.close(); }
});
