// A fictitious installation for the installer tests (T-DIST01-04): a configuration on FIXTURE_DOMAIN, and a world whose
// HTTPS and database calls are recorded, so each test can assert which connections were opened and what was sent.
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { afterEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { AUTH_STAND_IN } from "../db";
import { testDir } from "../support/test_dir";
import type { Io } from "../../installer/cli.mjs";
import type { Migration } from "../../installer/preflight.mjs";

/** The domain of the fictitious installation (installer-example-values): the installer refuses the reserved example names
 *  (RFC 2606, RFC 6761), so the tests use a subdomain of the company's own domain that has no DNS record. Every request and
 *  mail of a test goes to the world below or to a local sink, never to this name. One constant: a change is one edit. */
export const FIXTURE_DOMAIN = "installer-fixture.cyberskill.world";
export const REF = "abcdefghijklmnopqrst";
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const jwt = (claims: object) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}.c2lnbmF0dXJl`;
export const CA_FILE = fileURLToPath(new URL("../../supabase/prod-ca-2021.crt", import.meta.url));
/** The fictitious database password, assembled at run time so no source line reads as a credential to the secret scan. */
export const DB_PASSWORD = ["Db", "Secret", "Passw0rd"].join("-");
/** The fictitious Vercel token, assembled at run time for the same reason. */
export const VERCEL_TOKEN_FIXTURE = ["vercelfixture", "tokenmarker", "0123"].join("");

/** Valid values; the secrets are distinct strings a test can look for in the output. */
export function values(): Record<string, string> {
  return {
    APP_ORIGIN: `https://sdd.${FIXTURE_DOMAIN}`,
    GOOGLE_WORKSPACE_DOMAIN: `${FIXTURE_DOMAIN}`,
    ORGANIZATION_NAME: "Example Organization",
    FIRST_OWNER_EMAIL: `owner@${FIXTURE_DOMAIN}`,
    NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt({ role: "anon", ref: REF }),
    SUPABASE_SERVICE_ROLE_KEY: jwt({ role: "service_role", ref: REF, note: "service-secret-marker" }),
    SDD_DATABASE_URL: `postgresql://postgres:${DB_PASSWORD}@db.${REF}.supabase.co:5432/postgres`,
    SDD_DATABASE_CA_FILE: CA_FILE,
    GOOGLE_OAUTH_CLIENT_ID: "123456789012-abcdef0123456789.apps.googleusercontent.com",
    GOOGLE_OAUTH_CLIENT_SECRET: "GOCSPX-oauth-secret-marker",
    VERCEL_TOKEN: VERCEL_TOKEN_FIXTURE,
    VERCEL_ORG_ID: "team_abcdefghijklmnop",
    VERCEL_PROJECT_ID: "prj_abcdefghijklmnopqrst",
  };
}
export const SECRET_NAMES = ["SUPABASE_SERVICE_ROLE_KEY", "SDD_DATABASE_URL", "GOOGLE_OAUTH_CLIENT_SECRET", "VERCEL_TOKEN"];

/** Further secrets of one test file, by name (hideAlso). */
const alsoHidden: Record<string, string> = {};
export function hideAlso(more: Record<string, string>): void { Object.assign(alsoHidden, more); }
/** Puts the name of each secret in place of its value in each text of a failure. It also reads the cause, and each list or object inside
 *  the failure. A colour code can divide a value, thus a text that holds a secret loses its colours. Limits: a value that the test runner
 *  cut short stays, and so does a value in the name of a property. An error in beforeAll, afterAll or onTestFinished does not come here. */
