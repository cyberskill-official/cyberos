// Fixed error taxonomy (architecture §3) so direct-request tests assert exact codes.
// modules.ts and god.ts import this file too; each side uses the other only inside functions, so the cycles are safe at load.
import { MODULES, moduleOffIn, moduleOffMessage } from "./modules";
import { carriesTokenState, declaredCodeSentence, isDirectionTokenState, isGodCode, isGodRouteCode, type DirectionTokenState } from "./god";
import { isChannelCode } from "./channels";
import { isAgentCode } from "./agents";
import { entitlementIn, entitlementMessage, isEntitlementInstallCode, type EntitlementReason } from "./entitlement";
export class DomainError extends Error {
  /** A team-size refusal's code (`[team:<code>]` first after the tag; spec REQ-TEAM-10), a module refusal's (`[module:<code>]`,
   *  e.g. not_owner; spec REQ-MOD-03, DEC-248 clause 4) or a GOD refusal's (`[god:<code>]`, read against god.ts's GOD_CODES, so an
   *  undeclared GOD code sets none; spec REQ-GOD-11) or a core refusal's (`[core:<code>]`, read against god.ts's GOD_CORE_CODES and
   *  kept qualified, `core:not_owner`, so it is never read as a team or module code; migration 0147) or a route refusal's
   *  (`[connector:<code>]`, `[job:<code>]`, `[inference:<code>]`, read against god.ts's GOD_ROUTE_CODES and kept qualified;
   *  revision v0.26.2), carried to the API answer; unset otherwise. An `[sdd:<code>]`, a core not-a-rule or never-list code and an
   *  override rule (`[C-06-membership]`) set their reason too, when the declarations hold the code (god.ts declaredCodeSentence;
   *  T-GOD02-04c, audit C-3). A channel refusal (`[channel:<code>]`) and an agent refusal (`[agent:<code>]`) keep the qualified
   *  code, read against channels.ts and agents.ts. */
  readonly reason?: string;
  /** The module an off-module refusal names (`[module:<id>:off]`, reason `module_off`; REQ-MOD-04, AC-85), carried to the answer
   *  with its state; unset otherwise. */
  readonly module?: string;
  /** Why a module is not entitled, when the refusal is the entitlement's (`[entitlement:entitlement_missing]`, reason
   *  `entitlement_missing`, with the module; REQ-ENT-04, ADR-018 point 5); unset otherwise. */
  readonly entitlement?: EntitlementReason;
  /** The state of the direction token that a GOD refusal names when the token is not valid: revoked, expired or not_directable
   *  (REQ-GOD-09). The database writes it in the refusal's fixed detail from direction_token_state(). This class reads it from
   *  that detail and checks it against god.ts's DIRECTION_TOKEN_STATES. The route layer sends it as `token_state` (state audit
   *  of T-GOD02-08, L-1). It is unset otherwise. */
  readonly tokenState?: DirectionTokenState;
  constructor(public readonly code: "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "STALE" | "UNPROCESSABLE" | "UNAUTHENTICATED" | "UNAVAILABLE", message?: string) {
    super(message ?? code);
    const off = /^\[module:([a-z_]+):off\]/.exec(message ?? "");
    const tagged = /^\[(?:team|module):([a-z_]+)\]/.exec(message ?? "");
    const god = /^\[god:([a-z_]+)\]/.exec(message ?? "");
    const core = /^\[((?:core|sdd):[a-z_]+|C-[0-9]{2}(?:-[a-z]+)?)\]/.exec(message ?? "");
    const route = /^\[((?:connector|job|inference):[a-z_]+)\]/.exec(message ?? "");
    // a channel refusal (`[channel:<code>]`, read against channels.ts and kept qualified; ADR-017; T-CH01-01)
    const channel = /^\[channel:([a-z_]+)\]/.exec(message ?? "");
    // an agent refusal (`[agent:<code>]`, read against agents.ts and kept qualified; ADR-019 point 6; T-AGT01-02)
    const agent = /^\[agent:([a-z_]+)\]/.exec(message ?? "");
    // the entitlement's refusals (T-ENT01-01): a module that is not entitled names the module and the reason; an install refusal
    // keeps the qualified code, read against entitlement.ts
    const entitled = entitlementIn(message);
    const install = /^\[entitlement:([a-z_]+)\]/.exec(message ?? "");
    if (entitled) { this.reason = "entitlement_missing"; this.module = entitled.module; this.entitlement = entitled.reason; }
    else if (install) {
      if (install[1] === "entitlement_missing") this.reason = "entitlement_missing";
      else if (isEntitlementInstallCode(install[1])) this.reason = `entitlement:${install[1]}`;
    }
    else if (channel) { if (isChannelCode(channel[1])) this.reason = `channel:${channel[1]}`; }
    else if (agent) { if (isAgentCode(agent[1])) this.reason = `agent:${agent[1]}`; }
    else if (off) { this.reason = "module_off"; this.module = off[1]; }
    else if (god) {
      if (isGodCode(god[1])) this.reason = god[1];
      // the fixed detail only the refusal of a token that is not valid carries (propose_god_act, approve_god_act); another code's
      // detail is never read as a token state (review of 7977ca3a9, L-1)
      if (carriesTokenState(god[1])) {
        const t = / Detail: the direction token is ([a-z_]+)$/.exec(message ?? "")?.[1];
        if (isDirectionTokenState(t)) this.tokenState = t;
      }
    }
    else if (core) { if (declaredCodeSentence(core[1]) !== null) this.reason = core[1]; }
    else if (route) { if (isGodRouteCode(route[1])) this.reason = route[1]; }
    else if (tagged) this.reason = tagged[1];
  }
  get status(): number {
    return { UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, STALE: 412, UNPROCESSABLE: 422, UNAVAILABLE: 503 }[this.code];
  }
}

