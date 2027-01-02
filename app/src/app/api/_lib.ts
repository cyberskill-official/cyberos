// Shared route plumbing: authenticated actor, JSON body, fixed error responses (architecture §3), and the module guard at every
// route and job (T-MOD01-03; spec REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 point 3; DEC-248 clauses 2 and 4).
//
// The guard: `handle(req, fn)` looks the request's path up in the module declaration (app/src/domain/modules.ts). For a path of a
// switchable module it first signs the caller in as the route does (a session; for the connector's device routes a paired device's token;
// for a job the scheduler's secret), then reads the module's state from module_state, the one state function, and only then runs
// the route. While the module is off a route answers 422 `[module:<id>:off]` (reason `module:module_off`, with the module and its state)
// and runs nothing; a job logs `skipped: module <id> off` and answers 200, so the scheduler does not retry. A state that cannot be
// read answers 500 and runs nothing. The core's paths pass untouched. A request already past this check when S switches off still
// stores nothing: the record-kind trigger of migration 0144 refuses the write in the database.
//
// The entitlement (T-ENT01-01; spec REQ-ENT-04, REQ-ENT-05; ADR-018 points 5 and 5a): module_state is off for a module that is not
// entitled, whatever its switch. For an off module the guard then reads the reason from entitlement_state, the one function. A
// module that is not entitled answers 422 `[entitlement:entitlement_missing]` (reason `entitlement:entitlement_missing`, with the
// module and the reason), never the module-off code; a job logs `skipped: module <id> not entitled (<reason>)`. Only the organization owner's
// exports of the module (modules.ts `exports`) pass, and the route then makes its own checks. Security-sensitive (access rules).
import { AsyncLocalStorage } from "node:async_hooks";
import { NextResponse } from "next/server";
import { requestOriginFrom } from "@/config/installation";
import { currentUserId, transitionClient } from "@/db/server";
import { runWithChannel, setChannel } from "@/db/channel";
import { runWithRequestHash } from "@/db/requestHashInputs";
import { channelClears, channelRefusal, loggableUrl, PAIRED_CREDENTIAL_PREFIX, PERSON_HEADER, samePerson, type Channel } from "@/domain/channels";
import { bearer, deviceTokenValid, type Claimant } from "@/domain/connector";
import { AGENT_CODES, isAgentCode, RUNNER_SPENDING_REQUEST_REFUSALS, type RequestKind } from "@/domain/agents";
import { DomainError, fromPostgres } from "@/domain/errors";
import { CREDENTIAL_PREFIX, resolveCredential } from "@/domain/identities";
import { isApprovalRoute, isExportRoute, moduleOf, moduleOffMessage, moduleStates, pathMatches, servedPath, type ModuleEntry } from "@/domain/modules";
import { requireUuid } from "@/domain/membership";
import { entitlementMessage, isEntitlementState } from "@/domain/entitlement";
import { resolvePairedCredential, secretDigest } from "@/domain/pairing";
import { REMOTE_MCP_ENDPOINT, requireRemoteMcpOn, resourceMetadataUrl } from "@/domain/remoteMcp";
import { jobGate } from "./_jobGate";
import { refusalWords } from "../../../connector/refusal.ts";

/** How the routes of a switchable module sign their caller in, where it is not the session (the default): the connector's job
 *  routes by the device token (`bearer`) or a service identity's credential (the identity as its own connector; revision v0.26.2,
 *  DEC-367), and pairing, which exchanges a one-time code and has no sign-in of its own (a bearer on it plays no part): the
 *  connector's pairing and the token endpoint of the paired credential (T-CH01-02).
 *  tests/api/modules_off.test.ts checks these against the route files: a route that never calls actor() is listed here. */
