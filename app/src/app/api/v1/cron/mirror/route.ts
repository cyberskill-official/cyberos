// GET /api/v1/cron/mirror — the hourly attachment parity sweeper (T-PLAN02-05; architecture section 4 step 2; runbook section 4),
// scheduled by app/vercel.json. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; any other caller is 401 whatever the
// configuration (without CRON_SECRET nothing is authorized, as the ops routes). For the scheduler: 503 while the Blob token is
// unset or while S has recovery in progress (maintenance_guard, 0060; no alert, S chose it). 200 carries the parity report also
// recorded in mirror_parity_runs (0089) and `alerted`: a sweep leaving unresolved findings alerts the operators through the
// notifier (src/ops/alerts.ts; runbook sections 1 and 4); an object whose read failed or did not answer within its timeout is
// one such finding (`unreadable`), and the sweep goes on to the others. A sweep that throws (a listing or the database failing)
// is alerted too and answers 500, even when the alert itself fails (both errors reach the function log). The sweep has its own
// deadline below the function limit (700 s; MIRROR_SWEEP_DEADLINE_MS overrides it): at the deadline it stops, records the partial
// report (`stopped: "deadline"`) and alerts.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, mirrorStores } from "@/db/mirrorStores";
import { DomainError } from "@/domain/errors";
import { MIRROR_SWEEP_DEADLINE_MS, parityAlert, sweepFailedAlert, sweepMirror, type ParityReport } from "@/domain/mirror";
import { namingStarter, notifierFromEnv } from "@/ops/alerts";
import { jobGate, takeJobAct } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 800;   // the Vercel function limit architecture section 4 budgets against

/** The sweep's deadline: MIRROR_SWEEP_DEADLINE_MS when it is a positive number of milliseconds below the limit, else 700 s. */
function deadlineMs(env: Record<string, string | undefined> = process.env): number {
  const v = Number(env.MIRROR_SWEEP_DEADLINE_MS);
  return Number.isFinite(v) && v > 0 && v < maxDuration * 1000 ? v : MIRROR_SWEEP_DEADLINE_MS;
}

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2), unless it names a GOD act
  if (!mirrorConfigured()) throw new DomainError("UNAVAILABLE", "BLOB_READ_WRITE_TOKEN is not set; the mirror is not configured");
  const db = transitionClient();
  const startedBy = await takeJobAct(req, db, "/api/v1/cron/mirror");   // the act used once, after the job's 503 checks (T-GOD02-04a)
  const notifier = namingStarter(notifierFromEnv(), startedBy);
  let report: ParityReport;
  try { report = await sweepMirror(db, mirrorStores(db), { deadlineMs: deadlineMs(), startedBy }); }
  catch (e) {
    if (e instanceof DomainError && e.code === "UNAVAILABLE") throw e;   // recovery in progress: refused by design (503), not a failure
    try { await notifier.notify(sweepFailedAlert(e, new Date().toISOString(), startedBy)); }
    catch (n) { console.error(n); }   // the sweep's own error still answers 500 below
    throw e instanceof DomainError ? new Error(`mirror sweep: ${e.code} ${e.message}`) : e;
  }
  const alert = parityAlert(report);
  if (alert) await notifier.notify(alert);
  return NextResponse.json({ ...report, alerted: alert !== null }, { headers: { "cache-control": "no-store" } });
});
