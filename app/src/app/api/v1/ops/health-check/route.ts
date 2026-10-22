// GET /api/v1/ops/health-check — the scheduled probe (T-PLAN02-08; runbook sections 0 and 1): runs the health probe and alerts
// the operators (DEC-018) through the notifier when a check fails. Scheduled every 15 minutes on Vercel Cron by app/vercel.json
// (DEC-179). Scheduler only (Authorization: Bearer CRON_SECRET), else 401.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { cronAuthorized, notifierFromEnv } from "@/ops/alerts";
import { failedChecks, probeChecks, runProbe } from "@/ops/health";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => handle(async () => {
  if (!cronAuthorized(req)) throw new DomainError("UNAUTHENTICATED");
  const r = await runProbe(probeChecks(transitionClient));
  const failed = failedChecks(r);
  if (failed.length) await notifierFromEnv().notify({ source: "health-probe", severity: "critical", summary: `${failed.join(", ")} failed`, details: { checks: r.checks }, at: r.at });
  return NextResponse.json({ ...r, alerted: failed.length > 0 }, { status: failed.length ? 503 : 200, headers: { "cache-control": "no-store" } });
});
