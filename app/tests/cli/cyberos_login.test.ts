// T-CH01-04 deciding evidence, the CLI's part (plan §6 row CH-01, CLI and local MCP; spec §27 REQ-CH-02, REQ-CH-03, REQ-CH-05,
// REQ-CH-08; ADR-017 point 5; AC-CH-01): `cyberos login` opens the browser at /connect/cli, listens on a loopback address, gets
// only a one-time code there, exchanges it with its PKCE verifier for the credential, and keeps the credential in the keychain;
// the credential never appears in an address, in the settings file or in the output; `cyberos tools` lists the person's tools;
// a write through the CLI is refused exactly as the same request in the browser is; `cyberos logout` revokes the credential, and
// its next request is refused. The keychain modules give the credential on standard input only. Security-sensitive (key handling
// and sign-in): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { boot, as, res, serverMock } from "../api/_harness";
import { U } from "../db";
import { isApprovalRoute } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
import { POST as authorize } from "@/app/connect/authorize/route";
import { POST as ready } from "@/app/api/v1/revisions/[revisionId]/ready/route";
import { DELETE as revokeRoute } from "@/app/connect/credentials/[credentialId]/route";
import { installationFetch, memoryKeychain, ORIGIN, seen } from "./_installation";
import { apiClient, callTool, CliError, CREDENTIAL_RE, installationOrigin, login, logout, macKeychain, platformKeychain, readSettings, writeSettings,
  secretService, toolRequest, type Exec, type Tool } from "../../cli/lib.mjs";
import { main } from "../../cli/cyberos.mjs";

/** S revokes a credential in the browser session (the route with no bearer). */
const revokeAsSession = (id: string) => revokeRoute(new Request(`${ORIGIN}/connect/credentials/${id}?requestId=${randomUUID()}`, { method: "DELETE" }),
  { params: Promise.resolve({ credentialId: id }) });
const settingsFile = () => join(mkdtempSync(join(tmpdir(), "cyberos-cli-")), "cli.json");

/** The person's browser: it opens the approval address, the person approves in their signed-in session, and the browser goes to
 *  the CLI's loopback address with the code. Returns the address it opened. */
function browserOf(person: string) {
  const opened: string[] = [];
  const open = (url: string) => {
    opened.push(url);
    void (async () => {
      const u = new URL(url);
      as(person);
      const r = await res(authorize(new Request(`${ORIGIN}/connect/authorize`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: u.searchParams.get("client_id"), redirectUri: u.searchParams.get("redirect_uri"), codeChallenge: u.searchParams.get("code_challenge"),
          codeChallengeMethod: u.searchParams.get("code_challenge_method"), state: u.searchParams.get("state"), deviceLabel: u.searchParams.get("device"), requestId: randomUUID() }) })));
      as(U.stephen);
      await fetch(r.body.redirect);   // the real loopback server of the CLI
    })();
  };
  return { open, opened };
}

beforeAll(boot);

describe("cyberos login (ADR-017 point 5; RFC 8252 with PKCE)", () => {
  it("pairs through the browser and keeps the credential in the keychain only; the address carries no credential", async () => {
    const keychain = memoryKeychain(), file = settingsFile(), out: string[] = [];
    const browser = browserOf(U.demo);
    seen.length = 0;
    const s = await login({ installation: ORIGIN, device: "cli laptop", keychain, fetchImpl: installationFetch, open: browser.open, say: (l) => out.push(l), settingsFile: file });
    const credential = keychain.items.get(ORIGIN)!;
    expect(credential).toMatch(CREDENTIAL_RE);
    expect(s).toMatchObject({ installation: ORIGIN, device: "cli laptop" });
    const opened = new URL(browser.opened[0]);
    expect(`${opened.origin}${opened.pathname}`).toBe(`${ORIGIN}/connect/cli`);
    expect(opened.searchParams.get("code_challenge_method")).toBe("S256");
    expect(new URL(opened.searchParams.get("redirect_uri")!).hostname).toBe("127.0.0.1");
    for (const text of [browser.opened.join(" "), readFileSync(file, "utf8"), out.join("\n"), JSON.stringify(seen.map((x) => x.url))]) expect(text).not.toContain(credential);
    expect(readSettings(file)).toEqual({ installation: ORIGIN, credentialId: s.credentialId, device: "cli laptop" });
    // the token endpoint got the exchange with no bearer and no session
    expect(seen.filter((x) => x.url === `${ORIGIN}/connect/token`)).toEqual([{ method: "POST", url: `${ORIGIN}/connect/token`, authorization: null }]);
    // the credential signs its person in
    const api = await apiClient({ keychain, settings: readSettings(file), fetchImpl: installationFetch });
    const turn = await api.call("GET", "/api/v1/me/turn");
    expect(turn.status).toBe(200);
  });
  it("a code brought for another login is refused, and no credential is kept", async () => {
    const keychain = memoryKeychain();
    const open = (url: string) => { void fetch(`${new URL(url).searchParams.get("redirect_uri")}?code=x&state=not-the-state`); };
    await expect(login({ installation: ORIGIN, keychain, fetchImpl: installationFetch, open, say: () => undefined, settingsFile: settingsFile() }))
      .rejects.toThrow(/\[cli:login_refused\]/);
    expect(keychain.items.size).toBe(0);
  });
  it("no approval within the wait ends the login with a refusal", async () => {
    await expect(login({ installation: ORIGIN, keychain: memoryKeychain(), fetchImpl: installationFetch, open: () => undefined, say: () => undefined, waitMs: 50, settingsFile: settingsFile() }))
      .rejects.toThrow(/\[cli:login_timeout\]/);
  });
  it("an installation address is https, or http on a loopback host", () => {
    expect(installationOrigin("cyberos.example.test/x")).toBe("https://cyberos.example.test");
    expect(installationOrigin("http://localhost:3000")).toBe("http://localhost:3000");
    for (const bad of ["http://cyberos.example.test", "https://u:p@cyberos.example.test", "::"]) expect(() => installationOrigin(bad), bad).toThrow(CliError);
  });
});

