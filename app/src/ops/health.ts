// Health probe (T-PLAN02-08; plan section 3.2 "Detection and operators"; runbook section 1). Each check runs with a timeout and
// ends ok or fail; the result names only those states and the time, never a row, an error text, a host or a key (failures are
// logged server-side). Checks: the app (it answered), the database (one indexed read through the server client that returns no
// row) and Supabase Auth (its JWKS answers). Plan section 3.2 also lists a Storage HEAD and one authorization check; they need a
// probe object and a probe identity provisioned in the deployment and are left to that operator step.
// Export freshness (T-PLAN02-06; PR #357 review M-1): when the deployment exports (BLOB_READ_WRITE_TOKEN set), the `export` check
// fails when the newest verified export recorded in export_runs (0092) is older than EXPORT_MAX_AGE_MINUTES (default 65) or none
// exists: the external uptime monitor then sees 503 whatever stopped the 30-minute schedule (a missing secret or token, a window
// left open, a killed function, a removed cron). One indexed read; the body still names only ok/fail.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Alert } from "./alerts";

export type CheckState = "ok" | "fail";
export type ProbeChecks = { database: () => Promise<void>; auth: () => Promise<void>; export?: () => Promise<void> };
export type ProbeResult = { status: CheckState; checks: { app: CheckState } & Partial<Record<keyof ProbeChecks, CheckState>>; at: string };
export const EXPORT_MAX_AGE_MINUTES = 65;
export const MAINTENANCE_ALERT_HOURS = 4;
/** A positive number from the environment, else the default. */
const setting = (v: string | undefined, d: number) => { const n = Number(v); return v !== undefined && Number.isFinite(n) && n > 0 ? n : d; };
type Freshness = { export_finished_at: string | null; maintenance_open_since: string | null };
async function freshness(client: SupabaseClient): Promise<Freshness> {
  const { data, error } = await client.rpc("ops_freshness", {});
  if (error) throw new Error(error.message);
  return data as Freshness;
}

/** The scheduled health check's second look (PR #357 review M-1): a maintenance window open longer than MAINTENANCE_ALERT_HOURS
 *  (default 4) refuses every write, the export and the jobs; S may have forgotten to end it. Null when none is open that long. */
export async function maintenanceAlert(client: SupabaseClient, env: Record<string, string | undefined> = process.env, now: () => Date = () => new Date()): Promise<Alert | null> {
  const { maintenance_open_since: since } = await freshness(client);
  const hours = setting(env.MAINTENANCE_ALERT_HOURS, MAINTENANCE_ALERT_HOURS);
  if (!since || now().getTime() - new Date(since).getTime() <= hours * 3_600_000) return null;
  return { source: "health-probe", severity: "critical", at: now().toISOString(),
    summary: `recovery in progress (maintenance) for more than ${hours} hours: writes, the 30-minute export and the scheduled jobs are refused until S ends it (runbook section 1 step 3)`,
    details: { open_since: since } };
}

const NIL = "00000000-0000-0000-0000-000000000000";

/** The deployed checks; `client` is called inside the database check, so a missing configuration fails that check alone. */
export function probeChecks(client: () => SupabaseClient, env: Record<string, string | undefined> = process.env, timeoutMs = 5000): ProbeChecks {
  const exportCheck = async () => {
    const { export_finished_at: at } = await freshness(client());
    const maxMs = setting(env.EXPORT_MAX_AGE_MINUTES, EXPORT_MAX_AGE_MINUTES) * 60_000;
    if (!at) throw new Error("no verified export recorded");
    if (Date.now() - new Date(at).getTime() > maxMs) throw new Error(`the newest verified export finished at ${at}, more than ${maxMs / 60_000} minutes ago`);
  };
  return {
    ...(env.BLOB_READ_WRITE_TOKEN ? { export: exportCheck } : {}),
    database: async () => {
      const { error } = await client().from("projects").select("id").eq("id", NIL).maybeSingle();
      if (error) throw new Error(error.message);
    },
    auth: async () => {
      const base = env.NEXT_PUBLIC_SUPABASE_URL;
      if (!base) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
      const r = await fetch(new URL("/auth/v1/.well-known/jwks.json", base), { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" }, signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw new Error(`JWKS answered ${r.status}`);
    },
  };
}

async function within(fn: () => Promise<void>, ms: number): Promise<CheckState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([fn(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms); })]);
    return "ok";
  } finally { clearTimeout(timer); }
}

export async function runProbe(checks: ProbeChecks, opts: { timeoutMs?: number; now?: () => Date } = {}): Promise<ProbeResult> {
  const names = Object.keys(checks) as Array<keyof ProbeChecks>;
  const states = await Promise.all(names.map((n) => within(checks[n]!, opts.timeoutMs ?? 5000).catch((e: unknown) => {
    console.error(`health probe: ${n} failed: ${(e as Error)?.message ?? e}`);
    return "fail" as const;
  })));
  const result = Object.fromEntries(names.map((n, i) => [n, states[i]])) as Record<keyof ProbeChecks, CheckState>;
  return { status: states.every((s) => s === "ok") ? "ok" : "fail", checks: { app: "ok", ...result }, at: (opts.now?.() ?? new Date()).toISOString() };
}

/** The failed check names, for the alert. */
export const failedChecks = (r: ProbeResult) => Object.entries(r.checks).filter(([, s]) => s === "fail").map(([n]) => n);
