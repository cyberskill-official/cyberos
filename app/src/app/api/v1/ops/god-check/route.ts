// GET /api/v1/ops/god-check - the core's nightly GOD record check (T-GOD02-06; spec SPEC v0.22 section 26 REQ-GOD-07; ADR-016 point 5;
// plan section 6 row GOD-03; R-56; revision v0.26.4 readings 3 and 11): computed in application code (app/installer/god-anchor.mjs)
// from a plain read of the record's rows and the Blob store, calling no database function for its answer: each entry's digest, the
// chain against the anchor (the newest usable backup's head, or the head a confirmed restore entry cites, by entry number), every
// restore entry confirmed by its cited manifest and its receipt, every receipt and every backup of the installation held against the
// record. It raises the operators' critical alert on a break, naming the first entry that does not match, and when the store is not
// configured or cannot be read (then no backup, restore or receipt rule is reported); a warning an operator must see is never a
// heartbeat; a clean run sends a heartbeat with the head. The core's job: it runs whatever a module's state (modules.ts). Scheduled
// nightly at 19:30 UTC (02:30 Saigon) by app/vercel.json, after the journal check. The shared job gate (_jobGate.ts): the
// scheduler's secret, else 401; a service identity 403 `[job:scheduler_only]` (the way past it, a usable run_job act, is the gate's,
// T-GOD02-04a). A break, a warning, an unreadable store or a check that could not run answers 500 so the scheduler's log marks the run.
import { NextResponse } from "next/server";
import { runtimeEnv } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, vercelBlobExportStore } from "@/db/mirrorStores";
import { namingStarter, notifierFromEnv } from "@/ops/alerts";
import { installationIdentity, runGodCheck } from "@/ops/godRecord";
import { jobGate, takeJobAct } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
// the Vercel function limit: the check reads every backup in the store and verifies each copy of the record, the digests computed in
// application code, a copy shared by several backups verified once
export const maxDuration = 800;

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2), unless it names a GOD act
  const db = transitionClient();
  const startedBy = await takeJobAct(req, db, "/api/v1/ops/god-check");   // the act used once, after the job's 503 checks (T-GOD02-04a)
  const configured = mirrorConfigured();
  const r = await runGodCheck(db, namingStarter(notifierFromEnv(), startedBy), {
    store: configured ? vercelBlobExportStore() : null, identity: configured ? installationIdentity(runtimeEnv("NEXT_PUBLIC_SUPABASE_URL")) : null });
  // a break, a warning or a check that could not run answers 500 so the scheduler's log marks the run for an operator
  return NextResponse.json(r, { status: r.ok && !("warnings" in r) && !("store_unreadable" in r) ? 200 : 500, headers: { "cache-control": "no-store" } });
});