export const SIGN_IN_BY: { device: readonly string[]; none: readonly string[] } = {
  device: ["/api/v1/connector/claim", "/api/v1/connector/jobs/*"],
  none: ["/api/v1/connector/pair", "/connect/token",   // the token endpoint of the paired credential: its one-time code proves the approval (T-CH01-02)
    // the start of the MCP authorization flow, before any person signs in: the metadata and a client's registration (T-CH01-05)
    "/connect/mcp/register", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/api/v1/mcp"],
};

/** The request's actor, read once per request: the guard's sign-in and the route's own call to actor() share it. `bearer` is set
 *  when the actor was signed in by a bearer: `agent` for a service identity's credential (REQ-GOD-02), `paired` for a person's
 *  paired credential (REQ-CH-03; bearerActor below). */
const signedIn = new AsyncLocalStorage<{ actor?: string | null; bearer?: Exclude<Channel, "session">; pairedDigest?: string; mcpAuthorization?: string }>();

export async function actor(): Promise<string> {
  const store = signedIn.getStore();
  const id = store && "actor" in store ? store.actor : await currentUserId();
  if (store) store.actor = id;
  if (!id) throw new DomainError("UNAUTHENTICATED");
  return id;
}
/** True while the request's actor is a service identity (its credential, not a person's session). */
export const actorIsService = (): boolean => signedIn.getStore()?.bearer === "agent";
/** True while a bearer signed in the request's actor. The bearer is a service identity's credential or a paired credential.
 *  A browser session is not a bearer. */
export const actorIsBearer = (): boolean => signedIn.getStore()?.bearer !== undefined;
/** The SHA-256 of the paired credential that signed the request in, else null (a session or a service credential). The revoke
 *  route compares it, so that a bearer revokes only the credential that signs the request (T-CH01-02). The credential itself
 *  is never kept. */
export const signingPairedDigest = (): string | null => signedIn.getStore()?.pairedDigest ?? null;

/** The Authorization header of a request to the endpoint of remote MCP, else null (T-CH01-05). The endpoint gives it to the route of a
 *  tool, which signs the caller in again. It is kept only on that path and only while the request runs. */
export const mcpAuthorization = (): string | null => signedIn.getStore()?.mcpAuthorization ?? null;

/** The one bearer on the request (`Authorization: Bearer <value>`), else null. The reader reads it once and tells its kind by its
 *  prefix (ADR-017 point 1): `cyos_svc_` a service identity's credential, `cyos_pat_` a paired credential. Any other value is the
 *  connector's device token or the scheduler's secret, which their routes read. */
function presentedBearer(req: Request): string | null {
  return /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;
}
/** Removes the credential from the request before anything can log it (REQ-GOD-02: never in request_log or any log); a request
 *  whose headers cannot change keeps it, and nothing in the application logs a request's headers. */
function stripCredential(req: Request) {
  try { req.headers.delete("authorization"); } catch { /* immutable headers: nothing here logs them */ }
}

/** The approval routes that a bearer reaches when the request names a used GOD act (revision v0.30, R7; spec REQ-GOD-11).
 *  There are two: the approval of a GOD act (approve_god_act) and the making of a direction token (create_direction_token).
 *  The body names the act as `godAct`. The database function uses that act once, or it refuses the call. Every other approval
 *  route refuses a bearer. */
export const USED_ACT_ROUTES = ["POST /api/v1/god/acts/[actId]/approval", "POST /api/v1/god/direction-tokens"] as const;
/** True when the request is one of USED_ACT_ROUTES and its JSON body names `godAct` as text. The body is read from a copy, so the
 *  route still reads it. A body that is not JSON names no act. */
async function namesUsedAct(req: Request, path: string): Promise<boolean> {
  if (!USED_ACT_ROUTES.some((r) => { const [m, p] = r.split(" "); return m === req.method.toUpperCase() && pathMatches(p, path); })) return false;
  const b: unknown = await req.clone().json().catch(() => null);
  return typeof b === "object" && b !== null && typeof (b as { godAct?: unknown }).godAct === "string";
}

/** The sign-in by a bearer (ADR-016 points 1 and 1a; ADR-017 points 1, 2 and 4; T-GOD02-02, T-CH01-01). An approval route
 *  (modules.ts approvals: the method and the path) refuses any bearer first, 403 `[channel:approval_needs_session]`, whatever the
 *  bearer holds: an approval is given only in a browser session (REQ-CH-06). There is one exception (revision v0.30, R7). A
 *  request on USED_ACT_ROUTES that names a used GOD act signs the bearer in. The database then uses the act, or it refuses.
 *  The read of a path that also has an approval, for example `GET /api/v1/projects`, is not refused (AC-CH-01).
 *
 *  A paired credential (`cyos_pat_`) signs its person in on every other route of the application, with the channel `paired`.
 *  paired_credential_refusal decides it; resolve_paired_credential gives its reason. The route then makes the checks it makes
 *  for that person's session. The refusals:
 *  - 401 `[channel:credential_invalid]`: an unknown, expired or revoked credential, or a credential of a person who is no
 *    longer admitted.
 *  - 403 `[channel:remote_mcp_off]`: a remote MCP credential that is valid in all other ways, while S's switch is off.
 *  - 401 `[channel:credential_wrong_route]`: a paired credential on a connector device route or a job route. These routes sign
 *    in only by a device token, an identity's credential or the scheduler's secret.
 *
 *  The service identity's sign-in (REQ-GOD-02; ADR-016 points 1 and 1a; T-GOD02-02; revision v0.26.2, DEC-366): its credential is
 *  accepted on every route, as a person's session is, and the actor is the identity's users row, passed to the database function,
 *  which makes every check: no admission or membership check is made here for an identity (review round 2, N9). A bearer that
 *  starts with `cyos_svc_` is a service credential and nothing else, on every route: on a device route the identity is its own
 *  connector (connectorCaller, never hashed as a device token), on a job route the shared gate refuses it `[job:scheduler_only]`
 *  (_jobGate.ts, never compared with the scheduler's secret). Pairing takes no bearer: one on it, whatever it holds, plays no part
 *  and is removed before anything runs. Refused 401: with a person's session on the same request (ambiguous: whose act it is
 *  would be a guess), `[channel:session_and_credential]`; an unknown credential, `[channel:agent_credential_unknown]`; an expired or ended one, or one of a retired identity, `[god:credential_expired]`.
 *  Returns whether the request was signed in this way. */
async function bearerActor(req: Request): Promise<boolean> {
  const path = servedPath(req.url);
  if (SIGN_IN_BY.none.some((p) => pathMatches(p, path))) { stripCredential(req); return false; }   // pairing: no bearer plays a part
  const presented = presentedBearer(req);
  if (presented !== null && isApprovalRoute(req.method, path) && !(await namesUsedAct(req, path))) {
    stripCredential(req);
    throw new DomainError("FORBIDDEN", channelRefusal("approval_needs_session"));
  }
  const kind = presented?.startsWith(CREDENTIAL_PREFIX) ? "agent" : presented?.startsWith(PAIRED_CREDENTIAL_PREFIX) ? "paired" : null;
  if (!presented || !kind) return false;   // a device token or the scheduler's secret: their routes read it
  stripCredential(req);
  if (await currentUserId()) throw new DomainError("UNAUTHENTICATED", channelRefusal("session_and_credential"));
  let id: string;
  if (kind === "agent") id = await resolveCredential(transitionClient(), presented);
  else {
    const m = moduleOf(path, ["operations", "jobs"]);
    if (SIGN_IN_BY.device.some((p) => pathMatches(p, path)) || (m?.jobs ?? []).some((p) => pathMatches(p, path)))
      throw new DomainError("UNAUTHENTICATED", channelRefusal("credential_wrong_route"));
    const r = await resolvePairedCredential(transitionClient(), presented);
    if (!r) throw new DomainError("UNAUTHENTICATED", channelRefusal("credential_invalid"));
    if (r.refusal === "remote_mcp_off") throw new DomainError("FORBIDDEN", channelRefusal("remote_mcp_off"));
    id = r.userId;
  }
  const store = signedIn.getStore();
  if (store) { store.actor = id; store.bearer = kind; if (kind === "paired") store.pairedDigest = secretDigest(presented); }
  setChannel(kind);
  return true;
}

/** The reader's checks of the endpoint of remote MCP, before any sign-in (T-CH01-05; ADR-017 point 6; REQ-CH-04). While S's switch is
 *  off, every request gets 403 `[channel:remote_mcp_off]`, whatever it carries. A request that a page of another site sends gets 403
 *  `[channel:foreign_origin]` (the transport's rule on Origin). */
async function remoteMcpGuard(req: Request): Promise<void> {
  if (servedPath(req.url) !== REMOTE_MCP_ENDPOINT) return;
  await requireRemoteMcpOn(transitionClient());
  const from = req.headers.get("origin");
  if (from !== null && from !== requestOriginFrom(req.headers)) throw new DomainError("FORBIDDEN", channelRefusal("foreign_origin"));
  const store = signedIn.getStore();
  if (store) store.mcpAuthorization = req.headers.get("authorization") ?? undefined;   // bearerActor removes it from the request
}
/** The headers of the endpoint's answers: no cache keeps one, and a 401 names the address of the endpoint's metadata, where a client
 *  starts the authorization flow (RFC 9728 section 5.1). */
function remoteMcpHeaders(req: Request, res: NextResponse): NextResponse {
  if (servedPath(req.url) !== REMOTE_MCP_ENDPOINT) return res;
  res.headers.set("cache-control", "no-store");
  if (res.status === 401) res.headers.set("www-authenticate", `Bearer resource_metadata="${resourceMetadataUrl(requestOriginFrom(req.headers))}"`);
  return res;
}

/** The routes that a runner's agent account writes to in every state of its runner (T-RUN01-01; ADR-019 point 4, revisions v0.30
 *  and v0.33). There are two routes: the spending report and the heartbeat. The spending report records what the runner spent.
 *  The caps count that amount, or CyberOS records the report as refused (REQ-RUN-04). The answer of the report carries the
 *  refusal. The heartbeat records that the runner lives. It renews the leases of the work items that the runner holds (DEC-531).
 *  It changes nothing else. Its answer carries the write refusals. The database refuses each route for a caller that is not the
 *  agent account of a runner. tests/api/runners.test.ts checks this list. */
export const RUNNER_CHECK_EXEMPT: readonly string[] = ["/api/v1/runners/me/spend", "/api/v1/runners/me/heartbeat"];
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** The route of a spending request that a refused runner's agent account may still raise (revision v0.30, Q5b A; ADR-019 point 4;
 *  spec REQ-RUN-07). agents.ts RUNNER_SPENDING_REQUEST_REFUSALS gives the refusals under which it passes. */
