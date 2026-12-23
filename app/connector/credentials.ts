// Protected credential store for the device token (T-AIPORT01-02; architecture section 7 "stored in the OS keychain"; spec
// REQ-AI-04, ADR-003). An agent identity's connector keeps its service credential here in place of a device token (T-GOD02-05,
// ADR-016 point 1a). On macOS the store is the login keychain, through `security`. On Linux it is the Secret Service, through
// `secret-tool`. The store gets the token over standard input. The token is never on a command line, because other processes can
// read argv. The token is never written to a file. The store refuses any other platform, and a missing tool. There is no
// plaintext fallback.
import { spawn } from "node:child_process";

export interface CredentialStore {
  get(account: string): Promise<string | null>;
  set(account: string, token: string): Promise<void>;
  remove(account: string): Promise<void>;
}

export const SERVICE = "cyberos-sdd-connector";

export class CredentialStoreUnavailable extends Error {}

export type Exec = (cmd: string, args: string[], stdin?: string) => Promise<{ code: number; stdout: string; stderr: string }>;

export const exec: Exec = (cmd, args, stdin) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });
  let stdout = ""; let stderr = "";
  p.stdout.on("data", (d) => { stdout += d; }); p.stderr.on("data", (d) => { stderr += d; });
  p.on("error", (e) => reject(new CredentialStoreUnavailable(`${cmd} is not available: ${e.message}`)));
  p.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  p.stdin.end(stdin ?? "");
});

const TOKEN_RE = /^cyb_[A-Za-z0-9_-]{20,}$/;
/** A service identity's credential (the server's identities.ts shape): the prefix and 32 random bytes in base64url, 43 characters.
 *  The connector of an agent identity stores it in place of a device token and sends it as its bearer (T-GOD02-05). */
export const SERVICE_CREDENTIAL_RE = /^cyos_svc_[A-Za-z0-9_-]{43}$/;
const RUNTIME_TOKEN_RE = /^[A-Za-z0-9._~+/=:-]{8,512}$/;   // the runtime's own API token (LM Studio); no whitespace or quotes
/** Accounts: `device:<server origin>#<device name>` holds that paired device's token, or an agent identity's service credential in
 *  its place. One Mac can pair one device per runtime route (LM Studio, Ollama), each with its own attestation (DEC-084);
 *  `runtime:<origin>` holds that runtime's API token. */
export const deviceAccount = (server: string, deviceName: string) => `device:${server}#${deviceName.replace(/[^A-Za-z0-9._-]/g, "_")}`;
export const runtimeAccount = (origin: string) => `runtime:${origin}`;
function checkToken(token: string, account = "") {
  const ok = account.startsWith("runtime:") ? RUNTIME_TOKEN_RE.test(token) : TOKEN_RE.test(token) || SERVICE_CREDENTIAL_RE.test(token);
  if (!ok) throw new Error(account.startsWith("runtime:") ? "refusing to store a value that is not a runtime API token" : "refusing to store a value that is not a device token or a service credential");
}
/** A store that does not answer (locked, access denied, no service) is not "no credential stored": it is refused, so the connector
 *  does not say that the workstation is not paired, and `forget` does not report a removal that did not happen (REC-AUDIT-005
 *  db-discovery-ai-3#6). The error holds the tool's own error text and never the credential, which is on standard output only. */
const unreadable = (what: string, r: { code: number; stderr: string }) => new CredentialStoreUnavailable(`${what} failed (exit ${r.code}): ${r.stderr.trim() || "no reason given"}`);
/** The "item not found" exit of `security` (errSecItemNotFound). */
const MAC_NOT_FOUND = 44;
/** `secret-tool` exits 1 with no error text when no item matches; a real failure writes its reason. */
const secretNotFound = (r: { code: number; stderr: string }) => r.code === 1 && !r.stderr.trim();

// `security -i` reads one command per line; the token alphabet (base64url) needs no quoting, the account is quoted.
const q = (s: string) => `"${s.replace(/["\\]/g, "")}"`;

export function macKeychain(run: Exec = exec): CredentialStore {
  return {
    async get(account) {
      const r = await run("security", ["find-generic-password", "-s", SERVICE, "-a", account, "-w"]);
      if (r.code === 0) return r.stdout.trim() || null;
      if (r.code === MAC_NOT_FOUND) return null;
      throw unreadable("keychain read", r);
    },
    async set(account, token) {
      checkToken(token, account);
      const r = await run("security", ["-i"], `add-generic-password -U -s ${SERVICE} -a ${q(account)} -w ${token}\n`);
      if (r.code !== 0) throw new CredentialStoreUnavailable(`keychain write failed: ${r.stderr.trim()}`);
    },
    async remove(account) {
      const r = await run("security", ["delete-generic-password", "-s", SERVICE, "-a", account]);
      if (r.code !== 0 && r.code !== MAC_NOT_FOUND) throw unreadable("keychain removal", r);
    },
  };
}

export function secretService(run: Exec = exec): CredentialStore {
  return {
    async get(account) {
      const r = await run("secret-tool", ["lookup", "service", SERVICE, "account", account]);
      if (r.code === 0) return r.stdout.trim() || null;
      if (secretNotFound(r)) return null;
      throw unreadable("secret service read", r);
    },
    async set(account, token) {
      checkToken(token, account);
      const r = await run("secret-tool", ["store", "--label", "CyberOS SDD connector", "service", SERVICE, "account", account], token);
      if (r.code !== 0) throw new CredentialStoreUnavailable(`secret service write failed: ${r.stderr.trim()}`);
    },
    async remove(account) {
      const r = await run("secret-tool", ["clear", "service", SERVICE, "account", account]);
      if (r.code !== 0 && !secretNotFound(r)) throw unreadable("secret service removal", r);
    },
  };
}

export function platformStore(platform: NodeJS.Platform = process.platform, run: Exec = exec): CredentialStore {
  if (platform === "darwin") return macKeychain(run);
  if (platform === "linux") return secretService(run);
  throw new CredentialStoreUnavailable(`no protected credential store for ${platform}; the connector does not store tokens in files`);
}

/** In-memory store for tests. */
export function memoryStore(): CredentialStore & { dump(): Map<string, string> } {
  const m = new Map<string, string>();
  return { get: async (a) => m.get(a) ?? null, set: async (a, t) => { checkToken(t, a); m.set(a, t); }, remove: async (a) => { m.delete(a); }, dump: () => m };
}
