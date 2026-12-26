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
/** Each request: no redirect is followed (a bearer goes to the installation's origin only), and it ends after the time given. */
const callInit = (init, timeoutMs = CALL_TIMEOUT_MS) => ({ ...init, redirect: "error", signal: globalThis.AbortSignal.timeout(timeoutMs) });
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
const checkCredential = (c) => { if (!CREDENTIAL_RE.test(c)) throw new CliError("bad_credential", "The keychain stores only a paired credential."); };
const quoted = (s) => `"${s.replace(/["\\]/g, "")}"`;   // `security -i` reads one command per line; the account is quoted

export function macKeychain(run = exec) {
  return {
    async get(account) { const r = await run("security", ["find-generic-password", "-s", SERVICE, "-a", account, "-w"]); return r.code === 0 ? r.stdout.trim() || null : null; },
    async set(account, credential) {
      checkCredential(credential);
      const r = await run("security", ["-i"], `add-generic-password -U -s ${SERVICE} -a ${quoted(account)} -w ${credential}\n`);
      if (r.code !== 0) throw new CliError("keychain_unavailable", `The keychain write failed: ${r.stderr.trim()}`);
    },
    async remove(account) {   // exit 44: no such item, so nothing is left to remove
      const r = await run("security", ["delete-generic-password", "-s", SERVICE, "-a", account]);
      if (r.code !== 0 && r.code !== 44) throw new CliError("keychain_unavailable", `The keychain entry was not removed: ${r.stderr.trim()}`);
    },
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
    async remove(account) {
      const r = await run("secret-tool", ["clear", "service", SERVICE, "account", account]);
      if (r.code !== 0) throw new CliError("keychain_unavailable", `The Secret Service entry was not removed: ${r.stderr.trim()}`);
    },
  };
}
export function platformKeychain(platform = process.platform, run = exec) {
  if (platform === "darwin") return macKeychain(run);
  if (platform === "linux") return secretService(run);
  throw new CliError("keychain_unavailable", `There is no protected credential store on ${platform}. The CLI does not keep a credential in a file.`);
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
export async function exchangeCode({ origin, code, verifier, redirectUri, fetchImpl = globalThis.fetch, timeoutMs }) {
  const r = await fetchImpl(`${origin}/connect/token`, callInit({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: CLIENT_ID, redirect_uri: redirectUri }).toString() }, timeoutMs));
  const body = await r.json().catch(() => null);
  if (!r.ok || !body || typeof body.access_token !== "string") throw new CliError("login_refused", `The installation refused the code: ${body?.error_description ?? body?.error ?? `HTTP ${r.status}`}`);
  checkCredential(body.access_token);
  return { credential: body.access_token, credentialId: body.credential_id, expiresIn: body.expires_in };
}

/** Revokes a paired credential with itself as the bearer (DELETE /connect/credentials/<id>; a bearer revokes only itself).
 *  Gives "revoked" for a 2xx answer and "already_invalid" for a 401 [channel:credential_invalid]. Any other answer, or no
 *  answer, throws [cli:not_revoked]. */
export async function revokeCredential({ origin, credential, credentialId, fetchImpl = globalThis.fetch, timeoutMs }) {
  let r;
  try {
    r = await fetchImpl(new URL(`/connect/credentials/${encodeURIComponent(credentialId)}?requestId=${randomUUID()}`, origin).toString(),
      callInit({ method: "DELETE", headers: { authorization: `Bearer ${credential}`, accept: "application/json" } }, timeoutMs));
  } catch (e) { throw new CliError("not_revoked", `The installation did not answer (${e instanceof Error ? e.message : String(e)}).`); }
  const data = await r.json().catch(() => null);
  if (r.ok) return "revoked";
  if (r.status === 401 && data?.reason === "channel:credential_invalid") return "already_invalid";
  throw new CliError("not_revoked", `The installation did not revoke the credential: ${refusalText({ status: r.status, ok: r.ok, data })}`);
}