export const RUNNER_SPENDING_REQUEST_ROUTE = "POST /api/v1/requests";
const SPENDING: RequestKind = "spending";

/** True when the write is a spending request whose subject names the runner `runner`: the route RUNNER_SPENDING_REQUEST_ROUTE,
 *  `kind` "spending" and `subject.runner` the runner's id. The body is read from a copy, so the route still reads it. A body that
 *  is not JSON is no such request. The route and the database then make every check of the request (raise_request). */
async function namesOwnSpendingRequest(req: Request, path: string, runner: unknown): Promise<boolean> {
  const [method, route] = RUNNER_SPENDING_REQUEST_ROUTE.split(" ");
  if (typeof runner !== "string" || req.method.toUpperCase() !== method || !pathMatches(route, path)) return false;
  const b: unknown = await req.clone().json().catch(() => null);
  if (typeof b !== "object" || b === null || (b as { kind?: unknown }).kind !== SPENDING) return false;
  const subject: unknown = (b as { subject?: unknown }).subject;
  const named = typeof subject === "object" && subject !== null ? (subject as { runner?: unknown }).runner : null;
  return typeof named === "string" && named.toLowerCase() === runner.toLowerCase();
}

/** The reader's runner check (T-RUN01-01; ADR-019 point 4; REQ-RUN-07): before each write of an agent account signed in by its
 *  credential, the reader asks runner_write_check. It gives may_runner_write and runner_write_refusal's code (ADR-019 point 4).
 *  The write is refused 403 with the refusal's code while the stop switch is set, a cap is reached or the shared budget is
 *  reached. An agent account that has no runner passes. A read passes. Three writes pass in other states (revisions v0.30 and
 *  v0.33; ADR-019 point 4). The spending report and the heartbeat pass in every state (RUNNER_CHECK_EXEMPT). A spending request
 *  for the account's own runner passes while a cap or the shared budget is reached (RUNNER_SPENDING_REQUEST_REFUSALS). It does not
 *  pass while the stop switch is set. The check asks no god_set_aside: it is a declared exception (god.ts GOD_DECLARED_EXCEPTIONS.runnerCheck). */
