// A fictitious installation for the installer tests (T-DIST01-04): a configuration on a reserved domain, and a world whose
// HTTPS and database calls are recorded, so each test can assert which connections were opened and what was sent.
import { chmodSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Io } from "../../installer/cli.mjs";
import type { Migration } from "../../installer/preflight.mjs";

export const REF = "abcdefghijklmnopqrst";
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const jwt = (claims: object) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}.c2lnbmF0dXJl`;
export const CA_FILE = fileURLToPath(new URL("../../supabase/prod-ca-2021.crt", import.meta.url));
/** The fictitious database password, assembled at run time so no source line reads as a credential to the secret scan. */
export const DB_PASSWORD = ["Db", "Secret", "Passw0rd"].join("-");

/** Valid values; the secrets are distinct strings a test can look for in the output. */
export function values(): Record<string, string> {
  return {
    APP_ORIGIN: "https://sdd.example.org",
    GOOGLE_WORKSPACE_DOMAIN: "example.org",
    ORGANIZATION_NAME: "Example Organization",
    FIRST_OWNER_EMAIL: "owner@example.org",
    NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt({ role: "anon", ref: REF }),
    SUPABASE_SERVICE_ROLE_KEY: jwt({ role: "service_role", ref: REF, note: "service-secret-marker" }),
    SDD_DATABASE_URL: `postgresql://postgres:${DB_PASSWORD}@db.${REF}.supabase.co:5432/postgres`,
    SDD_DATABASE_CA_FILE: CA_FILE,
    GOOGLE_OAUTH_CLIENT_ID: "123456789012-abcdef0123456789.apps.googleusercontent.com",
    GOOGLE_OAUTH_CLIENT_SECRET: "GOCSPX-oauth-secret-marker",
  };
}
export const SECRET_NAMES = ["SUPABASE_SERVICE_ROLE_KEY", "SDD_DATABASE_URL", "GOOGLE_OAUTH_CLIENT_SECRET"];

export function tmp(): string { return mkdtempSync(join(tmpdir(), "sdd-installer-")); }

/** A configuration file (mode 600) holding `vals`. */
export function configFile(dir: string, vals: Record<string, string> = values()): string {
  const p = join(dir, "install.env");
  writeFileSync(p, Object.entries(vals).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
  chmodSync(p, 0o600);
  return p;
}

export type World = {
  io: Io & { stdout: { write(s: string): void }; stderr: { write(s: string): void } };
  calls: { fetch: string[]; headers: Record<string, string>[]; connect: number; queries: string[]; cli: { args: string[]; env: Record<string, string>; cwd: string }[] };
  state: { applied: Migration[]; firstOwner: string | null };
  output: () => string;
};

/**
 * A world in which every HTTPS call answers `status` (Auth settings with Google sign-in `google`), the database holds
 * `applied` and the first owner's email, and the Supabase CLI lists and "pushes" the files staged in its work directory.
 * Database queries are answered by what they read; anything else answers no rows.
 */
export function world({ applied = [] as Migration[], status = 200, connectError, supabaseVersion = "2.119.0", google = true, cli = {} }:
  { applied?: Migration[]; status?: number; connectError?: Error; supabaseVersion?: string; google?: boolean;
    cli?: { dryRunStatus?: number; pushStatus?: number; dryRunExtra?: string; pushApplies?: number } } = {}): World {
  const calls: World["calls"] = { fetch: [], headers: [], connect: 0, queries: [], cli: [] };
  const state: World["state"] = { applied: [...applied], firstOwner: null };
  let text = "";
  const sink = { write: (s: string) => { text += s; } };
  const io: World["io"] = {
    env: {}, stdout: sink, stderr: sink, ask: null, nodeVersion: "22.11.0",
    run: () => ({ status: 0, stdout: `${supabaseVersion}\n` }),
    fetch: (async (url: string | URL, init?: RequestInit) => {
      calls.fetch.push(String(url));
      calls.headers.push({ ...(init?.headers as Record<string, string> | undefined) });
      if (String(url).endsWith("/auth/v1/settings") && status === 200) return Response.json({ external: { google } });
      return new Response(null, { status });
    }) as typeof fetch,
    connect: () => {
      calls.connect++;
      return {
        connect: async () => { if (connectError) throw connectError; },
        query: async (sql: string, params?: unknown[]) => {
          calls.queries.push(sql);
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
      calls.cli.push({ args, env, cwd });
      const staged = readdirSync(join(cwd, "supabase", "migrations")).sort();
      const pending = staged.filter((f) => !state.applied.some((a) => `${a.version}_${a.name}.sql` === f));
      if (args.includes("--dry-run"))
        return { status: cli.dryRunStatus ?? 0, stdout: `DRY RUN\nWould push these migrations:\n${pending.map((f) => ` • ${f}`).join("\n")}\n${cli.dryRunExtra ?? ""}` };
      for (const f of pending.slice(0, cli.pushApplies ?? pending.length)) state.applied.push({ version: f.slice(0, 4), name: f.slice(5, -4) });
      return { status: cli.pushStatus ?? 0, stdout: `Applying migration ${pending.join(", ")}\nFinished supabase db push.` };
    },
  };
  return { io, calls, state, output: () => text };
}