/** Reads the credential that the settings name, before a new login can replace it in the keychain. */
async function earlierCredential({ keychain, settingsFile }) {
  const prior = readSettings(settingsFile);
  if (!prior.installation || !prior.credentialId) return null;
  return { prior, credential: await keychain.get(prior.installation).catch(() => null) };
}

/** After the keychain holds the new credential: the earlier credential is revoked, so that one device holds one credential.
 *  If that cannot be done, the person is told to revoke it in the browser; the new login goes on. A login that fails before
 *  this step keeps the earlier credential valid, unless the code was redeemed for the same device label: the installation then
 *  revokes the earlier credential itself (REQ-CH-03). */
async function revokeEarlier(earlier, { fetchImpl, say }) {
  if (!earlier) return;
  const { prior, credential } = earlier;
  const where = `Revoke it in the browser at ${prior.installation}/connect.`;
  if (!credential) { say(`Warning: the earlier credential of this device (${prior.installation}) is not in the keychain, so it is not revoked. ${where}`); return; }
  try {
    const r = await revokeCredential({ origin: prior.installation, credential, credentialId: prior.credentialId, fetchImpl });
    say(r === "revoked" ? `The earlier credential of this device (${prior.installation}) is revoked.` : `The earlier credential of this device was already not valid.`);
  } catch (e) { say(`Warning: the earlier credential of this device is not revoked: ${e instanceof Error ? e.message : String(e)} ${where}`); }
}

/** `cyberos login`: the whole flow. Returns the settings written. `say` prints a line for the person. */
export async function login({ installation, device = hostname(), keychain, fetchImpl = globalThis.fetch, open = openBrowser, say = console.log, waitMs, settingsFile = settingsPath() }) {
  const origin = installationOrigin(installation);
  const earlier = await earlierCredential({ keychain, settingsFile });
  if (earlier && earlier.prior.installation !== origin) say(`This device is paired with ${earlier.prior.installation}. The CLI holds one installation at a time: `
    + `after you approve this pairing, the credential for ${earlier.prior.installation} is revoked. To keep it, do not approve, and stop this command.`);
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
  try { await keychain.set(origin, r.credential); }
  catch (e) {
    // the credential is only in memory now: revoke it, so that no valid credential is left that nobody holds
    const why = e instanceof Error ? e.message : String(e);
    try { await revokeCredential({ origin, credential: r.credential, credentialId: r.credentialId, fetchImpl }); }
    catch { throw new CliError("keychain_unavailable", `${why} The new credential could not be revoked. Revoke the device in the browser at ${origin}/connect.`); }
    throw new CliError("keychain_unavailable", `${why} The new credential is revoked. Make the keychain available, then run cyberos login again.`);
  }
  await revokeEarlier(earlier, { fetchImpl, say });
  const settings = { installation: origin, credentialId: r.credentialId ?? null, device };
  writeSettings(settings, settingsFile);
  say(`Paired with ${origin} as device "${device}". The credential is in the keychain and lasts ${Math.round((r.expiresIn ?? 0) / 86400)} days.`);
  return settings;
}

// ---------- the API ----------
/** A client of the installation's API with the stored credential as its bearer. */
export async function apiClient({ keychain, settings = readSettings(), fetchImpl = globalThis.fetch, timeoutMs }) {
  if (!settings.installation) throw new CliError("not_logged_in", "No installation is set. Run cyberos login <address> first.");
  const origin = installationOrigin(settings.installation);
  const credential = await keychain.get(origin);
  if (!credential) throw new CliError("not_logged_in", "No credential is in the keychain. Run cyberos login again.");
  /** @param {string} method @param {string} path @param {unknown} [body] */
  const call = async (method, path, body) => {
    const url = new URL(path, origin);   // the bearer goes to the installation's origin only
    if (url.origin !== origin || !path.startsWith("/")) throw new CliError("bad_input", `The path ${path} is not on the installation.`);
    const r = await fetchImpl(url.toString(), callInit({ method, headers: { authorization: `Bearer ${credential}`, accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) }, timeoutMs));
    const data = await r.json().catch(() => null);
    return { status: r.status, ok: r.ok, data };
  };
  return { call, installation: origin };
}

