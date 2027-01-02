// Role GOD and recorded overrides (T-GOD-01; baseline v0.2 D-026, constitution v0.2 C-05a/C-32, spec v0.2 REQ-ACC-05,
// REQ-J05-04, AC-34/35). Every write is a transition function in migration 0013; this module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { MODULE_CODES, MODULE_REFUSAL_SENTENCES } from "./modules";
import { TEAM_CODES, type TeamCode } from "./team";
import { CHANNEL_CODES, CHANNEL_RULE_CODES } from "./channels";
import { AGENT_CODES, type AgentCode } from "./agents";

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
    throw new DomainError("UNPROCESSABLE", `rule must be one of ${OVERRIDE_RULES.join(", ")}; an override act sets aside any other rule (REQ-J05-04)`);
  return v as OverrideRule;
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

/** S grants GOD (REQ-GOD-01): to a person without a statement; to an agent or service identity with the standing statement S
 *  approves with the grant (REQ-GOD-03, the overload of migration 0147). The database adds GOD_STANDING_RISKS to it (migration 0241);
 *  the full text and its digest are returned and kept in the grant's entry. */
export const grantGod = (db: SupabaseClient, a: { userId: string; standingStatement?: string; actorId: string; requestId: string }) =>
  call<{ status: "granted" | "unchanged"; user_id: string; holder_id?: string; standing_statement?: string; standing_statement_sha256?: string }>(db, "grant_god",
    a.standingStatement === undefined ? { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId }
      : { p_user: a.userId, p_standing_statement: a.standingStatement, p_actor: a.actorId, p_request_id: a.requestId });