async function runnerWriteGuard(req: Request): Promise<void> {
  if (!actorIsService() || !WRITE_METHODS.has(req.method)) return;
  const path = servedPath(req.url);
  if (RUNNER_CHECK_EXEMPT.some((p) => pathMatches(p, path))) return;
  // remote MCP carries each message in a POST and writes nothing itself. A tool's own route makes this check for its own method,
  // so a tool gets exactly the checks of its route (REQ-CH-02; T-CH01-05)
  if (path === REMOTE_MCP_ENDPOINT) return;
  const { data, error } = await transitionClient().rpc("runner_write_check", { p_actor: await actor() });
  if (error) throw fromPostgres(error);
  const check = data as { runner: string | null; may_write: boolean; refusal: string | null } | null;
  if (check?.may_write === true) return;
  const refusal = check?.refusal ?? "";   // may_write false always comes with its code; anything else fails closed, 500
  const code = refusal.replace(/^agent:/, "");
  if (!isAgentCode(code)) throw new Error(`runner check: an undeclared refusal ${refusal}`);   // 500, nothing run
  if ((RUNNER_SPENDING_REQUEST_REFUSALS as readonly string[]).includes(code) && await namesOwnSpendingRequest(req, path, check?.runner)) return;
  throw new DomainError("FORBIDDEN", `[agent:${code}] ${AGENT_CODES[code]}`);
}

