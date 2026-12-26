// GET /api/v1/cron/update-check - the daily update check (spec REQ-UPD-01, REQ-UPD-03, AC-UPD-01; ADR-018 point 7; ADR-009 point 5;
// T-ENT01-04), scheduled by app/vercel.json at a fixed time. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; any other caller
// is 401. A service identity is 403 `[job:scheduler_only]`, unless it names a GOD act that runs this job.
//
// While the switch is off (update_check_switch), or no usable feed is configured, no request leaves and the run answers `skipped`.
// 503 while recovery is in progress, before any request. Else the run asks the feed (src/ops/update_check.ts says what leaves and
// how each answer is read) and record_update_check writes the one row of the result: the newest release, or only the failure and its
// time. When the switch goes off during the run, nothing is written. The answer and
// the log line hold only the outcome, never the address, the token or a text of the feed.
// Security-sensitive (a credential and an outbound request): reviewed at high effort.
import { NextResponse } from "next/server";
import { releaseFeed, InstallationConfigError, type ReleaseFeed } from "@/config/installation";
import { transitionClient } from "@/db/server";
import { fromPostgres } from "@/domain/errors";
import { askFeed, recordCheck } from "@/ops/update_check";
import { jobGate, takeJobAct } from "../../../_jobGate";
import { handle } from "../../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 60;   // askFeed ends after 20 s at the latest

type Outcome = { outcome: "skipped" | "checked" | "failed"; reason?: string; newest?: string };

export const GET = (req: Request) => handle(req, async () => {
  jobGate(req);
  const db = transitionClient();
  const startedBy = await takeJobAct(req, db, "/api/v1/cron/update-check");   // the act used once, after the job's 503 checks
  const done = (o: Outcome) => {
    console.log(JSON.stringify({ job: "/api/v1/cron/update-check", ...o, ...(startedBy ? { started_by: startedBy } : {}) }));
    return NextResponse.json(o, { headers: { "cache-control": "no-store" } });
  };
  const { error: me } = await db.rpc("maintenance_guard", {});   // the result could not be stored, so nothing is asked
  if (me) throw fromPostgres(me);
  const { data: state, error: se } = await db.rpc("update_check_switch", {});
  if (se) throw fromPostgres(se);
  if (state !== "on") return done({ outcome: "skipped", reason: "the update check is off" });
  let feed: ReleaseFeed | null;
  try { feed = releaseFeed(); }
  catch (e) { if (e instanceof InstallationConfigError) return done({ outcome: "skipped", reason: `${e.variable} is ${e.reason === "missing" ? "not set" : "malformed"}` }); throw e; }
  if (!feed) return done({ outcome: "skipped", reason: "RELEASE_FEED is not set" });
  const answer = await askFeed(feed);
  if (await recordCheck(db, answer) === "off") return done({ outcome: "skipped", reason: "the update check was turned off during the run" });
  return done(answer.outcome === "ok" ? { outcome: "checked", newest: answer.newest } : { outcome: "failed", reason: answer.outcome });
});
