// Fixed error taxonomy (architecture §3) so direct-request tests assert exact codes.
// modules.ts and god.ts import this file too; each side uses the other only inside functions, so the cycles are safe at load.
import { MODULES, isModuleCode, moduleOffIn, moduleOffMessage } from "./modules";
import { isTeamCode } from "./team";
import { carriesTokenState, declaredCodeSentence, isDirectionTokenState, isGodCode, isGodRouteCode, type DirectionTokenState } from "./god";
import { isChannelCode } from "./channels";
import { isAgentCode, WORK_ITEM_STATES, type WorkItemState } from "./agents";
import { ENTITLEMENT_CODE, ENTITLEMENT_RULE_CODE, entitlementIn, entitlementMessage, isEntitlementInstallCode, type EntitlementReason } from "./entitlement";
/** The codes of refusals that the application gives by itself, declared once with their sentences. The service did not finish the
 *  request, so each is answered UNAVAILABLE. No rule refuses here, so a GOD act names none of them and the database holds none. */
export const SERVICE_CODES = {
  "core:storage_unavailable": "The file storage did not answer.",
  "core:request_in_progress": "This request is still being processed; try again to get its result.",
  "core:note_files_unread": "The preview reads the attachments of the projects for the first time, and this takes more than one try; make the preview again to go on.",
  "core:note_check_too_slow": "The check for project content took longer than the database permits, so there is no preview.",
  "core:note_origin_malformed": "The setting MODULE_ORIGIN, the address of the origin repository, is not correct, so no note is sent. Tell the operator.",
  "core:note_address_malformed": "The setting MODULE_NOTE_ADDRESS, the email address that receives notes, is not correct, so no note is sent. Tell the operator.",
} as const;
export type ServiceCode = keyof typeof SERVICE_CODES;
const isServiceCode = (c: string): c is ServiceCode => Object.hasOwn(SERVICE_CODES, c);
/** The refusal of a service code: 503 with `[<code>] <sentence>`, then the words of the caller, which say what to do. */
export const serviceRefusal = (c: ServiceCode, more = "") => new DomainError("UNAVAILABLE", `[${c}] ${SERVICE_CODES[c]}${more ? ` ${more}` : ""}`);

