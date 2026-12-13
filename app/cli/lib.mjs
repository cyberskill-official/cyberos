// The CyberOS CLI's library (T-CH01-04; spec §27 REQ-CH-02, REQ-CH-03, REQ-CH-05, REQ-CH-08; ADR-017 points 1, 3 and 5; plan §25).
// The CLI calls the installation's API under /api/v1 and nothing else: a tool is the route it names, with the checks of that
// route (REQ-CH-02). It acts with a paired credential that it gets by `cyberos login` and keeps in the operating system's
// keychain, never in a file.
//
// login        RFC 8252 with PKCE (RFC 7636): the CLI listens on a loopback address, opens the person's browser at the
//              installation's /connect/cli, and waits. The person approves in their signed-in browser session. The browser then
//              brings only a one-time code to the loopback address. The CLI exchanges the code and its verifier at /connect/token
//              for the credential. So the credential never appears in an address or in the browser's history.
// keychain     macOS: the login keychain through `security`; Linux: the Secret Service through `secret-tool`. The credential goes
//              to the tool on standard input, never on a command line. Any other platform is refused: there is no plaintext
//              fallback.
// settings     ~/.config/cyberos/cli.json (XDG_CONFIG_HOME when set) keeps the installation's address and the credential's id,
//              which are not secret. `cyberos logout` revokes the credential on the installation by that id.
// Standard library only, Node 22 or later.
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";
import { clearTimeout, setTimeout } from "node:timers";
import { URLSearchParams } from "node:url";

export const CLIENT_ID = "cyberos-cli";
export const SERVICE = "cyberos-cli";
export const CREDENTIAL_RE = /^cyos_pat_[A-Za-z0-9_-]{43}$/;
/** How long one request to the installation may take. */
export const CALL_TIMEOUT_MS = 60 * 1000;
/** Each request: no redirect is followed (a bearer goes to the installation's origin only), and it ends after CALL_TIMEOUT_MS. */
const callInit = (init) => ({ ...init, redirect: "error", signal: globalThis.AbortSignal.timeout(CALL_TIMEOUT_MS) });
/** How long login waits for the browser's approval: the life of the one-time code (channels.ts PAIRING_CODE_MINUTES). */
export const LOGIN_WAIT_MS = 10 * 60 * 1000;

/** A refusal the CLI shows to the person: its first line names a code, as the installation's refusals do. */
export class CliError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(`[cli:${code}] ${message}`); this.code = code; }
}

// ---------- the installation's address ----------
/** The installation's origin from what the person typed: https, or http on a loopback host (a local run). */
export function installationOrigin(text) {
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { throw new CliError("bad_address", `"${text}" is not an address.`); }
  const loopback = ["127.0.0.1", "[::1]", "localhost"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) throw new CliError("bad_address", "The installation's address uses https.");
  if (u.username || u.password) throw new CliError("bad_address", "The installation's address holds no user name or password.");
  return u.origin;
}

// ---------- settings (not secret) ----------
export function settingsPath(env = process.env) {
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "cyberos", "cli.json");
}
export function readSettings(path = settingsPath()) {
  try { const s = JSON.parse(readFileSync(path, "utf8")); return s && typeof s === "object" ? s : {}; } catch { return {}; }
}
export function writeSettings(settings, path = settingsPath()) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, JSON.stringify(settings, null, 2) + "\n", { mode: 0o600 });
}

// ---------- the keychain ----------
/** Runs a tool with its standard input; never a shell. */
export const exec = (cmd, args, stdin) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });
  let stdout = "", stderr = "";
  p.stdout.on("data", (d) => { stdout += d; }); p.stderr.on("data", (d) => { stderr += d; });
  p.on("error", (e) => reject(new CliError("keychain_unavailable", `${cmd} is not available: ${e.message}`)));
  p.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  p.stdin.end(stdin ?? "");
});
const checkCredential = (c) => { if (!CREDENTIAL_RE.test(c)) throw new CliError("bad_credential", "Refusing to store a value that is not a paired credential."); };
const quoted = (s) => `"${s.replace(/["\\]/g, "")}"`;   // `security -i` reads one command per line; the account is quoted

