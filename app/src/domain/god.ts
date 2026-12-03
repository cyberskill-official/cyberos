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
 *  the sentence first and equal (tests/god_declaration.test.ts); a code may also declare `also`, each a narrower cause the database
 *  raises under the same code, with its own sentence and its own remedy (act_not_usable's; review rounds 9, A-L4, and 10, A-L3). */
export const GOD_CODES = {
  god_record_append_only: { sentence: "A GOD record entry is never changed or deleted, also not by a GOD act.",
    clears: "Nobody: a correction is a new entry that cites the entry it corrects." },
  not_owner: { sentence: "Only the organization owner grants or revokes GOD, also not by a GOD act.",
    clears: "The organization owner, on the Organization screen." },
  standing_statement_missing: { sentence: "A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.",
    clears: "The organization owner approves the standing statement with the grant." },
  statement_not_approved: { sentence: "A GOD act runs only once its approver approves the statement of the risks, naming that statement's fingerprint.",
    clears: "The act's approver approves the statement as it was shown." },
  statement_stale: { sentence: "The statement no longer describes the act: the holding, the subject or what the statement lists changed after it was stated.",
    clears: "The holder proposes the act again, and its approver approves the new statement." },
  not_god_holder: { sentence: "Only a current GOD holder proposes a GOD act.",
    clears: "The organization owner grants GOD first.",
    // the readers of the whole record and its export (REQ-GOD-08; T-GOD02-06, migration 0150)
    also: [{ sentence: "Only the organization owner and a current GOD holder read the whole GOD record.",
      clears: "The organization owner grants GOD; a project's members read its entries on the project." },
    { sentence: "Only the organization owner and a current GOD holder export the GOD record.",
      clears: "The organization owner grants GOD first." }] },
  direction_missing: { sentence: "An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.",
    clears: "The person directing the agent creates a direction token for this session, signed in themselves." },
  credential_expired: { sentence: "This credential has expired or was ended.",
    clears: "The organization owner issues the identity a new credential." },
  // revision v0.26.2 (ADR-016 point 1a, DEC-368): an applied act used once where no act can be applying (a job route, a pairing
  // code's redemption, an identity's claim of its queued job) matched no usable act; raised by use_god_act (T-GOD02-03)
  act_not_usable: { sentence: "This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.",
    clears: "The holder proposes a new act, and its approver approves it.",
    // the use made while another act function's flag is set: the act itself may be usable (review round 9, A-L4)
    also: [{ sentence: "This GOD act cannot be used here: it is used inside another GOD act's work.",
      clears: "Nobody at the screen: the code that calls the act calls it outside another GOD act's work." }] },
} as const satisfies Record<string, { sentence: string; clears: string; also?: readonly { sentence: string; clears: string }[] }>;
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

/** The rule codes of the routes that take their own bearer (revision v0.26.2; ADR-016 point 1a; DEC-366, DEC-367, DEC-368), each
 *  qualified by the part of the application that raises it, with its plain sentence and undo note. errors.ts reads
 *  `[connector:<code>]`, `[job:<code>]` and `[inference:<code>]` against this list and keeps the reason qualified, as for `core:`.
 *  `connector:pair_person_only`: create_pairing_code and pair_device refuse an owner of kind service (migration 0147), pair_device
 *  before the owner's admission. `job:scheduler_only`: the shared job gate (app/src/app/api/_jobGate.ts) refuses a service
 *  credential on every job route. `inference:identity_unattested`: create_inference_request refuses an identity a local job whose
 *  tier needs an attestation (T-GOD02-05). They join the rule codes a GOD act names (godRuleCodes, god_rule_texts in 0148) with the
 *  operations that set them aside by using an applied act: `run_job` (T-GOD02-03), the pairing act (T-GOD02-04) and
 *  `queue_inference` (T-GOD02-05); until then no act names them. */
export const GOD_ROUTE_CODES = {
  "connector:pair_person_only": { sentence: "Only a person pairs a workstation; an agent or service identity is its own connector.", undo: GOD_UNDO_RECORDED },
  "job:scheduler_only": { sentence: "Only the scheduler runs a scheduled job.", undo: GOD_UNDO_RECORDED },
  "inference:identity_unattested": { sentence: "A job that needs an attested workstation never runs on an agent or service identity.", undo: GOD_UNDO_RECORDED },
} as const satisfies Record<string, RuleText>;
export type GodRouteCode = keyof typeof GOD_ROUTE_CODES;
export const isGodRouteCode = (c: unknown): c is GodRouteCode => typeof c === "string" && Object.hasOwn(GOD_ROUTE_CODES, c);
/** A route code's refusal as the database and the job gate write it: `[<code>] <sentence>`. */
export const routeRefusalMessage = (c: GodRouteCode) => `[${c}] ${GOD_ROUTE_CODES[c].sentence}`;
/** A team-size code's sentence as the statement of the risks says it, where team.ts's names a screen by a glossary term: the
 *  statement page shows a rule's sentence as running text and links no term in it, so the sentence names no glossary term
 *  (REQ-DAY-08, AC-70; review round 7, L3). The refusal itself keeps team.ts's sentence. */
export const GOD_TEAM_SENTENCES: Partial<Record<TeamCode, string>> = {
  not_owner: "Only the organization owner may do this: turn \"Require full separation\" on or off, or remove a member on the organization screen.",
};
// Built on first use, not at load: errors.ts imports this file and modules.ts imports errors.ts, so modules.ts may still be loading
// when this file is (the import cycle is safe only while each side reads the other inside functions).
let ruleCodes: Readonly<Record<string, RuleText>> | null = null;
export function godRuleCodes(): Readonly<Record<string, RuleText>> {
  ruleCodes ??= Object.freeze(Object.fromEntries([
    ...OVERRIDE_RULES.map((r) => [r, { sentence: OVERRIDE_RULE_SENTENCES[r], undo: GOD_UNDO_RECORDED }] as const),
    ...(Object.keys(TEAM_CODES) as TeamCode[]).map((c) => [`team:${c}`, { sentence: GOD_TEAM_SENTENCES[c] ?? TEAM_CODES[c].sentence, undo: GOD_UNDO_RECORDED }] as const),
    ...MODULE_CODES.map((c) => [`module:${c}`, { sentence: MODULE_REFUSAL_SENTENCES[c], undo: GOD_UNDO_RECORDED }] as const),
    ...(Object.keys(GOD_CORE_CODES) as GodCoreCode[]).map((c) => [`core:${c}`, { sentence: GOD_CORE_CODES[c], undo: GOD_UNDO_RECORDED }] as const),
  ]));
  return ruleCodes;
}
export const isGodRuleCode = (c: unknown): c is string => typeof c === "string" && Object.hasOwn(godRuleCodes(), c);

// ---------- The GOD act: its operations and the statement of the risks, declared once (T-GOD02-03; spec SPEC v0.18 §26 REQ-GOD-04,
// REQ-GOD-05, REQ-GOD-09, REQ-GOD-11, AC-GOD-02 statement and states part, AC-GOD-04; ADR-016 point 3; plan §24 clause 1; migration
// 0148). propose_god_act builds the statement in the database from these texts, which the migration writes as god_operations(),
// god_rule_texts() and its fixed sentences, tested equal (tests/god_acts.test.ts). T-GOD02-04 and T-GOD02-05 add their operations here.

/** What an operation changes, which the statement and the entry say: nothing of the subject (`none`), the subject (`change`, the
 *  entry keeps the digest of what was there before) or the subject and its dependents (`delete`, the entry says the content is gone). */
export const GOD_CHANGE_KINDS = ["none", "change", "delete"] as const;
export type GodChangeKind = (typeof GOD_CHANGE_KINDS)[number];
type GodOperation = {
  /** The database function the act runs, with the holder as its actor, under the act's own request id, drawn at random at proposal
   *  (never the act's id). */
  fn: string;
  /** The record kind its subject must be, or null for any declared record kind (a delete). */
  subjectKind: string | null;
  /** The function's parameter that receives the subject's id, and the one that receives its kind (a delete only). */
  idArg: string; kindArg?: string;
  change: GodChangeKind;
  /** What will change, in plain words (the statement's second part), and whether and how it can be undone (its third part). */
  effect: string; undo: string;
};
/** The operations a GOD act may run (REQ-GOD-05): each a protected operation of the application, run inside the act's transaction.
 *  `god_delete` is declared with its statement (the dependents and what stays) here; its runner, the function god_delete, comes
 *  with T-GOD02-05, and until then an approved delete is refused as not available, changing nothing. */
export const GOD_OPERATIONS = {
  gate2_accept: { fn: "gate2_accept", subjectKind: "submissions", idArg: "p_submission", change: "none",
    effect: "Records the delivery acceptance of the delivered version named as the subject.",
    undo: "A recorded verdict is never changed; it is not undone, and only a later act can add to the record." },
  god_delete: { fn: "god_delete", subjectKind: null, idArg: "p_id", kindArg: "p_kind", change: "delete",
    effect: "Deletes the subject record and every record listed below that depends on it.",
    undo: "It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act." },
  grant_god: { fn: "grant_god", subjectKind: "users", idArg: "p_user", change: "none",
    effect: "Grants GOD to the person or identity named as the subject.",
    undo: "The organization owner revokes the grant, which is a new entry; the grant's entry stays." },
  revoke_god: { fn: "revoke_god", subjectKind: "users", idArg: "p_user", change: "none",
    effect: "Revokes GOD from the person or identity named as the subject.",
    undo: "The organization owner grants it again, which is a new entry; the revocation's entry stays." },
} as const satisfies Record<string, GodOperation>;
export type GodOperationName = keyof typeof GOD_OPERATIONS;
export const isGodOperation = (o: unknown): o is GodOperationName => typeof o === "string" && Object.hasOwn(GOD_OPERATIONS, o);

/** The statement of the risks (REQ-GOD-04): its five parts, in this order, each under its heading, and its fixed sentences. */
export const GOD_STATEMENT_PARTS = [
  "The rules set aside",
  "What will change",
  "Can it be undone",
  "Who and what it affects",
  "What the record keeps",
] as const;
export const GOD_STATEMENT_TEXT = {
  keeps: "One entry naming this act, the rules it sets aside, the approver, the holder (for an agent, also the person who granted it the role), the time, the subject by its fingerprint, and this statement with its fingerprint. It keeps no copy of the content.",
  keepsBefore: "The entry also keeps the fingerprint of what was there before, and says that the act deleted the content.",
  noDependents: "No other record depends on it.",
  dependents: "Also deleted, each named with its fingerprint:",
  stays: "What stays: copies already outside the database stay as they are, the backups made before, the mirror of stored files and the exports made before.",
  journalStays: "The chained copy of this decision in the decision journal stays.",
  approverPerson: "The holder approves it, in their own session.",
  approverDirected: "The person directing this agent's session approves it, in their own signed-in session.",
  approverUnattended: "No person directs this session: the organization owner approves it through the standing statement approved at the grant, and it applies at once.",
} as const;
/** Each record kind the statement may name (its fourth part's "Records:" line), in plain words (REQ-GOD-04; review round 6, L4):
 *  every kind a GOD act may name as its subject (a table of schema public with a uuid id) and every kind god_dependents may list
 *  (a kind whose single-column foreign key names one of those, the stored files, and a kind whose foreign key names the files).
 *  Equal to the database's god_kind_names(), and tested to cover every kind the foreign keys reach (tests/god_acts.test.ts): a
 *  kind without a name here fails that test, and the database refuses to build a statement naming it. */
export const GOD_RECORD_KIND_NAMES = {
  adapter_configs: "toolkit export settings",
  adapter_migrations: "toolkit export upgrades",
  allowance_reservations: "AI allowance reservations",
  answers: "answers to clarification questions",
  approver_assignments: "approver assignments",
  assessments: "evidence assessments",
  assumptions: "assumptions",
  authorizations: "external work settings",
  bootstrap_loads: "starting record imports",
  bootstrap_provenance: "origins of imported starting records",
  capability_reconciliations: "capability reconciliations",
  context_selections: "selected context",
  contributions: "contributions",
  conversations: "clarification conversations",
  coverage_units: "source coverage units",
  decisions: "decisions",
  deliveries: "deliveries",
  device_attestations: "workstation confirmations",
  devices: "workstations",
  draft_versions: "draft versions",
  drafts: "drafts",
  evidence_items: "evidence items",
  evidence_reviewer_designations: "evidence reviewer designations",
  export_files: "kept export files",
  export_runs: "export runs",
  exports: "exports",
  finding_resolutions: "finding resolutions",
  findings: "findings",
  generation_contracts: "generation contracts",
  god_holders: "GOD holdings",
  handoffs: "handoffs for a coding agent",
  independent_reviews: "independent reviews",
  inference_jobs: "AI jobs",
  installation_decisions: "installation decisions",
  installation_settings: "installation settings",
  lessons: "lessons",
  maintenance_windows: "maintenance windows",
  memberships: "project memberships",
  mirror_parity_runs: "mirror comparison runs",
  module_switches: "module switches",
  notice_observations: "notice observations",
  object_access_log: "the access log of stored files",
  object_bindings: "attachments",
  object_mirror_log: "the mirror log of stored files",
  object_uploads: "stored file uploads",
  objects: "stored files",
  org_admins: "organization owner records",
  org_policy: "organization policy",
  overrides: "rule overrides",
  package_revisions: "revisions",
  packages: "packages",
  pairing_codes: "workstation pairing codes",
  person_notice_settings: "notice settings of people",
  profile_enablements: "AI profile enablements",
  profiles: "AI profiles",
  progress_reports: "progress reports",
  project_profiles: "AI profiles of projects",
  project_settings: "project settings",
  projections: "toolkit exports",
  projects: "projects",
  proofs: "proofs",
  proposals: "proposals",
  provider_key_events: "AI key events",
  provider_keys: "AI keys",
  questions: "clarification questions",
  recovery_claims: "recovery claims",
  recovery_imports: "recovery imports",
  release_items: "release items",
  releases: "releases",
  request_log: "the request log",
  review_finding_resolutions: "review finding resolutions",
  reviews: "reviews",
  run_manifests: "run manifests",
  sent_notices: "sent notices",
  separation_settings: "separation settings",
  service_credentials: "agent credentials",
  service_identities: "agent identities",
  shell_handovers: "sign-in handovers",
  submission_declarations: "delivered version declarations",
  submission_reviews: "delivered version reviews",
  submission_runs: "runs named by delivered versions",
  submissions: "delivered versions",
  users: "people and agents",
} as const satisfies Record<string, string>;
/** The statement's lines that name values rather than say something in words: its first line (the operation by its name and the
 *  subject by its identifier), the standing statement's fingerprint, the subject with its fingerprint and the arguments by their
 *  parameter names. The statement screen shows them only inside expandable detail (AC-55, AC-70; review round 1, H2), with the
 *  rule code of each rule line and each dependent's key and fingerprint. */
export const GOD_STATEMENT_LINE_PREFIXES = {
  first: "GOD act: ",
  standing: "Standing statement fingerprint: ",
  subject: "Subject: ",
  with: "With: ",
} as const;

/** The record kinds no GOD act changes or deletes (review round 1, M2): the holdings, the owner's record and the people, agents and
 *  credentials they name change only through a grant, a revocation, a retirement or the end of an admission; a change or delete
 *  proposed on one is refused `[god:not_owner]`, its sentence followed by GOD_OWNER_RECORDS_TEXT. Interim and fail-closed, pending
 *  an analyst decision between REQ-GOD-05 (every declared-code refusal may be set aside) and REQ-GOD-01 (only S grants and revokes
 *  GOD). Equal to the database's god_owner_record_kinds() (tests/god_acts.test.ts). */
export const GOD_OWNER_RECORD_KINDS = ["god_holders", "org_admins", "users", "service_identities", "service_credentials"] as const;
export const GOD_OWNER_RECORDS_TEXT = "Holdings and owner records change only through a grant, a revocation, a retirement or the end of an admission.";
/** Who makes a direction token (review round 1, M4): the person who answers for the identity, or S; anyone else is refused
 *  `[core:not_owner]` with this clause after the core sentence. Interim and fail-closed, pending an analyst decision on who may
 *  direct an identity's session (REQ-GOD-09 says only "a signed-in person"). */
export const DIRECTION_TOKEN_MAKER_TEXT = "the owner, or the person who answers for the identity, makes its direction tokens.";
/** The prefix of a direction token (REQ-GOD-09), made and hashed on the server (domain/godActs.ts). */
export const DIRECTION_TOKEN_PREFIX = "cyos_dir_";