/** The answer of GET /api/v1/tools: `tools`, the tools that the caller may use now, and `off`, those of a module that is off. */
async function readTools(api) {
  const r = await api.call("GET", "/api/v1/tools");
  if (!r.ok || !Array.isArray(r.data?.tools)) throw new CliError("refused", refusalText(r, api.installation));
  return { tools: r.data.tools, off: Array.isArray(r.data.off) ? r.data.off : [] };
}
/** The tools the caller may use now (REQ-CH-05): read again at each listing. */
export const listTools = async (api) => (await readTools(api)).tools;
/** The tool of this name, read again at each call: `tool` when it is open, or `refused`, the refusal of its route, when its module
 *  is off or not entitled (an older list can still name it). Neither for any other name. */
export async function findTool(api, name) {
  const { tools, off } = await readTools(api), shut = off.find((t) => t.name === name);
  return { tool: tools.find((t) => t.name === name), refused: shut && { status: shut.status, ok: false, data: shut.refusal } };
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
    if (v === "." || v === "..") throw new CliError("bad_input", `The input "${name}" of the tool ${tool.name} is not a record's id.`);   // a dot segment would change the path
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
  const { tool, refused } = await findTool(api, name);
  if (refused) return refused;
  if (!tool) throw new CliError("no_tool", `No tool ${name} is open to you now. Run cyberos tools to list them.`);
  const req = toolRequest(tool, input);
  return api.call(req.method, req.path, req.body);
}

/** A refusal of the installation in one line: its code, its message and its declared next step. For a credential that is not
 *  valid, it also gives the command that pairs this device again with `installation`. */
export function refusalText(r, installation) {
  const d = r.data ?? {};
  return [[d.reason ?? d.error ?? `HTTP ${r.status}`, d.message && d.message !== d.error ? d.message : null].filter(Boolean).join(": "), d.clears,
    installation && d.reason === "channel:credential_invalid" ? `Run cyberos login ${installation}.` : null].filter(Boolean).join(" ");
}

/** `cyberos logout`: revokes the credential on the installation. Then it removes the credential from the keychain and clears
 *  the settings. Two answers confirm the revocation: a 2xx answer, and a 401 [channel:credential_invalid] (the credential is
 *  already not valid, for example because S revoked it). If no answer confirms it, logout removes nothing. It throws a
 *  CliError that tells the person to revoke the device in the browser. The settings keep the credential's id until then. */
export async function logout({ keychain, settings = readSettings(), fetchImpl = globalThis.fetch, say = console.log, settingsFile = settingsPath() }) {
  if (!settings.installation) { say("No installation is set, so there is no credential to revoke."); return; }
  const inBrowser = `Revoke this device in the browser at ${settings.installation}/connect, then run cyberos logout again.`;
  const credential = await keychain.get(settings.installation);
  if (!credential) throw new CliError("not_revoked", `The CLI cannot read its credential from the keychain, so it cannot revoke it. ${inBrowser}`);
  if (!settings.credentialId) throw new CliError("not_revoked", `The settings hold no credential id, so the CLI cannot revoke the credential. ${inBrowser}`);
  let r;
  try { r = await revokeCredential({ origin: installationOrigin(settings.installation), credential, credentialId: settings.credentialId, fetchImpl }); }
  catch (e) { throw new CliError("not_revoked", `${e instanceof CliError ? e.message.replace(/^\[cli:not_revoked\] /, "") : String(e)} ${inBrowser}`); }
  writeSettings({}, settingsFile);   // the revocation is confirmed: the id is no longer needed
  try { await keychain.remove(settings.installation); }
  catch (e) {
    throw new CliError("keychain_unavailable", `The credential is revoked, but its keychain entry was not removed (${e instanceof Error ? e.message : String(e)}). Remove the item ${SERVICE} from the keychain by hand.`);
  }
  say(r === "already_invalid" ? `The credential for ${settings.installation} was already not valid. It is removed from the keychain.`
    : `Logged out of ${settings.installation}. The credential is revoked and removed from the keychain.`);
}