export function macKeychain(run = exec) {
  return {
    async get(account) { const r = await run("security", ["find-generic-password", "-s", SERVICE, "-a", account, "-w"]); return r.code === 0 ? r.stdout.trim() || null : null; },
    async set(account, credential) {
      checkCredential(credential);
      const r = await run("security", ["-i"], `add-generic-password -U -s ${SERVICE} -a ${quoted(account)} -w ${credential}\n`);
      if (r.code !== 0) throw new CliError("keychain_unavailable", `The keychain write failed: ${r.stderr.trim()}`);
    },
    async remove(account) { await run("security", ["delete-generic-password", "-s", SERVICE, "-a", account]); },
  };
}
export function secretService(run = exec) {
  return {
    async get(account) { const r = await run("secret-tool", ["lookup", "service", SERVICE, "account", account]); return r.code === 0 ? r.stdout.trim() || null : null; },
    async set(account, credential) {
      checkCredential(credential);
      const r = await run("secret-tool", ["store", "--label", "CyberOS CLI", "service", SERVICE, "account", account], credential);
      if (r.code !== 0) throw new CliError("keychain_unavailable", `The Secret Service write failed: ${r.stderr.trim()}`);
    },
    async remove(account) { await run("secret-tool", ["clear", "service", SERVICE, "account", account]); },
  };
}
export function platformKeychain(platform = process.platform, run = exec) {
  if (platform === "darwin") return macKeychain(run);
  if (platform === "linux") return secretService(run);
  throw new CliError("keychain_unavailable", `No protected credential store on ${platform}. The CLI does not keep a credential in a file.`);
}

// ---------- PKCE and the browser ----------
export const base64url = (b) => Buffer.from(b).toString("base64url");
export function pkce() {
  const verifier = base64url(randomBytes(32));
  return { verifier, challenge: base64url(createHash("sha256").update(verifier, "utf8").digest()) };
}
/** Opens the address in the person's browser; false when no opener ran (the CLI prints the address in any case). */
export function openBrowser(url, platform = process.platform) {
  const [cmd, args] = platform === "darwin" ? ["open", [url]] : platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  return new Promise((resolve) => {
    try { const p = spawn(cmd, args, { stdio: "ignore", detached: true }); p.on("error", () => resolve(false)); p.on("spawn", () => { p.unref(); resolve(true); }); }
    catch { resolve(false); }
  });
}

const DONE_PAGE = (ok) => `<!doctype html><meta charset="utf-8"><title>CyberOS CLI</title><p>${ok ? "The CLI is paired. Go back to the terminal; you can close this page." : "The pairing did not finish. Go back to the terminal."}</p>`;

/** Waits on a loopback address for the browser to bring the one-time code. Resolves the code; rejects on a wrong state, an
 *  error from the installation, or the end of the wait. `onListen` gets the redirect address once the port is known. */
export function waitForCode({ state, onListen, waitMs = LOGIN_WAIT_MS, host = "127.0.0.1" }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (f) => { if (settled) return; settled = true; clearTimeout(timer); server.close(); f(); };
    const server = createServer((req, res) => {
      const u = new URL(req.url ?? "/", `http://${host}`);
      if (u.pathname !== "/callback") { res.writeHead(404).end(); return; }
      const code = u.searchParams.get("code"), got = u.searchParams.get("state"), error = u.searchParams.get("error");
      const ok = !error && !!code && got === state;
      res.writeHead(ok ? 200 : 400, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" }).end(DONE_PAGE(ok));
      if (ok) finish(() => resolve(code));
      else finish(() => reject(new CliError("login_refused", error ? `The installation refused the pairing (${error}).` : "The browser brought a code for another login; run cyberos login again.")));
    });
    const timer = setTimeout(() => finish(() => reject(new CliError("login_timeout", "No approval came within 10 minutes. Run cyberos login again."))), waitMs);
    server.on("error", (e) => finish(() => reject(new CliError("login_failed", `The CLI could not listen on ${host}: ${e.message}`))));
    server.listen(0, host, () => { const a = server.address(); onListen(`http://${host}:${typeof a === "object" && a ? a.port : 0}/callback`); });
  });
}

