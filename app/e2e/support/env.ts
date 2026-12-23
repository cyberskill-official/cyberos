// Run settings of the Playwright smoke, read once by the config, the fixtures and the evidence reporter (T-QUAL01-04).
import { execSync } from "node:child_process";
import { join, resolve } from "node:path";
import local from "./local.json";

const STAGING_REF = "aizqfuyuyghzzwgyiffm";   // the only remote project the smoke may write synthetic data to (as app/tests/db.ts)
const mode = (process.env.E2E_MODE ?? "local") as "local" | "staging";
if (mode !== "local" && mode !== "staging") throw new Error(`E2E_MODE must be local or staging, not ${mode}`);
const need = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`E2E_MODE=staging needs ${k}`); return v; };
const appDir = resolve(__dirname, "..", "..");
const git = (args: string) => { try { return execSync(`git ${args}`, { cwd: appDir, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } }).toString().trim(); } catch { return ""; } };
const commit = process.env.E2E_COMMIT ?? (git("rev-parse HEAD") || "unknown");
// a run on a tree with uncommitted changes outside the evidence folder is not evidence for <commit>; it is recorded as dirty
const dirty = git("status --porcelain --untracked-files=no -- . ../sdd/tools ../.github").split("\n").filter(Boolean);

export const E2E = {
  mode,
  appPort: Number(process.env.E2E_APP_PORT ?? local.appPort),
  baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_APP_PORT ?? local.appPort}`,
  supabaseURL: mode === "local" ? `http://127.0.0.1:${process.env.E2E_SUPABASE_PORT ?? local.supabasePort}` : need("E2E_SUPABASE_URL"),
  anonKey: mode === "local" ? local.anonKey : need("E2E_SUPABASE_ANON_KEY"),
  serviceKey: mode === "local" ? local.serviceKey : need("E2E_SUPABASE_SERVICE_ROLE_KEY"),
  // installation configuration the app is started with in local mode; in staging mode, the values the operator started it with
  organizationName: mode === "local" ? "Example Organization" : need("E2E_ORGANIZATION_NAME"),
  signInDomain: mode === "local" ? "example.org" : need("E2E_SIGN_IN_DOMAIN"),
  syntheticPassword: process.env.E2E_SYNTHETIC_PASSWORD ?? "e2e-synthetic-users-only-1",
  commit, dirty,
  evidence: process.env.E2E_EVIDENCE !== "0",
  evidenceRoot: join(appDir, "..", "sdd", "records", "evidence", "e2e"),
  evidenceDir: process.env.E2E_EVIDENCE_DIR ?? join(appDir, "..", "sdd", "records", "evidence", "e2e", commit),
};
if (mode === "staging" && !E2E.supabaseURL.includes(STAGING_REF)) {
  throw new Error(`refusing to run the smoke against ${E2E.supabaseURL}: only the staging branch (${STAGING_REF}) may receive synthetic e2e data`);
}
if (mode === "staging" && !process.env.E2E_BASE_URL) throw new Error("E2E_MODE=staging needs E2E_BASE_URL (the app built from the tested commit, started against the staging branch)");
