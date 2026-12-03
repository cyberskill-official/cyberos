// Role GOD and recorded overrides (T-GOD-01; baseline v0.2 D-026, constitution v0.2 C-05a/C-32, spec v0.2 REQ-ACC-05,
// REQ-J05-04, AC-34/35). Every write is a transition function in migration 0013; this module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

/** Closed list of overridable PROCESS rules (C-32). Mirrors override_rules() in the database, which is the authority. */
export const OVERRIDE_RULES = ["C-10", "C-11", "C-12", "C-26", "C-06-membership"] as const;
export type OverrideRule = (typeof OVERRIDE_RULES)[number];
/** The rules each gate honours (REQ-J05-09): the literal lists gate1_approve and gate2_accept pass to gate_override_rule, mirrored
 *  once here (tests/value_sets.test.ts reads both functions and fails when they differ). The other rules of the closed list are
 *  recorded by direct request and honoured by no gate. */
export const GATE1_OVERRIDE_RULES = ["C-10", "C-11"] as const satisfies readonly OverrideRule[];
export const GATE2_OVERRIDE_RULES = ["C-11", "C-12"] as const satisfies readonly OverrideRule[];
/** The rules the gate of a subject kind honours: Gate 1 for a revision, Gate 2 for a delivery version; none for anything else. */
export const gateRules = (kind: string | undefined): readonly string[] =>
  kind === "revision" ? GATE1_OVERRIDE_RULES : kind === "delivery" ? GATE2_OVERRIDE_RULES : [];

