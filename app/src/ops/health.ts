// Health probe (T-PLAN02-08; plan section 3.2 "Detection and operators"; runbook section 1). Each check runs with a timeout and
// ends ok or fail; the result names only those states and the time, never a row, an error text, a host or a key (failures are
// logged server-side). Checks: the app (it answered), the database (one indexed read through the server client that returns no
// row) and Supabase Auth (its JWKS answers). Plan section 3.2 also lists a Storage HEAD and one authorization check; they need a
// probe object and a probe identity provisioned in the deployment and are left to that operator step.
// Export freshness (T-PLAN02-06; PR #357 review M-1, M-2, L-6): an export is expected of the deployment when VERCEL_ENV is
// production, EXPORT_EXPECTED is 1 or true (review N-8: 0, false or empty leave it off), the Blob token is set, or the database
// has ever recorded an export (export_runs, 0092: a database that has exported must keep exporting). Then the `export` check fails when the store is not configured (no
// BLOB_READ_WRITE_TOKEN: the token's absence never switches the check off), or the newest verified export is older than
// EXPORT_MAX_AGE_MINUTES (default 45: one late run passes, a missed one does not, and the alarm fires before D-025's 1 h of lost
// changes is reached), or none exists. The external uptime monitor then sees 503 whatever stopped the 30-minute schedule (a missing
// secret or token, a window left open, a killed function, a removed cron). One indexed read (ops_freshness). When nothing in the
// environment expects an export and that read returns an error, the probe leaves the check out (the database check reports the
// failure). When the read does not answer in time, the check fails, as runProbe's timeout does for every check (pr357-review-lows
// N-9). The body names only ok/fail.
// The scheduler's secret (revision v0.26.2; ADR-016 point 1a): the `scheduler_secret` check fails when CRON_SECRET is shorter than
// 16 characters or starts with a service credential's prefix (cronAuthorized then authorizes nothing, so every job route answers
// 401 and no job runs), and is left out when none is set, so an installation without a scheduler stays healthy. It never names the
// value; the public /api/v1/health shows it, so an operator sees a secret the scheduled probe itself could never report.
// The schema (drill-lows D2; migration 0223): the `schema` check compares two versions. One is the newest migration that the
// database records as applied. The other is this application's SCHEMA_MIGRATION. The check fails when they differ, in either
// direction. An application older than the schema fails it (a rollback of the application only, drill finding D2). A migration
// not yet applied fails it too. The versions have four digits, as the migration files do, because the database compares them as
// text. A failure of `schema` alone is expected only after an Instant Rollback (runbook section 2) and during an upgrade (runbook
// section 0). At any other time it is a fault, for example a missing function or a lost grant. The check is
// left out when the database keeps no record of applied migrations (a local test database). It fails when the read is refused
// because the function is missing or the role may not run it. It is left out on any other error of the read. The `database`
// check reports a database that does not answer. The body names ok or fail only.
// The request hash (replay-args-hash, review M-2 of 3d3851524; migration 0230): the `request_hash` check sends a random hash
// through the server's database client, as each write request does, and reads it back from SQL (ops_request_hash). It fails when
// the answer is not that hash: a proxy, a client or a PostgREST setting that drops the header would else make every replay keep
// the old rule (the operation and the actor), with no sign. It fails when the read is refused because the function is missing
// or the role may not run it. It is left out on any other error of the read; the `database` check reports a database that does
// not answer. A failure makes /api/v1/health answer 503, so the release check of the runbook (section 0 step 2) and the uptime
// monitor see it, and the scheduled health check sends its alert.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseOrigin } from "@/config/installation";
import { schedulerSecretState, type Alert } from "./alerts";
import { SCHEMA_MIGRATION } from "@/domain/export";
import { runWithHash } from "@/db/requestHash";

export type CheckState = "ok" | "fail";
/** A check that resolves "skip" does not apply to this deployment and is left out of the result. */
export type ProbeChecks = { database: () => Promise<void>; auth: () => Promise<void>; export?: () => Promise<void | "skip">; scheduler_secret?: () => Promise<void | "skip">;
  schema?: () => Promise<void | "skip">; request_hash?: () => Promise<void | "skip"> };