export const revokeGod = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "revoked" | "unchanged"; user_id: string }>(db, "revoke_god", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

// recording an override is a GOD act with the statement (REQ-J05-04; revision v0.26.5; T-GOD02-04a review round 1, H1): the routes
// propose it through godActs.ts proposeOverride, and record_override runs only inside that act once its statement is approved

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
/** An applied act's use state (DEC-248 clause 4; state audit of T-GOD02-08, M-1), in the order the database's god_act_use_state()
 *  decides them: none (the act is not applied, or no later request uses its operation); used; lapsed (its use window ended);
 *  holding_changed (its holder's holding is not the one it was approved under); else unused. use_god_act uses only an unused act. */
export const GOD_ACT_USE_STATES = ["none", "used", "lapsed", "holding_changed", "unused"] as const;
export type GodActUseState = (typeof GOD_ACT_USE_STATES)[number];
/** An act's approval state for one actor (DEC-248 clauses 2 and 4; state audit of T-GOD02-08, M-2, and its review round 1, M-1), in
 *  the order the database's god_act_approval_state() decides them: not_proposed (the act is not proposed, or it runs unattended);
 *  holding_changed (its holder's holding is not the holding at the proposal; for each reader, because nobody can approve the act);
 *  not_approver (the actor is not its approver); token_not_valid (its direction token is not valid);
 *  approver_not_admitted (the actor is its approver, but is not admitted now: the organization owner, who holds GOD also then); secret_in_input
 *  (proposed before migration god_secret_inputs, and an input holds a value that a new act may not hold); else waits. Only an act in the
 *  state waits can be approved. */
export const GOD_ACT_APPROVAL_STATES = ["not_proposed", "holding_changed", "not_approver", "token_not_valid", "approver_not_admitted", "secret_in_input", "waits"] as const;
export type GodActApprovalState = (typeof GOD_ACT_APPROVAL_STATES)[number];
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
  // revision v0.29 (DEC-427, DEC-507; T-GOD03-01): every cause of not_owner is a rule that a GOD act sets aside, so its sentences
  // no longer say "also not by a GOD act". A pending owner recovery has its own code, recovery_cancel_not_owner.
  not_owner: { sentence: "Only the organization owner grants or revokes GOD.",
    clears: "The organization owner, on the Organization screen; or a GOD act that names this rule.",
    // the org_admins trigger owner_never_service: an identity is not S (DEC-370 B1; T-GOD02-04a)
    also: [{ sentence: "An agent or service identity is never the organization owner.",
      clears: "Nobody under the rules: the owner hands the role over to an admitted person. Or a GOD act that names this rule." },
    // who is S: the refusals T-GOD02-02's row names (revision v0.26.3, DEC-370 B1 and B3; T-GOD02-04a review round 1, H3)
    { sentence: "Only the organization owner hands over the organization owner's role.",
      clears: "The organization owner, on the Organization screen." },
    { sentence: "Only the organization owner ends the admission of the organization owner or of a GOD holder.",
      clears: "The organization owner, on the People tab." },
    { sentence: "The organization owner's own admission is not ended.",
      clears: "Hand over the role first; the new owner may then end this admission." },
    { sentence: "Only the organization owner registers an agent or service identity.",
      clears: "The organization owner, on the People tab." },
    { sentence: "Only the organization owner rotates the credential of an agent or service identity.",
      clears: "The organization owner, on the People tab." },
    { sentence: "Only the organization owner retires an agent or service identity that holds GOD.",
      clears: "The organization owner, on the People tab." },
    // who is S (DEC-370 B3, DEC-395; T-GOD02-04b): set_first_owner_email's closed step and users_kind_fixed
    { sentence: "The first-owner step is closed once an organization owner exists or has existed.",
      clears: "Nobody: the first owner is set once; the organization owner hands the role over on the Organization screen." },
    { sentence: "A person never becomes an agent or service identity, nor an identity a person.",
      clears: "Nobody under the rules: register a new agent or service identity, or admit the person. Or a GOD act that names this rule." },
    // who is or becomes S in a status-form refusal, answered as `cause` (DEC-403; T-GOD02-04c; GOD_NOT_OWNER_CAUSES)
    { sentence: "An owner recovery is not started for the current organization owner's address.",
      clears: "Nobody: the current owner signs in, or names another address." },
    { sentence: "The organization owner does not hand the role over to themselves.",
      clears: "The organization owner names another admitted person." },
    { sentence: "The organization owner's role goes only to an admitted person.",
      clears: "The organization owner admits the person first." },
    { sentence: "This person is already the organization owner.",
      clears: "Nobody: nothing needs to be done." },
    { sentence: "Only a signed-in person becomes the organization owner.",
      clears: "The person signs in with their own account." },
    { sentence: "Only an address the identity provider verified becomes the organization owner's.",
      clears: "The person signs in with a verified Google identity for that address." },
    { sentence: "The organization owner's address must be the sign-in address of the person.",
      clears: "A GOD act sets the person's address to their sign-in address, then the step is tried again." },
    { sentence: "Only an account whose identities are all Google, with no password, becomes the organization owner.",
      clears: "The person signs in with an account that has only a Google identity." },
    // the causes a GOD act checks at its proposal, and god_change and god_delete when they apply (DEC-370, DEC-402; T-GOD02-05).
    // Each is settable under revision v0.29 (REQ-GOD-11); 0187 (the review of fc59262e5, H-2) puts back the causes of ADR-016 point 4
    { sentence: "A holding, the organization owner's record and the agents and credentials they name change through a grant, a revocation, a retirement or the end of an admission.",
      clears: "The organization owner, on the People tab or the Organization screen; or a GOD act that names this rule on the record." },
    { sentence: "The installation settings hold the first owner's address and the pending owner recovery, and they are not changed or deleted.",
      clears: "The organization owner, through the owner's own steps; or a GOD act that names this rule on the record." },
    { sentence: "A sign-in handover starts a session as the person it names, and it is not changed or deleted.",
      clears: "Nobody needs to: a handover ends when it is used or lapses. A GOD act that names this rule on the record sets it aside." },
    { sentence: "The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted.",
      clears: "The organization owner, on the People tab or the Organization screen; or a GOD act that names this rule on the record." },
    { sentence: "A change of a person's record never changes their admission.",
      clears: "The organization owner admits the person, or ends the admission, on the People tab. A GOD act can also do this, or name this rule on the record." },
    { sentence: "A change of the person who answers for an agent or service identity is kept as written, and it is not changed or deleted.",
      clears: "The organization owner gives the identity another answerable person, as a new change; or a GOD act that names this rule on the record." },
    { sentence: "Only a signed-in account is admitted, under that account's own sign-in address.",
      clears: "The person signs in first; then propose the admission with their sign-in address." },
    { sentence: "This delete would also delete a record that is not changed or deleted, as the statement lists it.",
      clears: "Delete the other dependent records first, or leave the record as it is; or a GOD act that names this rule on the record." },
    // review of 7977ca3a9 (database L-1; DEC-435): a person whom an act or a direction token names is not deleted
    { sentence: "A GOD act or a direction token names this person, so this person's record is not deleted.",
      clears: "End the person's admission instead, or first delete, by GOD acts, the acts and the direction tokens that name the person." }] },
  standing_statement_missing: { sentence: "A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.",
    clears: "The organization owner approves the standing statement with the grant." },
  statement_not_approved: { sentence: "A GOD act runs only once its approver approves the statement of the risks, naming that statement's fingerprint.",
    clears: "The act's approver approves the statement as it was shown." },
  statement_stale: { sentence: "The statement no longer describes the act: the holding, the subject or what the statement lists changed after it was stated.",
    clears: "The holder proposes the act again, and its approver approves the new statement." },
  // migration god_secret_inputs declares the fields (god_secret_fields); the act route also refuses a whole key (godActs.ts)
  secret_in_input: { sentence: "An input of this GOD act holds a secret value, or a value that is no fingerprint in a field for the fingerprint of a secret.",
    clears: "The holder proposes the act without that value. An AI key is saved on its own form only." },
  not_god_holder: { sentence: "Only a current GOD holder proposes a GOD act.",
    clears: "The organization owner grants GOD first.",
    // the readers of the whole record and its export (REQ-GOD-08; T-GOD02-06, migration 0149)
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
  // revision v0.26.7 (DEC-399; T-GOD02-04b, migration god_core_guards): the refusals the act functions, grant_god, revoke_god,
  // god_subject_digest and create_direction_token raise themselves that no existing sentence states, each never set aside
  // (GOD_NEVER_SET_ASIDE). not_act_party, not_direction_maker and, in create_direction_token, identity_retired are answered not
  // found, so the caller is told only that; the code is named here and in the raise's message, which errors.ts drops for a
  // not-found answer (REQ-GOD-11). grant_god answers identity_retired 422 with its code.
  not_act_party: { sentence: "Only a GOD act's holder, its approver and the organization owner see the act.",
    clears: "The act's holder or its approver, signed in.",
    // revision v0.26.8: the organization owner also cancels a directed act whose direction token is no longer valid; revision
    // v0.44: and a proposed act whose holding changed
    also: [{ sentence: "Only a GOD act's holder and the person directing it cancel the act, and the organization owner a directed act whose direction token is no longer valid or a proposed act whose holding changed.",
      clears: "The act's holder or the person directing it, signed in; the organization owner once the act's direction token is no longer valid or its holder's override right changed." }] },
  act_not_proposed: { sentence: "Only a proposed GOD act is approved or cancelled.",
    clears: "The holder proposes the act again." },
  subject_stale: { sentence: "The subject fingerprint does not match the record as it is now.",
    clears: "The holder reads the record again and proposes the act with its fingerprint as it is now.",
    // revision v0.27.1 (T-CH01-01): an act of end_admission and a membership that starts while it runs (DEC-451)
    also: [{ sentence: "A membership of the person started while the act ran.",
      clears: "The approver approves the act again. For an act applied at once, the holder proposes it again." }] },
  holder_not_admitted: { sentence: "Only an admitted person is granted GOD.",
    clears: "The organization owner admits the person first." },
  statement_not_for_person: { sentence: "A person is granted GOD without a standing statement; it goes with a grant to an agent or service identity.",
    clears: "The organization owner grants it to the person without a standing statement." },
  identity_retired: { sentence: "This agent or service identity is retired: it is not granted GOD, and no direction token is made for it.",
    clears: "Nobody: a retired identity is never used again; register a new one.",
    // revision v0.26.8: set_answerable_person refuses a retired identity
    also: [{ sentence: "This agent or service identity is retired: no other answerable person is given to it.",
      clears: "Nobody: a retired identity is never used again; register a new one." }] },
  direction_not_admitted: { sentence: "Only an admitted person makes a direction token.",
    clears: "The organization owner admits the person; an agent or service identity never makes one." },
  not_direction_maker: { sentence: "Only the organization owner, or the person who answers for the identity, makes its direction tokens.",
    clears: "The person who answers for the identity, or the organization owner, signed in." },
  identity_unattended: { sentence: "An agent or service identity that runs unattended takes no direction token: no person directs its sessions.",
    clears: "Nobody: its acts apply at once under its standing statement." },
  // revision v0.26.8 (DEC-414; T-GOD02-09, migration god_state_gaps): the refusals that correct_god_entry, set_answerable_person,
  // revoke_direction_token and create_direction_token raise themselves. Under revision v0.29 (DEC-427; T-GOD03-01) a GOD act sets
  // each aside. The admission of the new answerable person is core:answerable_not_admitted, a rule an act sets aside (T-GOD02-08,
  // audit M-4; DEC-433). not_token_revoker is answered not found, so the answer does not disclose the token; the code is in the
  // raise's message only.
  not_corrector: { sentence: "Only the organization owner records a correction of a GOD record entry.",
    clears: "The organization owner, signed in, on the override record screen." },
  not_answerable_changer: { sentence: "Only the organization owner gives an agent or service identity another answerable person.",
    clears: "The organization owner, signed in, on the Organization screen." },
  not_token_revoker: { sentence: "Only the direction token's person and the organization owner revoke the token.",
    clears: "The token's person or the organization owner, signed in." },
  direction_expiry_too_far: { sentence: "A direction token lasts at most 90 days from when it is made.",
    clears: "The person making the token names an expiry at most 90 days ahead." },
  // revision v0.27 (T-CH01-01; REQ-CH-06, ADR-017 point 4, revision v0.26.8): grant_god, revoke_god, correct_god_entry and
  // set_answerable_person refuse every channel but a browser session. These acts are session-only by the specification. Under
  // revision v0.29 (DEC-427; T-GOD03-01) a GOD act that names the code sets it aside.
  session_only: { sentence: "This act is done only in the organization owner's signed-in browser session.",
    clears: "The organization owner, signed in, in the browser. A GOD act can do it when it names this code." },
  // revision v0.29 (DEC-429; T-GOD03-01): two codes that no GOD act sets aside (GOD_NEVER_SET_ASIDE). A pending owner
  // recovery is stopped only by the operator's command on the server (REQ-DIST-15).
  // The time when a direction token was made is fixed, because the 90-day cap of the token counts from it (T-GOD03-03).
  recovery_cancel_not_owner: { sentence: "The owner recovery waits, and only the command of the operator on the server stops it. While it waits, no GOD act changes it, the owner role is not handed over, and no maintenance window starts.",
    clears: "The person the recovery names signs in, or the operator stops the recovery on the server.",
    // the owner recovery stays available after any GOD act (REQ-DIST-15; revision v0.29; T-GOD03-02): set_maintenance and the
    // decisions of the owner's role, which the recovery reads
    also: [{ sentence: "A maintenance window does not start while an owner recovery is pending, also not by a GOD act.",
      clears: "The person the recovery names signs in, or the operator stops the recovery on the server; then the window starts." },
    // T-GOD03-03 (ADR-016 point 4): the decisions of the owner's role and the pending recovery's columns of the installation
    // settings refuse a GOD change or delete
    { sentence: "A GOD act does not change or delete a decision of the first owner, of a handover or of the owner recovery. It does not change the method, the time or the GOD act of a decision, and it adds no decision of the first owner or of the owner recovery.",
      clears: "Nobody: the decisions of the owner's role are kept as made." },
    { sentence: "A GOD act does not change or delete the pending owner recovery in the installation settings.",
      clears: "The person the recovery names signs in, or the operator stops the recovery on the server." },
    // the review of 0177, M-1 (D-082): the person whom a pending recovery names stays a person
    { sentence: "A GOD act does not change whether the person whom a pending owner recovery names is a person or an identity.",
      clears: "The person the recovery names signs in, or the operator stops the recovery on the server." },
    // the review of fc59262e5, M-7 (migration 0186): the address of a pending recovery stays free for the person it names
    { sentence: "A GOD act does not give the address that a pending owner recovery names to another person.",
      clears: "The person the recovery names signs in, or the operator stops the recovery on the server." }] },
  // migration owner_access: the acts of an owner whose access ended. The owner's own admission and the handover stay
  owner_access_ended: { sentence: "The access of the organization owner ended, so this act waits. The owner first admits themselves again on the Organization screen, or hands the role over.",
    clears: "The organization owner admits themselves again, or hands the role over; or the operator starts the owner recovery on the server." },
  token_created_fixed: { sentence: "The time when a direction token was made is never changed, also not by a GOD act.",
    clears: "Nobody: revoke the token, and make a new one." },
  // migration god_kind_guards: a trigger of users and one of service_identities raise it for an act whose holder is an identity (is_identity)
  identity_change_person_only: { sentence: "A GOD act changes whether an account is a person or an identity, or registers, changes or retires an agent or service identity, only when a person holds the act.",
    clears: "The organization owner does it, or a person who is a current GOD holder does it in an act of their own." },
  // the same migration: a trigger of service_credentials raises it for such an act
  credential_change_person_only: { sentence: "Only a GOD act of a person issues a credential of an agent or service identity, changes whom one names or its fingerprint, or makes one valid for longer or valid again.",
    clears: "The organization owner does it, or a person who is a current GOD holder does it in an act of their own." },
  // the same migration: the triggers of the pairings, the paired credentials and the registered clients raise it for an act of each holder, and pair_device for a code of one
  pairing_own_account_only: { sentence: "A GOD act issues a pairing or a paired credential only for the account of its own holder. It moves none to another account, and it changes no value that decides who can use one of another account, and no address of a registered client.",
    clears: "The person who owns the account pairs it, signed in in the browser. A registered client registers again with its new address." },
  // the audit of SDD-GOD-02, GO-6 (migration 0240): the owner holds GOD with no standing statement, so nobody approved the act that an
  // identity that runs unattended proposes as the owner. propose_god_act raises it; no GOD act sets it aside
  owner_identity_unattended: { sentence: "An agent or service identity that runs unattended proposes no GOD act while it is the organization owner: no person approved a standing statement for that.",
    clears: "The installation's operator starts the owner recovery. Or another current GOD holder first grants GOD to this identity with a standing statement, by a GOD act, and then hands the owner's role over to an admitted person, by a GOD act." },
  // revision v0.44 (T-GOD02-10; migration 0242): the entries of the grants lead to a person who has no account. An act cannot name that
  // person as its approver, so propose_god_act refuses it. No GOD act sets it aside
  approver_missing: { sentence: "The person who approved this agent's grant of GOD has no account now, so nobody answers for the act.",
    clears: "The organization owner revokes the right of this agent and grants it again." },
} as const satisfies Record<string, { sentence: string; clears: string; also?: readonly { sentence: string; clears: string }[] }>;
export type GodCode = keyof typeof GOD_CODES;
export const isGodCode = (c: unknown): c is GodCode => typeof c === "string" && Object.hasOwn(GOD_CODES, c);

/** A rule code as a GOD act names it and the record keeps it: qualified by the declaration that raises it (`god:`, `team:`,
 *  `module:`), so codes that share a name in two declarations (not_owner is raised as `[god:...]`, `[team:...]` and `[module:...]`)
 *  stay apart; the override rules keep their identifiers as recorded (C-10 and the others), which the carried entries name. */
export const godCode = (c: GodCode) => `god:${c}` as const;

/** The functions of the act path (REQ-GOD-05, REQ-GOD-11, AC-89; revision v0.26.7, DEC-399): they call god_set_aside not at all,
 *  and each refusal they raise themselves carries a god: code of GOD_NEVER_SET_ASIDE, since an act that set one aside would decide
 *  its own proposal, approval or use. Two codes are the exception. `channel:approval_needs_session`: approve_god_act and
 *  create_direction_token raise it for a channel that is not a browser session (REQ-CH-06, ADR-017 point 4; T-CH01-01).
 *  `god:direction_expiry_too_far`: create_direction_token raises it for a token that lasts more than 90 days (revision v0.29).
 *  Only a used GOD act sets either aside. The call names the act (`p_god_act`). The function uses it once, by use_god_act, and
 *  then asks god_set_aside for the code (revision v0.30, R7; spec REQ-GOD-11). These two calls are the only calls of
 *  god_set_aside in this list. god_run_operation raises no channel code: it gives the operation its channel, and the operation's function
 *  raises its own refusal (ADR-017 point 4; revision v0.27.1). A refusal an operation returns through god_run_operation
 *  stays the operation's, and maintenance_guard's stays its own (DEC-386, DEC-387). grant_god, revoke_god,
 *  revoke_direction_token and correct_god_entry left this list: they are operations whose guards ask god_set_aside (revision
 *  v0.29, Q32 A, DEC-507; T-GOD03-02). tests/god_declaration.test.ts reads their bodies against this list. */
export const GOD_ACT_PATH_FUNCTIONS = ["propose_god_act", "approve_god_act", "cancel_god_act", "god_act_view", "use_god_act", "god_act_usable_codes", "use_god_read_act", "god_apply_act",
  "god_run_operation", "god_subject_digest", "create_direction_token",
  // revision v0.27.1 (T-CH01-01): the subject lock of approve_god_act and propose_god_act, once (review of 736ca8df8, L-c)
  "god_act_subject_lock"] as const;

/** The codes no GOD act ever sets aside (REQ-GOD-05, REQ-GOD-11; revision v0.29, DEC-427, DEC-429; T-GOD03-01). Only these stay:
 *  the codes of the act's own mechanism (who proposes and who approves, the statement and the standing statement, the act's state,
 *  its staleness and once-only use, the direction token); god_record_append_only (D-066); credential_expired, a fact that only the
 *  credential lookup raises (identities.ts resolveCredential); token_created_fixed; identity_change_person_only; credential_change_person_only; pairing_own_account_only; owner_identity_unattended; approver_missing;
 *  secret_in_input; owner_access_ended; and the code of a pending owner recovery. Qualified, so
 *  team:not_owner and module:not_owner are not among them. god_set_aside never answers yes for these (migration god_core_guards).
 *  queue_holder_not_identity went with T-GOD03-05: a person may hold a queuing act (DEC-422 option 2, under DEC-427). The
 *  entitlement's code joins this list when SDD-ENT-01 declares it. Every other god: code is a rule code of GOD_SETTABLE_CODES. */
export const GOD_NEVER_SET_ASIDE = ["god:statement_not_approved", "god:god_record_append_only",
  "god:standing_statement_missing", "god:statement_stale", "god:not_god_holder", "god:direction_missing", "god:act_not_usable",
  "god:not_act_party", "god:act_not_proposed", "god:subject_stale", "god:holder_not_admitted", "god:statement_not_for_person",
  "god:identity_retired", "god:direction_not_admitted", "god:not_direction_maker", "god:identity_unattended",
  "god:credential_expired",
  // revision v0.29 (DEC-429; T-GOD03-01)
  "god:token_created_fixed", "god:recovery_cancel_not_owner",
  // migration owner_access
  "god:owner_access_ended",
  // migration god_kind_guards
  "god:identity_change_person_only",
  "god:credential_change_person_only",
  "god:pairing_own_account_only",
  // the audit of SDD-GOD-02, GO-6 (migration 0240)
  "god:owner_identity_unattended",
  // T-GOD02-10 (revision v0.44, migration 0242)
  "god:approver_missing",
  // T-GOD02-14 (constitution v0.18, C-32; REQ-GOD-05): the product keeps a secret value out of the inputs of an act
  "god:secret_in_input"] as const satisfies readonly ReturnType<typeof godCode>[];

/** The undo note of each rule code that declares no fuller note: setting a rule aside lets one act through, and the act's result is a
 *  record like any other, which the statement says before approval (REQ-GOD-04). */
export const GOD_UNDO_RECORDED = "What the act lets through stays recorded; this act does not undo it.";
/** The note of a code of GOD_SEND_READS_AGAIN: the act lets the request be created, and the send still refuses it. */
export const GOD_UNDO_SEND_REFUSES = `${GOD_UNDO_RECORDED} The act lets the request be created, and the check before the send refuses it. Send a new request when the rule no longer applies.`;

/** The sentence after the note of C-06-membership in the statement of a GOD act for an AI request (create_inference_request; REQ-KEY-06,
 *  revision v0.47, T-V047-01): the check before the send reads the membership again. god_statement() writes it (migration 0268). */
export const GOD_MEMBERSHIP_SEND_REFUSES = "The act lets the request be created. The check before the send reads the membership again. If the holder is not a member of the project then, it refuses the request with sdd:requester_not_member, and no GOD act sets that code aside.";

/** The warnings of a GOD act's statement (REQ-GOD-04; baseline v0.11 R-78; T-GOD03-01, T-GOD03-06), each one line of its second part, with
 *  the way back. The database's god_act_risks() decides from the act which of the three an act has, and god_statement() writes them:
 *  lockOut for an act that can lock the organization owner out, auditLoss for a delete of rows of the audit trail,
 *  auditChange for a GOD change that replaces or empties a value of such a row (revision v0.44 item I, migration 0249). `approvedAct` goes
 *  before them when the act lets the approval of another act through, because the risks are the other act's. `standingAdded` goes before
 *  GOD_STANDING_RISKS in the statement of a grant to an agent. */
export const GOD_RISK_TEXT = {
  lockOut: "Warning: this act can lock the organization owner out of the installation. The way back is the installer's owner recovery, which the operator runs. It makes the person it names the only organization owner, and it ends every other holding of the override right.",
  auditLoss: "Warning: this act deletes a part of the audit trail: override acts, direction tokens or entries of the request log. The override record keeps its own entries, each with its statement and fingerprints, but the deleted rows are gone. The way back is a restore from a backup made before this act.",
  auditChange: "Warning: this act replaces or empties a value in the audit trail: in an override act, a direction token or an entry of the request log. The old value is gone. The override record keeps this statement, which gives the new values, and the fingerprint of the whole row before the change, but no copy of the old value. The way back is a restore from a backup made before this act. A later act can write the old value again only when the rules of that record allow it and a person knows the value.",
  approvedAct: "The approval applies the act named as the subject. Each warning below is about that act.",
  standingAdded: "The standing statement of this grant also names the two risks below.",
} as const;
/** The line of the third part for a GOD change with the warning auditChange, in the place of the note of god_change, which says that a
 *  later act can change it back: a rule of the record can refuse that act (migration 0249). */
export const GOD_AUDIT_CHANGE_UNDO = "The override record keeps no copy of the old value. The warning in part 2 names the way back.";
/** The line of the third part for a GOD change of a workstation confirmation that the 30-day limit does not let a later act change back: the
 *  database's god_attestation_undo() (migration 0274). `time` for an earlier time, `expiry` for a row whose old expiry is after the limit. */
export const GOD_ATTESTATION_UNDO = {
  time: "The time of the confirmation cannot be changed back, because no act makes it later. An expiry more than 30 days after the new time is refused too. A later act can change back each other value that this act changes.",
  expiry: "The old expiry cannot be written again, because it is more than 30 days after the time of the confirmation. A later act can change back each other value that this act changes.",
} as const;
/** The lines of the statement of a GOD change or a GOD delete that ends an admission or an identity (REQ-KEY-09, REQ-GOD-04, REQ-GOD-05;
 *  T-GOD02-12): the database's god_end_texts(). god_act_ends() decides from the act which of the two it ends. `effect` is a line of the
 *  second part. `undo` is in the third part, in the place of the note of god_change, which says that a later act can change it back. */
export const GOD_END_TEXT = {
  admission: {
    effect: "Warning: this act ends the admission of the person. These end with it: the memberships, the approver and evidence reviewer roles, the override right, the paired workstations and the unused pairing codes, the paired CLI and MCP credentials and the open pairing approvals, the direction tokens, the waiting AI requests, and the person's own AI keys. An agent identity that the person answers for keeps that person.",
    undo: "A later change can admit the person again, but it gives back none of what ended with the admission. Each of them must be given again. The override record keeps the fingerprint of the row as it was." },
  identity: {
    effect: "Warning: this act ends the agent identity. These end with it: its credentials, its memberships, its override right, its direction tokens and its waiting AI requests.",
    undo: "A later change can bring the row back, but it gives back none of what ended with the identity. The override record keeps the fingerprint of the row as it was." },
  // one more line when the subject is the organization owner: no end reaches the holding of that role (REQ-GOD-01)
  owner: { effect: "This person or identity is the organization owner. The override right that comes with that role does not end.", undo: null },
} as const;
/** The two risks that the application adds to each standing statement (REQ-GOD-03; T-GOD03-06): the database's god_standing_risks(). The
 *  screen shows them below the words of the granter, before the approval. */
export const GOD_STANDING_RISKS = {
  lockOut: "An act that the agent does with no person present can lock the organization owner out of the installation. The way back is the installer's owner recovery, which the operator runs. It makes the person it names the only organization owner, and it ends every other holding of the override right.",
  auditLoss: "Such an act can delete override acts, direction tokens and entries of the request log, or replace or empty a value in them. The override record keeps its own entries, but the deleted rows and the old values are gone. The way back is a restore from a backup made before the act.",
} as const;
/** The longest text a granter writes: 20000 characters for the full standing statement, less the two risks and their marks. */
export const GOD_STANDING_WORDS_MAX = 20000 - GOD_STANDING_RISKS.lockOut.length - GOD_STANDING_RISKS.auditLoss.length - 7;
/** When each operation can lock the organization owner out (REQ-GOD-04; T-GOD03-06): the database's god_lock_out_decision(). An act that
 *  names god:not_owner has the warning in each case. Every operation is in one list; tests/god_risks.test.ts fails for an operation in no
 *  list, and for an operation that writes a record of the owner, of a holding or of an admission and is not decided there.
 *  - always: it moves the owner's role.
 *  - ownerSubject: it ends a part of what its subject acts with, so it has the risk when the subject is the owner.
 *  - approvedAct: it lets the approval of another act through, so its risks are the other act's.
 *  - rows: a raw row. The cause (god_not_owner_cause) makes the act name god:not_owner, except for `runners`, which god_act_risks decides.
 *  - never: none of these. */
export const GOD_LOCK_OUT = {
  always: ["hand_over_org_admin"],
  ownerSubject: ["revoke_god", "end_admission", "retire_service_identity", "rotate_service_credential", "set_runner"],
  approvedAct: ["approve_god_act"],
  rows: ["god_change", "god_delete"],
  never: [
    "add_catalog_profile", "add_member", "admit_user", "answer_question", "apply_adapter_migration", "apply_proposal",
    "appoint_approver", "approve_pairing", "ask_question", "authorize_object_access", "bind_attachment", "cancel_inference_job",
    "correct_god_entry", "create_draft", "create_generation_contract", "create_inference_request", "create_package",
    "create_pairing_code", "create_project", "create_revision", "declare_contribution", "decline_request", "deselect_context",
    "designate_evidence_reviewer", "discard_proposal", "export_project_archive", "export_review_bundle_delivery",
    "export_review_bundle_revision", "export_task_bundle", "gate1_approve", "gate2_accept", "god_read", "grant_god", "grant_request",
    "import_project_archive", "mark_ready", "propose", "queue_inference", "raise_finding", "raise_request", "reconcile_capability",
    "record_assessment", "record_assumption", "record_attestation", "record_coverage_unit", "record_handoff",
    "record_independent_review_delivery", "record_independent_review_revision", "record_lesson", "record_migration_dry_run",
    "record_override", "record_projection", "record_proof", "record_release", "record_review", "record_run_manifest",
    "record_submission_review", "register_service_identity", "remove_member", "remove_member_by_owner", "remove_provider_key",
    "report_progress", "resolve_finding", "resolve_review_finding", "revoke_attestation", "revoke_device", "revoke_direction_token",
    "revoke_paired_credential", "rollback_adapter_migration", "run_job", "save_draft", "save_provider_key", "select_context",
    "select_project_profile", "set_adapter_config", "set_ai_pause", "set_answerable_person", "set_assumption_status",
    "set_authorization", "set_full_separation", "set_maintenance", "set_member_keys", "set_module_state", "set_notice_setting",
    "turn_notices_off", "set_profile_enabled", "stage_attachment", "start_conversation", "submit_delivery", "set_runner_stop",
    "clear_runner_stop", "create_work_item", "stop_work_item", "claim_work_item", "heartbeat_runner", "report_work_item",
    "report_runner_spend", "withdraw_request", "create_direction_token", "write_note", "edit_note", "set_remote_mcp", "set_update_check"],
} as const satisfies Record<string, readonly string[]>;
/** What a change or a delete of a row of each kind can cause (REQ-GOD-04; T-GOD03-06). Every kind of GOD_RECORD_KIND_NAMES is in one
 *  list; tests/god_risks.test.ts fails for a new table in no list.
 *  - auditTrail: the rows that REQ-GOD-04 names; the database's god_audit_trail_kinds(). A delete has the auditLoss warning,
 *    and a change that replaces or empties a value has the auditChange warning.
 *  - owner: a row that can decide who is the owner, who holds the right or who signs in; god_not_owner_cause names the cause, except
 *    for `runners`, which god_act_risks decides.
 *  - none: neither. */
export const GOD_KIND_RISK = {
  auditTrail: ["god_acts", "god_direction_tokens", "request_log"],
  owner: ["god_holders", "org_admins", "service_identities", "service_credentials", "paired_credentials", "pairing_authorizations",
    "approval_requests", "request_grants", "installation_settings", "shell_handovers", "service_identity_answerable_changes", "users", "runners"],
  none: [
    "adapter_configs", "adapter_migrations", "allowance_reservations", "answers", "approver_assignments", "assessments", "assumptions",
    "authorizations", "bootstrap_loads", "bootstrap_provenance", "capability_reconciliations", "context_selections", "contributions",
    "conversations", "coverage_units", "decisions", "deliveries", "device_attestations", "devices", "draft_versions", "drafts",
    "evidence_items", "evidence_reviewer_designations", "export_files", "export_runs", "exports", "finding_resolutions", "findings",
    "generation_contracts", "handoffs", "improvement_notes", "independent_reviews", "inference_jobs", "installation", "installation_decisions", "journal",
    "lessons", "maintenance_windows", "mcp_clients", "memberships", "mirror_parity_runs", "module_core_writers",
    "module_events",
    "module_record_kinds",
    "module_switches", "notice_observations", "object_access_log", "object_bindings", "object_line_digests", "object_mirror_log", "object_uploads", "objects",
    "org_policy", "overrides", "package_revisions", "packages", "pairing_codes", "pairing_failures", "person_notice_settings",
    "profile_enablements", "profiles", "progress_reports", "project_profiles", "project_settings", "projections", "projects", "proofs",
    "proposals", "provider_key_events", "provider_keys", "questions", "recovery_claims", "recovery_imports", "release_items", "releases",
    "review_finding_resolutions", "reviews", "run_manifests", "runner_allowances", "runner_spend", "runner_spend_refused",
    "sent_notices", "separation_settings", "submission_declarations", "submission_reviews", "submission_runs", "submissions",
    "update_check_state", "update_check_switches", "work_items"],
} as const satisfies Record<string, readonly string[]>;

/** The god: codes that a GOD act sets aside (REQ-GOD-05; revision v0.29, DEC-427, DEC-507; T-GOD03-01), each with the sentence of
 *  GOD_CODES and its undo note. godRuleCodes() adds them as rule codes, and god_rule_texts() in the database holds the same texts
 *  (tests/god_declaration.test.ts). Each code of GOD_CODES is in this list or in GOD_NEVER_SET_ASIDE, never in both. */
export const GOD_SETTABLE_CODES = {
  "god:not_owner": "It is not undone by this act. The organization owner, or a later GOD act, grants, revokes or hands over the role again; the installer's owner recovery gives the installation an organization owner again.",
  "god:session_only": GOD_UNDO_RECORDED,
  "god:not_corrector": "The correction is a new entry of the GOD record. It is never changed or deleted; a later correction cites it.",
  "god:not_answerable_changer": "The change is kept as written. The organization owner, or a later GOD act, gives the identity another answerable person.",
  "god:not_token_revoker": "It cannot be undone: a revoked direction token stays revoked. The person who directs the agent makes a new token.",
  "god:direction_expiry_too_far": "The token is revoked on the Organization screen, or it lapses at its expiry.",
} as const satisfies Partial<Record<ReturnType<typeof godCode>, string>>;
export type GodSettableCode = keyof typeof GOD_SETTABLE_CODES;

/** The status-form codes no GOD act sets aside (REQ-GOD-05; revision v0.26.7, DEC-403; T-GOD02-04c): no declared operation answers
 *  them, directly or through a function it calls. The sign-in handover and the pairing are answered with no act in hand, and the
 *  requester's lost membership is only recorded. sdd:holding_revoked is a fact that revoke_god records (T-GOD03-11).
 *  agent:request_stale is grant_request's answer for a stale request
 *  (REQ-INB-03; T-AGT01-02): grant_request is no declared operation. agent:runner_owner_act is not a status form: four declared
 *  operations raise it, and no GOD act sets it aside, so an act that runs one of them for an agent account that has a runner fails
 *  with it (D-083, ADR-019 point 4; T-GOD03-10). Each has its sentence for the answer. god_never_set_aside()
 *  declares these, GOD_NEVER_SET_ASIDE and ATTESTATION_NEVER_SET_ASIDE once in the database (tests/god_declaration.test.ts). */
export const GOD_STATUS_NEVER_CODES = {
  "core:handover_used": "This sign-in handover was already used.",
  "core:handover_expired": "This sign-in handover expired.",
  "core:handover_verifier": "The sign-in handover's verifier does not match.",
  "sdd:pairing_invalid": "This pairing code is not valid: it is unknown, used or expired.",
  "sdd:pairing_locked": "Too many wrong pairing codes were tried. Wait, then try again.",
  "sdd:requester_not_member": "The person who made the AI request is no longer an admitted member of the project.",
  "sdd:holding_revoked": "The GOD holding under which this AI request was queued was taken back.",
  // T-AGT01-02 (REQ-INB-03): nobody grants a stale request, also not by a GOD act. grant_request answers it in status form
  "agent:request_stale": AGENT_CODES.request_stale,
  // the reason of a request whose GOD act nobody can approve now (REQ-INB-03): no function answers a grant with it, and no act sets it aside
  "agent:request_not_approvable_now": AGENT_CODES.request_not_approvable_now,
  // T-GOD03-10 (D-083; ADR-019 point 4): an agent account that has a runner does none of the acts of S, also not by a GOD act. It is
  // raised in the error form by the four functions of those acts, so a GOD act that runs one of them fails with it
  "agent:runner_owner_act": AGENT_CODES.runner_owner_act,
} as const;
export type GodStatusNeverCode = keyof typeof GOD_STATUS_NEVER_CODES;

/** The 30-day limit of a workstation confirmation (DEC-083) is a term of the product, not a rule that a GOD act sets aside (revision
 *  v0.48; constitution v0.21, C-32). record_attestation raises it in the error form. god_never_set_aside() lists it, and its sentence is
 *  here because god_rule_texts() has only the rule codes (migration 0274). */
export const ATTESTATION_NEVER_SET_ASIDE = {
  "sdd:attestation_too_long": "This is refused because a workstation confirmation is valid for at most 30 days, and its time is never made later. Give an expiry within the 30 days.",
} as const;
/** The causes of god:not_owner that status-form refusals answer as `cause` (who is or becomes S; DEC-403; T-GOD02-04c). Each has
 *  its sentence and who clears it. They are also in GOD_CODES.not_owner.also. first_owner's `closed` is the first-owner step's
 *  cause, declared there. Under revision v0.29 (DEC-427, DEC-507; T-GOD03-01) a GOD act that names god:not_owner sets aside each
 *  cause. Migration 0187 (the review of fc59262e5, H-2) puts back `holding-record`, `owner-row`,
 *  `user-admission` and the other causes of ADR-016 point 4, each settable. */
export const GOD_NOT_OWNER_CAUSES = {
  "current-owner": { sentence: "An owner recovery is not started for the current organization owner's address.",
    clears: "Nobody: the current owner signs in, or names another address." },
  "self": { sentence: "The organization owner does not hand the role over to themselves.",
    clears: "The organization owner names another admitted person." },
  "not-admitted": { sentence: "The organization owner's role goes only to an admitted person.",
    clears: "The organization owner admits the person first." },
  "already-owner": { sentence: "This person is already the organization owner.",
    clears: "Nobody: nothing needs to be done." },
  "not-a-person": { sentence: "Only a signed-in person becomes the organization owner.",
    clears: "The person signs in with their own account." },
  "unverified": { sentence: "Only an address the identity provider verified becomes the organization owner's.",
    clears: "The person signs in with a verified Google identity for that address." },
  "other-email": { sentence: "The organization owner's address must be the sign-in address of the person.",
    clears: "A GOD act sets the person's address to their sign-in address, then the step is tried again." },
  "other-identity": { sentence: "Only an account whose identities are all Google, with no password, becomes the organization owner.",
    clears: "The person signs in with an account that has only a Google identity." },
  // the causes a GOD act checks at its proposal, and god_change and god_delete when they apply (revision v0.26.3, DEC-370; DEC-402;
  // T-GOD02-05). Under revision v0.29 (DEC-427, DEC-430, DEC-507) each row is a subject, and an act that names god:not_owner on the
  // record sets each cause aside (REQ-GOD-11). Migration 0187 (the review of fc59262e5, H-2) puts back the causes of the rows that
  // ADR-016 point 4 names. user-id and user-email do not come back (REQ-GOD-05).
  "holding-record": { sentence: "A holding, the organization owner's record and the agents and credentials they name change through a grant, a revocation, a retirement or the end of an admission.",
    clears: "The organization owner, on the People tab or the Organization screen; or a GOD act that names this rule on the record." },
  "owner-settings": { sentence: "The installation settings hold the first owner's address and the pending owner recovery, and they are not changed or deleted.",
    clears: "The organization owner, through the owner's own steps; or a GOD act that names this rule on the record." },
  "sign-in-handover": { sentence: "A sign-in handover starts a session as the person it names, and it is not changed or deleted.",
    clears: "Nobody needs to: a handover ends when it is used or lapses. A GOD act that names this rule on the record sets it aside." },
  "owner-row": { sentence: "The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted.",
    clears: "The organization owner, on the People tab or the Organization screen; or a GOD act that names this rule on the record." },
  "user-admission": { sentence: "A change of a person's record never changes their admission.",
    clears: "The organization owner admits the person, or ends the admission, on the People tab. A GOD act can also do this, or name this rule on the record." },
  "answerable-change": { sentence: "A change of the person who answers for an agent or service identity is kept as written, and it is not changed or deleted.",
    clears: "The organization owner gives the identity another answerable person, as a new change; or a GOD act that names this rule on the record." },
  "admission-account": { sentence: "Only a signed-in account is admitted, under that account's own sign-in address.",
    clears: "The person signs in first; then propose the admission with their sign-in address." },
  "dependent": { sentence: "This delete would also delete a record that is not changed or deleted, as the statement lists it.",
    clears: "Delete the other dependent records first, or leave the record as it is; or a GOD act that names this rule on the record." },
  // review of 7977ca3a9 (database L-1; ADR-016 point 4, DEC-435): a person whom an act or a direction token names is not deleted,
  // because the delete would break the foreign keys of those records
  "act-party": { sentence: "A GOD act or a direction token names this person, so this person's record is not deleted.",
    clears: "End the person's admission instead, or first delete, by GOD acts, the acts and the direction tokens that name the person." },
} as const satisfies Record<string, { sentence: string; clears: string }>;
export type GodNotOwnerCause = keyof typeof GOD_NOT_OWNER_CAUSES;

/** The raises declared not a rule (REQ-GOD-05; revision v0.26.5, DEC-385 S1 and S3; T-GOD02-04a), each with its own code: a
 *  record that does not exist, an input of the wrong shape and the internal invariants. One code per kind, qualified by the module
 *  that owns the raising function or table (REQ-GOD-11; review round 3, Stephen's answer): `core:` for a core function or table,
 *  `sdd:` for one the SDD module declares (tests/god_declaration.test.ts checks the prefix against MODULES). No GOD act names one (they are not among
 *  the rule codes, so propose_god_act refuses them) and god_set_aside answers no for each (god_not_a_rule_codes() in migration
 *  god_set_aside, tested equal). A raise that checks a fact together with a rule (existence and reach, belonging or state) is split
 *  into a not-a-rule raise and a rule raise, both keeping its answer; T-GOD02-04b and T-GOD02-04c give the guards these codes. */
export const GOD_NOT_A_RULE_CODES = {
  "core:record_missing": "The record named does not exist.",
  "core:input_shape": "An input is not of the shape the operation takes.",
  "core:invariant": "This would break an internal invariant of the records, which no act changes.",
  "sdd:record_missing": "The record named does not exist.",
  "sdd:input_shape": "An input is not of the shape the operation takes.",
  "sdd:invariant": "This would break an internal invariant of the records, which no act changes.",
  // T-GOD02-04c (DEC-403): the facts and configurations that status-form refusals answer
  "core:owner_email_not_configured": "No first owner's address is configured.",
  "core:owner_email_misconfigured": "The configured first owner's address differs from the stored one.",
  "core:user_row_missing": "The account has no user record yet.",
  "core:never_owned": "This installation has never had an organization owner.",
  "core:recovery_lapsed": "The pending owner recovery lapsed.",
  "core:handover_unknown": "The sign-in handover code is unknown.",
  // review of 29e77c747, M3 and L3: a missing key is a fact, and a missing key-encryption key a configuration. No act sets either
  // aside: with no key, or no key-encryption key, there is nothing to send.
  "sdd:key_unavailable": "No usable provider key is saved for this profile.",
  "core:key_unavailable": "The operator has not configured key encryption in this installation.",
  // T-GOD02-08 (audit M-4; DEC-433): the answerable person of an identity exists and is a person. A fact, so no act sets it aside; whether the
  // person is admitted is the rule core:answerable_not_admitted
  "core:answerable_not_person": "The answerable person named is not a person of this installation.",
  // security review of the T-GOD02-08 fix round: a run of another project is a fact, as a missing run is. No act sets it aside, so
  // an act never binds a run of another tenant.
  "sdd:run_not_of_project": "The run named is not a run manifest of this project.",
  // T-AGT01-02 (REQ-INB-02): raise_request refuses a person's dangerous_merge request. A fact, so no act sets it aside
  "core:merge_request_not_agent": "Only an agent account asks for a dangerous merge, for the pull request of its runner.",
  // T-OWNER01-03 (ADR-015 point 2): a change of the owner, a GOD change or a GOD delete waited for the other writes, and the wait
  // ended (owner_lock). A fact, so no act sets it aside; the person tries again
  "core:owner_lock_busy": "All other writes must stop while this runs, and they did not stop in time.",
  // T-NOTE01-01: facts of a module-improvement note, so no act sets them aside. A GOD change of the row can still write a sent note
  "core:note_sent": "The note was sent, so its text stays as it is.",
  "core:note_changed": "A note changed after you read its text, so nothing is done.",
  "core:note_sender_not_person": "Only a person sends a note, after the preview of its text.",
  "core:note_send_needs_session": "A note is sent only in the person's signed-in browser session, never with a credential. Open the Notes page and send it there.",
  "core:note_flagged": "The preview flags a line of the note, so nothing is sent.",
} as const;
export type GodNotARuleCode = keyof typeof GOD_NOT_A_RULE_CODES;
/** How long an applied act stays usable by use_god_act after its approval, in minutes (revision v0.26.2; ADR-016 point 1a): the
 *  SQL's god_act_use_window() is tested equal (tests/god_declaration.test.ts). */
export const GOD_ACT_USE_WINDOW_MINUTES = 15;


/** The rule codes a GOD act may set aside and the record keeps (REQ-GOD-05, REQ-GOD-06), each with its plain sentence and its undo
 *  note, which the statement of the risks shows before approval (REQ-GOD-04): the override rules (override_rules(), the closed list,
 *  as the carried entries name them, AC-88), every team-size refusal (team.ts's sentence) and the module core's refusals
 *  (modules.ts's MODULE_REFUSAL_SENTENCES). T-GOD02-04a adds the route codes and core:maintenance, T-GOD02-04b the core's other refusals (GOD_CORE_CODES); T-GOD02-04c adds a code for every other refusal a guard raises, here. */
/** The SDD module's rule codes (REQ-GOD-05, REQ-GOD-11; T-GOD02-04c, migration god_sdd_guards), each "This is refused because ..."
 *  and what the person can do (DEC-385 S3). The database raises `[sdd:<code>] <sentence>`, then `Detail:` and the former words, or
 *  answers `{status: "refused", reason: "sdd:<code>"}`. A GOD act may set each aside; god_rule_texts() holds them (tested equal). */
export const GOD_SDD_CODES = {
  not_approver: "This is refused because only the project's designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.",
  not_evidence_reviewer: "This is refused because only the project's evidence reviewer records criterion assessments. Ask the evidence reviewer.",
  separation_of_duties: "This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it.",
  not_resolver: "This is refused because only the approver or the member who raised a finding resolves it. Ask one of them.",
  not_requester: "This is refused because only the person who made an AI request cancels it. Ask that person.",
  not_uploader: "This is refused because only the member who staged an upload binds it. Ask that member, or stage the file again.",
  not_device_owner: "This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.",
  not_delivery_owner: "This is refused because only the delivery's creator, the submitters of its versions and the people they declared add a version to it. Start a new delivery instead.",
  person_not_admitted: "This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person.",
  person_not_member: "This is refused because the person named must be a current member of the project. Add the person to the project first.",
  subject_changed: "This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again.",
  revision_not_ready: "This is refused because the revision is not ready. Mark it ready first.",
  // review of 29e77c747, M4: create_generation_contract with an empty list of deciding checks
  deciding_checks_missing: "This is refused because a generation contract names at least one approved deciding check. Name the approved deciding checks.",
  revision_not_approved: "This is refused because only a revision that passed Gate 1 is used here. Use the approved revision.",
  revision_decided: "This is refused because the revision is already decided and takes no new contribution. Declare it on a new revision.",
  revision_superseded: "This is refused because a newer approved revision exists. Work from the current approved revision.",
  version_superseded: "This is refused because a later version of this delivery exists. Use the latest version.",
  attribution_missing: "This is refused because no accountable contributor is declared. Declare the contribution first.",
  criterion_not_in_revision: "This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision.",
  task_not_in_revision: "This is refused because the task named is not in the approved revision. Name a task of that revision.",
  not_of_this_package: "This is refused because the record named belongs to another package. Name a record of this package.",
  run_not_named: "This is refused because the run cited is not one this delivered version names. Cite a run the version names.",
  run_output_mismatch: "This is refused because the run produced another output than the delivered version. Name the runs that produced this version.",
  runs_out_of_scope: "This is refused because runs of the delivered output worked on tasks outside the approved revision and are not acknowledged. Acknowledge each such run.",
  acknowledgement_not_needed: "This is refused because the runs named need no acknowledgement: only uncounted out-of-scope runs of the delivered output are acknowledged. Leave them out.",
  generated_scope_missing: "This is refused because a Gate 2 decision states its generated scope. State the changed units and the coverage-inventory version checked.",
  generated_scope_mismatch: "This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows.",
  coverage_changed: "This is refused because the coverage inventory changed after the version that was checked. Check the generated scope against the current version.",
  not_accepted: "This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version.",
  nothing_to_reconcile: "This is refused because the capability has no open overlap to reconcile. Reload the capability's state.",
  contract_mismatch: "This is refused because the run's proof names another generation contract. Record the run against its own contract.",
  inputs_undeclared: "This is refused because the run used inputs the generation contract does not declare, or changed them. Use only the declared inputs.",
  checks_mismatch: "This is refused because the results do not report exactly the approved deciding checks. Report each approved check.",
  evidence_incomplete: "This is refused because evidence that binds an attachment names its performer and observation time, and the version's output digest. Give them.",
  attachment_not_bound: "This is refused because the attachment named is not bound to this project. Upload and bind it first.",
  upload_expired: "This is refused because the upload intent expired. Stage the attachment again.",
  upload_limit: "This is refused because a member has at most 20 open upload intents in a project. Bind some, or let them expire.",
  attachment_too_large: "This is refused because an attachment is at most 100 MB. Use a smaller file.",
  attachment_type: "This is refused because this attachment type is not allowed. Use an allowed type.",
  object_tombstoned: "This is refused because the stored file was tombstoned in this project. Upload a new file.",
  device_revoked: "This is refused because the workstation was revoked. Pair it again.",
  statement_not_affirmed: "This is refused because a workstation confirmation affirms each of its statements. Affirm every statement.",
  assurance_below_required: "This is refused because the result's assurance is below what this job needs. Run the job on a workstation that meets it.",
  attestation_lapsed: "This is refused because the workstation's confirmation lapsed. Confirm the workstation again.",
  adapter_not_enabled: "This is refused because this toolkit export is not enabled for the project. Ask the approver to enable it.",
  adapter_incompatible: "This is refused because the toolkit export is not compatible with the declared configuration. Change the configuration or the version.",
  adapter_pinned: "This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first.",
  adapter_config_changed: "This is refused because the toolkit export's configuration changed. Save the configuration again and retry.",
  adapter_not_configured: "This is refused because this toolkit export was never configured for the project. Configure it first.",
  dry_run_missing: "This is refused because no successful dry-run is recorded for this migration. Dry-run first.",
  dry_run_stale: "This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again.",
  no_migration: "This is refused because there is no applied migration to roll back. Nothing needs to be done.",
  projection_invalid: "This is refused because the projection failed validation and nothing was published. Correct the projection and record it again.",
  work_paused: "This is refused because implementation of this package is paused. Ask the approver to resume it.",
  handoff_continued: "This is refused because a later handoff already continues from this one. Continue from the latest handoff.",
  approver_removal: "This is refused because the current approver is not removed. Appoint another approver first.",
  proposal_decided: "This is refused because the proposal is already applied or discarded. Ask for a new proposal.",
  question_not_current: "This is refused because this is not the conversation's current question. Answer the current question.",
  manual_source_only: "This is refused because a person records only manual content here; AI output comes only from the connector. Record it as manual.",
  finding_state: "This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding.",
  override_other_subject: "This is refused because the override was recorded on another subject. Record an override on this subject.",
  override_not_for_gate: "This is refused because the override's rule does not apply to this gate. Use a rule this gate honours.",
  profile_not_enabled: "This is refused because only a profile the organization owner has enabled is selected. Ask the organization owner to enable it.",
  job_ended: "This is refused because the AI job already ended. Nothing needs to be done.",
  request_in_flight: "This is refused because an AI request for this conversation is already waiting or running. Cancel it, or wait for it to finish.",
  archive_imported: "This is refused because this archive was already imported into this project. Nothing needs to be done.",
  provenance_missing: "This is refused because the archive's export is not recorded here. State where the archive came from.",
  record_immutable: "This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.",
  range_ended_once: "This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.",
  status_forward_only: "This is refused because a revision's status only moves forward. Create a new revision instead.",
  ai_paused: "This is refused because AI is paused for this project. Ask the approver to resume it.",
  profile_unavailable: "This is refused because the AI profile is not enabled or not selected for this project. Choose an enabled profile of the project.",
  key_invalid: "This is refused because the provider refused the stored key. Save a new key.",
  allowance_cap: "This is refused because the period's AI allowance would be exceeded. Wait for the next period, or ask the organization owner for a larger allowance.",
} as const;
export type GodSddCode = keyof typeof GOD_SDD_CODES;
/** The codes that the check before the send (cloud_job_refusal) reads again (REQ-KEY-06, ADR-010 point 4; revision v0.45, item F;
 *  T-KEYS01-05). A set-aside holds only inside the applying act (REQ-GOD-11), so the send still refuses the request. This list is the
 *  one mark; tests/god_declaration.test.ts holds it equal to the reasons that cloud_job_refusal returns. */
export const GOD_SEND_READS_AGAIN: readonly GodSddCode[] = ["ai_paused", "profile_unavailable", "key_invalid"];
const OVERRIDE_RULE_SENTENCES: Record<OverrideRule, string> = {
  "C-10": "Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.",
  "C-11": "When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.",
  "C-12": "Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.",
  "C-26": "A consequential action needs an authorization for that action.",
  "C-06-membership": "This needs an admitted member of the project.",
};
type RuleText = { sentence: string; undo: string };
/** The core's refusals for not being S or not an admitted person, the ones a service identity meets as an actor (REQ-GOD-02;
 *  migration 0147, which gives every such `ERR_FORBIDDEN` refusal the code `[core:<code>]`), and the maintenance window's
 *  (`core:maintenance`, raised by maintenance_guard as `ERR_MAINTENANCE: [core:maintenance] <sentence>`, answered 503; DEC-386,
 *  T-GOD02-04a). A GOD act may set them aside like any other rule (D-065); T-GOD02-04b adds the core's other rule refusals below,
 *  and T-GOD02-04c the SDD module's. Read by errors.ts as `[core:<code>]`. The maintenance sentence is a fixed text, so a window opening or ending
 *  does not change a statement that names it (DEC-386).
 *  The org_admins trigger (owner_never_service, 0147) raises `[god:not_owner]` for a row naming a service identity (DEC-370 B1).
 *  Only a GOD act that names god:not_owner makes an identity S: the trigger asks god_set_aside for it (0177, revision v0.29;
 *  tests/god_grants.test.ts). The core:not_admitted
 *  raised for a row of memberships, approver_assignments or evidence_reviewer_designations naming an identity
 *  (role_holder_person_only) is a rule a GOD act may set aside, which T-GOD02-04c wraps (the trigger is on SDD's tables only, so SDD's by ADR-016 point 4): the spec's section 2 matrix says holding
 *  no membership or project role is such a rule (revision v0.26). */
export const GOD_CORE_CODES = {
  not_owner: "Only the organization owner does this.",
  not_admitted: "Only an admitted person does this.",
  maintenance: "A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it.",
  // T-GOD02-04b (migration god_core_guards): the core's other rule refusals, each "This is refused because ..." and what the person
  // can do (DEC-385 S3). The raise writes the sentence, then `Detail:` and its former words.
  record_immutable: "This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.",
  range_ended_once: "This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.",
  evaluation_missing: "This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name.",
  conditions_not_confirmed: "This is refused because a profile is enabled only once the provider conditions are confirmed as currently shown. Reload the page and confirm them.",
  statement_not_confirmed: "This is refused because members' own keys are allowed only once the statement about their provider accounts is confirmed as currently shown. Reload the page and confirm it.",
  answerable_not_admitted: "This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person.",
  identity_retired: "This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead.",
  not_project_reader: "This is refused because only a current member of the project or a GOD holder reads the project's entries in the GOD record. Ask the organization owner to add you to the project.",
  // review round 1, M1: add_catalog_profile's checks of values the profiles table could store (REQ-GOD-05)
  catalog_entry_incomplete: "This is refused because a catalog entry is added only with a name and a model id. Give both.",
  workstation_runtime: "This is refused because a workstation profile runs on lmstudio or ollama. Choose one of them, or name a cloud adapter and its endpoint.",
  workstation_route_local: "This is refused because a workstation profile's route class is local. Choose the local route class.",
  estimate_not_cloud: "This is refused because only a cloud profile takes an estimated cost per request. Leave the estimate empty for a workstation profile.",
  tier_not_allowed: "This is refused because a profile's tier is T1 or T2: T2 for protected content, T1 for synthetic fixtures. Choose T1 or T2.",
  // review round 2: set_member_keys and remove_provider_key (M-1), god_run_started_by (L-d), values their tables could store
  member_keys_cloud_only: "This is refused because members' own keys are allowed only for a cloud profile. Choose a cloud profile.",
  removal_cause_member_only: "This is refused because the cause removed_by_s is only for a member's key; the organization's key is removed by its owner. Remove it with the cause removed_by_owner.",
  run_starter_not_identity: "This is refused because a run is recorded as started by the scheduler or by an agent or service identity, never by a person. Leave started_by out, or name the agent or service identity that started the run.",
  // T-GOD02-04c (DEC-398, DEC-403): the core's status-form refusals, answered as `{status: "refused", reason: "core:<code>"}`
  not_key_owner: "This is refused because only the key's owner removes a member's key, and only the organization owner removes the organization's key. Ask that person.",
  admission_not_current: "This is refused because the person named is not admitted, so there is no admission to end. Nothing needs to be done.",
  person_is_approver: "This is refused because the person is a project's current approver. Appoint another approver first.",
  person_is_evidence_reviewer: "This is refused because the person is a project's evidence reviewer. Designate another evidence reviewer first.",
  member_keys_not_allowed: "This is refused because members' own keys are not allowed for this profile. Ask the organization owner to allow them.",
  // no rule gives this code now: the entries of earlier releases name it
  recovery_replaced: "This is refused because the pending owner recovery is not the one shown. Reload the page.",
  // revision v0.26.8 (T-GOD02-09): end_admission's status-form refusal of an answerable person (REQ-GOD-02)
  person_is_answerable: "This is refused because the person answers for an agent or service identity that is not retired. Give the identity another answerable person, or retire it, first.",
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
 *  tier needs an attestation (T-GOD02-05), and the identity's claim does not take such a job unless the act that queued it names
 *  the code (the claim filter, a rule since T-GOD03-05: the claim uses that act once and reads the code from it).
 *  `inference:agent_needs_god`: create_inference_request refuses a local job of an agent account that holds no GOD (revision
 *  v0.27.6, DEC-468 A2; migration agent_account_refusals). They join the rule codes a GOD act names (godRuleCodes, god_rule_texts
 *  in 0148) with the operations that set them aside by using an applied act: `run_job` (T-GOD02-03), the pairing act (T-GOD02-04a)
 *  and `queue_inference` (T-GOD02-05); until then no act names them. */
export const GOD_ROUTE_CODES = {
  "connector:pair_person_only": { sentence: "Only a person pairs a workstation; an agent or service identity is its own connector.", undo: GOD_UNDO_RECORDED },
  "job:scheduler_only": { sentence: "Only the scheduler runs a scheduled job.", undo: GOD_UNDO_RECORDED },
  "inference:identity_unattested": { sentence: "A job that needs an attested workstation never runs on an agent or service identity.", undo: GOD_UNDO_RECORDED },
  "inference:agent_needs_god": { sentence: "A local AI job of an agent account runs only through a GOD act that the account holds.", undo: GOD_UNDO_RECORDED },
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
    ...(Object.keys(GOD_ROUTE_CODES) as GodRouteCode[]).map((c) => [c, GOD_ROUTE_CODES[c]] as const),
    ...(Object.keys(GOD_SDD_CODES) as GodSddCode[]).map((c) => [`sdd:${c}`, { sentence: GOD_SDD_CODES[c], undo: GOD_SEND_READS_AGAIN.includes(c) ? GOD_UNDO_SEND_REFUSES : GOD_UNDO_RECORDED }] as const),
    // the channel rule codes (ADR-017 point 4; T-CH01-01): the act that runs an operation sets one aside, and for approve_god_act
    // and create_direction_token a used act that the call names (revision v0.30, R7)
    ...CHANNEL_RULE_CODES.map((c) => [`channel:${c}`, { sentence: CHANNEL_CODES[c].sentence, undo: GOD_UNDO_RECORDED }] as const),
    // the agent codes (ADR-019 point 6; T-AGT01-02): ordinary rule codes, written in god_rule_texts() by 0166, and agent_unattended
    // and request_own_grant by 0167 (revision v0.27.4). request_stale, request_not_approvable_now and runner_owner_act are never set aside (GOD_STATUS_NEVER_CODES;
    // REQ-INB-03, D-083)
    ...(Object.keys(AGENT_CODES) as AgentCode[]).filter((c) => c !== "request_stale" && c !== "request_not_approvable_now" && c !== "runner_owner_act")
      .map((c) => [`agent:${c}`, { sentence: AGENT_CODES[c], undo: GOD_UNDO_RECORDED }] as const),
    // the god: codes a GOD act sets aside (revision v0.29, DEC-427; T-GOD03-01), with the sentence of GOD_CODES
    ...(Object.keys(GOD_SETTABLE_CODES) as GodSettableCode[])
      .map((c): readonly [string, RuleText] => [c, { sentence: GOD_CODES[c.slice(4) as GodCode].sentence, undo: GOD_SETTABLE_CODES[c] }]),
  ]));
  return ruleCodes;
}
export const isGodRuleCode = (c: unknown): c is string => typeof c === "string" && Object.hasOwn(godRuleCodes(), c);
/** The sentence of a qualified code the declarations hold: a rule code, a not-a-rule code, a status-form code on the never list
 *  or the limit of a workstation confirmation
 *  (errors.ts, the routes). null for any other text, so an undeclared code sets no reason (T-GOD02-04c; audit C-3). */