export function hideSecrets(error: object, read = new Set<object>()): void {
  const all = Object.entries({ ...Object.fromEntries(SECRET_NAMES.map((n) => [n, values()[n]])), "database password": DB_PASSWORD, ...alsoHidden });
  read.add(error);   // an object can hold itself
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(error))) {   // the message and the stack of an Error are not enumerable
    const v: unknown = d.value;
    if (v && typeof v === "object" && !read.has(v)) hideSecrets(v, read);
    const plain = typeof v === "string" ? stripVTControlCharacters(v) : "";
    if (all.some(([, s]) => plain.includes(s))) (error as Record<string, unknown>)[k] = all.reduce((t, [n, s]) => t.replaceAll(s, `[${n}]`), plain);
  }
}
// Each installer test file imports this file. Thus this hook reads each failed test of the installer after the hooks of that file.
afterEach(({ task }) => { for (const e of task.result?.errors ?? []) hideSecrets(e); });

/** The release's name in the environment of the function that a deploy brings (CYBEROS_RELEASE; T-ENT01-04). */
const deployedRelease = (cwd: string): string | undefined => {
  const f = join(cwd, ".vercel", "output", "functions", "api.func", ".vc-config.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as { environment?: Record<string, string> }).environment?.CYBEROS_RELEASE : undefined;
};

const made: string[] = [];
/** A new temporary directory, remembered so the reports written into it are scanned at the end (scanReports). testDir removes it
 *  after the last test of the file, so scanReports has read the reports before. */
export function tmp(): string { const d = testDir("sdd-installer-"); made.push(d); return d; }

const GITLEAKS_TOML = fileURLToPath(new URL("../../../.github/gitleaks.toml", import.meta.url));
export const HAS_GITLEAKS = spawnSync("gitleaks", ["version"], { encoding: "utf8" }).status === 0;

/**
 * Plan §6 DIST-02: every install report the tests produced, scanned with the gate's gitleaks rules (.github/gitleaks.toml)
 * and for the configured secret values. Returns {reports, findings}; gitleaks runs where it is installed (the local
 * rehearsal, precheck.sh), and the configured-value scan everywhere.
 */
export function scanReports(dirs: string[] = made): { reports: number; paths: string[]; findings: string[]; gitleaks: boolean } {
  const reports = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith("report.json")).map((f) => join(d, f)));
  const findings: string[] = [];
  const secrets = [...SECRET_NAMES.map((n) => values()[n]), DB_PASSWORD];
  for (const p of reports) {
    const text = readFileSync(p, "utf8");
    for (const s of secrets) if (text.includes(s)) findings.push(`${p}: a configured secret`);
  }
  if (HAS_GITLEAKS && reports.length) {
    const box = mkdtempSync(join(tmpdir(), "sdd-installer-reports-"));
    try {
      reports.forEach((p, i) => copyFileSync(p, join(box, `${i}-install-report.json`)));
      const r = spawnSync("gitleaks", ["dir", box, "--config", GITLEAKS_TOML, "--no-banner", "--redact", "--exit-code", "1"], { encoding: "utf8" });
      if (r.status !== 0) findings.push(`gitleaks: ${(r.stderr || r.stdout).split("\n").filter((l) => /leaks found|RuleID|File/.test(l)).join(" ")}`);
    } finally { rmSync(box, { recursive: true, force: true }); }
  }
  return { reports: reports.length, paths: reports, findings, gitleaks: HAS_GITLEAKS };
}