export class DomainError extends Error {
  /** The declared code of the refusal, with the qualifier of its declaration (spec REQ-UI-02, AC-92; revision v0.26.8, R1). The
   *  route layer sends it as `reason`. Each code is read against its declaration:
   *  - `[team:<code>]` gives `team:<code>` (team.ts TEAM_CODES; REQ-TEAM-10).
   *  - `[module:<code>]` gives `module:<code>` (modules.ts MODULE_CODES; REQ-MOD-03).
   *  - `[module:<id>:off]` gives `module:module_off` (REQ-MOD-04).
   *  - `[god:<code>]` gives `god:<code>` (god.ts GOD_CODES; REQ-GOD-11).
   *  - `[core:<code>]` and `[sdd:<code>]` keep their qualifier (god.ts declarations; migration 0147, T-GOD02-04c; SERVICE_CODES above).
   *  - An override rule (`[C-06-membership]`) gives its bare rule id. That is its qualified form: the override list was declared
   *    before v0.26.5, so its codes keep their form (REQ-GOD-11; ADR-016).
   *  - `[connector:<code>]`, `[job:<code>]` and `[inference:<code>]` keep their qualifier (god.ts GOD_ROUTE_CODES; v0.26.2).
   *  - `[channel:<code>]` and `[agent:<code>]` keep their qualifier (channels.ts, agents.ts).
   *  - `[entitlement:<code>]` keeps its qualifier (entitlement.ts; REQ-ENT-03, REQ-ENT-04). A module that is not entitled gives
   *    `entitlement:entitlement_missing`, with the module and the reason.
   *  An undeclared code sets no reason. Any other message sets no reason. A NOT_FOUND never has a reason (DEC-160). A screen that
   *  compares a bare code removes the qualifier with ui/refusal.tsx codeOf. */
  readonly reason?: string;
  /** The module an off-module refusal names (`[module:<id>:off]`, reason `module:module_off`; REQ-MOD-04, AC-85), carried to the answer
   *  with its state; unset otherwise. */
  readonly module?: string;
  /** Why a module is not entitled, when the refusal is the entitlement's (`[entitlement:entitlement_missing]`, reason
   *  `entitlement:entitlement_missing`, with the module; REQ-ENT-04, ADR-018 point 5); unset otherwise. */
  readonly entitlement?: EntitlementReason;
  /** The state of the direction token that a GOD refusal names when the token is not valid: revoked, expired or not_directable
   *  (REQ-GOD-09). The database writes it in the refusal's fixed detail from direction_token_state(). This class reads it from
   *  that detail and checks it against god.ts's DIRECTION_TOKEN_STATES. The route layer sends it as `token_state` (state audit
   *  of T-GOD02-08, L-1). It is unset otherwise. */
  readonly tokenState?: DirectionTokenState;
  /** The work item's state and whether the agent account is a current member of its project, when the refusal is
   *  `[agent:lease_lost]` (state audit L-2 of 598bb4c6f). The database writes both in the refusal's fixed detail. The route layer
   *  sends them as `work_item_state` and `current_member`. They are unset otherwise. */
  readonly workItemState?: WorkItemState;
  readonly currentMember?: boolean;
  /** `request_id_reused` when the refusal is the conflict of a request id used again with another operation, another actor or
   *  other inputs (migration 0230; spec REQ-UI-03 (7); T-STATE02-08). fromPostgres reads it from the SQLSTATE of the refusal
   *  (REQUEST_ID_REUSED_SQLSTATE), never from its words, because `core:invariant` is the code of many refusals. The route layer
   *  sends it as `conflict`. It is unset otherwise. */
  conflict?: typeof REQUEST_ID_REUSED;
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
    let reason: string | undefined;
    // a not-found answer names no module and no reason either (DEC-160)
    if (entitled) { reason = ENTITLEMENT_RULE_CODE; if (code !== "NOT_FOUND") { this.module = entitled.module; this.entitlement = entitled.reason; } }
    else if (install) {
      if (install[1] === ENTITLEMENT_CODE) reason = ENTITLEMENT_RULE_CODE;
      else if (isEntitlementInstallCode(install[1])) reason = `entitlement:${install[1]}`;
    }
    else if (channel) { if (isChannelCode(channel[1])) reason = `channel:${channel[1]}`; }
    else if (agent) {
      if (isAgentCode(agent[1])) reason = `agent:${agent[1]}`;
      // the fixed detail that only agent:lease_lost carries (report_work_item, migration 0209)
      const d = agent[1] === "lease_lost" ? / Detail: the work item is ([a-z_]+); the agent account is a current member: (yes|no)$/.exec(message ?? "") : null;
      if (d && (WORK_ITEM_STATES as readonly string[]).includes(d[1]) && code !== "NOT_FOUND") {
        this.workItemState = d[1] as WorkItemState; this.currentMember = d[2] === "yes";
      }
    }
    else if (off) { reason = "module:module_off"; this.module = off[1]; }
    else if (god) {
      if (isGodCode(god[1])) reason = `god:${god[1]}`;
      // the fixed detail only the refusal of a token that is not valid carries (propose_god_act, approve_god_act); another code's
      // detail is never read as a token state (review of 7977ca3a9, L-1)
      if (carriesTokenState(god[1])) {
        const t = / Detail: the direction token is ([a-z_]+)$/.exec(message ?? "")?.[1];
        if (isDirectionTokenState(t)) this.tokenState = t;
      }
    }
    else if (core) { if (isServiceCode(core[1]) || declaredCodeSentence(core[1]) !== null) reason = core[1]; }
    else if (route) { if (isGodRouteCode(route[1])) reason = route[1]; }
    else if (tagged) {
      const [kind, c] = [tagged[0].slice(1, tagged[0].indexOf(":")), tagged[1]];
      if (kind === "team" ? isTeamCode(c) : isModuleCode(c)) reason = `${kind}:${c}`;
    }
    // a not-found answer carries no code, so a code cannot confirm to a non-member that a record exists (REQ-UI-02, DEC-160)
    if (code !== "NOT_FOUND" && reason !== undefined) this.reason = reason;
  }
  get status(): number {
    return { UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, STALE: 412, UNPROCESSABLE: 422, UNAVAILABLE: 503 }[this.code];
  }
}

/** The ERR_ tags that the database raises and that fromPostgres maps. */
export const ERR_TAGS = ["MAINTENANCE", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "STALE", "UNPROCESSABLE"] as const;
export type ErrTag = (typeof ERR_TAGS)[number];
const LEADING_ERR_TAG = new RegExp(`^ERR_(${ERR_TAGS.join("|")})(?=[:\\s]|$):?\\s*`);
/** The ERR_ tag of a database message and the text after it, or null. The database raises each tag at the start of its message,
 *  as `ERR_<TAG>: <text>` or a bare `ERR_<TAG>`. Only that first tag decides the error. A tag later in the message is text (for
 *  example a value that the message echoes), so it does not change a 422 into a 403 or a 503 (open item god02-errors-includes).
 *  The tag ends at a colon, a white-space character or the end of the message. This is the one reader of the tag (DEC-248 clause
 *  2): fromPostgres and the page loader (ui/load.ts loadView) both use it. */
