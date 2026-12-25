// Alert path (T-PLAN02-08; plan section 3.2 "Detection and operators"; runbook sections 0 and 1; DEC-018: primary operator
// Stephen, backup Demo, Saigon business hours). The scheduled jobs (health probe, nightly journal hash check, hourly mirror
// parity sweeper of T-PLAN02-05, 30-minute logical export of T-PLAN02-06; all on Vercel Cron, DEC-179) hand an Alert to
// a Notifier; it is always logged server-side (the platform's function log) and, when ALERT_WEBHOOK_URL is set, posted as
// {text} to that webhook (a chat incoming webhook or an email relay the operators choose; the channel is an operator step).
// Severity info is a heartbeat, not an alert: the nightly journal check posts its chain head on every clean run, so the record
// lives outside the database and a run that stopped shows as a missing heartbeat (runbook section 1).
// The jobs are called only by the scheduler: Authorization: Bearer CRON_SECRET (the Vercel cron convention).
import { createHash, timingSafeEqual } from "node:crypto";
import { CREDENTIAL_PREFIX } from "@/domain/identities";

export type Alert = {
  source: "health-probe" | "journal-check" | "god-check" | "mirror-sweeper" | "logical-export" | "notice-sender" | "god-unattended";   // god-unattended: GOD acts of agents that run unattended, a count (T-GOD02-11); god-check: the GOD record check (T-GOD02-06); notice-sender: failed notices, codes and a count only (ADR-012 point 6)
  severity: "critical" | "warning" | "info";
  summary: string;
  details: Record<string, unknown>;
  at: string;
};
export interface Notifier { notify(alert: Alert): Promise<void> }

/** A job run under a GOD act names who started it in every alert it raises (ADR-016 point 1a; T-GOD02-04a): the identity's users.id
 *  as `started_by` in the alert's details. A run by the scheduler (null) raises its alerts as before. */
export function namingStarter(n: Notifier, startedBy: string | null): Notifier {
  if (startedBy === null) return n;
  return { notify: (a) => n.notify({ ...a, details: { ...a.details, started_by: startedBy } }) };
}

/** One message for every channel: what failed, the details and where the operator starts (runbook section 1). */
export function alertText(a: Alert): string {
  return [`CyberOS ${a.severity === "info" ? "HEARTBEAT" : "ALERT"} [${a.severity}] ${a.source}: ${a.summary}`, `At: ${a.at}`, `Details: ${JSON.stringify(a.details)}`,
    "Runbook: sdd/plan/ops/runbook.md section 1 (operators: Stephen primary, Demo backup; DEC-018)"].join("\n");
}

export const logNotifier: Notifier = { notify: async (a) => { if (a.severity === "info") console.info(alertText(a)); else console.error(alertText(a)); } };

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
/** Posts {text} to the webhook; https only (localhost excepted, for a local relay). A non-2xx answer fails the notify. */
export function webhookNotifier(url: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): Notifier {
  const u = new URL(url);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && LOCAL.test(u.hostname))) throw new Error("ALERT_WEBHOOK_URL must be an https URL");
  return { notify: async (a) => {
    const r = await fetchImpl(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: alertText(a) }), signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`alert webhook answered ${r.status}`);
  } };
}

/** The log always; the webhook too when configured. Every channel is tried; the first failure is thrown afterwards. */
export function notifierFromEnv(env: Record<string, string | undefined> = process.env): Notifier {
  const channels: Notifier[] = [logNotifier];
  if (env.ALERT_WEBHOOK_URL) channels.push(webhookNotifier(env.ALERT_WEBHOOK_URL));
  return { notify: async (a) => {
    const failed = (await Promise.allSettled(channels.map((c) => c.notify(a)))).find((r) => r.status === "rejected");
    if (failed) throw (failed as PromiseRejectedResult).reason;
  } };
}

/** The fixed error logged when CRON_SECRET starts with the service prefix (revision v0.26.2): every job route then answers 401. */
export const CRON_SECRET_SERVICE_PREFIX = "cron_secret_service_prefix";
/** The scheduler's secret as configured, or why it is not usable: unset, shorter than 16 characters, or carrying the service
 *  credential's prefix. Read by cronAuthorized and by the health probe's `scheduler_secret` check, never naming the value. */
export function schedulerSecretState(env: Record<string, string | undefined> = process.env): "unset" | "short" | "prefixed" | "ok" {
  const secret = env.CRON_SECRET ?? "";
  if (!secret) return "unset";
  if (secret.startsWith(CREDENTIAL_PREFIX)) return "prefixed";
  return secret.length < 16 ? "short" : "ok";
}

/** The scheduler's call: Authorization: Bearer CRON_SECRET (at least 16 characters), compared in constant time. Without a
 *  configured secret nothing is authorized; a secret with the service credential's prefix is treated as unset and logged
 *  `cron_secret_service_prefix`; a presented service credential is never compared with the secret (ADR-016 point 1a). */
export function cronAuthorized(req: Request, env: Record<string, string | undefined> = process.env): boolean {
  const state = schedulerSecretState(env);
  if (state === "prefixed") console.error(`${CRON_SECRET_SERVICE_PREFIX}: CRON_SECRET starts with the service credential's prefix and is treated as unset`);
  if (state !== "ok") return false;
  const presented = req.headers.get("authorization") ?? "";
  if (/^Bearer\s+/i.test(presented) && presented.replace(/^Bearer\s+/i, "").startsWith(CREDENTIAL_PREFIX)) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(presented), digest(`Bearer ${env.CRON_SECRET}`));
}
