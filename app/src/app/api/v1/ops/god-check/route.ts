// GET /api/v1/ops/god-check — the core's nightly GOD record check (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-07; ADR-016 point 5;
// plan §6 row GOD-03; R-56; migration 0150): reads outside the database (app/installer/god-anchor.mjs) every restore entry's backup
// and every backup of the installation in the Blob store, held against the record, and the anchor (the newest backup's head, or the
// head a confirmed restore entry cites), verifies the chain from the first entry against it (god_record_check) and raises the
// operators' critical alert on a break, naming the first entry that does not match; a clean run sends a heartbeat with the head.
// Without the Blob token there is no anchor and the heartbeat says so. A warning an operator must see (backups that cannot be used,
// a restore below a later backup) and a check that could not run are never a heartbeat. The core's job: it runs
// whatever a module's state (modules.ts). Scheduled nightly at 19:30 UTC (02:30 Saigon) by app/vercel.json, after the journal
// check. The shared job gate (_jobGate.ts): the scheduler's secret, else 401; a service identity 403 `[job:scheduler_only]` (the
// way past it, a usable run_job act, is the gate's, T-GOD02-04). A break, a warning or a check that could not run answers 500 so the
// scheduler's log marks the run failed.
import { NextResponse } from "next/server";
import { runtimeEnv } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, vercelBlobExportStore } from "@/db/mirrorStores";
import { notifierFromEnv } from "@/ops/alerts";
import { runGodCheck } from "@/ops/godRecord";
import { headIdentity } from "@/ops/journal";
import { jobGate } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
// the Vercel function limit: the check reads every backup in the store and verifies each copy of the record (review round 5, L-5).
// Measured on PGlite, one connection, the copies verified one after another (review round 6, F5): with 3 backups the check took
// 0.7 s, 3.6 s and 14.5 s at 1000, 5000 and 20000 entries, with 78 distinct backups 14 s, 77 s and 305 s; god_record_copy_break
// alone 0.19 s, 0.95 s and 3.9 s
export const maxDuration = 800;

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2)
  const configured = mirrorConfigured();
  const r = await runGodCheck(transitionClient(), notifierFromEnv(), {
    store: configured ? vercelBlobExportStore() : null, identity: configured ? headIdentity(runtimeEnv("NEXT_PUBLIC_SUPABASE_URL")) : null });
  // a break, a warning or a check that could not run answers 500 so the scheduler's log marks the run for an operator
  return NextResponse.json(r, { status: r.ok && !("warnings" in r) ? 200 : 500, headers: { "cache-control": "no-store" } });
});