export function leadingErrTag(message: string | undefined | null): { tag: ErrTag; text: string } | null {
  const m = message ?? "";
  const tagged = LEADING_ERR_TAG.exec(m);
  const tag = ERR_TAGS.find((t) => t === tagged?.[1]);
  return tagged && tag ? { tag, text: m.slice(tagged[0].length) } : null;
}

/** The SQLSTATE codes of a request value that the database cannot read. */
const VALUE_CODES = new Set(["22P02", "22007", "22008", "22003", "22P05"]);   // text form, time form, time range, number range, character

/** The two untagged database errors that say something about the request, each with a fixed text and never the database's text:
 *  - a value that the database cannot read (VALUE_CODES: for example a path id that is no UUID or a malformed time) is a malformed
 *    value: 422 `core:input_shape` (REC-AUDIT-005 domain-1#2). Another data exception (SQLSTATE class 22, for example a division
 *    by zero) is a fault of the server: the route layer answers 500 and logs it;
 *  - a second insert of one request id is 503 `core:request_in_progress` (REC-AUDIT-005 db-discovery-ai-4#2): the clash is on
 *    request_log_pkey, or on the `<table>_request_id_key` of the record that the function writes before its stored answer. The
 *    second call wrote nothing. A retry gets the stored answer, or 409 when the id belongs to another request. In one case a retry
 *    gets this 503 each time: a GOD act deleted the stored answer and the record stays. god_acts_run_request_id_key holds an id
 *    that the database makes, not the id of a request, so a clash on it is a fault of the server. */
function untaggedRefusal(message: string, code: string | undefined): DomainError | null {
  if (VALUE_CODES.has(code ?? "")) return new DomainError("UNPROCESSABLE", "[core:input_shape] a value in the request is malformed");
  return /"(request_log_pkey|(?!god_acts_run_)[a-z0-9_]+_request_id_key)"/.test(message) ? serviceRefusal("core:request_in_progress") : null;
}

/** The `conflict` of the answer to a request id used again with other inputs, and the SQLSTATE that the database gives it
 *  (migration 0230). */
export const REQUEST_ID_REUSED = "request_id_reused";
export const REQUEST_ID_REUSED_SQLSTATE = "CY409";

/** Map Postgres raise-exception messages from the transition functions to domain errors. Only ERR_-tagged messages are client
 *  errors, with the two exceptions of untaggedRefusal; anything else (a constraint, a missing relation, a server fault) is returned as a plain Error, which the route
 *  layer answers with 500 {error: INTERNAL} and logs server-side, so database text never reaches the client (REC-AUDIT-004 F-038).
 *  Only the tag at the start of the message decides the error; a tag later in the message is text. ERR_MAINTENANCE (recovery in
 *  progress, DEC-126, migrations 0060 and 0061) is answered 503 with its message, which names the time the window started (since
 *  0061 it no longer carries S's reason).
 *  A FORBIDDEN keeps its reason, a fixed role rule (a bare tag keeps the code as its message); a NOT_FOUND never does, so a
 *  reason cannot confirm to a non-member that a record exists (DEC-160). A message starting `[team:<code>]` keeps that code as the
 *  error's `reason` (DomainError), which the route layer answers beside the message, qualified as `team:<code>` (spec REQ-TEAM-10, REQ-UI-02). */
export function fromPostgres(err: { message?: string; code?: string } | null): DomainError | Error {
  const m = err?.message ?? "";
  const tagged = leadingErrTag(m);
  // an untagged message, or one whose tag is not at the start, is not a client error
  if (!tagged) return untaggedRefusal(m, err?.code) ?? new Error(`database error: ${m || "unknown"}`);
  const { tag, text } = tagged;
  if (tag === "MAINTENANCE") return new DomainError("UNAVAILABLE", text);
  if (tag === "FORBIDDEN") return new DomainError("FORBIDDEN", text || undefined);
  if (tag === "NOT_FOUND") return new DomainError("NOT_FOUND");
  if (tag === "CONFLICT") {
    const e = new DomainError("CONFLICT", text);
    if (err?.code === REQUEST_ID_REUSED_SQLSTATE) e.conflict = REQUEST_ID_REUSED;
    return e;
  }
  if (tag === "STALE") return new DomainError("STALE", text);
  // an off module's refusal from the database (the record-kind trigger, 0144) is worded as the route's guard words it, so a
  // person reads one module-off sentence wherever the refusal came from (review round 1, L3)
  const off = moduleOffIn(text);
  // a module that is not entitled (the record-kind trigger, set_module_state) is worded as the route's guard words it, with the
  // module's name (T-ENT01-01)
  const ent = entitlementIn(text);
  const entModule = ent ? MODULES.find((x) => x.id === ent.module && x.switchable) : undefined;
  return new DomainError("UNPROCESSABLE", off ? moduleOffMessage(off) : ent && entModule ? entitlementMessage(entModule, ent.reason) : text);
}
