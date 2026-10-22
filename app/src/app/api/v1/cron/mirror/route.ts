// GET /api/v1/cron/mirror — the hourly attachment parity sweeper (T-PLAN02-05; architecture section 4 step 2; runbook section 4),
// scheduled by app/vercel.json. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; anything else is 401. 503 while
// CRON_SECRET or the Blob token is unset, or while S has recovery in progress (maintenance_guard, 0060). 200 carries the parity
// report also recorded in mirror_parity_runs (0089); mismatches are reported in it, not raised.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { mirrorConfigured, mirrorStores } from "@/db/mirrorStores";
import { DomainError } from "@/domain/errors";
import { sweepMirror } from "@/domain/mirror";
import { cronAuthorized } from "@/ops/alerts";
import { handle } from "../../../_lib";

export const maxDuration = 800;   // the Vercel function limit architecture section 4 budgets against

export const GET = (req: Request) => handle(async () => {
  if (!process.env.CRON_SECRET) throw new DomainError("UNAVAILABLE", "CRON_SECRET is not set; the sweeper is not scheduled");
  if (!cronAuthorized(req)) throw new DomainError("UNAUTHENTICATED");   // the shared check: 16 characters at least, constant time
  if (!mirrorConfigured()) throw new DomainError("UNAVAILABLE", "BLOB_READ_WRITE_TOKEN is not set; the mirror is not configured");
  const db = transitionClient();
  return NextResponse.json(await sweepMirror(db, mirrorStores(db)), { headers: { "cache-control": "no-store" } });
});
