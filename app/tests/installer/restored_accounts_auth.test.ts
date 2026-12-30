// The sign-in accounts that a restore makes, on a real Auth server (REQ-DIST-14, REQ-DIST-15; AC-DIST-04; ADR-004 restore path). A
// restored person signs in with Google and passes the owner's identity checks; an account with a password or with another way to sign
// in is still refused. The fake Auth of the other tests cannot show what the server puts on an account, or what a sign-in changes.
//
// It runs only with LOCAL_AUTH=1 and Docker, and needs these images on the machine (--pull=never: it downloads nothing). It makes three
// containers of its own, on 127.0.0.1, and removes them at the end: PostgreSQL, the Auth server, and a stand-in for Google that the
// Auth server finds at accounts.google.com, inside the container network only. All people and addresses are examples.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { recreateAccounts, restoredPeople, SIGN_IN_RIGHTS, signInTablesAllowed } from "../../installer/accounts-files.mjs";
import { connectClient } from "../../installer/pg-connect.mjs";
import { testDir } from "../support/test_dir";

const POSTGRES = "public.ecr.aws/supabase/postgres:17.12.0.012", AUTH = "public.ecr.aws/supabase/gotrue:v2.200.0", NODE = "node:22-bookworm-slim";
const NAME = `cyberos-restored-${process.pid}`, DB = `${NAME}-db`, SERVER = `${NAME}-auth`, GOOGLE = `${NAME}-google`;
const password = randomBytes(12).toString("hex"), secret = randomBytes(32).toString("hex");
const run = (cmd: string, args: string[], input?: string) => execFileSync(cmd, args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();
const docker = (...args: string[]) => run("docker", args);
const psql = (user: string, text: string) => run("docker", ["exec", "-i", DB, "psql", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-U", user, "-d", "postgres"], text);
const port = (name: string, inner: number) => docker("port", name, String(inner)).split("\n")[0].split(":").at(-1)!;
async function until(what: string, ready: () => unknown) {
  for (let i = 0; i < 90; i++) { try { if (await ready()) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 1000)); }
  throw new Error(`${what} did not start`);
}
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
function key(role: string) {
  const now = Math.floor(Date.now() / 1000), text = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role, iss: "local", iat: now, exp: now + 3600 })}`;
  return `${text}.${createHmac("sha256", secret).update(text).digest("base64url")}`;
}

/** The stand-in for Google: the discovery document, its key, and an ID token for the address that the code names. */
const GOOGLE_JS = `
const { createServer } = require("node:https"), { readFileSync } = require("node:fs"), { generateKeyPairSync, createSign, createHash } = require("node:crypto");
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 }), iss = "https://accounts.google.com";
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
createServer({ key: readFileSync("/g/key.pem"), cert: readFileSync("/g/cert.pem") }, (q, s) => {
  const parts = []; q.on("data", (d) => parts.push(d)); q.on("end", () => {
    const send = (v) => { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(v)); };
    if (q.url === "/.well-known/openid-configuration") return send({ issuer: iss, authorization_endpoint: iss + "/auth", token_endpoint: iss + "/token", userinfo_endpoint: iss + "/userinfo",
      jwks_uri: iss + "/keys", id_token_signing_alg_values_supported: ["RS256"], response_types_supported: ["code"], subject_types_supported: ["public"] });
    if (q.url === "/keys") return send({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k", alg: "RS256", use: "sig" }] });
    const email = Buffer.from(new URLSearchParams(Buffer.concat(parts).toString()).get("code") ?? "", "base64url").toString(), now = Math.floor(Date.now() / 1000);
    const text = b64({ alg: "RS256", kid: "k", typ: "JWT" }) + "." + b64({ iss, aud: "local", azp: "local", sub: createHash("sha256").update(email).digest("hex"), email, email_verified: true, name: "Example", iat: now, exp: now + 600 });
    send({ access_token: "example", token_type: "Bearer", expires_in: 600, id_token: text + "." + createSign("RSA-SHA256").update(text).sign(privateKey).toString("base64url") });
  });
}).listen(443, "0.0.0.0");`;

describe.skipIf(process.env.LOCAL_AUTH !== "1")("the sign-in accounts of a restore on a real Auth server", { timeout: 300_000 }, () => {
  let url = "", db: Client; const ids: Record<string, string> = {};
  const mail = (name: string) => `${name}@example.com`;
  const q = async <T extends object>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
  /** The installer calls the address of a project, where the Auth server is at /auth/v1. */
  const project: typeof fetch = (u, init) => fetch(String(u).replace("/auth/v1", ""), init);
  const values = () => ({ NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key("service_role") });
  const connect = () => connectClient(`postgres://postgres:${password}@127.0.0.1:${port(DB, 5432)}/postgres`);
  /** The role and the connection of the installer: postgres, which owns nothing in the schema auth. */
  const withClient = async <T>(fn: (c: Client) => Promise<T>): Promise<T> => {
    const c = connect();
    await c.connect(); try { return await fn(c); } finally { await c.end(); }
  };
  /** The step of the restore: an account for each person that the restored tables hold. */
  const restore = async () => recreateAccounts({ values: values(), fetch: project, withClient, people: await withClient(restoredPeople) });
  const restored = async (n: string) => { ids[n] = randomUUID(); await q("insert into public.users (id, email, admitted_at) values ($1, $2, now())", [ids[n], mail(n)]); };
  const admin = async (body: object) => {
    const r = await project(`${url}/auth/v1/admin/users`, { method: "POST", headers: { authorization: `Bearer ${key("service_role")}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    expect(r.status).toBe(200);
  };
  /** A whole Google sign-in: the redirect to Google, and its callback with a code. Gives the id of the account that signed in. */
  async function googleSignIn(name: string): Promise<string> {
    const go = await fetch(`${url}/authorize?provider=google`, { redirect: "manual" });
    if (go.status !== 302) throw new Error(`no redirect to Google: ${go.status} ${await go.text()} ${docker("logs", "--tail", "4", SERVER)}`);
    const state = new URL(go.headers.get("location")!).searchParams.get("state")!;
    const back = await fetch(`${url}/callback?state=${encodeURIComponent(state)}&code=${Buffer.from(mail(name)).toString("base64url")}`, { redirect: "manual" });
    const token = new URLSearchParams(new URL(back.headers.get("location")!).hash.slice(1)).get("access_token");
    if (!token) throw new Error(`no sign-in: ${back.headers.get("location")}`);
    return (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { sub: string }).sub;
  }
  const account = async (name: string) => (await q<{ providers: string[]; password: boolean; why: string | null }>(`select
      coalesce((select array_agg(i.provider order by i.provider) from auth.identities i where i.user_id = u.id), '{}') as providers,
      coalesce(u.encrypted_password, '') <> '' as password, public.owner_identity_refusal(u.id, u.email) as why from auth.users u where u.id = $1`, [ids[name]]))[0];
  const owner = async () => (await q<{ user_id: string }>("select user_id from public.org_admins where effective_to is null")).map((r) => r.user_id);
  const handOver = async (to: string, by: string) => (await q<{ r: Record<string, unknown> }>("select public.hand_over_org_admin($1, $2, $3) as r", [ids[to], ids[by], randomUUID()]))[0].r;

  beforeAll(async () => {
    const dir = testDir("restored-accounts-");
    run("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=accounts.google.com", "-addext", "subjectAltName=DNS:accounts.google.com",
      "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem")]);
    writeFileSync(join(dir, "google.js"), GOOGLE_JS);
    docker("network", "create", NAME);
    docker("create", "--pull=never", "--name", GOOGLE, "--network", NAME, "--network-alias", "accounts.google.com", NODE, "node", "/g/google.js");
    docker("cp", dir, `${GOOGLE}:/g`); docker("start", GOOGLE);
    docker("run", "-d", "--pull=never", "--name", DB, "--network", NAME, "-p", "127.0.0.1::5432", "-e", `POSTGRES_PASSWORD=${password}`, POSTGRES);
    // the image starts the server two times: only the second one listens on the network
    await until("PostgreSQL", () => { docker("exec", DB, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"); return psql("supabase_admin", "select 1") === "1"; });
    psql("supabase_admin", `alter role supabase_auth_admin with password '${password}'; alter role postgres with password '${password}'`);
    docker("create", "--pull=never", "--name", SERVER, "--network", NAME, "-p", "127.0.0.1::9999", ...Object.entries({
      GOTRUE_API_HOST: "0.0.0.0", GOTRUE_API_PORT: "9999", API_EXTERNAL_URL: "http://localhost", GOTRUE_SITE_URL: "http://localhost:3000", SSL_CERT_FILE: "/google.pem",
      GOTRUE_DB_DRIVER: "postgres", GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:${password}@${DB}:5432/postgres?search_path=auth`,
      GOTRUE_JWT_SECRET: secret, GOTRUE_JWT_EXP: "3600", GOTRUE_JWT_AUD: "authenticated", GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated", GOTRUE_JWT_ADMIN_ROLES: "service_role",
      GOTRUE_EXTERNAL_EMAIL_ENABLED: "false", GOTRUE_EXTERNAL_PHONE_ENABLED: "false", GOTRUE_MAILER_AUTOCONFIRM: "false", GOTRUE_DISABLE_SIGNUP: "false",
      GOTRUE_EXTERNAL_GOOGLE_ENABLED: "true", GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID: "local", GOTRUE_EXTERNAL_GOOGLE_SECRET: "local", GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI: "http://localhost/callback",
    }).flatMap(([k, v]) => ["-e", `${k}=${v}`]), AUTH);
    docker("cp", join(dir, "cert.pem"), `${SERVER}:/google.pem`); docker("start", SERVER);
    url = `http://127.0.0.1:${port(SERVER, 9999)}`;
    await until("the Auth server", async () => (await fetch(`${url}/health`)).ok);
    const migrations = join(__dirname, "..", "..", "supabase", "migrations");
    for (const f of readdirSync(migrations).filter((x) => x.endsWith(".sql")).sort()) psql("postgres", `begin;\n${readFileSync(join(migrations, f), "utf8")}\ncommit;`);
    db = connect(); await db.connect();
    // the people as the restored tables hold them; the first one is the owner
    for (const n of ["owner", "next", "heir"]) await restored(n);
    ids.job = randomUUID(); await q("insert into public.users (id, email, display_name, kind) values ($1::uuid, $1::text || '@service.invalid', 'A job', 'service')", [ids.job]);
    await q("insert into public.org_admins (user_id) values ($1)", [ids.owner]);
  }, 300_000);
  afterAll(async () => {
    await db?.end().catch(() => undefined);
    for (const args of [["rm", "-f", "-v", SERVER, DB, GOOGLE], ["network", "rm", NAME]]) try { docker(...args); } catch { /* it was not made */ }
  });

  it("makes each person's account with no password and no identity, none for a service identity, and the first Google sign-in reaches it", async () => {
    expect(await restore()).toEqual({ created: 3, existing: 0, failed: 0, reasons: [], kept: 0 });
    expect(await account("job")).toBeUndefined();
    // the queries and the statement of the runbook, sections 3 and 8, as the installer's role
    const runbook = readFileSync(join(__dirname, "..", "..", "..", "sdd", "plan", "ops", "runbook.md"), "utf8");
    expect(runbook).toContain(`\`${SIGN_IN_RIGHTS};\``);
    expect(await withClient(signInTablesAllowed)).toBe(true);
    const left = /`(select count\(\*\) filter[^`]*;)`/.exec(runbook)![1], byHand = /`(with p as [^`]*;)`/.exec(runbook)![1];
    expect(await q(left)).toEqual([{ passwords: "0", email_identities: "0" }]);
    const hand = randomUUID(); await admin({ id: hand, email: mail("hand"), email_confirm: true });
    expect(await q(left)).toEqual([{ passwords: "1", email_identities: "1" }]);
    await q(byHand.replaceAll("<ids>", `'${hand}'`));
    expect(await q(left)).toEqual([{ passwords: "0", email_identities: "0" }]);
    for (const n of ["owner", "next", "heir"]) {
      expect(await account(n)).toEqual({ providers: [], password: false, why: "unverified" });   // nobody is the owner before Google says who it is
      expect(await googleSignIn(n)).toBe(ids[n]);
      expect(await account(n)).toEqual({ providers: ["google"], password: false, why: null });
    }
  });
  it("a restored person takes the owner role by a handover and by an owner recovery", async () => {
    expect(await handOver("next", "owner")).toMatchObject({ status: "moved" });
    expect(await owner()).toEqual([ids.next]);
    await q("select public.start_owner_recovery($1, 'Operator', 'a test', $2)", [mail("heir"), randomUUID()]);
    expect((await q<{ r: object }>("select public.recover_owner($1, $2) as r", [ids.heir, randomUUID()]))[0].r).toMatchObject({ status: "moved" });
    expect(await owner()).toEqual([ids.heir]);
  });
  it("an account that was there before the restore stays as it is, and its password still refuses the owner role", async () => {
    await restored("early");
    await admin({ id: ids.early, email: mail("early"), email_confirm: true, password: randomBytes(12).toString("hex") });
    expect(await restore()).toEqual({ created: 0, existing: 4, failed: 0, reasons: [], kept: 1 });
    expect(await googleSignIn("early")).toBe(ids.early);
    expect(await account("early")).toEqual({ providers: ["email", "google"], password: true, why: "other-identity" });
    expect(await handOver("early", "heir")).toMatchObject({ status: "refused", cause: "other-identity" });
    // the email identity alone is still a refusal; first_owner.test.ts holds the password alone
    await q("update auth.users set encrypted_password = '' where id = $1", [ids.early]);
    expect((await account("early")).why).toBe("other-identity");
    expect(await owner()).toEqual([ids.heir]);
  });
});
