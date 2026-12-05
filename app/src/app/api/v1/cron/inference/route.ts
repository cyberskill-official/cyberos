// GET /api/v1/cron/inference — the per-minute sweep of queued cloud jobs left unsent (T-KEYS01-04; spec REQ-KEY-11, AC-75;
// ADR-010 point 5), scheduled by app/vercel.json. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; any other caller is 401
// whatever the configuration (the shared job gate, _jobGate.ts). Each job is claimed just before it is sent (sweepCloudJobs,
// src/domain/providers); no job is claimed once the deadline has passed: maxDuration less the 120-second send timeout less 30 s.
// 503 while S has recovery in progress (maintenance_guard). 200 carries the counts by outcome, never a provider's text or a key.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { chosenKey, sweepCloudJobs } from "@/domain/providers";
import { jobGate } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 300;   // SEND_ROUTE_MAX_DURATION_S; the sweep's deadline is SWEEP_DEADLINE_MS from its start

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2)
  const report = await sweepCloudJobs(transitionClient(), { resolveKey: chosenKey(transitionClient()) });
  return NextResponse.json(report, { headers: { "cache-control": "no-store" } });
});
