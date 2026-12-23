// GET /api/v1/health — public health probe for an uptime monitor (T-PLAN02-08; plan section 3.2; runbook section 1): 200 when
// the app, the database and Supabase Auth answer, 503 otherwise. Its `scheduler_secret` check (revision v0.26.2; ADR-016 point
// 1a) fails, and the probe answers 503, when CRON_SECRET is shorter than 16 characters or starts with the service credential's
// prefix, and is left out when none is set; it never names the value. Its `schema` check (drill-lows D2, 0223) fails when the database's
// newest applied migration is not the application's. A `schema` failure alone is expected only after a rollback (runbook
// section 2) and during an upgrade (runbook section 0). At any other time it is a fault. The check is left out when the database keeps no such record. Its `request_hash`
// check (migration 0230) fails when the hash of the request does not reach the database (a proxy or a client drops the header);
// then a request id used again with other inputs is not refused. The body names each check's ok/fail and the time only; it
// never alerts (anyone may call it): the scheduled /api/v1/ops/health-check does. Security headers come from the middleware.
// A result is used again for 15 s (publicProbe, pr348-review-lows L-5), so many calls do not make many database reads.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { probeChecks, publicProbe, runProbe } from "@/ops/health";
import { handle } from "../../_lib";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => handle(req, async () => {
  const r = await publicProbe(() => runProbe(probeChecks(transitionClient)));
  return NextResponse.json(r, { status: r.status === "ok" ? 200 : 503, headers: { "cache-control": "no-store" } });
});
