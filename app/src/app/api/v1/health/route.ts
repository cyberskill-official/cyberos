// GET /api/v1/health — public health probe for an uptime monitor (T-PLAN02-08; plan section 3.2; runbook section 1): 200 when
// the app, the database and Supabase Auth answer, 503 otherwise. The body names each check's ok/fail and the time only; it
// never alerts (anyone may call it): the scheduled /api/v1/ops/health-check does. Security headers come from the middleware.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { probeChecks, runProbe } from "@/ops/health";
import { handle } from "../../_lib";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => handle(req, async () => {
  const r = await runProbe(probeChecks(transitionClient));
  return NextResponse.json(r, { status: r.status === "ok" ? 200 : 503, headers: { "cache-control": "no-store" } });
});
