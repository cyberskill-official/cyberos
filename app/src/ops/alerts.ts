// Alert path (T-PLAN02-08; plan section 3.2 "Detection and operators"; runbook sections 0 and 1; DEC-018: primary operator
// Stephen, backup Demo, Saigon business hours). The scheduled jobs (health probe, nightly journal hash check, hourly mirror
// parity sweeper of T-PLAN02-05, 30-minute logical export of T-PLAN02-06; all on Vercel Cron, DEC-179) hand an Alert to
// a Notifier; it is always logged server-side (the platform's function log) and, when ALERT_WEBHOOK_URL is set, posted as
// {text} to that webhook (a chat incoming webhook or an email relay the operators choose; the channel is an operator step).
// Severity info is a heartbeat, not an alert: the nightly journal check posts its chain head on every clean run, so the record
// lives outside the database and a run that stopped shows as a missing heartbeat (runbook section 1).
// The jobs are called only by the scheduler: Authorization: Bearer CRON_SECRET (the Vercel cron convention).
import { createHash, timingSafeEqual } from "node:crypto";

export type Alert = {
  source: "health-probe" | "journal-check" | "mirror-sweeper" | "logical-export" | "notice-sender";   // notice-sender: failed notices, codes and a count only (ADR-012 point 6)
  severity: "critical" | "warning" | "info";
  summary: string;
  details: Record<string, unknown>;
  at: string;
};
export interface Notifier { notify(alert: Alert): Promise<void> }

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

/** The scheduler's call: Authorization: Bearer CRON_SECRET (at least 16 characters), compared in constant time. Without a
 *  configured secret nothing is authorized. */
export function cronAuthorized(req: Request, env: Record<string, string | undefined> = process.env): boolean {
  const secret = env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}