/** The answer of the token endpoint (RFC 6749 section 5): the credential, its id and its life; else a refusal with the
 *  installation's description. The credential is never printed. */
export async function exchangeCode({ origin, code, verifier, redirectUri, fetchImpl = globalThis.fetch }) {
  const r = await fetchImpl(`${origin}/connect/token`, callInit({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: CLIENT_ID, redirect_uri: redirectUri }).toString() }));
  const body = await r.json().catch(() => null);
  if (!r.ok || !body || typeof body.access_token !== "string") throw new CliError("login_refused", `The installation refused the code: ${body?.error_description ?? body?.error ?? `HTTP ${r.status}`}`);
  checkCredential(body.access_token);
  return { credential: body.access_token, credentialId: body.credential_id, expiresIn: body.expires_in };
}

/** `cyberos login`: the whole flow. Returns the settings written. `say` prints a line for the person. */
export async function login({ installation, device = hostname(), keychain, fetchImpl = globalThis.fetch, open = openBrowser, say = console.log, waitMs, settingsFile = settingsPath() }) {
  const origin = installationOrigin(installation);
  const { verifier, challenge } = pkce();
  const state = base64url(randomBytes(16));
  let redirect = "";
  const code = await waitForCode({ state, waitMs, onListen: (redirectUri) => {
    const u = new URL("/connect/cli", origin);
    for (const [k, v] of Object.entries({ client_id: CLIENT_ID, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256", state, device }))
      u.searchParams.set(k, v);
    redirect = redirectUri;
    say(`Open this address to approve the pairing, if your browser does not open it: ${u.toString()}`);
    void open(u.toString());
  } });
  const r = await exchangeCode({ origin, code, verifier, redirectUri: redirect, fetchImpl });
  await keychain.set(origin, r.credential);
  const settings = { installation: origin, credentialId: r.credentialId ?? null, device };
  writeSettings(settings, settingsFile);
  say(`Paired with ${origin} as device "${device}". The credential is in the keychain and lasts ${Math.round((r.expiresIn ?? 0) / 86400)} days.`);
  return settings;
}

// ---------- the API ----------
/** A client of the installation's API with the stored credential as its bearer. */
export async function apiClient({ keychain, settings = readSettings(), fetchImpl = globalThis.fetch }) {
  if (!settings.installation) throw new CliError("not_logged_in", "No installation is set. Run cyberos login <address> first.");
  const credential = await keychain.get(settings.installation);
  if (!credential) throw new CliError("not_logged_in", "No credential is in the keychain. Run cyberos login again.");
  /** @param {string} method @param {string} path @param {unknown} [body] */
  const call = async (method, path, body) => {
    const r = await fetchImpl(`${settings.installation}${path}`, callInit({ method, headers: { authorization: `Bearer ${credential}`, accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) }));
    const data = await r.json().catch(() => null);
    return { status: r.status, ok: r.ok, data };
  };
  return { call, installation: settings.installation };
}

/** The tools the caller may use now (GET /api/v1/tools; REQ-CH-05): read again at each listing. */
export async function listTools(api) {
  const r = await api.call("GET", "/api/v1/tools");
  if (!r.ok || !Array.isArray(r.data?.tools)) throw new CliError("refused", refusalText(r));
  return r.data.tools;
}

/** The request a tool makes (ADR-017 point 3): each `[name]` of the route from the input, the other fields in the query of a GET
 *  and in the JSON body of any other method. An input that the schema does not list is refused before any request. */
export function toolRequest(tool, input = {}) {
  const props = tool.inputSchema?.properties ?? {};
  for (const k of Object.keys(input)) if (!Object.hasOwn(props, k)) throw new CliError("bad_input", `The tool ${tool.name} takes no input "${k}".`);
  for (const k of tool.inputSchema?.required ?? []) if (input[k] === undefined) throw new CliError("bad_input", `The tool ${tool.name} needs "${k}".`);
  const rest = { ...input };
  const path = tool.route.replace(/\[([A-Za-z0-9_]+)\]/g, (_, name) => {
    const v = rest[name]; delete rest[name];
    if (typeof v !== "string" || v === "") throw new CliError("bad_input", `The tool ${tool.name} needs "${name}".`);
    return encodeURIComponent(v);
  });
  if (tool.method === "GET") {
    const qs = new URLSearchParams(Object.entries(rest).map(([k, v]) => [k, String(v)])).toString();
    return { method: "GET", path: qs ? `${path}?${qs}` : path, body: undefined };
  }
  return { method: tool.method, path, body: rest };
}

/** Calls a tool by its route; the route's answer comes back as it is, a refusal too. */
export async function callTool(api, name, input = {}) {
  const tool = (await listTools(api)).find((t) => t.name === name);
  if (!tool) throw new CliError("no_tool", `No tool ${name} is open to you now. Run cyberos tools to list them.`);
  const req = toolRequest(tool, input);
  return api.call(req.method, req.path, req.body);
}

/** A refusal of the installation in one line: its code and its message. */
export function refusalText(r) {
  const d = r.data ?? {};
  return [d.reason ?? d.error ?? `HTTP ${r.status}`, d.message && d.message !== d.error ? d.message : null].filter(Boolean).join(": ");
}

/** `cyberos logout`: revokes the credential on the installation; only then removes it from the keychain and the settings.
 *  The revocation is confirmed by a 2xx answer, or by a 401 [channel:credential_invalid], which says that the credential is
 *  already not valid (expired, or revoked by S). In each other case nothing local is removed and a CliError tells the person
 *  to revoke the device in the browser: so the settings keep the credential's id until the revocation is confirmed. */
export async function logout({ keychain, settings = readSettings(), fetchImpl = globalThis.fetch, say = console.log, settingsFile = settingsPath() }) {
  if (!settings.installation) { say("No installation is set: nothing to do."); return; }
  const inBrowser = `Revoke this device in the browser at ${settings.installation}/connect, then run cyberos logout again.`;
  const credential = await keychain.get(settings.installation);
  if (!credential) throw new CliError("not_revoked", `The CLI cannot read its credential from the keychain, so it cannot revoke it. ${inBrowser}`);
  if (!settings.credentialId) throw new CliError("not_revoked", `The settings hold no credential id, so the CLI cannot revoke the credential. ${inBrowser}`);
  const api = await apiClient({ keychain, settings, fetchImpl });
  let r;
  try { r = await api.call("DELETE", `/connect/credentials/${encodeURIComponent(settings.credentialId)}?requestId=${randomUUID()}`); }
  catch (e) { throw new CliError("not_revoked", `The installation did not answer (${e instanceof Error ? e.message : String(e)}). ${inBrowser}`); }
  const alreadyInvalid = r.status === 401 && r.data?.reason === "channel:credential_invalid";
  if (!r.ok && !alreadyInvalid) throw new CliError("not_revoked", `The installation did not revoke the credential: ${refusalText(r)}. ${inBrowser}`);
  await keychain.remove(settings.installation);
  writeSettings({}, settingsFile);
  say(alreadyInvalid ? `The credential for ${settings.installation} was already not valid. It is removed from the keychain.`
    : `Logged out of ${settings.installation}. The credential is revoked and removed from the keychain.`);
}