export type ProbeResult = { status: CheckState; checks: { app: CheckState } & Partial<Record<keyof ProbeChecks, CheckState>>; at: string };
export const EXPORT_MAX_AGE_MINUTES = 45;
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
/** The error codes of the schema read that fail the `schema` check: no such function, or no right to run it (review 1b L-4). */
const SCHEMA_READ_FAULTS = ["PGRST202", "42883", "42501"];

/** The deployed checks; `client` is called inside the database check, so a missing configuration fails that check alone. */
export function probeChecks(client: () => SupabaseClient, env: Record<string, string | undefined> = process.env, timeoutMs = 5000): ProbeChecks {
  const exportCheck = async (): Promise<void | "skip"> => {
    const byEnv = env.VERCEL_ENV === "production" || /^(1|true)$/i.test(env.EXPORT_EXPECTED ?? "") || Boolean(env.BLOB_READ_WRITE_TOKEN);
    let at: string | null;
    try { ({ export_finished_at: at } = await freshness(client())); }
    catch (e) { if (byEnv) throw e; return "skip"; }
    if (!byEnv && !at) return "skip";
    if (!env.BLOB_READ_WRITE_TOKEN) throw new Error("export store not configured: BLOB_READ_WRITE_TOKEN is not set");
    const maxMs = setting(env.EXPORT_MAX_AGE_MINUTES, EXPORT_MAX_AGE_MINUTES) * 60_000;
    if (!at) throw new Error("no verified export recorded");
    if (Date.now() - new Date(at).getTime() > maxMs) throw new Error(`the newest verified export finished at ${at}, more than ${maxMs / 60_000} minutes ago`);
  };
  const schedulerSecret = async (): Promise<void | "skip"> => {
    const state = schedulerSecretState(env);
    if (state === "unset") return "skip";
    if (state === "short") throw new Error("CRON_SECRET is shorter than 16 characters");
    if (state === "prefixed") throw new Error("CRON_SECRET starts with a service credential's prefix (cron_secret_service_prefix)");
  };
  const schema = async (): Promise<void | "skip"> => {
    let r: { data: unknown; error: { code?: string } | null };
    try { r = await client().rpc("ops_schema_migration", {}); }
    catch { return "skip"; }   // the database check reports a database that does not answer
    // a missing function (PostgREST PGRST202, Postgres 42883) or a missing right (42501) is a fault of this check: it fails
    if (r.error && SCHEMA_READ_FAULTS.includes(String(r.error.code))) throw new Error(`the schema read is refused (${String(r.error.code)})`);
    if (r.error) return "skip";
    const data = r.data;
    if (data === null || data === undefined) return "skip";
    if (data !== SCHEMA_MIGRATION) throw new Error(`the database's newest applied migration is ${String(data)}; this application is built for ${SCHEMA_MIGRATION}`);
  };
  const requestHash = async (): Promise<void | "skip"> => {
    const sent = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
    let r: { data: unknown; error: { code?: string } | null };
    try { r = await runWithHash(sent, false, async () => client().rpc("ops_request_hash", {})); }
    catch { return "skip"; }   // the database check reports a database that does not answer
    if (r.error && SCHEMA_READ_FAULTS.includes(String(r.error.code))) throw new Error(`the request hash read is refused (${String(r.error.code)})`);
    if (r.error) return "skip";
    if (r.data !== sent) throw new Error("the request hash header does not reach the database: a reused request id with other inputs is not refused");
  };
  return {
    export: exportCheck,
    scheduler_secret: schedulerSecret,
    schema,
    request_hash: requestHash,
    database: async () => {
      const { error } = await client().from("projects").select("id").eq("id", NIL).maybeSingle();
      if (error) throw new Error(error.message);
    },
    auth: async () => {
      const base = supabaseOrigin(env);   // the one read of it (pr361-review-lows L5): a missing or malformed value fails the check
      const r = await fetch(new URL("/auth/v1/.well-known/jwks.json", base), { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" }, signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw new Error(`JWKS answered ${r.status}`);
    },
  };
}

/** `fn`'s answer, or an error after `ms`. */
async function inTime<T>(fn: () => PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([fn(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms); })]); }
  finally { clearTimeout(timer); }
}
const within = async (fn: () => Promise<void | "skip">, ms: number): Promise<CheckState | "skip"> => (await inTime(fn, ms)) === "skip" ? "skip" : "ok";

