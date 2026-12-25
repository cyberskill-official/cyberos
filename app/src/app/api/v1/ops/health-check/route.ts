// GET /api/v1/ops/health-check — the scheduled probe (T-PLAN02-08; runbook sections 0 and 1): runs the health probe and alerts
// the operators (DEC-018) through the notifier when a check fails (the export check included when the deployment exports: a stale
// newest export, PR #357 review M-1), and when a maintenance window has been open longer than MAINTENANCE_ALERT_HOURS (default 4).
// Each run also counts the GOD acts of agents that run unattended in the 30 minutes before its quarter hour, and raises one alert
// with source god-unattended and the count (REQ-GOD-09; ADR-012 point 8; T-GOD02-11), also in a window and with SDD or email off.
// The `schema` check is included (0223). A `schema` failure alone is expected only after a rollback (runbook section 2) and
// during an upgrade (runbook section 0). At any other time it is a fault, for example a missing function or a lost grant. The
// alert says both (review 2 L-2 of batch D2).
// Scheduled every 15 minutes on Vercel Cron by app/vercel.json (DEC-179). Scheduler only (Authorization: Bearer CRON_SECRET), else 401.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { namingStarter, notifierFromEnv, type Alert } from "@/ops/alerts";
import { failedChecks, godUnattendedAlert, maintenanceAlert, probeChecks, runProbe } from "@/ops/health";
import { jobGate, takeJobAct } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2), unless it names a GOD act
  const db = transitionClient();
  const startedBy = await takeJobAct(req, db, "/api/v1/ops/health-check");   // the act used once, after the job's 503 checks (T-GOD02-04a)
  const r = await runProbe(probeChecks(transitionClient));
  const failed = failedChecks(r);
  const notifier = namingStarter(notifierFromEnv(), startedBy);
  const alerts: Alert[] = [];
  if (failed.length) alerts.push({ source: "health-probe", severity: "critical", summary: `${failed.join(", ")} failed${failed.length === 1 && failed[0] === "schema" ? " (expected alone only after a rollback, runbook section 2, or during an upgrade, runbook section 0; at any other time it is a fault: for example a missing function or a lost grant (see the server log))" : ""}`, details: { checks: r.checks }, at: r.at });
  // the GOD acts of agents that run unattended: a count of the last 30 minutes, or "count unknown" when its read fails (T-GOD02-11)
  const unattended = await godUnattendedAlert(transitionClient);
  if (unattended) alerts.push(unattended);
  // with the database down this read fails too; the probe's alert above already names it
  const open = failed.includes("database") ? null : await maintenanceAlert(transitionClient()).catch((e: unknown) => { console.error(e); return null; });
  if (open) alerts.push(open);
  // each alert is raised, also when the channel refuses one before it; then the first failure is the job's
  const refused = (await Promise.allSettled(alerts.map((a) => notifier.notify(a)))).find((x) => x.status === "rejected");
  if (refused) throw (refused as PromiseRejectedResult).reason;
  return NextResponse.json({ ...r, alerted: alerts.length > 0 }, { status: failed.length ? 503 : 200, headers: { "cache-control": "no-store" } });
});
