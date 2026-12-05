// GET /api/v1/ops/journal-check — the nightly decision-journal hash check (T-PLAN02-08; DEC-011; migration 0090): recomputes the
// chain, alerts the operators (DEC-018) on any break and appends the decisions not yet journaled. With the Blob token set, the
// chain head is stored in the Blob store (journal/heads/) and each run checks the chain against the stored head with the highest
// seq. Scheduled nightly at 19:00 UTC (02:00 Saigon) on Vercel Cron by app/vercel.json (DEC-179). Scheduler only
// (Authorization: Bearer CRON_SECRET), else 401. A break answers 500 so the scheduler's log marks the run failed as well.
import { NextResponse } from "next/server";
import { runtimeEnv } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, vercelBlobMirror } from "@/db/mirrorStores";
import { namingStarter, notifierFromEnv } from "@/ops/alerts";
import { blobHeadStore, headIdentity, runJournalCheck } from "@/ops/journal";
import { supabaseJournalStore } from "@/ops/journalStore";
import { jobGate, takeJobAct } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);   // the shared job gate: the scheduler, else 401; a service identity 403 [job:scheduler_only] (v0.26.2), unless it names a GOD act
  const db = transitionClient();
  const startedBy = await takeJobAct(req, db, "/api/v1/ops/journal-check");   // the act used once, after the job's 503 checks (T-GOD02-04a)
  // without the token: heartbeat only (runbook section 1); the heads are kept per database (the Supabase project)
  const heads = mirrorConfigured() ? blobHeadStore(vercelBlobMirror(), headIdentity(runtimeEnv("NEXT_PUBLIC_SUPABASE_URL"))) : null;
  const r = await runJournalCheck(supabaseJournalStore(db), namingStarter(notifierFromEnv(), startedBy), undefined, heads);
  return NextResponse.json(r, { status: r.ok ? 200 : 500, headers: { "cache-control": "no-store" } });
});