/** The alert of the unattended GOD acts (REQ-GOD-09; ADR-012 point 8; revision v0.44, T-GOD02-11): the count of the 30 minutes before
 *  the quarter hour of the run, from the GOD record, which no act changes. Null when the count is zero. When the read fails or does
 *  not answer in time, the alert says "count unknown". It names no act, no agent and no person. It needs no email, no SDD, no
 *  person's address and no open write path, so no act stops it. */
export async function godUnattendedAlert(client: () => SupabaseClient, now: () => Date = () => new Date(), timeoutMs = 5000): Promise<Alert | null> {
  let count: number | null = null;
  try {
    const { data, error } = await inTime(() => client().rpc("ops_god_unattended", {}), timeoutMs);
    if (error) throw new Error(error.message);
    if (typeof data !== "number" || !Number.isInteger(data) || data < 0) throw new Error("the answer is not a count");
    count = data;
  } catch (e) { console.error(`god-unattended: the count was not read: ${(e as Error)?.message ?? e}`); }
  if (count === 0) return null;
  return { source: "god-unattended", severity: "warning", at: now().toISOString(), details: { count: count ?? "unknown" },
    summary: `${count === null ? "count unknown: GOD acts of agents that run unattended" : `${count} GOD act${count === 1 ? "" : "s"} of agents that run unattended`}, applied in the 30 minutes before this quarter hour (operator guide, section 13)` };
}

export async function runProbe(checks: ProbeChecks, opts: { timeoutMs?: number; now?: () => Date } = {}): Promise<ProbeResult> {
  const names = Object.keys(checks) as Array<keyof ProbeChecks>;
  const all = await Promise.all(names.map((n) => within(checks[n]!, opts.timeoutMs ?? 5000).catch((e: unknown) => {
    console.error(`health probe: ${n} failed: ${(e as Error)?.message ?? e}`);
    return "fail" as const;
  })));
  const kept = names.map((n, i) => [n, all[i]] as const).filter((x): x is readonly [keyof ProbeChecks, CheckState] => x[1] !== "skip");
  const states = kept.map(([, s]) => s);
  const result = Object.fromEntries(kept) as Partial<Record<keyof ProbeChecks, CheckState>>;
  return { status: states.every((s) => s === "ok") ? "ok" : "fail", checks: { app: "ok", ...result }, at: (opts.now?.() ?? new Date()).toISOString() };
}

/** The public probe's memo (pr348-review-lows L-5): anyone may call /api/v1/health, and each call runs a database read and a JWKS
 *  fetch, so a result is used again for PUBLIC_PROBE_MEMO_MS after its run, and calls that come during a run wait for that run.
 *  The body's `at` is the time of the run, so a monitor sees how old the result is. The scheduled health check never uses it. */
export const PUBLIC_PROBE_MEMO_MS = 15_000;
let memo: { at: number; result: Promise<ProbeResult> } | null = null;
export function publicProbe(run: () => Promise<ProbeResult>, clockMs: () => number = () => performance.now()): Promise<ProbeResult> {
  const t = clockMs();
  if (memo && t - memo.at < PUBLIC_PROBE_MEMO_MS) return memo.result;
  const mine = { at: t, result: run() };
  memo = mine;
  mine.result.then((r) => { if (memo === mine) memo = { at: clockMs(), result: Promise.resolve(r) }; }, () => { if (memo === mine) memo = null; });
  return mine.result;
}
/** Forget the memo: for tests, which change a check's state between calls. */
export function forgetPublicProbe() { memo = null; }

/** The failed check names, for the alert. */
export const failedChecks = (r: ProbeResult) => Object.entries(r.checks).filter(([, s]) => s === "fail").map(([n]) => n);
