// Health probe (T-PLAN02-08; plan section 3.2 "Detection and operators"; runbook section 1). Each check runs with a timeout and
// ends ok or fail; the result names only those states and the time, never a row, an error text, a host or a key (failures are
// logged server-side). Checks: the app (it answered), the database (one indexed read through the server client that returns no
// row) and Supabase Auth (its JWKS answers). Plan section 3.2 also lists a Storage HEAD and one authorization check; they need a
// probe object and a probe identity provisioned in the deployment and are left to that operator step.
import type { SupabaseClient } from "@supabase/supabase-js";

export type CheckState = "ok" | "fail";
export type ProbeChecks = { database: () => Promise<void>; auth: () => Promise<void> };
export type ProbeResult = { status: CheckState; checks: { app: CheckState } & Record<keyof ProbeChecks, CheckState>; at: string };

const NIL = "00000000-0000-0000-0000-000000000000";

/** The deployed checks; `client` is called inside the database check, so a missing configuration fails that check alone. */
export function probeChecks(client: () => SupabaseClient, env: Record<string, string | undefined> = process.env, timeoutMs = 5000): ProbeChecks {
  return {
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
  const states = await Promise.all(names.map((n) => within(checks[n], opts.timeoutMs ?? 5000).catch((e: unknown) => {
    console.error(`health probe: ${n} failed: ${(e as Error)?.message ?? e}`);
    return "fail" as const;
  })));
  const result = Object.fromEntries(names.map((n, i) => [n, states[i]])) as Record<keyof ProbeChecks, CheckState>;
  return { status: states.every((s) => s === "ok") ? "ok" : "fail", checks: { app: "ok", ...result }, at: (opts.now?.() ?? new Date()).toISOString() };
}

/** The failed check names, for the alert. */
export const failedChecks = (r: ProbeResult) => Object.entries(r.checks).filter(([, s]) => s === "fail").map(([n]) => n);