export function declaredCodeSentence(c: unknown): string | null {
  if (typeof c !== "string") return null;
  if (isGodRuleCode(c)) return godRuleCodes()[c].sentence;
  if (Object.hasOwn(GOD_NOT_A_RULE_CODES, c)) return GOD_NOT_A_RULE_CODES[c as GodNotARuleCode];
  if (Object.hasOwn(GOD_STATUS_NEVER_CODES, c)) return GOD_STATUS_NEVER_CODES[c as GodStatusNeverCode];
  if (Object.hasOwn(ATTESTATION_NEVER_SET_ASIDE, c)) return ATTESTATION_NEVER_SET_ASIDE[c as keyof typeof ATTESTATION_NEVER_SET_ASIDE];
  return null;
}
/** The answer to a status-form refusal (`{status: "refused", reason, cause?}`), as the raised form is answered (_lib.ts,
 *  errors.ts): its HTTP error, the qualified code as the reason, and `[code] sentence` as the message. god:not_owner takes its
 *  cause's sentence. A record that does not exist is NOT_FOUND with no reason (DEC-160); an input of the wrong shape is
 *  UNPROCESSABLE; another fact is CONFLICT. null for a reason no declaration holds. */
export function statusRefusalAnswer(reason: unknown, cause?: unknown):
  { error: "FORBIDDEN" | "NOT_FOUND" | "UNPROCESSABLE" | "CONFLICT"; reason?: string; message: string } | null {
  if (reason === "god:not_owner") {
    const c = typeof cause === "string" && Object.hasOwn(GOD_NOT_OWNER_CAUSES, cause) ? GOD_NOT_OWNER_CAUSES[cause as GodNotOwnerCause] : null;
    const sentence = cause === "closed" ? GOD_CODES.not_owner.also.find((a) => a.sentence.startsWith("The first-owner step"))!.sentence
      : (c?.sentence ?? GOD_CODES.not_owner.sentence);
    return { error: "FORBIDDEN", reason: "god:not_owner", message: `[god:not_owner] ${sentence}` };
  }
  const sentence = declaredCodeSentence(reason);
  if (sentence === null || typeof reason !== "string") return null;
  if (reason.endsWith(":record_missing")) return { error: "NOT_FOUND", message: "NOT_FOUND" };
  if (Object.hasOwn(GOD_NOT_A_RULE_CODES, reason)) {
    return { error: reason.endsWith(":input_shape") ? "UNPROCESSABLE" : "CONFLICT", reason, message: `[${reason}] ${sentence}` };
  }
  return { error: "FORBIDDEN", reason, message: `[${reason}] ${sentence}` };
}

