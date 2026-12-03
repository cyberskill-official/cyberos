// Role GOD and recorded overrides (T-GOD-01; baseline v0.2 D-026, constitution v0.2 C-05a/C-32, spec v0.2 REQ-ACC-05,
// REQ-J05-04, AC-34/35). Every write is a transition function in migration 0013; this module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { MODULE_CODES, MODULE_REFUSAL_SENTENCES } from "./modules";
import { TEAM_CODES, type TeamCode } from "./team";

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

/** S grants GOD (REQ-GOD-01): to a person without a statement; to an agent or service identity with the standing statement S
 *  approves with the grant (REQ-GOD-03, the overload of migration 0147), its digest returned and kept in the grant's entry. */
export const grantGod = (db: SupabaseClient, a: { userId: string; standingStatement?: string; actorId: string; requestId: string }) =>
  call<{ status: "granted" | "unchanged"; user_id: string; holder_id?: string; standing_statement_sha256?: string }>(db, "grant_god",
    a.standingStatement === undefined ? { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId }
      : { p_user: a.userId, p_standing_statement: a.standingStatement, p_actor: a.actorId, p_request_id: a.requestId });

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

/** A rule code as a GOD act names it and the record keeps it: qualified by the declaration that raises it (`god:`, `team:`,
 *  `module:`), so codes that share a name in two declarations (not_owner is raised as `[god:...]`, `[team:...]` and `[module:...]`)
 *  stay apart; the override rules keep their identifiers as recorded (C-10 and the others), which the carried entries name. */
export const godCode = (c: GodCode) => `god:${c}` as const;

/** The codes no GOD act ever sets aside (REQ-GOD-05; U-60 A, D-066): only the organization owner grants and revokes GOD, no act
 *  skips the statement of the risks, and the GOD record is append-only. Qualified, so team:not_owner and module:not_owner, which a
 *  GOD act may set aside, are not among them. god_set_aside never answers yes for these (T-GOD02-04). */
export const GOD_NEVER_SET_ASIDE = ["god:not_owner", "god:statement_not_approved", "god:god_record_append_only"] as const satisfies readonly ReturnType<typeof godCode>[];

/** The undo note of every rule code today: setting a rule aside lets one act through, and the act's result is a record like any
 *  other, which the statement says before approval (REQ-GOD-04). A later code with a fuller note declares its own. */
export const GOD_UNDO_RECORDED = "What the act lets through stays recorded; this act does not undo it.";

/** The rule codes a GOD act may set aside and the record keeps (REQ-GOD-05, REQ-GOD-06), each with its plain sentence and its undo
 *  note, which the statement of the risks shows before approval (REQ-GOD-04): the override rules (override_rules(), the closed list,
 *  as the carried entries name them, AC-88), every team-size refusal (team.ts's sentence) and the module core's refusals
 *  (modules.ts's MODULE_REFUSAL_SENTENCES). T-GOD02-04 adds a code for every other refusal a guard raises, here. */
const OVERRIDE_RULE_SENTENCES: Record<OverrideRule, string> = {
  "C-10": "Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.",
  "C-11": "When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.",
  "C-12": "Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.",
  "C-26": "A consequential action needs an authorization for that action.",
  "C-06-membership": "This needs an admitted member of the project.",
};
type RuleText = { sentence: string; undo: string };
/** The core's refusals for not being S or not an admitted person, the ones a service identity meets as an actor (REQ-GOD-02;
 *  migration 0147, which gives every such `ERR_FORBIDDEN` refusal the code `[core:<code>]`). A GOD act may set them aside like any
 *  other rule (D-065); the membership and role refusals come with T-GOD02-04. Read by errors.ts as `[core:<code>]`.
 *  One exception: the org_admins trigger (owner_never_service, 0147) raises `[core:not_admitted]` for a row naming a service
 *  identity, and it is not wrapped by god_set_aside and not set aside by a GOD act. The exemption rests on REQ-GOD-02 (an identity
 *  "can never sign in, be admitted or be S") and the spec's section 2 matrix row ("the identity is never S"), and it is pending an
 *  analyst decision on REQ-GOD-05, which lets every declared-code refusal be set aside: T-GOD02-04 must not treat this raise until
 *  that decision is recorded (review round 5, M1). So a GOD act's statement naming core:not_admitted does not cover a write to
 *  org_admins; tests/god_grants.test.ts checks owner_never_service calls no god_set_aside. The same code raised for a row of
 *  memberships, approver_assignments or evidence_reviewer_designations naming an identity (role_holder_person_only) is a rule a
 *  GOD act may set aside, which T-GOD02-04 wraps: the spec's section 2 matrix says holding no membership or project role is
 *  such a rule (revision v0.26; review round 4, L-d, correcting round 2, M-a and round 3, L3). */
export const GOD_CORE_CODES = {
  not_owner: "Only the organization owner does this.",
  not_admitted: "Only an admitted person does this.",
} as const;
export type GodCoreCode = keyof typeof GOD_CORE_CODES;
export const isGodCoreCode = (c: unknown): c is GodCoreCode => typeof c === "string" && Object.hasOwn(GOD_CORE_CODES, c);
/** The core code a status-form refusal answers as its reason (`{status: 'refused', reason: 'core:not_owner'}`; migration 0147,
 *  review round 1, M3), read against the declaration; null for any other reason. */
export const coreReasonCode = (reason: unknown): GodCoreCode | null =>
  typeof reason === "string" && reason.startsWith("core:") && isGodCoreCode(reason.slice(5)) ? (reason.slice(5) as GodCoreCode) : null;
/** A status-form refusal with a core code, answered as the raised form is (_lib.ts, errors.ts): 403 FORBIDDEN, the qualified code
 *  as the reason, and the message the database writes after the code, the declared sentence. */
export const coreRefusalAnswer = (c: GodCoreCode) =>
  ({ error: "FORBIDDEN", reason: `core:${c}`, message: `[core:${c}] ${GOD_CORE_CODES[c]}` }) as const;
// Built on first use, not at load: errors.ts imports this file and modules.ts imports errors.ts, so modules.ts may still be loading
// when this file is (the import cycle is safe only while each side reads the other inside functions).
let ruleCodes: Readonly<Record<string, RuleText>> | null = null;
export function godRuleCodes(): Readonly<Record<string, RuleText>> {
  ruleCodes ??= Object.freeze(Object.fromEntries([
    ...OVERRIDE_RULES.map((r) => [r, { sentence: OVERRIDE_RULE_SENTENCES[r], undo: GOD_UNDO_RECORDED }] as const),
    ...(Object.keys(TEAM_CODES) as TeamCode[]).map((c) => [`team:${c}`, { sentence: TEAM_CODES[c].sentence, undo: GOD_UNDO_RECORDED }] as const),
    ...MODULE_CODES.map((c) => [`module:${c}`, { sentence: MODULE_REFUSAL_SENTENCES[c], undo: GOD_UNDO_RECORDED }] as const),
    ...(Object.keys(GOD_CORE_CODES) as GodCoreCode[]).map((c) => [`core:${c}`, { sentence: GOD_CORE_CODES[c], undo: GOD_UNDO_RECORDED }] as const),
  ]));
  return ruleCodes;
}
export const isGodRuleCode = (c: unknown): c is string => typeof c === "string" && Object.hasOwn(godRuleCodes(), c);
