// GET /api/v1/cron/notices — the notice job, every 15 minutes (app/vercel.json; spec REQ-DAY-06, AC-78, AC-DAY-04; ADR-012 points 3
// to 7). Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; any other caller is 401 and nothing is sent (_jobGate.ts). 503
// while S has recovery in progress (maintenance_guard). 200 carries the run's state and counts by outcome, never an address; failed
// notices raise one alert with source notice-sender (codes and a count). Its deadline is NOTICE_DEADLINE_MS from its start.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { runNotices } from "@/domain/notices";
import { notifierFromEnv } from "@/ops/alerts";
import { jobGate } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2)
  const run = await runNotices(transitionClient(), { notifier: notifierFromEnv() });
  return NextResponse.json(run, { headers: { "cache-control": "no-store" } });
});
