// Shared route plumbing: authenticated actor, JSON body, fixed error responses (architecture §3), and the module guard at every
// route and job (T-MOD01-03; spec REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 point 3; DEC-248 clauses 2 and 4).
//
// The guard: `handle(req, fn)` looks the request's path up in the module declaration (app/src/domain/modules.ts). For a path of a
// switchable module it first signs the caller in as the route does (a session; for the connector's device routes a paired device's token;
// for a job the scheduler's secret), then reads the module's state from module_state, the one state function, and only then runs
// the route. While the module is off a route answers 422 `[module:<id>:off]` (reason `module_off`, with the module and its state)
// and runs nothing; a job logs `skipped: module <id> off` and answers 200, so the scheduler does not retry. A state that cannot be
// read answers 500 and runs nothing. The core's paths pass untouched. A request already past this check when S switches off still
// stores nothing: the record-kind trigger of migration 0144 refuses the write in the database.
import { AsyncLocalStorage } from "node:async_hooks";
import { NextResponse } from "next/server";
import { currentUserId, transitionClient } from "@/db/server";
import { bearer, deviceTokenValid } from "@/domain/connector";
import { DomainError } from "@/domain/errors";
import { moduleOf, moduleOffMessage, moduleStates, pathMatches, servedPath, type ModuleEntry } from "@/domain/modules";
import { cronAuthorized } from "@/ops/alerts";

/** How the routes of a switchable module sign their caller in, where it is not the session (the default): the connector's job
 *  routes by the device token (`bearer`), and pairing, which exchanges a one-time code and has no sign-in of its own.
 *  tests/api/modules_off.test.ts checks these against the route files: a route that never calls actor() is listed here. */
export const SIGN_IN_BY: { device: readonly string[]; none: readonly string[] } = {
  device: ["/api/v1/connector/claim", "/api/v1/connector/jobs/*"],
  none: ["/api/v1/connector/pair"],
};

/** The session's actor, read once per request: the guard's sign-in and the route's own call to actor() share it. */
const signedIn = new AsyncLocalStorage<{ actor?: string | null }>();

export async function actor(): Promise<string> {
  const store = signedIn.getStore();
  const id = store && "actor" in store ? store.actor : await currentUserId();
  if (store) store.actor = id;
  if (!id) throw new DomainError("UNAUTHENTICATED");
  return id;
}
export async function json(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new DomainError("UNPROCESSABLE", "body must be a JSON object");
  return b as Record<string, unknown>;
}

/** The guard (ADR-014 point 3): null to go on, or the answer of a job of an off module. Throws the route's refusal. */
async function moduleGuard(req: Request): Promise<NextResponse | null> {
  const path = servedPath(req.url);
  const m: ModuleEntry | null = moduleOf(path, ["operations", "jobs"]);
  // fail closed (T-MOD01-08 audit, L-6): a path no declaration entry names is no module's, so it runs nothing (500); every route
  // file matches exactly one entry (tests/modules_declaration.test.ts), so a request reaching here names a declared one
  if (!m) throw new Error(`module guard: ${path} is no declared operation or job`);
  if (!m.switchable) return null;   // the core's, never guarded (ADR-014 point 6)
  const job = m.jobs.some((p) => pathMatches(p, path));
  // sign-in first: an anonymous caller learns nothing of the module's state
  if (job) { if (!cronAuthorized(req)) throw new DomainError("UNAUTHENTICATED"); }
  else if (SIGN_IN_BY.device.some((p) => pathMatches(p, path))) {
    // the device token verified, as the route's own function would (403 `unknown or revoked device`, the same answer whatever
    // the module's state), so a caller without a paired device learns nothing of the state
    if (!(await deviceTokenValid(transitionClient(), bearer(req)))) throw new DomainError("FORBIDDEN", "unknown or revoked device");
  }
  // pairing (SIGN_IN_BY.none) has no sign-in before its one-time code is checked, so it answers the module's state to anyone, by
  // design: the state it tells is that the connector cannot be paired now, which the code exchange would tell in any case
  else if (!SIGN_IN_BY.none.some((p) => pathMatches(p, path))) await actor();
  const state = (await moduleStates(transitionClient(), [m.id]))[m.id];
  if (!state) throw new Error(`module guard: the state of ${m.id} could not be read`);   // 500, nothing run (no screen fallback here)
  if (state !== "off") return null;
  if (job) {
    console.log(`skipped: module ${m.id} off`);
    return NextResponse.json({ skipped: `module ${m.id} off`, module: m.id, state: "off" }, { headers: { "cache-control": "no-store" } });
  }
  throw new DomainError("UNPROCESSABLE", moduleOffMessage(m));
}

/** Every route's wrapper: the module guard, then the route, its errors answered with the fixed codes. */
export function handle(req: Request, fn: () => Promise<NextResponse>): Promise<NextResponse> {
  return signedIn.run({}, async () => (await moduleGuard(req)) ?? (await fn())).catch((e: unknown) => {
    if (e instanceof DomainError) {
      const extra = "diagnostics" in e ? { diagnostics: (e as { diagnostics: unknown }).diagnostics } : {};   // attributed diagnostics (e.g. a refused projection)
      const reason = e.reason ? { reason: e.reason } : {};   // a team-size refusal's code (REQ-TEAM-10); absent otherwise, so other answers are as before
      const module = e.module ? { module: e.module, state: "off" } : {};   // an off module's refusal names the module and its state (AC-85)
      return NextResponse.json({ error: e.code, message: e.message, ...reason, ...module, ...extra }, { status: e.status });
    }
    console.error(e);
    return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
  });
}
