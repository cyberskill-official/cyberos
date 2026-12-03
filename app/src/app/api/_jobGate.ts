// The shared gate of every scheduled job's route (revision v0.26.2; ADR-016 point 1a; spec SPEC v0.20 REQ-GOD-02; plan §6 row
// GOD-01; DEC-366): `/api/v1/cron/export`, `/inference`, `/mirror`, `/notices`, `/api/v1/ops/health-check`, `/journal-check`, and
// `/god-check` once T-GOD02-06 adds it. Each route calls jobGate first, and the module guard (_lib.ts) calls it as a job's sign-in,
// so the answer is the same whatever a module's state.
//
// A service identity's credential is accepted on every route (_lib.ts resolves it: 401 when unknown, `[god:credential_expired]`
// when expired or ended) and is never compared with the scheduler's secret: a call signed in by it is refused 403
// `[job:scheduler_only]`, a declared rule code (god.ts GOD_ROUTE_CODES), and runs nothing. Without GOD every rule refuses an
// identity, and "scheduler only" is such a rule; T-GOD02-04 adds the one way past it, a usable `run_job` GOD act named in
// `X-God-Act` (after the job's own 503 checks, used once by use_god_act). Any other caller is the scheduler or nobody: the
// scheduler's secret (cronAuthorized: constant time, at least 16 characters, none while CRON_SECRET is unset or prefixed), else 401.
// jobGate runs twice on a module's job route today (the module guard in _lib.ts calls it as the job's sign-in, then the route):
// T-GOD02-04 must use the act once, in the route, after the module state and the job's 503 checks, never in the module guard, so a
// run that cannot start, or is skipped while its module is off, uses nothing (review round 1 of T-GOD02-02, L7).
// Security-sensitive (sign-in and access rules): reviewed at high effort.
import { DomainError } from "@/domain/errors";
import { routeRefusalMessage } from "@/domain/god";
import { cronAuthorized } from "@/ops/alerts";
import { actorIsService } from "./_lib";

/** Lets the scheduler through; throws the job route's refusal for anyone else: 403 `[job:scheduler_only]` for a service identity,
 *  401 otherwise. */
export function jobGate(req: Request): void {
  if (actorIsService()) throw new DomainError("FORBIDDEN", routeRefusalMessage("job:scheduler_only"));
  if (!cronAuthorized(req)) throw new DomainError("UNAUTHENTICATED");
}