// ---------- The GOD act: its operations and the statement of the risks, declared once (T-GOD02-03; spec SPEC v0.18 §26 REQ-GOD-04,
// REQ-GOD-05, REQ-GOD-09, REQ-GOD-11, AC-GOD-02 statement and states part, AC-GOD-04; ADR-016 point 3; plan §24 clause 1; migration
// 0148). propose_god_act builds the statement in the database from these texts, which the migration writes as god_operations(),
// god_rule_texts() and its fixed sentences, tested equal (tests/god_acts.test.ts). T-GOD02-04a declares every operation a route reaches; T-GOD02-05 adds their operations here.

/** What an operation changes, which the statement and the entry say: nothing of the subject (`none`), the subject (`change`, the
 *  entry keeps the digest of what was there before) or the subject and its dependents (`delete`, the entry says the content is gone). */
export const GOD_CHANGE_KINDS = ["none", "change", "delete"] as const;
export type GodChangeKind = (typeof GOD_CHANGE_KINDS)[number];
type GodOperation = {
  /** The database function the act runs, with the holder as its actor, under the act's own request id, drawn at random at proposal
   *  (never the act's id); null for run_job, whose operation changes nothing but appends the act's entry (ADR-016 point 1a). */
  fn: string | null;
  /** The record kind its subject must be, or null for any declared record kind (a delete). For an operation that creates a record,
   *  the record it creates in (the project for a new package, the package for a new revision), or `installation` for one created
   *  in no record (DEC-385 S2); `users` with no idArg for an operation on the actor's own record, its subject the holder. */
  subjectKind: string | null;
  /** The function's parameter that receives the subject's id (null: the function takes none, god_run_operation passes none), and
   *  the one that receives its kind (a delete only). */
  idArg: string | null; kindArg?: string;
  change: GodChangeKind;
  /** What will change, in plain words (the statement's second part), and whether and how it can be undone (its third part). */
  effect: string; undo: string;
  /** Each other record whose content the operation's effect depends on, by the parameter naming it and its kind (not those its
   *  guards check): named in the act's operation_input with its content digest, and computed again at approval (DEC-385 S2). */
  reads?: Readonly<Record<string, string>>;
  /** Arguments the operation always passes, which the act's own arguments never name (a per-kind operation of one function). */
  fixed?: Readonly<Record<string, string | boolean | null>>;
};
/** The operations a GOD act may run (REQ-GOD-05): each a protected operation of the application, run inside the act's transaction.
 *  Every function granted to service_role that a route calls is declared here or outside (GOD_OUTSIDE_OPERATIONS), never both,
 *  but the key functions that take no actor, which keys.ts declares as KEY_FUNCTIONS_WITHOUT_ACTOR so this file never names the
 *  secret function (REQ-KEY-08) (revision v0.26.5, DEC-385 S2; T-GOD02-04a; tests/god_declaration.test.ts finds the calls). Under
 *  revision v0.29 (Q32 A, DEC-507; T-GOD03-02) the grant and revocation of GOD, the owner's handover, correct_god_entry,
 *  revoke_direction_token, the approval inbox's four functions and two of the paired credential's are operations again, each guard
 *  asking god_set_aside. A function whose subject kind depends on an
 *  argument is declared once per kind, its `fixed` argument naming the kind (export_review_bundle, record_independent_review).
 *  `god_change`, `god_delete` and `god_read` run on a record of any declared kind, named by the act's subject (migration
 *  god_change_delete, T-GOD02-05), by its primary key of any type (T-GOD03-04). `queue_inference` is the queued inference of an identity or, since T-GOD03-05, of a person (ADR-016 point 1a; DEC-367; DEC-422 option 2): its digest
 *  is that of its inputs with the conversation, and its operation_input also names each draft_versions row of the job's material
 *  with its digest (QUEUE_INFERENCE_MATERIAL_READ), so approval computes them again and the statement names them. */
