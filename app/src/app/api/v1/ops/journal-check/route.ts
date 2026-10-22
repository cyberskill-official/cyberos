// GET /api/v1/ops/journal-check — the nightly decision-journal hash check (T-PLAN02-08; DEC-011; migration 0090): recomputes the
// chain, alerts the operators (DEC-018) on any break and appends the decisions not yet journaled. Scheduler only
// (Authorization: Bearer CRON_SECRET), else 401. A break answers 500 so the scheduler's log marks the run failed as well.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { cronAuthorized, notifierFromEnv } from "@/ops/alerts";
import { runJournalCheck } from "@/ops/journal";
import { supabaseJournalStore } from "@/ops/journalStore";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => handle(async () => {
  if (!cronAuthorized(req)) throw new DomainError("UNAUTHENTICATED");
  const r = await runJournalCheck(supabaseJournalStore(transitionClient()), notifierFromEnv());
  return NextResponse.json(r, { status: r.ok ? 200 : 500, headers: { "cache-control": "no-store" } });
});