/** Who calls a connector device route (revision v0.26.2, DEC-367): a service identity signed in by its credential, as its own
 *  connector (the database function's `p_actor` overload), else a paired device by its token's hash (`bearer`, 401 without one). */
export async function connectorCaller(req: Request): Promise<Claimant> {
  return actorIsService() ? { actor: await actor() } : { tokenHash: bearer(req) };
}
export async function json(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new DomainError("UNPROCESSABLE", "body must be a JSON object");
  return b as Record<string, unknown>;
}

/** A write that names the person whom its page shows (PERSON_HEADER) is refused, 403 `[channel:person_changed]`, when the request is of another person. Nothing
 *  ran before it. A write with no such header goes on. A read is not checked: its answer shows the
 *  data of the person who is signed in now, and it changes nothing. */
async function personGuard(req: Request): Promise<void> {
  if (!WRITE_METHODS.has(req.method)) return;
  const named = req.headers.get(PERSON_HEADER);
  if (named === null) return;
  const id = await actor();
  if (!samePerson(requireUuid(named, PERSON_HEADER), id)) throw new DomainError("FORBIDDEN", channelRefusal("person_changed"));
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
  if (job) jobGate(req);   // the scheduler, else 401; a service identity 403 [job:scheduler_only], whatever the state (v0.26.2)
  else if (SIGN_IN_BY.device.some((p) => pathMatches(p, path)) && !actorIsService()) {
    // the device token verified, as the route's own function would (403 `unknown or revoked device`, the same answer whatever
    // the module's state), so a caller without a paired device learns nothing of the state
    if (!(await deviceTokenValid(transitionClient(), bearer(req)))) throw new DomainError("FORBIDDEN", "unknown or revoked device");
  }
  // a service identity on a device route was signed in by its credential (serviceActor), as its own connector (v0.26.2)
  // pairing (SIGN_IN_BY.none) has no sign-in before its one-time code is checked, so it answers the module's state to anyone, by
  // design: the state it tells is that the connector cannot be paired now, which the code exchange would tell in any case
  else if (!SIGN_IN_BY.none.some((p) => pathMatches(p, path))) await actor();
  const state = (await moduleStates(transitionClient(), [m.id]))[m.id];
  if (!state) throw new Error(`module guard: the state of ${m.id} could not be read`);   // 500, nothing run (no screen fallback here)
  if (state !== "off") return null;
  // off: the entitlement's reason first (ADR-018 point 5), read from the one function; a read that fails answers 500
  const ent = await transitionClient().rpc("entitlement_state", { p_module: m.id });
  if (ent.error || !isEntitlementState(ent.data)) throw new Error(`module guard: the entitlement of ${m.id} could not be read`);
  if (ent.data !== "entitled") {
    const reason = ent.data;
    if (job) {
      console.log(`skipped: module ${m.id} not entitled (${reason})`);
      return NextResponse.json({ skipped: `module ${m.id} not entitled`, module: m.id, state: "off", entitlement: reason }, { headers: { "cache-control": "no-store" } });
    }
    // S's export passes (REQ-ENT-05); the caller was signed in above. A read that fails is a 500, never a pass
    if (isExportRoute(m, req.method, path)) {
      const owner = await transitionClient().rpc("is_org_admin", { p_user: await actor() });
      if (owner.error || typeof owner.data !== "boolean") throw new Error("module guard: the caller's role could not be read");
      if (owner.data) return null;
    }
    throw new DomainError("UNPROCESSABLE", entitlementMessage(m, reason));
  }
  if (job) {
    console.log(`skipped: module ${m.id} off`);
    return NextResponse.json({ skipped: `module ${m.id} off`, module: m.id, state: "off" }, { headers: { "cache-control": "no-store" } });
  }
  throw new DomainError("UNPROCESSABLE", moduleOffMessage(m));
}

