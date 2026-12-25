// The shared gate of every scheduled job's route (revision v0.26.2; ADR-016 point 1a; spec SPEC v0.20 REQ-GOD-02; plan §6 row
// GOD-01; DEC-366): `/api/v1/cron/export`, `/inference`, `/mirror`, `/notices`, `/api/v1/ops/health-check`, `/journal-check` and
// `/god-check` (T-GOD02-06). Each route calls jobGate first, and the module guard (_lib.ts) calls it as a job's sign-in,
// so the answer is the same whatever a module's state.
//
// A service identity's credential is accepted on every route (_lib.ts resolves it: 401 when unknown, `[god:credential_expired]`
// when expired or ended) and is never compared with the scheduler's secret: a call signed in by it is refused 403
// `[job:scheduler_only]`, a declared rule code (god.ts GOD_ROUTE_CODES), and runs nothing, unless it names a GOD act in the header
// `X-God-Act` (T-GOD02-04a). Any other caller is the scheduler or nobody: the scheduler's secret (cronAuthorized: constant time, at
// least 16 characters, none while CRON_SECRET is unset or prefixed), else 401.
//
// The act's path (ADR-016 point 1a; revision v0.26.5, DEC-386 and DEC-387): jobGate lets an identity naming an act through, and the
// route then calls takeJobAct once, after the module state (the module guard ran first) and before the job: takeJobAct makes the
// job's 503 checks first (maintenance_guard for export, inference, mirror, notices and the update check; the Blob token where the job needs it), so a
// run that cannot start uses nothing, then use_god_act (operation run_job, subject kind job_route, the route's path), which refuses
// an act not applied, used, older than 15 minutes, of another holder or route, without job:scheduler_only, or, during a window, not
// naming core:maintenance. The three check routes make no maintenance check, so use_god_act's window check governs them. The job
// then runs as for the scheduler, its runs and alerts naming the identity that started it (started_by). The gate is one of the two
// declared exceptions to god_set_aside (god.ts GOD_DECLARED_EXCEPTIONS): it never calls it.
// Security-sensitive (sign-in and access rules): reviewed at high effort.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "@/domain/errors";
import { GOD_JOB_ROUTES, routeRefusalMessage, type GodJobRoute } from "@/domain/god";
import { mirrorConfigured } from "@/db/mirrorStores";
import { cronAuthorized } from "@/ops/alerts";
import { actor, actorIsService } from "./_lib";

/** The header naming the GOD act an identity runs a job under (ADR-016 point 1a). */
export const GOD_ACT_HEADER = "x-god-act";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The act a service identity's call names, or null when it names none or names it badly. */
export const namedAct = (req: Request): string | null => {
  const v = req.headers.get(GOD_ACT_HEADER)?.trim() ?? "";
  return UUID.test(v) ? v.toLowerCase() : null;
};

/** Lets the scheduler through, and a service identity naming a GOD act (whose use comes in the route, takeJobAct); throws the job
 *  route's refusal for anyone else: 403 `[job:scheduler_only]` for a service identity naming no act, 401 otherwise. */
export function jobGate(req: Request): void {
  if (actorIsService()) {
    if (namedAct(req) === null) throw new DomainError("FORBIDDEN", routeRefusalMessage("job:scheduler_only"));
    return;
  }
  if (!cronAuthorized(req)) throw new DomainError("UNAUTHENTICATED");
}

/** Which job routes need the Blob token before they can start: the export and the mirror (their routes answer 503 without it). */
const NEEDS_BLOB: readonly GodJobRoute[] = ["/api/v1/cron/export", "/api/v1/cron/mirror"];

/** Uses the identity's run_job act once for this route, after the job's 503 checks, and answers who started the run: null for the
 *  scheduler, else the identity. Called by every job route right after jobGate. */
export async function takeJobAct(req: Request, db: SupabaseClient, path: GodJobRoute): Promise<string | null> {
  if (!actorIsService()) return null;
  const act = namedAct(req);
  if (act === null) throw new DomainError("FORBIDDEN", routeRefusalMessage("job:scheduler_only"));
  // the job's own 503 checks first, so a run that cannot start uses nothing (DEC-386: a window keeps the 503, the act unused)
  if (GOD_JOB_ROUTES[path].maintenance) {
    const { error } = await db.rpc("maintenance_guard", {});
    if (error) throw fromPostgres(error);
  }
  if (NEEDS_BLOB.includes(path) && !mirrorConfigured()) throw new DomainError("UNAVAILABLE", "BLOB_READ_WRITE_TOKEN is not set; the job's store is not configured");
  const identity = await actor();
  const { error } = await db.rpc("use_god_act", { p_act: act, p_operation: "run_job", p_subject_kind: "job_route", p_subject_id: path, p_actor: identity });
  if (error) throw fromPostgres(error);
  return identity;
}
