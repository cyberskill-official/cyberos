// GET /api/v1/ops/health-check — the scheduled probe (T-PLAN02-08; runbook sections 0 and 1): runs the health probe and alerts
// the operators (DEC-018) through the notifier when a check fails (the export check included when the deployment exports: a stale
// newest export, PR #357 review M-1), and when a maintenance window has been open longer than MAINTENANCE_ALERT_HOURS (default 4).
// The `schema` check is included (0223). A `schema` failure alone is expected only after a rollback (runbook section 2) and
// during an upgrade (runbook section 0). At any other time it is a fault, for example a missing function or a lost grant. The
// alert says both (review 2 L-2 of batch D2).
// Scheduled every 15 minutes on Vercel Cron by app/vercel.json (DEC-179). Scheduler only (Authorization: Bearer CRON_SECRET), else 401.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { namingStarter, notifierFromEnv } from "@/ops/alerts";
import { failedChecks, maintenanceAlert, probeChecks, runProbe } from "@/ops/health";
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
  if (failed.length) await notifier.notify({ source: "health-probe", severity: "critical", summary: `${failed.join(", ")} failed${failed.length === 1 && failed[0] === "schema" ? " (expected alone only after a rollback, runbook section 2, or during an upgrade, runbook section 0; at any other time it is a fault: for example a missing function or a lost grant (see the server log))" : ""}`, details: { checks: r.checks }, at: r.at });
  // with the database down this read fails too; the probe's alert above already names it
  const open = failed.includes("database") ? null : await maintenanceAlert(transitionClient()).catch((e: unknown) => { console.error(e); return null; });
  if (open) await notifier.notify(open);
  return NextResponse.json({ ...r, alerted: failed.length > 0 || open !== null }, { status: failed.length ? 503 : 200, headers: { "cache-control": "no-store" } });
});