/** The JSON body of a refusal, as each route answers it. GET /api/v1/tools gives the same body for a tool of a module that is off. */
export function refusalBody(e: DomainError): Record<string, unknown> {
  const clears = channelClears(e.reason);
  return { error: e.code, message: e.message,
    ...(e.reason ? { reason: e.reason } : {}),   // the refusal's declared code, qualified (REQ-UI-02, AC-92); absent otherwise, and never on a 404
    ...(clears !== null ? { clears } : {}),   // a channel refusal's declared next step (T-CH01-06, audit CH-1)
    ...(e.module ? { module: e.module, state: "off" } : {}),   // an off module's refusal names the module and its state (AC-85)
    ...(e.entitlement ? { entitlement: e.entitlement } : {}),   // and, when it is not entitled, the reason (REQ-ENT-04)
    ...(e.tokenState ? { token_state: e.tokenState } : {}),   // a refused direction token's state (REQ-GOD-09; audit L-1)
    // agent:lease_lost: the work item's state and the membership (state audit L-2 of 598bb4c6f)
    ...(e.workItemState ? { work_item_state: e.workItemState, current_member: e.currentMember } : {}),
    // a request id used again with other inputs (migration 0230; T-STATE02-08): the screen ends the form's intent on it
    ...(e.conflict ? { conflict: e.conflict } : {}) };
}

/** Every route's wrapper: the sign-in by a bearer, the runner check, the person whom the page names, the module guard, then the route, its errors answered with the fixed codes. The
 *  route runs with the reader's channel (`session` unless a bearer signed the request in). Every call of a channel function
 *  carries it to the database (app/src/db/channel.ts). Every database call of a write request also carries the hash of its
 *  inputs, which replay compares (app/src/db/requestHash.ts; migration 0230). */
export function handle(req: Request, fn: () => Promise<NextResponse>): Promise<NextResponse> {
  return runWithChannel("session", () => runWithRequestHash(req, () => signedIn.run({}, async () => { await remoteMcpGuard(req); await bearerActor(req); await runnerWriteGuard(req); await personGuard(req); return (await moduleGuard(req)) ?? (await fn()); }))).catch((e: unknown) => {
    if (e instanceof DomainError) {
      const extra = "diagnostics" in e ? { diagnostics: (e as { diagnostics: unknown }).diagnostics } : {};   // attributed diagnostics (e.g. a refused projection)
      return NextResponse.json({ ...refusalBody(e), ...extra }, { status: e.status });
    }
    // the address without the flow's parameters (REQ-CH-08); the bearer's header is never logged and was removed by bearerActor
    console.error(`internal error: ${req.method} ${loggableUrl(req.url)}`, e);
    return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
  }).then((res) => remoteMcpHeaders(req, res));
}

/** A connector route's refusal in the words a workstation installed before migration 0156 reads (review of 29e77c747, M2): the
 *  `message` is the refusal's former words, without its code and declared sentence, and `reason` carries the code. A workstation of
 *  that time classifies the answer as before; a newer one reads the code in `reason`. Other errors pass unchanged. */
export async function inFormerWords<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    const code = e instanceof DomainError ? /^\[([a-zC0-9:_-]+)\] /.exec(e.message)?.[1] : undefined;
    if (!(e instanceof DomainError) || code === undefined) throw e;
    const plain = new DomainError(e.code, refusalWords(e.message));
    Object.defineProperty(plain, "reason", { value: e.reason ?? code, enumerable: true });
    throw plain;
  }
}