/** A configuration file (mode 600) holding `vals`. */
export function configFile(dir: string, vals: Record<string, string> = values()): string {
  const p = join(dir, "install.env");
  writeFileSync(p, Object.entries(vals).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
  chmodSync(p, 0o600);
  return p;
}

export type World = {
  io: Io & { stdout: { write(s: string): void }; stderr: { write(s: string): void } };
  calls: { fetch: string[]; headers: Record<string, string>[]; connect: number; queries: string[]; cli: { args: string[]; env: Record<string, string>; cwd: string; staged: string[] }[];
    vercel: { args: string[]; env: Record<string, string>; cwd: string; built: boolean; release?: string }[] };
  state: { applied: Migration[]; firstOwner: string | null; deployed: boolean;
    /** The project's stored files by bucket path, and its Auth accounts by id (the fake Storage and Auth admin API). */
    files: Map<string, Uint8Array>; accounts: Map<string, string>;
    /** The database of the project, when a test has one: the Auth admin API puts its rows there. */ authDb?: PGlite };
  output: () => string;
};

/**
 * A world in which every HTTPS call answers `status` (Auth settings with Google sign-in `google` and the `others` on), the database holds
 * `applied` and the first owner's email, and the Supabase CLI lists and "pushes" the files staged in its work directory.
 * Database queries are answered by what they read; anything else answers no rows.
 */
export function world({ applied = [] as Migration[], status = 200, connectError, supabaseVersion = "2.119.0", vercelVersion = "58.5.1", google = true, others = [], signup = true, cli = {}, deploy = {}, production = "served" }:
  { applied?: Migration[]; status?: number; connectError?: Error; supabaseVersion?: string; vercelVersion?: string; google?: boolean; others?: string[]; signup?: boolean; deploy?: { status?: number };
    /** What the fake Vercel API says the production domains serve after a deploy (drill-d1): the new deployment, another
     *  one (after an Instant Rollback), or nothing readable. */
    production?: "served" | "other" | "unreadable";
    cli?: { dryRunStatus?: number; pushStatus?: number; dryRunExtra?: string; pushApplies?: number; duringDryRun?: (state: World["state"]) => void; pushError?: string } } = {}): World {
  const calls: World["calls"] = { fetch: [], headers: [], connect: 0, queries: [], cli: [], vercel: [] };
  const state: World["state"] = { applied: [...applied], firstOwner: null, deployed: false, files: new Map(), accounts: new Map() };
  let text = "";
  const sink = { write: (s: string) => { text += s; } };
  const io: World["io"] = {
    env: {}, stdout: sink, stderr: sink, ask: null, nodeVersion: "22.11.0",
    wait: async () => {},   // the reads again of what production serves do not wait in a test (deploy.mjs REREAD_MS)
    run: (cmd: string) => ({ status: 0, stdout: cmd === "vercel" ? `Vercel CLI ${vercelVersion}\n${vercelVersion}\n` : `${supabaseVersion}\n` }),
    runVercel: (args, { cwd, env }) => {
      calls.vercel.push({ args, env, cwd, built: existsSync(join(cwd, ".vercel", "output", "config.json")), release: deployedRelease(cwd) });
      if (deploy.status && deploy.status !== 0) return { status: deploy.status, stdout: "Error: deployment failed" };
      state.deployed = true;
      return { status: 0, stdout: "Inspect: https://vercel.com/x/y\nProduction: https://sdd-example-abc123.vercel.app [3s]\n" };
    },
    fetch: (async (url: string | URL, init?: RequestInit) => {
      calls.fetch.push(String(url));
      calls.headers.push({ ...(init?.headers as Record<string, string> | undefined) });
      if (String(url).endsWith("/auth/v1/settings") && status === 200) return Response.json({ external: { google, email: false, ...Object.fromEntries(others.map((o) => [o, true])) }, disable_signup: !signup });
      const u = new URL(String(url));
      if (u.hostname === "api.vercel.com" && u.pathname.startsWith("/v13/") && production === "unreadable") return new Response(null, { status: 403 });
      if (u.pathname === "/v13/deployments/sdd-example-abc123.vercel.app") return Response.json({ id: "dpl_new", target: "production", readyState: "READY" });
      if (/^\/v9\/projects\/[^/]+\/domains$/.test(u.pathname)) return Response.json({ domains: [{ name: `sdd.${FIXTURE_DOMAIN}`, redirect: null, gitBranch: null }, { name: "sdd-example.vercel.app", redirect: null, gitBranch: null }] });
      if (u.pathname.startsWith("/v4/aliases/")) return Response.json({ deploymentId: production === "served" ? "dpl_new" : "dpl_old" });
      const read = /^\/storage\/v1\/object\/authenticated\/evidence\/(.+)$/.exec(u.pathname), write = /^\/storage\/v1\/object\/evidence\/(.+)$/.exec(u.pathname);
      if (read) { const b = state.files.get(decodeURIComponent(read[1])); return b ? new Response(Buffer.from(b)) : new Response("not found", { status: 404 }); }
      if (write && init?.method === "POST") {
        const p = decodeURIComponent(write[1]);
        if (state.files.has(p)) return Response.json({ error: "Duplicate", message: "The resource already exists" }, { status: 409 });
        state.files.set(p, new Uint8Array(init.body as Uint8Array)); return Response.json({ Key: `evidence/${p}` });
      }
      const account = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(u.pathname);
      if (account) return state.accounts.has(account[1]) ? Response.json({ id: account[1] }) : Response.json({ msg: "User not found" }, { status: 404 });
      if (u.pathname === "/auth/v1/admin/users" && init?.method === "POST") {
        const b = JSON.parse(String(init.body)) as { id: string; email: string };
        // as the real server does (restored_accounts_auth.test.ts): a password that nobody knows, and an email identity
        await state.authDb?.exec(AUTH_STAND_IN);
        await state.authDb?.query(`insert into auth.users (id, email, email_confirmed_at, encrypted_password) values ($1, $2, now(), $3)`, [b.id, b.email, "$2a$10$" + "x".repeat(53)]);
        await state.authDb?.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1::text, $1::uuid, $2, 'email')`, [b.id, JSON.stringify({ email: b.email })]);
        state.accounts.set(b.id, b.email); return Response.json({ id: b.id });
      }
      return new Response(null, { status });
    }) as typeof fetch,
    connect: () => {
      calls.connect++;
      return {
        connect: async () => { if (connectError) throw connectError; },
        query: async (sql: string, params?: unknown[]) => {
          calls.queries.push(sql);
          if (sql.includes("to_regclass")) return { rows: [{ present: true }] };
          if (sql.includes("supabase_migrations.schema_migrations")) return { rows: [...state.applied] };
          if (sql.includes("set_first_owner_email")) {
            state.firstOwner = String(params?.[0]).toLowerCase();
            return { rows: [{ r: { status: "set", first_owner_email: state.firstOwner } }] };
          }
          if (sql.includes("installation_settings")) return { rows: state.firstOwner ? [{ first_owner_email: state.firstOwner }] : [] };
          if (sql.includes("server_version_num")) return { rows: [{ n: 170000 }] };
          return { rows: [] };
        },
        end: async () => {},
      };
    },
    runCli: (args, { cwd, env }) => {
      const staged = readdirSync(join(cwd, "supabase", "migrations")).sort();
      calls.cli.push({ args, env, cwd, staged });
      const pending = staged.filter((f) => !state.applied.some((a) => `${a.version}_${a.name}.sql` === f));
      if (args.includes("--dry-run")) {
        cli.duringDryRun?.(state);
        return { status: cli.dryRunStatus ?? 0, stdout: `DRY RUN\nWould push these migrations:\n${pending.map((f) => ` • ${f}`).join("\n")}\n${cli.dryRunExtra ?? ""}` };
      }
      if (cli.pushError === "ETIMEDOUT") return { status: null, signal: "SIGTERM", error: "ETIMEDOUT", stdout: "Applying migration 0001" };   // as spawnSync at its time limit
      if (cli.pushError) return { status: null, error: cli.pushError, stdout: "" };   // the CLI never started
      for (const f of pending.slice(0, cli.pushApplies ?? pending.length)) state.applied.push({ version: f.slice(0, 4), name: f.slice(5, -4) });
      return { status: cli.pushStatus ?? 0, stdout: `Applying migration ${pending.join(", ")}\nFinished supabase db push.` };
    },
  };
  return { io, calls, state, output: () => text };
}