describe("cyberos tools and cyberos call (REQ-CH-02, REQ-CH-05)", () => {
  it("lists the person's tools, and no approval is among them", async () => {
    const keychain = memoryKeychain(), file = settingsFile();
    await login({ installation: ORIGIN, keychain, fetchImpl: installationFetch, open: browserOf(U.demo).open, say: () => undefined, settingsFile: file });
    const out: string[] = [];
    expect(await main(["tools"], { keychain, fetch: installationFetch, settingsFile: file, stdout: { write: (s) => out.push(s) } })).toBe(0);
    const names = out.join("").trim().split("\n").map((l) => l.split("\t")[0]);
    expect(names).toEqual(expect.arrayContaining(["my_turn", "projects_list", "revision_ready"]));
    expect(names).not.toContain("attestations_list");   // an owner's tool: the member does not see it
    // no tool calls an approval route (REQ-CH-06): GOD act cancellation is the proposer's own withdrawal, not an approval
    for (const l of out.join("").trim().split("\n")) expect(isApprovalRoute(l.split("\t")[2].split(" ")[0], l.split("\t")[2].split(" ")[1]), l).toBe(false);
  });
  it("a write through the CLI is refused exactly as the same request in the browser is (AC-CH-01)", async () => {
    const keychain = memoryKeychain(), file = settingsFile();
    await login({ installation: ORIGIN, keychain, fetchImpl: installationFetch, open: browserOf(U.demo).open, say: () => undefined, settingsFile: file });
    const api = await apiClient({ keychain, settings: readSettings(file), fetchImpl: installationFetch });
    const input = { revisionId: randomUUID(), subjectSha256: "a".repeat(64), requestId: randomUUID() };
    const cli = await callTool(api, "revision_ready", input);
    as(U.demo);
    const browser = await res(ready(new Request(`${ORIGIN}/api/v1/revisions/${input.revisionId}/ready`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ subjectSha256: input.subjectSha256, requestId: randomUUID() }) }), { params: Promise.resolve({ revisionId: input.revisionId }) }));
    as(U.stephen);
    expect(cli.ok).toBe(false);
    expect([cli.status, cli.data]).toEqual([browser.status, browser.body]);
  });
  it("a tool's request puts the route's parameters in the path and refuses an input that the schema does not list", () => {
    const tool: Tool = { name: "t", module: "sdd", kind: "write", method: "POST", route: "/api/v1/revisions/[revisionId]/ready", summary: "",
      inputSchema: { type: "object", properties: { revisionId: {}, subjectSha256: {}, requestId: {} }, required: ["revisionId", "requestId"], additionalProperties: false } };
    expect(toolRequest(tool, { revisionId: "a/b", requestId: "r" })).toEqual({ method: "POST", path: "/api/v1/revisions/a%2Fb/ready", body: { requestId: "r" } });
    expect(() => toolRequest(tool, { revisionId: "x", requestId: "r", other: 1 })).toThrow(/takes no input "other"/);
    expect(() => toolRequest(tool, { requestId: "r" })).toThrow(/needs "revisionId"/);
    const read: Tool = { ...tool, kind: "read", method: "GET", route: "/api/v1/projects" };
    expect(toolRequest(read, { revisionId: "q", requestId: "r" })).toEqual({ method: "GET", path: "/api/v1/projects?revisionId=q&requestId=r", body: undefined });
  });
});

describe("cyberos logout (REQ-CH-03: the person revokes; refused at its next request)", () => {
  it("revokes the credential on the installation, removes it from the keychain, and its next request is refused", async () => {
    const keychain = memoryKeychain(), file = settingsFile();
    await login({ installation: ORIGIN, keychain, fetchImpl: installationFetch, open: browserOf(U.demo).open, say: () => undefined, settingsFile: file });
    const credential = keychain.items.get(ORIGIN)!;
    const settings = readSettings(file);
    await logout({ keychain, settings, fetchImpl: installationFetch, say: () => undefined, settingsFile: file });
    expect(keychain.items.size).toBe(0);
    expect(readSettings(file)).toEqual({});
    const again = await installationFetch(`${ORIGIN}/api/v1/me/turn`, { headers: { authorization: `Bearer ${credential}` } });
    expect(again.status).toBe(401);
    expect((await again.json()).reason).toBe("channel:credential_invalid");
    await expect(apiClient({ keychain, settings, fetchImpl: installationFetch })).rejects.toThrow(/\[cli:not_logged_in\]/);
  });
});