export const GOD_OPERATIONS = {
  add_catalog_profile: { fn: "add_catalog_profile", subjectKind: "installation", idArg: null, change: "none",
    effect: "Adds an AI profile to the installation's catalog, with the inputs below, not yet enabled.",
    undo: "It is not undone by this act: the organization owner disables the profile, as a new record; this one stays." },
  add_member: { fn: "add_member", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Adds the person named in the inputs as a member of the project named as the subject.",
    undo: "It is not undone by this act: the member is removed later, as a new record; this one stays." },
  admit_user: { fn: "admit_user", subjectKind: "users", idArg: "p_user", change: "change",
    effect: "Admits the person named as the subject, under the address given in the inputs.",
    undo: "The record changes in place: the admission is ended by ending it on the Organization screen; the GOD record keeps the fingerprint of what was there before." },
  answer_question: { fn: "answer_question", subjectKind: "questions", idArg: "p_question", change: "none",
    effect: "Records the answer below to the clarification question named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  apply_adapter_migration: { fn: "apply_adapter_migration", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Upgrades the project's toolkit export, named in the inputs, to the version given, in the project named as the subject.",
    undo: "It is not undone by this act: the upgrade is rolled back, as a new record; this one stays." },
  apply_proposal: { fn: "apply_proposal", subjectKind: "proposals", idArg: "p_proposal", change: "change",
    effect: "Applies the proposal named as the subject to its draft, with the content below, as a new draft version.",
    undo: "The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before." },
  appoint_approver: { fn: "appoint_approver", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Makes the person named in the inputs the approver of the project named as the subject, ending the current approver's assignment.",
    undo: "It is not undone by this act: another approver is appointed, as a new record; this one stays." },
  approve_pairing: { fn: "approve_pairing", subjectKind: "users", idArg: null, change: "none",
    effect: "Approves, for the holder named as the subject, the pairing of the workstation or tool below. The pairing code is valid for ten minutes and is redeemed once.",
    undo: "It is not undone by this act: an unused approval expires after ten minutes, and a credential paired with it is revoked on its own." },
  ask_question: { fn: "ask_question", subjectKind: "conversations", idArg: "p_conversation", change: "none",
    effect: "Adds the question below to the clarification conversation named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  authorize_object_access: { fn: "authorize_object_access", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Lets the stored file named in the inputs, of the project named as the subject, be read, and records the read.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  bind_attachment: { fn: "bind_attachment", subjectKind: "object_uploads", idArg: "p_upload", change: "change",
    effect: "Attaches the stored file of the upload named as the subject, after its size and fingerprint are verified.",
    undo: "The record changes in place: the upload stays bound; the GOD record keeps the fingerprint of what was there before." },
  cancel_inference_job: { fn: "cancel_inference_job", subjectKind: "inference_jobs", idArg: "p_job", change: "change",
    effect: "Cancels the AI job named as the subject.",
    undo: "The record changes in place: a cancelled job does not run again; a new request queues a new job; the GOD record keeps the fingerprint of what was there before." },
  correct_god_entry: { fn: "correct_god_entry", subjectKind: "installation", idArg: null, change: "none",
    effect: "Records a correction of the GOD record entry named in the inputs: a new entry that cites it, with the corrected fields and the reason below.",
    undo: "It cannot be undone in the application: the correction is a new entry of the GOD record. It is never changed or deleted; a later correction cites it." },
  create_draft: { fn: "create_draft", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Creates a draft with the title below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  create_generation_contract: { fn: "create_generation_contract", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Freezes a generation contract with the inputs below for the revision named in them, in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays.",
    reads: {p_revision: "package_revisions"} },
  create_inference_request: { fn: "create_inference_request", subjectKind: "conversations", idArg: "p_conversation", change: "none",
    effect: "Queues an AI job for the clarification conversation named as the subject, on the AI profile named in the inputs.",
    undo: "It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.",
    reads: {p_profile: "profiles"} },
  create_package: { fn: "create_package", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Creates a package with the title below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  create_pairing_code: { fn: "create_pairing_code", subjectKind: "users", idArg: null, change: "none",
    effect: "Issues a pairing code for a workstation of the person or identity named as the subject, valid for ten minutes and redeemed once.",
    undo: "It is not undone by this act: an unused code expires after ten minutes, and a workstation paired with it is revoked on its own." },
  create_project: { fn: "create_project", subjectKind: "installation", idArg: null, change: "none",
    effect: "Creates a project with the name below on the installation, its approver the person named in the inputs.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  create_revision: { fn: "create_revision", subjectKind: "packages", idArg: "p_package", change: "none",
    effect: "Creates a revision with the content below in the package named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  declare_contribution: { fn: "declare_contribution", subjectKind: "package_revisions", idArg: "p_revision", change: "none",
    effect: "Declares the contribution below to the revision named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  decline_request: { fn: "decline_request", subjectKind: "approval_requests", idArg: "p_request", change: "change",
    effect: "Declines the approval request named as the subject.",
    undo: "The record changes in place: a declined request for a gate verdict, an acceptance or a GOD act becomes granted when that act is recorded later, and for each other request a new one is raised; the decline stays recorded, and the GOD record keeps the fingerprint of what was there before." },
  deselect_context: { fn: "deselect_context", subjectKind: "context_selections", idArg: "p_selection", change: "change",
    effect: "Removes the selected context named as the subject from its conversation.",
    undo: "The record changes in place: the context is selected again by a new selection; the GOD record keeps the fingerprint of what was there before." },
  designate_evidence_reviewer: { fn: "designate_evidence_reviewer", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Designates the person named in the inputs as the evidence reviewer of the project named as the subject.",
    undo: "It is not undone by this act: another evidence reviewer is designated, as a new record; this one stays." },
  discard_proposal: { fn: "discard_proposal", subjectKind: "proposals", idArg: "p_proposal", change: "change",
    effect: "Discards the proposal named as the subject, so it is never applied.",
    undo: "The record changes in place: a discarded proposal is not applied again; the GOD record keeps the fingerprint of what was there before." },
  end_admission: { fn: "end_admission", subjectKind: "users", idArg: "p_user", change: "change",
    effect: "Ends the admission of the person named as the subject, with the reason below. These end with it: the memberships, the approver and evidence reviewer roles, the override right, the paired workstations and the unused pairing codes, the paired CLI and MCP credentials and the open pairing approvals, the direction tokens, the waiting AI requests, and the person's own AI keys.",
    // revision v0.27.3 (T-CH01-01, review L5): a new admission does not bring back the revoked paired credentials
    undo: "The record changes in place: the organization owner's admit act admits the person again, but it gives back none of what ended with the admission; the GOD record keeps the fingerprint of what was there before." },
  export_project_archive: { fn: "export_project_archive", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Exports the complete archive of the project named as the subject.",
    undo: "It cannot be undone: the archive made leaves the database with whoever receives it, and its export is recorded.",
    // T-ENT01-07: the act answers the id and the digest only, and claims no anchor and no check of the file store
    fixed: {p_god_anchor: null, p_absent: null, p_brief: true} },
  export_review_bundle_delivery: { fn: "export_review_bundle", subjectKind: "submissions", idArg: "p_subject", change: "none",
    effect: "Exports the review bundle of the delivered version named as the subject.",
    undo: "It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.",
    fixed: {p_kind: "delivery"} },
  export_review_bundle_revision: { fn: "export_review_bundle", subjectKind: "package_revisions", idArg: "p_subject", change: "none",
    effect: "Exports the review bundle of the revision named as the subject.",
    undo: "It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.",
    fixed: {p_kind: "revision"} },
  export_task_bundle: { fn: "export_task_bundle", subjectKind: "package_revisions", idArg: "p_revision", change: "none",
    effect: "Exports the task bundle of the tasks named below, of the revision named as the subject.",
    undo: "It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded." },
  gate1_approve: { fn: "gate1_approve", subjectKind: "package_revisions", idArg: "p_revision", change: "none",
    effect: "Records the Gate 1 approval of the revision named as the subject.",
    undo: "No ordinary function changes or deletes a recorded verdict. Only a later GOD act can." },
  gate2_accept: { fn: "gate2_accept", subjectKind: "submissions", idArg: "p_submission", change: "none",
    effect: "Records the delivery acceptance of the delivered version named as the subject.",
    undo: "No ordinary function changes or deletes a recorded verdict. Only a later GOD act can." },
  god_change: { fn: "god_change", subjectKind: null, idArg: "p_id", kindArg: "p_kind", change: "change",
    effect: "Changes the fields given in the inputs of the subject record, and nothing else of it.",
    undo: "The record changes in place: a later act can change it back; the GOD record keeps the fingerprint of what was there before." },
  god_delete: { fn: "god_delete", subjectKind: null, idArg: "p_id", kindArg: "p_kind", change: "delete",
    effect: "Deletes the subject record and every record listed below that depends on it.",
    undo: "It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act." },
  god_read: { fn: "god_read", subjectKind: null, idArg: "p_id", kindArg: "p_kind", change: "none",
    effect: "Reads the subject record and returns it only in the answer to the holder and the approver; nothing of it is kept.",
    undo: "Nothing changes: the record is only read, and the GOD record keeps only its fingerprint." },
  grant_god: { fn: "grant_god", subjectKind: "users", idArg: "p_user", change: "none",
    effect: "Grants GOD to the person or the agent identity named as the subject. A grant to an agent identity carries the standing statement below.",
    undo: "It is not undone by this act: the holding is revoked, as a new record; this one stays." },
  grant_request: { fn: "grant_request", subjectKind: "approval_requests", idArg: "p_request", change: "change",
    effect: "Grants the approval request named as the subject.",
    undo: "The record changes in place: a granted request is not declined later, and the grant stays recorded; the GOD record keeps the fingerprint of what was there before." },
  hand_over_org_admin: { fn: "hand_over_org_admin", subjectKind: "users", idArg: "p_to", change: "none",
    effect: "Hands the organization owner's role over to the person named as the subject. The outgoing owner keeps GOD as a holder until it is revoked. An outgoing owner who is not admitted, or who is a retired agent or service identity, keeps none.",
    undo: "It is not undone by this act: the new organization owner hands the role over again, or the installer's owner recovery gives the role to the person it names; this one stays." },
  import_project_archive: { fn: "import_project_archive", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Imports the archive below into the project named as the subject, mapping the people as given.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  mark_ready: { fn: "mark_ready", subjectKind: "package_revisions", idArg: "p_revision", change: "change",
    effect: "Marks the revision named as the subject ready for Gate 1.",
    undo: "The record changes in place: a ready revision is superseded only by a new revision; the GOD record keeps the fingerprint of what was there before." },
  propose: { fn: "propose", subjectKind: "conversations", idArg: "p_conversation", change: "none",
    effect: "Stores the content below as a proposal in the clarification conversation named as the subject, never applied by this act.",
    undo: "It is not undone by this act: the proposal is discarded, as a new record; this one stays." },
  queue_inference: { fn: "queue_inference", subjectKind: "conversations", idArg: "p_conversation", change: "none",
    effect: "Queues an AI job for the holder of this act. The job is for the clarification conversation named as the subject. It runs on the AI profile named in the inputs. For a local job of an agent, the agent's own workstation connector receives the content of the draft versions listed below when it claims the job. A local job of a person goes to a paired workstation of that person, as each job of theirs does. For a job on a cloud profile, the server sends that content to the profile's provider. The project stores the result of the job as a proposal that names the holder. This act does not apply the proposal. The job lives ten minutes from the application of the act, as each job does.",
    undo: "It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.",
    reads: {p_profile: "profiles"} },
  raise_finding: { fn: "raise_finding", subjectKind: "submissions", idArg: "p_submission", change: "none",
    effect: "Raises the finding below against the delivered version named as the subject.",
    undo: "It is not undone by this act: the finding is resolved, as a new record; this one stays." },
  raise_request: { fn: "raise_request", subjectKind: "installation", idArg: null, change: "none",
    effect: "Raises the approval request below, of the kind and on the subject named in the inputs, for the person the rule names to grant or decline.",
    undo: "It is not undone by this act: the request is withdrawn, as a new record; this one stays." },
  reconcile_capability: { fn: "reconcile_capability", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Records the capability reconciliation below in the project named as the subject, naming the accepted delivered version given.",
    undo: "It is not undone by this act: a later reconciliation of the capability is recorded, as a new record; this one stays.",
    reads: {p_accepted_submission: "submissions"} },
  record_assessment: { fn: "record_assessment", subjectKind: "submissions", idArg: "p_submission", change: "none",
    effect: "Records the evidence assessment below of the delivered version named as the subject.",
    undo: "It is not undone by this act: a later assessment of the criterion is recorded, as a new record; this one stays." },
  record_assumption: { fn: "record_assumption", subjectKind: "conversations", idArg: "p_conversation", change: "none",
    effect: "Records the assumption below in the clarification conversation named as the subject.",
    undo: "It is not undone by this act: its status is set, as a new record; this one stays." },
  record_attestation: { fn: "record_attestation", subjectKind: "devices", idArg: "p_device", change: "none",
    effect: "Records the confirmation below of the workstation named as the subject.",
    undo: "It is not undone by this act: the confirmation is revoked, as a new record; this one stays." },
  record_coverage_unit: { fn: "record_coverage_unit", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Records the source coverage unit below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_handoff: { fn: "record_handoff", subjectKind: "package_revisions", idArg: "p_revision", change: "none",
    effect: "Records a handoff for a coding agent of the tasks below, of the revision named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_independent_review_delivery: { fn: "record_independent_review", subjectKind: "submissions", idArg: "p_subject", change: "none",
    effect: "Records the independent review below of the delivered version named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays.",
    fixed: {p_kind: "delivery"} },
  record_independent_review_revision: { fn: "record_independent_review", subjectKind: "package_revisions", idArg: "p_subject", change: "none",
    effect: "Records the independent review below of the revision named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays.",
    fixed: {p_kind: "revision"} },
  record_lesson: { fn: "record_lesson", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Records the lesson below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_migration_dry_run: { fn: "record_migration_dry_run", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Records the trial run below of a toolkit export upgrade in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_override: { fn: "record_override", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Records an override of the rule named below on the revision or delivered version named in the inputs, in the project named as the subject.",
    undo: "A recorded override is never changed or deleted; it cannot be undone, and the record keeps it with its rationale." },
  record_projection: { fn: "record_projection", subjectKind: "package_revisions", idArg: "p_revision", change: "none",
    effect: "Records the toolkit export below of the revision named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_proof: { fn: "record_proof", subjectKind: "run_manifests", idArg: "p_run", change: "none",
    effect: "Records the regeneration proof below for the run named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_release: { fn: "record_release", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Records the release below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_review: { fn: "record_review", subjectKind: "package_revisions", idArg: "p_revision", change: "none",
    effect: "Records the review below of the revision named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_run_manifest: { fn: "record_run_manifest", subjectKind: "generation_contracts", idArg: "p_contract", change: "none",
    effect: "Records the run manifest below under the generation contract named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  record_submission_review: { fn: "record_submission_review", subjectKind: "submissions", idArg: "p_submission", change: "none",
    effect: "Records the review below of the delivered version named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  register_service_identity: { fn: "register_service_identity", subjectKind: "installation", idArg: null, change: "none",
    effect: "Registers the agent identity below on the installation and issues its credential.",
    undo: "It is not undone by this act: the identity is retired, as a new record; this one stays." },
  remove_member: { fn: "remove_member", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Ends the membership of the person named in the inputs in the project named as the subject.",
    undo: "It is not undone by this act: the person is added again, as a new record; this one stays." },
  remove_member_by_owner: { fn: "remove_member_by_owner", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Ends, as the organization owner, the membership of the person named in the inputs in the project named as the subject.",
    undo: "It is not undone by this act: the person is added again, as a new record; this one stays." },
  remove_provider_key: { fn: "remove_provider_key", subjectKind: "profiles", idArg: "p_profile", change: "none",
    effect: "Removes the AI key named in the inputs from the AI profile named as the subject.",
    undo: "It is not undone by this act: a key is saved again, as a new record; this one stays." },
  report_progress: { fn: "report_progress", subjectKind: "packages", idArg: "p_package", change: "none",
    effect: "Records the progress report below in the package named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  resolve_finding: { fn: "resolve_finding", subjectKind: "findings", idArg: "p_finding", change: "none",
    effect: "Records the resolution below of the finding named as the subject.",
    undo: "It is not undone by this act: the finding is reopened, as a new record; this one stays." },
  resolve_review_finding: { fn: "resolve_review_finding", subjectKind: "reviews", idArg: "p_review", change: "none",
    effect: "Records the resolution below of a finding of the review named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  retire_service_identity: { fn: "retire_service_identity", subjectKind: "service_identities", idArg: "p_identity", change: "change",
    effect: "Retires the agent identity named as the subject. These end with it: its credentials, its memberships, its override right, its direction tokens and its waiting AI requests.",
    undo: "The record changes in place: a retired identity is not brought back; a new identity is registered; the GOD record keeps the fingerprint of what was there before." },
  revoke_attestation: { fn: "revoke_attestation", subjectKind: "device_attestations", idArg: "p_attestation", change: "change",
    effect: "Revokes the workstation confirmation named as the subject.",
    undo: "The record changes in place: the workstation is confirmed again by a new confirmation; the GOD record keeps the fingerprint of what was there before." },
  revoke_device: { fn: "revoke_device", subjectKind: "devices", idArg: "p_device", change: "change",
    effect: "Revokes the workstation named as the subject, so its token is refused.",
    undo: "The record changes in place: the workstation is paired again as a new one; the GOD record keeps the fingerprint of what was there before." },
  // T-GOD03-03: the token row is its subject, as god_direction_tokens is a kind an act names (DEC-430)
  revoke_direction_token: { fn: "revoke_direction_token", subjectKind: "god_direction_tokens", idArg: "p_token", change: "change",
    effect: "Revokes the direction token named as the subject, so no act carries it again.",
    undo: "The record changes in place: a revoked direction token stays revoked, and the person who directs the agent makes a new token; the GOD record keeps the fingerprint of what was there before." },
  revoke_god: { fn: "revoke_god", subjectKind: "users", idArg: "p_user", change: "none",
    effect: "Revokes the GOD holding of the person or the agent identity named as the subject.",
    undo: "It is not undone by this act: GOD is granted again, as a new record; this one stays." },
  revoke_paired_credential: { fn: "revoke_paired_credential", subjectKind: "paired_credentials", idArg: "p_credential", change: "change",
    effect: "Revokes the paired credential named as the subject, so it is refused from now on.",
    undo: "The record changes in place: a revoked credential stays revoked, and the person pairs the device again; the GOD record keeps the fingerprint of what was there before." },
  rollback_adapter_migration: { fn: "rollback_adapter_migration", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Rolls back the latest toolkit export upgrade named in the inputs, in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  rotate_service_credential: { fn: "rotate_service_credential", subjectKind: "service_identities", idArg: "p_identity", change: "change",
    effect: "Ends the credential of the agent identity named as the subject and issues a new one.",
    undo: "The record changes in place: the ended credential is never accepted again; the GOD record keeps the fingerprint of what was there before." },
  run_job: { fn: null, subjectKind: "job_route", idArg: null, change: "none",
    effect: "Lets the agent run the scheduled job named as the subject once, within fifteen minutes of the approval.",
    undo: "A run cannot be undone: what the job sends or writes stays sent or written." },
  save_draft: { fn: "save_draft", subjectKind: "drafts", idArg: "p_draft", change: "change",
    effect: "Saves the content below as a new version of the draft named as the subject.",
    undo: "The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before." },
  save_provider_key: { fn: "save_provider_key", subjectKind: "profiles", idArg: "p_profile", change: "none",
    effect: "Saves the AI key below for the AI profile named as the subject.",
    undo: "It is not undone by this act: the key is removed, as a new record; this one stays." },
  select_context: { fn: "select_context", subjectKind: "conversations", idArg: "p_conversation", change: "none",
    effect: "Selects the context named below for the clarification conversation named as the subject.",
    undo: "It is not undone by this act: the context is removed, as a new record; this one stays." },
  select_project_profile: { fn: "select_project_profile", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Selects or deselects, as given, the AI profile named in the inputs for the project named as the subject.",
    undo: "It is not undone by this act: the selection is changed again, as a new record; this one stays." },
  set_adapter_config: { fn: "set_adapter_config", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Sets the toolkit export settings below for the project named as the subject.",
    undo: "It is not undone by this act: the settings are set again, as a new record; this one stays." },
  set_ai_pause: { fn: "set_ai_pause", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Pauses or resumes, as given, AI work in the project named as the subject.",
    undo: "It is not undone by this act: it is paused or resumed again, as a new record; this one stays." },
  // T-GOD02-08 (audit M-4; DEC-433): a declared operation, so that an act of the organization owner can set aside
  // core:answerable_not_admitted. Not reachable yet: god_kind_named() does not name service_identities (no id column)
  set_answerable_person: { fn: "set_answerable_person", subjectKind: "service_identities", idArg: "p_identity", change: "change",
    effect: "Gives the agent identity named as the subject the answerable person named in the inputs.",
    undo: "The record changes in place. The organization owner gives the identity another answerable person as a new change. The change record and the GOD record keep what was there before.",
    reads: {p_person: "users"} },
  set_assumption_status: { fn: "set_assumption_status", subjectKind: "assumptions", idArg: "p_assumption", change: "change",
    effect: "Sets the status below on the assumption named as the subject.",
    undo: "The record changes in place: the status is set again; the GOD record keeps the fingerprint of what was there before." },
  set_authorization: { fn: "set_authorization", subjectKind: "packages", idArg: "p_package", change: "none",
    effect: "Sets the external work setting of the package named as the subject to the state below.",
    undo: "It is not undone by this act: the setting is changed again, as a new record; this one stays." },
  set_full_separation: { fn: "set_full_separation", subjectKind: "installation", idArg: null, change: "none",
    effect: "Turns \"Require full separation\" on or off for the installation, as given.",
    undo: "It is not undone by this act: it is turned the other way, as a new record; this one stays." },
  set_maintenance: { fn: "set_maintenance", subjectKind: "installation", idArg: null, change: "none",
    effect: "Starts or ends the installation's maintenance window, as given, with the reason below.",
    undo: "It is not undone by this act: the window is ended or started again, as a new record; this one stays." },
  set_member_keys: { fn: "set_member_keys", subjectKind: "profiles", idArg: "p_profile", change: "none",
    effect: "Allows or stops members' own AI keys for the AI profile named as the subject, as given.",
    undo: "It is not undone by this act: it is changed again, as a new record; this one stays." },
  set_module_state: { fn: "set_module_state", subjectKind: "installation", idArg: null, change: "none",
    effect: "Switches the module named below on or off on the installation, as given.",
    undo: "It is not undone by this act: it is switched the other way, as a new record; this one stays." },
  set_remote_mcp: { fn: "set_remote_mcp", subjectKind: "installation", idArg: null, change: "none",
    effect: "Turns remote MCP on or off for the installation, as given. While it is on, MCP clients on other machines reach the installation at a public address.",
    undo: "It is not undone by this act: it is turned the other way, as a new record; this one stays." },
  set_notice_setting: { fn: "set_notice_setting", subjectKind: "users", idArg: null, change: "none",
    effect: "Turns the email notices of the person or identity named as the subject on or off, as given.",
    undo: "It is not undone by this act: it is turned the other way, as a new record; this one stays." },
  set_update_check: { fn: "set_update_check", subjectKind: "installation", idArg: null, change: "none",
    effect: "Turns the update check on or off for the installation, as given. While it is on, the installation asks the release feed one time each day for the newest release, and sends the grant token of its release access. When it goes off, the result of the last check is deleted.",
    undo: "It is not undone by this act: it is turned the other way, as a new record; this one stays." },
  turn_notices_off: { fn: "turn_notices_off", subjectKind: "users", idArg: null, change: "none",
    effect: "Turns off the email notices of the person or identity named as the subject.",
    undo: "It is not undone by this act: the notices are turned on again, as a new record; this one stays." },
  set_profile_enabled: { fn: "set_profile_enabled", subjectKind: "profiles", idArg: "p_profile", change: "none",
    effect: "Enables or disables, as given, the AI profile named as the subject.",
    undo: "It is not undone by this act: it is enabled or disabled again, as a new record; this one stays." },
  stage_attachment: { fn: "stage_attachment", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Stages an upload of the stored file described below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  start_conversation: { fn: "start_conversation", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Starts a clarification conversation with the intent below in the project named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  submit_delivery: { fn: "submit_delivery", subjectKind: "packages", idArg: "p_package", change: "none",
    effect: "Submits the delivered version below for the package named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  // the module-improvement notes (T-NOTE01-01). send_notes is outside a GOD act (REQ-CH-06, DEC-578)
  write_note: { fn: "write_note", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Writes the module-improvement note below in the project named as the subject.",
    undo: "It is not undone by this act: the note is edited until it is sent; it stays in the installation." },
  edit_note: { fn: "edit_note", subjectKind: "improvement_notes", idArg: "p_note", change: "change",
    effect: "Changes the text of the module-improvement note named as the subject to the text below.",
    undo: "The record changes in place: a later edit puts another text back until the note is sent; the GOD record keeps the fingerprint of what was there before." },
  // the runner's acts (T-RUN01-01; ADR-019 point 4; AC-89). Their guards ask god_set_aside with the operation's subject. The runner's
  // own acts name the holder's own record: a GOD holder runs them only as the runner's agent account.
  set_runner: { fn: "set_runner", subjectKind: "users", idArg: "p_agent_account", change: "none",
    effect: "Sets the runner of the agent account named as the subject: its name, its AI profile and its daily and monthly caps below.",
    undo: "It is not undone by this act: the runner is set again, as a new record; this one stays." },
  set_runner_stop: { fn: "set_runner_stop", subjectKind: "runners", idArg: "p_runner", change: "none",
    effect: "Sets the stop switch of the runner named as the subject.",
    undo: "It is not undone by this act: the organization owner clears the stop switch, as a new record; this one stays." },
  clear_runner_stop: { fn: "clear_runner_stop", subjectKind: "runners", idArg: "p_runner", change: "none",
    effect: "Clears the stop switch of the runner named as the subject.",
    undo: "It is not undone by this act: the stop switch is set again, as a new record; this one stays." },
  create_work_item: { fn: "create_work_item", subjectKind: "projects", idArg: "p_project", change: "none",
    effect: "Makes the work item below for the agent account named in the inputs, in the project named as the subject.",
    undo: "It is not undone by this act: the work item is stopped, as a new record; this one stays." },
  stop_work_item: { fn: "stop_work_item", subjectKind: "work_items", idArg: "p_work_item", change: "none",
    effect: "Stops the work item named as the subject. The runner that holds it loses it.",
    undo: "It cannot be undone in the application: a stopped work item stays stopped, and a new one is made instead." },
  claim_work_item: { fn: "claim_work_item", subjectKind: "users", idArg: null, change: "none",
    effect: "Claims the next queued work item for the runner of the agent account named as the subject.",
    undo: "It is not undone by this act: the runner reports the work item, or the work item is stopped, as a new record; this one stays." },
  heartbeat_runner: { fn: "heartbeat_runner", subjectKind: "users", idArg: null, change: "none",
    effect: "Records that the runner of the agent account named as the subject lives, and renews the lease of each work item it holds.",
    undo: "It is not undone by this act: a lease ends by itself 15 minutes after its last renewal; this record stays." },
  report_work_item: { fn: "report_work_item", subjectKind: "work_items", idArg: "p_work_item", change: "none",
    effect: "Reports the state and the progress below for the work item named as the subject.",
    undo: "It is not undone by this act: the runner reports the work item again, as a new record; this one stays." },
  report_runner_spend: { fn: "report_runner_spend", subjectKind: "users", idArg: null, change: "none",
    effect: "Records the spending below for the runner of the agent account named as the subject.",
    undo: "It cannot be undone in the application: the record it adds is never changed or deleted, and stays." },
  withdraw_request: { fn: "withdraw_request", subjectKind: "approval_requests", idArg: "p_request", change: "change",
    effect: "Withdraws the approval request named as the subject, so it is never granted.",
    undo: "The record changes in place: a withdrawn request is not granted later, and a new request is raised; the GOD record keeps the fingerprint of what was there before." },
} as const satisfies Record<string, GodOperation>;
export type GodOperationName = keyof typeof GOD_OPERATIONS;
/** The used-act operations of the act path (revision v0.30, R7; spec REQ-GOD-11): approve_god_act and create_direction_token are
 *  no declared operations, and god_run_operation runs nothing for them (`fn` null, as for run_job). A holder proposes an act of one
 *  of them, its approver approves it in a browser session, and the call then names it (`p_god_act`) and uses it once. The subject
 *  of approve_god_act is the act to approve; that of create_direction_token is the token's person, with the digest of the
 *  person, the operation and the expiry (`p_expires_at`, the only argument). The database's god_used_act_operations() is tested
 *  equal. */
export const GOD_USED_ACT_OPERATIONS = {
  approve_god_act: { fn: null, subjectKind: "god_acts", idArg: null, change: "none",
    effect: "Lets the holder approve the GOD act named as the subject once, with a credential, outside a signed-in browser session. The holder uses this act within fifteen minutes of its approval.",
    undo: "It is not undone by this act: the approval it lets through applies the act named as the subject, and that act's own entry stays." },
  create_direction_token: { fn: null, subjectKind: "users", idArg: null, change: "none",
    effect: "Lets the holder named as the subject make one direction token with the expiry below. The rule codes below name what the act lets through: a credential, an expiry past 90 days, or both. The holder uses this act within fifteen minutes of its approval.",
    undo: "It is not undone by this act: the token is revoked on the Organization screen, or it lapses at its expiry." },
} as const satisfies Record<string, GodOperation>;
/** The read each draft_versions row of a queuing act's material adds to its operation_input (god_operation_input with the subject,
 *  migration god_change_delete): its argument name and its kind, so the statement's "What it depends on" names each row. */
export const QUEUE_INFERENCE_MATERIAL_READ = { arg: "material", kind: "draft_versions" } as const;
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
  keeps: "One entry naming this act, the rules it sets aside, the approver, the holder (for an agent, also the holder who granted it the role), the time, the subject by its fingerprint, and this statement with its fingerprint. It keeps no copy of the content.",
  keepsBefore: "The entry also keeps the fingerprint of what was there before, and says that the act deleted the content.",
  noDependents: "No other record depends on it.",
  dependents: "Also deleted, each named with its fingerprint:",
  stays: "What stays: copies already outside the database stay as they are, the backups made before, the mirror of stored files and the exports made before.",
  journalStays: "The chained copy of this decision in the decision journal stays.",
  keptFiles: "Kept, because another record still names it, each file with the records that keep it:",
  // revision v0.29 (T-GOD03-05): the claim filter is the rule inference:identity_unattested, which the act names, so the agent's
  // connector may claim the job. Only the act of an agent or service identity carries this sentence (god_statement)
  queueUnattested: "The job needs an attested workstation. No attestation covers an agent. This act names inference:identity_unattested, so the agent's own connector may claim the job. The job then runs with no attestation.",
  approverPerson: "The holder approves it, in their own session.",
  approverDirected: "The person directing this agent's session approves it, in their own signed-in session.",
  /** Then " That person: " and the name of the approver of record (god_unattended_grant; revision v0.44, T-GOD02-10). */
  approverUnattended: "No person directs this session: the approver of record of this agent's override right approves it through the standing statement approved at the grant, and it applies at once.",
} as const;
/** Each record kind the statement may name (its fourth part's "Records:" line), in plain words (REQ-GOD-04; review round 6, L4):
 *  every kind a GOD act may name as its subject (a table of schema public with a primary key of any type; T-GOD03-04) and every
 *  kind god_dependents may list (a kind whose single-column foreign key names a column of one of those, the stored files, and a
 *  kind whose foreign key names the files).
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
  god_acts: "GOD acts",   // T-GOD03-03 (DEC-430): another act's row is a subject
  god_direction_tokens: "direction tokens",
  god_holders: "GOD holdings",
  handoffs: "handoffs for a coding agent",
  independent_reviews: "independent reviews",
  inference_jobs: "AI jobs",
  installation: "the installation",
  installation_decisions: "installation decisions",
  installation_settings: "installation settings",
  journal: "the decision journal",
  lessons: "lessons",
  maintenance_windows: "maintenance windows",
  memberships: "project memberships",
  mirror_parity_runs: "mirror comparison runs",
  module_core_writers: "declared writers of module records",
  module_events: "module record events",
  module_record_kinds: "record kinds of modules",
  module_switches: "module switches",
  update_check_switches: "switches of the update check",
  update_check_state: "result of the update check",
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
  pairing_failures: "failed workstation pairing attempts",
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
  // the runner contract (migration runners; T-RUN01-01)
  runner_allowances: "spending allowances of runners",
  runner_spend: "spending reports of runners",
  runner_spend_refused: "refused spending reports of runners",
  runners: "runners",
  sent_notices: "sent notices",
  separation_settings: "separation settings",
  service_credentials: "agent credentials",
  paired_credentials: "paired credentials",
  pairing_authorizations: "approved pairings",
  mcp_clients: "registered MCP clients",
  approval_requests: "approval requests",
  improvement_notes: "module-improvement notes",
  object_line_digests: "line fingerprints of stored files",
  request_grants: "grants and declines of approval requests",
  service_identities: "agent identities",
  service_identity_answerable_changes: "changes of an agent's answerable person",
  shell_handovers: "sign-in handovers",
  submission_declarations: "delivered version declarations",
  submission_reviews: "delivered version reviews",
  submission_runs: "runs named by delivered versions",
  submissions: "delivered versions",
  users: "people and agents",
  work_items: "work items",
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
  words: "The words of this grant's standing statement: ",
} as const;

/** The record kinds no GOD act names as its subject, so no GOD change, GOD delete or statement names them (migration 0148; state
 *  audit of T-GOD02-08, L-4): the GOD record (REQ-GOD-06) and the four kinds of the entitlement (REQ-ENT-04, ADR-018 point 5).
 *  Equal to the list in the database's god_kind_named() of migration 0198
 *  (tests/god_declaration.test.ts, tests/god_acts.test.ts). Under revision v0.29 (DEC-430; T-GOD03-03) another act's row and a
 *  direction token are subjects. The rows that ADR-016 point 4 keeps out of a GOD change or delete refuse in their own triggers:
 *  the pending owner recovery's columns of installation_settings and the decisions of the owner's role (recovery_cancel_not_owner), a
 *  token's created_at (token_created_fixed) and the row of the act being applied. Under T-GOD03-04 an act names a row by its table
 *  and its primary key, of any type: a key of one column by its value, a key of more columns by one canonical JSON object of those
 *  columns. So every other table of schema public is a subject, the journal and the kinds keyed by user_id included, except the
 *  installation id, the release's entitlement keys, the accepted entitlement files and the history of S's switch of the entitlement
 *  fetch (REQ-ENT-04, ADR-018 point 5, REQ-UPD-02; migrations 0175 and 0198, T-ENT01-01 and -03). */
export const GOD_KINDS_NEVER_NAMED = ["god_record", "installation", "entitlement_signers", "entitlement_files",
  "entitlement_fetch_switches"] as const;
/** The state of an agent or service identity's credential (REQ-GOD-02; state audit of T-GOD02-08, L-6), in the order the database's
 *  service_credential_state() decides them: retired (its identity is retired); ended (rotated out, or the kind of its account is person); expired; else usable. Only a
 *  usable credential signs in (resolve_service_credential). Each with its plain words for the Organization screen. */
export const SERVICE_CREDENTIAL_STATES = {
  retired: "not usable: the identity is retired",
  ended: "ended",
  expired: "expired: rotate it to give the agent a new one",
  usable: "usable",
} as const;
export type ServiceCredentialState = keyof typeof SERVICE_CREDENTIAL_STATES;
export const isServiceCredentialState = (s: unknown): s is ServiceCredentialState => typeof s === "string" && Object.hasOwn(SERVICE_CREDENTIAL_STATES, s);
/** The prefix of a direction token (REQ-GOD-09), made and hashed on the server (domain/godActs.ts). */
export const DIRECTION_TOKEN_PREFIX = "cyos_dir_";
/** A direction token's states (REQ-GOD-09; revision v0.26.8, DEC-414), in the order the database's direction_token_state() decides
 *  them: revoked; expired (its expiry counted as at most DIRECTION_TOKEN_MAX_DAYS after it was made); not_directable (its person is
 *  no longer admitted, or is neither the identity's answerable person nor the organization owner, or the identity is retired: audit
 *  L-5, T-GOD02-08; DEC-434; or the identity runs unattended, so no person directs it: 0272); else valid. Each with its plain
 *  words for the screens. Only a valid token lets an act be proposed or approved. */
export const DIRECTION_TOKEN_STATES = {
  revoked: "revoked",
  expired: "expired",
  not_directable: "no longer valid: its person may no longer direct the agent",
  valid: "valid",
} as const;
export type DirectionTokenState = keyof typeof DIRECTION_TOKEN_STATES;
export const isDirectionTokenState = (s: unknown): s is DirectionTokenState => typeof s === "string" && Object.hasOwn(DIRECTION_TOKEN_STATES, s);
/** A token's state in plain words; an unknown state as the server wrote it. Here, not in the client module DirectionTokens, so a
 *  server page can call it (N2: a server page gets only a reference for a client module's function). */
export const tokenStateText = (s: string) => (isDirectionTokenState(s) ? DIRECTION_TOKEN_STATES[s] : s);
/** The one GOD code whose refusal carries the token's state in its fixed detail (propose_god_act, approve_god_act): errors.ts reads
 *  the state only for this code (review of 7977ca3a9, L-1). */
export const carriesTokenState = (code: string): boolean => code === "direction_missing";
/** The longest a direction token lasts, from when it is made (revision v0.26.8): the database's direction_token_expiry(). */
export const DIRECTION_TOKEN_MAX_DAYS = 90;
/** The columns a correction of a GOD record entry may carry (REQ-GOD-06; revision v0.26.8): the database's correct_god_entry takes
 *  only these. A correction cannot clear a column. */
export const GOD_CORRECTION_FIELDS = ["holder_id", "holder_kind", "granter_id", "operation", "rule_codes", "subject_kind", "subject_id",
  "subject_sha256", "before_sha256"] as const;
export type GodCorrectionField = (typeof GOD_CORRECTION_FIELDS)[number];

/** The subject of an operation that creates a record in no other record (create_project, the installation's settings): the kind
 *  `installation`, the one kind in GOD_RECORD_KIND_NAMES that names no table, with this fixed id (revision v0.26.5, DEC-385 S2).
 *  It is looked up in no table: its digest is that of the act's operation_input, the statement names it as "the installation" with
 *  no id printed, and the entry records no subject id. */
export const GOD_INSTALLATION_KIND = "installation";
export const GOD_INSTALLATION_ID = "00000000-0000-0000-0000-000000000000";
export const GOD_INSTALLATION_NAME = GOD_RECORD_KIND_NAMES.installation;
/** The statement's subject line for the installation and for a job route, and the line listing the records an operation's effect
 *  depends on (DEC-385 S2; ADR-016 point 1a), each followed by values the statement screen shows only inside expandable detail. */
export const GOD_STATEMENT_SUBJECT_TEXT = {
  installation: "Subject: the installation, fingerprint ",
  jobRoute: "Subject: the scheduled job ",
  reads: "What it depends on, each named with its fingerprint:",
  jobRecords: "those the scheduled job writes, as said above",
} as const;

/** The job routes a run_job act names as its subject, by path (ADR-016 point 1a; revision v0.26.2): what a run does, in plain
 *  words, which the statement says from this declared text, and whether the gate makes a maintenance check before the act is used
 *  (DEC-386, DEC-387: export, inference, mirror and notices keep their 503 during a window, a run_job act left unused; the three
 *  check routes make none, so use_god_act's window check governs them, and they run during a window only under an act naming
 *  core:maintenance). Equal to the database's god_job_routes() (tests/god_declaration.test.ts). A run cannot be undone. */
export const GOD_JOB_ROUTES = {
  "/api/v1/cron/export": { maintenance: true,
    effect: "Writes the installation's scheduled logical export to the export store, kept as an export run; nothing in the records changes but the run's row." },
  "/api/v1/cron/inference": { maintenance: true,
    effect: "Sends the queued cloud AI requests that are due to their providers, at the providers' cost to the installation, and stores their results." },
  "/api/v1/cron/mirror": { maintenance: true,
    effect: "Copies the stored files not yet mirrored to the mirror store and compares the two, kept as a mirror comparison run." },
  "/api/v1/cron/notices": { maintenance: true,
    effect: "Sends the email notices that are due to the people they name." },
  "/api/v1/cron/update-check": { maintenance: true,
    effect: "Asks the release feed for the newest release when the update check is on, and stores the result of the check." },
  "/api/v1/ops/health-check": { maintenance: false,
    effect: "Checks the installation's health and sends an alert for each check that fails or a window left open." },
  "/api/v1/ops/journal-check": { maintenance: false,
    effect: "Checks the decision journal's chain against its kept heads and sends an alert if it is broken." },
  "/api/v1/ops/god-check": { maintenance: false,
    effect: "Checks the GOD record's chain and its kept exports and sends an alert if either is broken." },
} as const satisfies Record<string, { maintenance: boolean; effect: string }>;
export type GodJobRoute = keyof typeof GOD_JOB_ROUTES;
export const isGodJobRoute = (p: unknown): p is GodJobRoute => typeof p === "string" && Object.hasOwn(GOD_JOB_ROUTES, p);
/** The plain name of the subject kind run_job names, which is no record kind: the GOD record screen names it in these words. */
export const GOD_JOB_ROUTE_KIND = "job_route";
export const GOD_JOB_ROUTE_NAME = "a scheduled job";

/** The functions granted to service_role that a route calls and no GOD act runs (revision v0.26.5, DEC-385 S2; T-GOD02-04a). Each
 *  category says why, as the row lists them:
 *  - `act`: the act functions and create_direction_token.
 *  - the read-only functions.
 *  - the sign-in functions. Each acts only for the person who signs in.
 *  - the functions that take no actor: pair_device, cloud_claim, cloud_fail, cloud_result, record_object_mirror, record_object_lines and
 *    register_mcp_client (a client registers before a person signs in; it gives no access; T-CH01-05). The key module
 *    declares its two in keys.ts, as KEY_FUNCTIONS_WITHOUT_ACTOR. Thus only the key module and the sender name its secret function
 *    (REQ-KEY-08).
 *  - the connector functions, the device-token and the p_actor overloads alike.
 *  - the credential lookups and the pairing redemption (T-CH01-01). resolve_paired_credential and redeem_pairing_code take no
 *    actor, so no act runs them, and no act sets aside their refusals at the call. The rules that their codes carry are reached
 *    by declared operations: admit_user, approve_pairing and a change of installation_settings (revision v0.30, R8; plan
 *    section 24a).
 *  - the functions that only the job routes call.
 *  - the reads of the approval inbox (T-AGT01-02).
 *  - the reads, the preview and the send of the module-improvement notes (T-NOTE01-01). No GOD act sends a note
 *    (REQ-GOD-05, REQ-CH-06; revision v0.43, DEC-578). The trigger improvement_notes_send_fixed also refuses a GOD act that marks a
 *    note as sent.
 *  - the parts of the complete archive (T-ENT01-07). export_project_archive is the operation. The others read for the
 *    same people, decide the channel, and record that the file was saved.
 *  tests/god_declaration.test.ts fails on a called function that is in neither GOD_OPERATIONS nor this list (with keys.ts
 *  KEY_FUNCTIONS_WITHOUT_ACTOR). It also fails on a function in both. */
export const GOD_OUTSIDE_OPERATIONS = {
  act: ["propose_god_act", "approve_god_act", "cancel_god_act", "use_god_act", "use_god_read_act", "create_direction_token"],
  read: ["adapter_config", "allowance_sum", "attestation_listing", "bootstrap_load_view", "bootstrap_provenance_of", "bootstrap_provenances_of", "canonical_sha256", "capability_view",
    "cloud_queued_jobs", "coverage_inventory", "current_attestation", "current_question", "delivery_view", "device_token_valid", "draft_view",
    "evidence_reviewer_history", "export_god_record", "export_snapshot", "god_act_view", "god_entries_for_project", "god_reads_record", "god_record_check",
    "god_record_view", "god_subject_digest", "handoff_files", "handoff_source", "inference_job_view", "is_current_approver",
    "is_current_evidence_reviewer", "is_admitted", "is_current_god", "is_current_member", "is_org_admin", "maintenance_guard", "maintenance_view",
    "member_keys_offered", "mirror_objects", "mirror_parity_last", "module_state", "module_status", "my_direction_tokens", "my_paired_credentials", "my_projects", "my_provider_keys_view",
    "notice_mail_settings", "notice_setting_view", "ops_freshness", "ops_god_unattended", "ops_request_hash", "ops_schema_migration", "org_admin_view", "owner_recovery_view", "package_deliveries",
    "package_handoffs", "package_view", "paired_credentials_admin_view", "paired_credential_id", "pairing_code_matches", "profile_catalog_view", "project_adapters", "project_admin_view", "project_drafts",
    "project_profiles_view", "project_projection_sources", "project_team_case", "project_team_statement", "project_view",
    "projection_files", "projection_source", "provider_keys_admin_view", "recovery_imports_view", "replay",
    "resume_view", "revision_projections", "revision_view", "run_candidates", "separation_view", "staged_attachment",
    "trace_label_names", "trace_revision", "verify_handoff",
    // the runner contract's reads and the API reader's write check (T-RUN01-01)
    "runners_view", "work_items_view", "work_item_view", "runner_write_check",
    // My workstation: whether the person has an open pairing code
    "has_open_pairing_code",
    // S's switch of remote MCP and one registered client (T-CH01-05)
    "remote_mcp_state", "mcp_client",
    // whether the caller of the tool list is a current agent account (T-CH01-05; ADR-017 point 7)
    "agent_account_current",
    // the update check's switch and result (T-ENT01-04)
    "update_check_switch", "update_check_view"],
  signIn: ["first_owner", "recover_owner", "shell_handover_issue", "shell_handover_take"],
  noActor: ["pair_device", "cloud_claim", "cloud_fail", "cloud_result", "record_object_mirror", "record_object_lines", "register_mcp_client"],
  connector: ["connector_claim", "connector_renew", "connector_result", "connector_fail"],
  credential: ["resolve_service_credential", "resolve_paired_credential", "redeem_pairing_code"],
  job: ["god_notice_people", "notice_people", "record_export_run", "record_god_notice", "record_mail_state", "record_mirror_parity", "record_notice_reach", "record_update_check"],
  // the approval inbox's reads (ADR-019 points 2 and 3; T-AGT01-02). Its four functions that change a request are operations, and
  // their guards ask god_set_aside (revision v0.29, Q32 A, DEC-507: agt01-inbox-setaside settled; T-GOD03-02)
  inbox: ["requests_view", "request_view", "requests_waiting"],
  notes: ["notes_view", "note_view", "note_preview", "note_content_lines", "send_notes"],
  // the entitlement (REQ-ENT-04; ADR-018 points 3 to 6; T-ENT01-01 and -03): the vendor's licence term, outside a GOD act. The
  // installer and the fetch job install a file; the Modules tab reads it; S alone turns the fetch on or off, in the session only
  entitlement: ["install_entitlement", "installation_id", "current_entitlement", "entitlement_state", "entitlement_view",
    "entitlement_notice", "entitlement_fetch_state", "set_entitlement_fetch",
    // the export after the end (T-ENT01-06; REQ-ENT-05): the decision, and the list of the Modules tab
    "owner_export_after_end", "projects_for_final_export"],
  // the parts of the complete archive (T-ENT01-07): its next pages, the paths of its files for the check of the store, the channel rule of
  // the owner's export after the end (DEC-618), and the record of a saved file
  archive: ["archive_object_paths", "export_archive_page", "final_export_needs_session", "record_archive_saved"],
} as const satisfies Record<string, readonly string[]>;

/** The declared exceptions to god_set_aside, by function. tests/god_declaration.test.ts lists them.
 *  - The job routes' gate and pair_device (revision v0.26.2, ADR-016 point 1a; DEC-368; T-GOD02-04a). Each uses an applied act
 *    once, by use_god_act, and never calls god_set_aside, since a job and a redemption run outside the transaction that applied the
 *    act.
 *  - The request reader's runner check (revision v0.30, R6; spec REQ-GOD-11, AC-89; plan row 89; ADR-019 "GOD and these rules"):
 *    runner_write_check, which runnerWriteGuard in _lib.ts calls. It asks nothing and uses no act. A GOD act reaches its refusals
 *    by changing the state that they read: the runner's state by a declared operation (clear_runner_stop, set_runner, the grant
 *    of a spending request), and the shared budget by a GOD change of org_policy (T-GOD03-04). */
export const GOD_DECLARED_EXCEPTIONS = {
  jobGate: "app/src/app/api/_jobGate.ts",
  pair_device: "pair_device",
  runnerCheck: "runner_write_check",
} as const;