/** Map Postgres raise-exception messages from the transition functions to domain errors. Only ERR_-tagged messages are client
 *  errors; anything else (a constraint, a cast, a missing relation, a server fault) is returned as a plain Error, which the route
 *  layer answers with 500 {error: INTERNAL} and logs server-side, so database text never reaches the client (REC-AUDIT-004 F-038).
 *  ERR_MAINTENANCE (recovery in progress, DEC-126, migrations 0060 and 0061) is checked first, so it is never mapped as another tag;
 *  it is answered 503 with its message, which names the time the window started (since 0061 it no longer carries S's reason).
 *  A FORBIDDEN keeps its reason, a fixed role rule (a bare tag keeps the code as its message); a NOT_FOUND never does, so a
 *  reason cannot confirm to a non-member that a record exists (DEC-160). A message starting `[team:<code>]` keeps that code as the
 *  error's `reason` (DomainError), which the route layer answers beside the message (spec REQ-TEAM-10). */
export function fromPostgres(err: { message?: string } | null): DomainError | Error {
  const m = err?.message ?? "";
  if (m.includes("ERR_MAINTENANCE")) return new DomainError("UNAVAILABLE", m.replace(/^.*?ERR_MAINTENANCE:?\s*/, ""));
  if (m.includes("ERR_FORBIDDEN")) return new DomainError("FORBIDDEN", m.replace(/^.*ERR_FORBIDDEN:?\s*/, "") || undefined);
  if (m.includes("ERR_NOT_FOUND")) return new DomainError("NOT_FOUND");
  if (m.includes("ERR_CONFLICT")) return new DomainError("CONFLICT", m.replace(/^.*ERR_CONFLICT:?\s*/, ""));
  if (m.includes("ERR_STALE")) return new DomainError("STALE", m.replace(/^.*ERR_STALE:?\s*/, ""));
  if (m.includes("ERR_UNPROCESSABLE")) {
    const text = m.replace(/^.*ERR_UNPROCESSABLE:?\s*/, "");
    // an off module's refusal from the database (the record-kind trigger, 0144) is worded as the route's guard words it, so a
    // person reads one module-off sentence wherever the refusal came from (review round 1, L3)
    const off = moduleOffIn(text);
    // a module that is not entitled (the record-kind trigger, set_module_state) is worded as the route's guard words it, with the
    // module's name (T-ENT01-01)
    const ent = entitlementIn(text);
    const entModule = ent ? MODULES.find((x) => x.id === ent.module && x.switchable) : undefined;
    return new DomainError("UNPROCESSABLE", off ? moduleOffMessage(off) : ent && entModule ? entitlementMessage(entModule, ent.reason) : text);
  }
  return new Error(`database error: ${m || "unknown"}`);
}