describe("cyberos logout fails closed: it removes nothing until the installation confirms the revocation", () => {
  const paired = async () => {
    const keychain = memoryKeychain(), file = settingsFile();
    await login({ installation: ORIGIN, keychain, fetchImpl: installationFetch, open: browserOf(U.demo).open, say: () => undefined, settingsFile: file });
    return { keychain, file, settings: readSettings(file), credential: keychain.items.get(ORIGIN)! };
  };
  const run = async (keychain: ReturnType<typeof memoryKeychain>, file: string, fetchImpl: typeof fetch) => {
    const out: string[] = [], err: string[] = [];
    const code = await main(["logout"], { keychain, fetch: fetchImpl, settingsFile: file, stdout: { write: (x) => out.push(x) }, stderr: { write: (x) => err.push(x) } });
    return { code, out: out.join(""), err: err.join("") };
  };
  it("no credential id in the settings: exit 1, the browser is named, the keychain and the settings stay, the credential stays valid", async () => {
    const { keychain, file, settings, credential } = await paired();
    writeSettings({ ...settings, credentialId: null }, file);
    const r = await run(keychain, file, installationFetch);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/\[cli:not_revoked\][\s\S]*in the browser at https:\/\/cyberos\.example\.test\/connect/);
    expect(r.out).not.toMatch(/revoked/);
    expect(keychain.items.get(ORIGIN)).toBe(credential);
    expect(readSettings(file).installation).toBe(ORIGIN);
    expect((await installationFetch(`${ORIGIN}/api/v1/me/turn`, { headers: { authorization: `Bearer ${credential}` } })).status).toBe(200);
  });
  it("no credential in the keychain: exit 1, the settings keep the credential id", async () => {
    const { keychain, file, settings } = await paired();
    keychain.items.clear();
    const r = await run(keychain, file, installationFetch);
    expect([r.code, /\[cli:not_revoked\]/.test(r.err)]).toEqual([1, true]);
    expect(readSettings(file)).toEqual(settings);
  });
  it("the DELETE fails (an error answer, or no answer): exit 1, nothing local is removed", async () => {
    const { keychain, file, settings, credential } = await paired();
    const failing: typeof fetch = async () => new Response(JSON.stringify({ error: "INTERNAL" }), { status: 500 });
    const down: typeof fetch = async () => { throw new TypeError("fetch failed"); };
    for (const f of [failing, down]) {
      const r = await run(keychain, file, f);
      expect([r.code, /\[cli:not_revoked\]/.test(r.err), r.out]).toEqual([1, true, ""]);
      expect(keychain.items.get(ORIGIN)).toBe(credential);
      expect(readSettings(file)).toEqual(settings);
    }
  });
  it("the credential is already not valid (revoked by S): the 401 confirms it, and the CLI removes it and says so", async () => {
    const { keychain, file, settings } = await paired();
    as(U.stephen);
    const byS = await res(revokeAsSession(settings.credentialId!));
    expect(byS.status).toBe(200);
    const r = await run(keychain, file, installationFetch);
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toMatch(/was already not valid/);
    expect([keychain.items.size, readSettings(file)]).toEqual([0, {}]);
  });
  it("a revocation answered 2xx: exit 0, revoked, removed", async () => {
    const { keychain, file } = await paired();
    const r = await run(keychain, file, installationFetch);
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toMatch(/The credential is revoked and removed from the keychain/);
    expect([keychain.items.size, readSettings(file)]).toEqual([0, {}]);
  });
});

describe("the keychain: the credential goes on standard input, never on a command line; no plaintext fallback", () => {
  const credential = `cyos_pat_${"A".repeat(43)}`;
  const recorder = () => { const calls: Array<{ cmd: string; args: string[]; stdin?: string }> = [];
    const run: Exec = async (cmd, args, stdin) => { calls.push({ cmd, args, stdin }); return { code: 0, stdout: `${credential}\n`, stderr: "" }; };
    return { calls, run }; };
  it("macOS keychain and Linux Secret Service", async () => {
    for (const make of [macKeychain, secretService]) {
      const r = recorder(), k = make(r.run);
      await k.set(ORIGIN, credential);
      expect(r.calls[0].args.join(" ")).not.toContain(credential);
      expect(r.calls[0].stdin).toContain(credential);
      expect(await k.get(ORIGIN)).toBe(credential);
      await expect(k.set(ORIGIN, "not a credential")).rejects.toThrow(/\[cli:bad_credential\]/);
    }
  });
  it("another platform is refused", () => {
    expect(() => platformKeychain("win32")).toThrow(/\[cli:keychain_unavailable\]/);
  });
});