export function requireRule(v: unknown): OverrideRule {
  if (typeof v !== "string" || !(OVERRIDE_RULES as readonly string[]).includes(v))
    throw new DomainError("UNPROCESSABLE", `rule must be one of ${OVERRIDE_RULES.join(", ")} (integrity rules are never overridable, C-32)`);
  return v as OverrideRule;
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export const grantGod = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "granted" | "unchanged"; user_id: string; holder_id?: string }>(db, "grant_god", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const revokeGod = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "revoked" | "unchanged"; user_id: string }>(db, "revoke_god", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const recordOverride = (db: SupabaseClient, a: { projectId: string; rule: OverrideRule; subjectKind: "revision" | "delivery"; subjectId: string; subjectSha256: string; rationale: string; actorId: string; requestId: string }) =>
  call<{ status: "recorded"; override_id: string; rule_id: string; subject_kind: string; subject_id: string; subject_sha256: string; actor_id: string }>(db, "record_override",
    { p_project: a.projectId, p_rule: a.rule, p_subject_kind: a.subjectKind, p_subject_id: a.subjectId, p_subject_sha256: a.subjectSha256, p_rationale: a.rationale, p_actor: a.actorId, p_request_id: a.requestId });

// ---------- GOD over every rule and the GOD record, declared once (spec SPEC v0.18 §26 REQ-GOD-05, REQ-GOD-06, REQ-GOD-11;
// ADR-016 points 1 to 5; plan §24 clause 1; DEC-248 clause 1; T-GOD02-01). The database's checks and raised codes are tested equal
// to this section (tests/god_declaration.test.ts): the record's entry kinds and holder kinds (god_record, migration 0146), the
// `[god:<code>]` codes the functions raise, and the rule codes the record names. errors.ts reads `[god:<code>]` against GOD_CODES
// as it reads team.ts, and declares no GOD code itself. Later tasks of SDD-GOD-02 add their codes and states here, not elsewhere.

/** Who holds GOD (REQ-GOD-01, REQ-GOD-02): a person, or a service identity (an agent), as `users.kind` will store it (ADR-016
 *  point 1). The record's `holder_kind` is checked against this list (migration 0146); the role list marks a `service` holder as
 *  an agent. */
export const GOD_HOLDER_KINDS = ["person", "service"] as const;
export type GodHolderKind = (typeof GOD_HOLDER_KINDS)[number];

/** The holding's states (REQ-GOD-11): granted, with the standing statement current while granted, or revoked. */
export const GOD_HOLDING_STATES = ["granted", "revoked"] as const;
export type GodHoldingState = (typeof GOD_HOLDING_STATES)[number];

/** A GOD act's states (REQ-GOD-11; ADR-016 point 3): `applying` only inside the transaction that runs the act. */
export const GOD_ACT_STATES = ["proposed", "applying", "applied", "cancelled", "stale"] as const;
export type GodActState = (typeof GOD_ACT_STATES)[number];
/** The only changes of an act's state, each made by an act function (ADR-016 point 3; review round 2, N6). */
export const GOD_ACT_TRANSITIONS = {
  proposed: ["applying", "stale", "cancelled"],
  applying: ["applied"],
  applied: [],
  cancelled: [],
  stale: [],
} as const satisfies Record<GodActState, readonly GodActState[]>;

/** The GOD record's entry kinds (REQ-GOD-06; ADR-016 point 5). `carried`: a grant, revocation or override recorded before the
 *  record existed, carried into it at the upgrade that adds it (AC-88); `credential`: a holder's credential rotated, the holding
 *  unchanged; `restore`: a restore from a backup, citing that backup and its newest entry. */
export const GOD_ENTRY_KINDS = ["grant", "revocation", "act", "correction", "carried", "credential", "restore"] as const;
export type GodEntryKind = (typeof GOD_ENTRY_KINDS)[number];

/** What a carried entry's statement says (REQ-GOD-06, AC-88): no statement of the risks was recorded before SPEC v0.18. The
 *  migration writes it as the entry's `statement`, with no `statement_sha256`, since no statement was approved. */
export const GOD_CARRIED_STATEMENT = "Not recorded: the statement of the risks was not recorded before SPEC v0.18.";
/** The operation a carried entry names, by the record it was carried from (migration 0146). */
export const GOD_CARRIED_OPERATIONS = ["grant", "revocation", "record_override"] as const;

/** The GOD refusal codes (REQ-GOD-11), each with its plain sentence and who clears it. The database raises `[god:<code>] <sentence>`,
 *  the sentence first and equal (tests/god_declaration.test.ts). */
export const GOD_CODES = {
  god_record_append_only: { sentence: "A GOD record entry is never changed or deleted, also not by a GOD act.",
    clears: "Nobody: a correction is a new entry that cites the entry it corrects." },
  not_owner: { sentence: "Only the organization owner grants or revokes GOD, also not by a GOD act.",
    clears: "The organization owner, on the Organization screen." },
  standing_statement_missing: { sentence: "A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.",
    clears: "The organization owner approves the standing statement with the grant." },
  statement_not_approved: { sentence: "A GOD act runs only once its approver approves the statement of the risks, naming that statement's digest.",
    clears: "The act's approver approves the statement as it was shown." },
  statement_stale: { sentence: "The statement no longer describes the act: the holding or the subject changed after it was stated.",
    clears: "The holder proposes the act again, and its approver approves the new statement." },
  not_god_holder: { sentence: "Only a current GOD holder proposes a GOD act.",
    clears: "The organization owner grants GOD first." },
  direction_missing: { sentence: "An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.",
    clears: "The person directing the agent creates a direction token for this session, signed in themselves." },
  credential_expired: { sentence: "This credential has expired or was ended.",
    clears: "The organization owner issues the identity a new credential." },
} as const satisfies Record<string, { sentence: string; clears: string }>;
export type GodCode = keyof typeof GOD_CODES;
export const isGodCode = (c: unknown): c is GodCode => typeof c === "string" && Object.hasOwn(GOD_CODES, c);

/** The codes no GOD act ever sets aside (REQ-GOD-05; U-60 A, D-066): only the organization owner grants and revokes GOD, no act
 *  skips the statement of the risks, and the GOD record is append-only. god_set_aside never answers yes for them (T-GOD02-04). */
export const GOD_NEVER_SET_ASIDE = ["not_owner", "statement_not_approved", "god_record_append_only"] as const satisfies readonly GodCode[];

/** The rule codes a GOD act names and the record keeps (REQ-GOD-05, REQ-GOD-06), each with its plain sentence and its undo note,
 *  which the statement of the risks shows before approval (REQ-GOD-04). Today they are the rules an override was recorded
 *  against (override_rules(), the closed list), which the carried entries name as recorded (AC-88); T-GOD02-04 adds a code for
 *  every other refusal a guard raises, here. */
export const GOD_RULE_CODES = {
  "C-10": { sentence: "Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.",
    undo: "The verdict it let through stays recorded and cannot be removed; a later revision and its own Gate 1 replace what it approved." },
  "C-11": { sentence: "When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.",
    undo: "The verdict it let through stays recorded and cannot be removed; another member's review of a later revision or version, and its own gate, replace it." },
  "C-12": { sentence: "Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.",
    undo: "The acceptance it let through stays recorded and cannot be removed; a later delivery version and its own Gate 2 replace it." },
  "C-26": { sentence: "A consequential action needs an authorization for that action.",
    undo: "What was done without it is undone only by a further action of its own, which is recorded too." },
  "C-06-membership": { sentence: "This needs an admitted member of the project.",
    undo: "What was done stays recorded; the approver or the organization owner ends what it allowed from then on." },
} as const satisfies Record<OverrideRule, { sentence: string; undo: string }>;
export type GodRuleCode = keyof typeof GOD_RULE_CODES;
export const isGodRuleCode = (c: unknown): c is GodRuleCode => typeof c === "string" && Object.hasOwn(GOD_RULE_CODES, c);
