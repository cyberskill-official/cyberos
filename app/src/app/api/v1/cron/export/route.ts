// GET /api/v1/cron/export — the 30-minute logical export (T-PLAN02-06; DEC-027, DEC-179; ADR-004; runbook sections 0 and 3),
// scheduled by app/vercel.json. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; any other caller is 401 whatever the
// configuration (the shared job gate, _jobGate.ts). For the scheduler: 503 while the Blob token is unset or while S has recovery
// in progress (maintenance_guard, 0060; no alert, S chose it). 200 carries the run's report (src/domain/export.ts): export id,
// manifest SHA-256, counts, timings and the retention's outcome, and `alerted`. A run that wrote no verified export alerts the
// operators through the notifier and answers 500, even when the alert itself fails (both errors reach the function log); a run
// whose retention failed, or whose size nears the snapshot's limits, answers 200 and alerts. The run has its own deadline below
// the function limit (600 s; EXPORT_DEADLINE_MS overrides it); past it no manifest is written and the run fails.
import { NextResponse } from "next/server";
import { runtimeEnv } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, vercelBlobExportStore } from "@/db/mirrorStores";
import { DomainError } from "@/domain/errors";
import { EXPORT_DEADLINE_MS, exportFailedAlert, exportReportAlert, runExport, type ExportReport } from "@/domain/export";
import { namingStarter, notifierFromEnv } from "@/ops/alerts";
import { installationIdentity } from "@/ops/godRecord";
import { headIdentity } from "@/ops/journal";
import { jobGate, takeJobAct } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 800;   // the Vercel function limit DEC-179 budgets against

/** The run's deadline: EXPORT_DEADLINE_MS when it is a positive number of milliseconds below the limit, else 600 s. */
function deadlineMs(env: Record<string, string | undefined> = process.env): number {
  const v = Number(env.EXPORT_DEADLINE_MS);
  return Number.isFinite(v) && v > 0 && v < maxDuration * 1000 ? v : EXPORT_DEADLINE_MS;
}

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2), unless it names a GOD act
  if (!mirrorConfigured()) throw new DomainError("UNAVAILABLE", "BLOB_READ_WRITE_TOKEN is not set; the export store is not configured");
  const db = transitionClient();
  const startedBy = await takeJobAct(req, db, "/api/v1/cron/export");   // the act used once, after the job's 503 checks (T-GOD02-04a)
  const notifier = namingStarter(notifierFromEnv(), startedBy);
  let report: ExportReport;
  try {
    // the exports' directory is the project's store identity (headIdentity, as the journal heads; for a https://<ref>.supabase.co URL
    // the same as this installation's identity); the manifest's source_identity is this installation's identity from its project
    // reference (installationIdentity), recorded only when it can be derived (review round 1 of v0.26.4, M2)
    const url = runtimeEnv("NEXT_PUBLIC_SUPABASE_URL");
    const identity = installationIdentity(url);
    report = await runExport(db, vercelBlobExportStore(), { identity: identity ?? headIdentity(url), sourceIdentity: identity, deadlineMs: deadlineMs(), startedBy });
  } catch (e) {
    if (e instanceof DomainError && e.code === "UNAVAILABLE") throw e;   // recovery in progress: refused by design (503), not a failure
    try { await notifier.notify(exportFailedAlert(e, new Date().toISOString(), startedBy)); }
    catch (n) { console.error(n); }   // the export's own error still answers 500 below
    throw e instanceof DomainError ? new Error(`logical export: ${e.code} ${e.message}`) : e;
  }
  const alert = exportReportAlert(report);
  if (alert) await notifier.notify(alert);
  return NextResponse.json({ ...report, alerted: alert !== null }, { headers: { "cache-control": "no-store" } });
});
