// Admission, project creation, approver appointment, membership (spec §2 matrix; REQ-ACC-02..04; AC-03).
// Every write is a transition function; this module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { GOD_CORE_CODES } from "./god";
import { entitlementStatement } from "./entitlement";
import { MODULES, hiddenWhy, type ModuleStates } from "./modules";
import { ADMISSION_ENDED } from "@/ui/steps";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requireUuid(v: unknown, name: string): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new DomainError("UNPROCESSABLE", `${name} must be a UUID`);
  return v;
}
export function requireText(v: unknown, name: string, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new DomainError("UNPROCESSABLE", `${name} must be non-empty text (≤ ${max})`);
  return v.trim();
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export const admitUser = (db: SupabaseClient, a: { userId: string; email: string; actorId: string; requestId: string }) =>
  call<{ status: "admitted"; user_id: string }>(db, "admit_user", { p_user: a.userId, p_email: a.email, p_actor: a.actorId, p_request_id: a.requestId });

// First owner without SQL (REQ-DIST-07, AC-DIST-08; ADR-009 Decision 4; migration 0094): called by the sign-in callback as the
// service role. Admits the configured email's first verified sign-in as S while the installation has none, recording the decision;
// every other call is refused with a reason and records nothing.
// A refusal answers its code as `reason` (T-GOD02-04c, DEC-403): who may become S is a cause of god:not_owner, named in `cause`;
// a missing configuration or user row is a fact, declared not a rule. firstOwnerRefusal reads the screen's key from them.
export type FirstOwnerRefusal = "closed" | "not-configured" | "misconfigured" | "not-a-person" | "unverified" | "other-identity" | "other-email" | "no-user-row";
export type FirstOwnerResult =
  | { status: "admitted"; user_id: string; decision_id: string; method: "first-owner"; decided_at: string }
  | { status: "refused"; reason: "god:not_owner"; cause: "closed" | "not-a-person" | "unverified" | "other-identity" | "other-email" }
  | { status: "refused"; reason: "core:owner_email_not_configured" | "core:owner_email_misconfigured" | "core:user_row_missing" };
const FIRST_OWNER_FACTS = { "core:owner_email_not_configured": "not-configured", "core:owner_email_misconfigured": "misconfigured",
  "core:user_row_missing": "no-user-row" } as const satisfies Record<string, FirstOwnerRefusal>;
/** The screen's key of a first-owner refusal (Shell.tsx FIRST_OWNER_REFUSALS): the cause of god:not_owner, else the fact's key. */
export const firstOwnerRefusal = (r: Extract<FirstOwnerResult, { status: "refused" }>): FirstOwnerRefusal =>
  r.reason === "god:not_owner" ? r.cause : FIRST_OWNER_FACTS[r.reason];
/** `configuredEmail` is the installation configuration's FIRST_OWNER_EMAIL (config/installation.ts), or null when it is not set. */
export const firstOwner = (db: SupabaseClient, a: { userId: string; requestId: string; configuredEmail: string | null }) =>
  call<FirstOwnerResult>(db, "first_owner", { p_actor: a.userId, p_request_id: a.requestId, p_configured_email: a.configuredEmail });

/** The methods of an installation decision, declared once (DEC-248 (1)): pinned to installation_decisions_method_check in
 *  tests/value_sets.test.ts. owner-recovery-started is the operator's command (no actor user: the operator as named, a reason);
 *  owner-recovery-cancelled is the current S's cancel; owner-recovery-sign-in the named person's recovered sign-in (0111). */
export const INSTALLATION_DECISION_METHODS = ["first-owner", "handover", "owner-recovery-started", "owner-recovery-cancelled", "owner-recovery-sign-in",
  "member-keys-allowed", "member-keys-withdrawn",   // S's permission for member keys per cloud profile (0115, REQ-KEY-02)
  "admission-ended",   // S ends a person's admission (0116, REQ-KEY-09)
  "owner-recovery-address-moved"] as const;   // the recovery moved another row off the named address (revision v0.30, R22; 0203)

// Owner recovery (REQ-DIST-15, AC-65; migration 0111). The operator's installer command records a pending owner recovery; it is
// pending for OWNER_RECOVERY_DAYS from the command (the database computes it from the stored time: owner_recovery_pending) and ends
// when it is replaced by a second command, cancelled by the current S, ended by a handover or used by the named person's verified
// sign-in. No route starts one.
export const OWNER_RECOVERY_DAYS = 7;
/** The pending owner recovery as S's screen reads it: the decision that recorded it (the cancel names it), the email, the times,
 *  and the operator and reason the command recorded (operator-typed text). */
export type OwnerRecoveryView = { pending: false }
  | { pending: true; decision_id: string; email: string; started_at: string; expires_at: string; operator: string; reason: string };
/** The cancel's refusals, each naming its state; the sentence for each is here, the route reads it. */
export const OWNER_RECOVERY_CANCEL_REFUSALS = {
  // anyone but S is raised god:recovery_cancel_not_owner, never set aside, so it is no reason here. Nothing pending
  // and a lapsed recovery are facts; a replaced one is a rule a GOD act may set aside (T-GOD02-04c, DEC-403)
  "core:record_missing": "No owner recovery is pending",
  "core:recovery_lapsed": "The owner recovery has already lapsed; nothing is pending",
  "core:recovery_replaced": "The operator replaced that owner recovery with a new one, which is still pending; check the one shown now and cancel it if you did not expect it",
} as const;
export type OwnerRecoveryCancelRefusal = keyof typeof OWNER_RECOVERY_CANCEL_REFUSALS;
export type OwnerRecoveryCancelResult =
  | { status: "cancelled"; method: "owner-recovery-cancelled"; decision_id: string; decided_at: string }
  | { status: "refused"; reason: OwnerRecoveryCancelRefusal };
/** Cancels the pending owner recovery the screen showed, named by its decision id: another one pending is refused as
 *  `core:recovery_replaced`. */
export const cancelOwnerRecovery = (db: SupabaseClient, a: { actorId: string; decisionId: string; requestId: string }) =>
  call<OwnerRecoveryCancelResult>(db, "cancel_owner_recovery", { p_actor: a.actorId, p_decision_id: a.decisionId, p_request_id: a.requestId });
/** The sign-in callback's recovered sign-in: `nothing` for every sign-in a pending owner recovery does not name, whatever the reason. */
export type RecoverOwnerResult =
  | { status: "moved"; method: "owner-recovery-sign-in"; from_user_id: string | null; to_user_id: string; decision_id: string; decided_at: string }
  | { status: "nothing" };
/** `displayName`: the sign-in callback passes it after its users upsert fails on the unique address (users_email_key). Then, when
 *  the person has no users row, the recovery moves the address off the row that holds it as written, makes the person's row with
 *  this name and records a decision that names the moved row, in its one act (revision v0.30, R22; migration 0203). */
export const recoverOwner = (db: SupabaseClient, a: { userId: string; requestId: string; displayName?: string | null }) =>
  call<RecoverOwnerResult>(db, "recover_owner", { p_actor: a.userId, p_request_id: a.requestId,
    ...(a.displayName !== undefined ? { p_display_name: a.displayName } : {}) });

// Handing over the owner role (REQ-DIST-14, AC-64; migration 0110): the current S names an admitted person who passes the first
// owner's identity checks; one act ends S's row, starts theirs and records the decision. A refusal names its state in `reason`
// and changes nothing; the sentence for each is here, the screen and the route read it.
export const HANDOVER_REFUSALS = {
  // anyone but S is raised god:not_owner, unless a GOD act names it (revision v0.29). Each refusal below is a cause of
  // god:not_owner too (who becomes S; T-GOD02-04c, DEC-403): the answer's reason is god:not_owner and its cause is the key here
  self: "You already hold the organization owner role; choose another person",
  "not-admitted": "That person is not admitted; admit them first",
  "not-a-person": "That account is not a person who signs in (an AI or service identity cannot hold the role)",
  unverified: "That account has no Google sign-in verified for its address; ask them to sign in with Google, then try again",
  "other-email": "That account's address does not match its Google sign-in; ask them to sign in with Google, then try again",
  "other-identity": "That account also has a password or another sign-in method, which the owner's account may not have",
  "already-owner": "That person already holds the organization owner role",
} as const;
export type HandoverRefusal = keyof typeof HANDOVER_REFUSALS;
/** Why a handover made no GOD holding for the outgoing owner: they may not hold GOD (REQ-GOD-01, AC-109). The handover went through.
 *  The check of installation_decisions.no_holding_cause has the same list (tests/god_owner_handover.test.ts). */
export const NO_HOLDING_CAUSES = ["god:holder_not_admitted", "god:identity_retired"] as const;
export type HandoverResult =
  | { status: "moved"; method: "handover"; from_user_id: string; to_user_id: string; decision_id: string; decided_at: string;
      no_holding_cause?: (typeof NO_HOLDING_CAUSES)[number] }
  | { status: "refused"; reason: "god:not_owner"; cause: HandoverRefusal };
export const handOverOrgAdmin = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<HandoverResult>(db, "hand_over_org_admin", { p_to: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const createProject =(db: SupabaseClient, a: { name: string; approverId: string; actorId: string; requestId: string }) =>
  call<{ status: "created"; project_id: string; approver_id: string }>(db, "create_project", { p_name: a.name, p_approver: a.approverId, p_actor: a.actorId, p_request_id: a.requestId });

export const appointApprover = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "appointed" | "unchanged"; project_id: string; approver_id: string; previous_approver_id?: string }>(db, "appoint_approver", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const addMember = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "added" | "unchanged" }>(db, "add_member", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const removeMember = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "removed" | "unchanged" }>(db, "remove_member", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });
/** S removes a member on the project identifier, without membership, a removal that lowers the case included (REQ-TEAM-08, AC-82;
 *  remove_member_by_owner, migration 0124); never the current approver. */
export const removeMemberByOwner = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "removed" | "unchanged"; project_id: string; user_id: string }>(db, "remove_member_by_owner", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

// Evidence reviewer (E) designation — made and changed only by S, with effective-time history (REQ-ACC-07, DEC-073; T-EVID01-05).
export type EvidenceReviewer = { user_id: string; email: string; since: string; designated_by: string } | null;
export const designateEvidenceReviewer = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "designated" | "unchanged"; project_id: string; evidence_reviewer_id: string; previous_evidence_reviewer_id?: string | null }>(db, "designate_evidence_reviewer",
    { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });
export const evidenceReviewerHistory = (db: SupabaseClient, projectId: string, actorId: string) =>
  call<{ current: EvidenceReviewer; history: Array<{ user_id: string; email: string; effective_from: string; effective_to: string | null; designated_by: string; ended_by: string | null }> }>(
    db, "evidence_reviewer_history", { p_project: projectId, p_actor: actorId });

// Ending a person's admission (REQ-KEY-09, DEC-300; migration 0116) is S's recorded act on the People tab. One transaction does all
// of this. It records the decision. It takes the person out of the admitted state. They see the waiting statement at their next
// sign-in. Only S's admit act admits them again. It ends their memberships. It revokes their GOD holding, if they have one. It
// revokes their paired devices. It revokes their paired CLI and MCP credentials (migration 0164). It ends their queued and
// handed-out requests as refused. It removes their AI keys.
// A refusal names its state in `reason`. A refusal changes nothing. The sentence for each refusal is here.
export const ADMISSION_END_REFUSALS = {
  "core:not_owner": GOD_CORE_CODES.not_owner,   // anyone but S (migration 0147, review round 1, M3)
  // each refusal below is a rule a GOD act may set aside (T-GOD02-04c, DEC-398)
  "core:admission_not_current": "That person is not admitted; nothing to end",
  // the organization owner's own admission is raised god:not_owner, unless a GOD act names it (revision v0.29): no reason here
  "core:person_is_approver": "That person is the current approver of a project; appoint a replacement first, so no project is left without one",
  "core:person_is_evidence_reviewer": "That person is the current evidence reviewer of a project; designate a replacement first",
  // revision v0.26.8 (REQ-GOD-02): a core act clears it, so SDD's state does not change the remedy
  "core:person_is_answerable": "That person answers for an agent or service identity that is not retired; give the identity another answerable person, or retire it, first",
} as const;
export type AdmissionEndRefusal = keyof typeof ADMISSION_END_REFUSALS;
/** The refusals cleared by an act of SDD's (appointing an approver, designating an evidence reviewer), refused while SDD is off
 *  (review round 3, L-D), each with that act as its remedy. */
export const ADMISSION_END_SDD_ACTS: Partial<Record<AdmissionEndRefusal, string>> = {
  "core:person_is_approver": "appoint a replacement",
  "core:person_is_evidence_reviewer": "designate a replacement",
};
const SDD = MODULES.find((m) => m.id === "sdd")!;
/** A refusal's text, with one remedy (review round 4, L-1). `states` has SDD's state, as screenStates read it for this request.
 *  An SDD act that clears the refusal is itself refused unless SDD is on. Then the text says first how SDD comes on (hiddenWhy):
 *  - Off: switch SDD on.
 *  - Not entitled: the entitlement's statement. The switch alone is refused then (REQ-ENT-04; ADR-018 point 5).
 *  - Not read: it says so and where to look, and never that SDD is off (review round 10, L2; T-MOD01-08 audit, L-3). */
export function admissionEndMessage(reason: AdmissionEndRefusal, states: ModuleStates): string {
  const act = ADMISSION_END_SDD_ACTS[reason], why = hiddenWhy(states, SDD)?.why;
  if (!act || !why) return ADMISSION_END_REFUSALS[reason];
  const what = ADMISSION_END_REFUSALS[reason].split(";")[0];
  if (why === "off") return `${what}; switch SDD on, on the Organization screen's Modules tab, then ${act}`;
  if (why === "unread") return `${what}; whether SDD is on could not be read; check the Organization screen's Modules tab, then ${act}`;
  return `${what}. ${entitlementStatement(SDD, why).replace(/\.$/, "")}; ${act} after that`;
}
export type AdmissionEndResult =
  | { status: "ended"; user_id: string; decision_id: string; memberships_ended: number; god_revoked: boolean; devices_revoked: number; credentials_revoked: number; requests_ended: number; keys_removed: number }
  | { status: "refused"; reason: AdmissionEndRefusal };
export const endAdmission = (db: SupabaseClient, a: { userId: string; reason: unknown; actorId: string; requestId: string }) =>
  call<AdmissionEndResult>(db, "end_admission", { p_user: a.userId, p_reason: requireText(a.reason, "reason", 1000), p_actor: a.actorId, p_request_id: a.requestId });

// ---------- an ended admission (REC-AUDIT-006 DB1-9, option A) ----------

/** A person who is not admitted is in one of two states (DEC-248 clause 1): waiting (never admitted), or ended (S or a
 *  GOD act ended the admission and nobody admitted the person again). admitted_at is null in both states, so the admission-ended decision tells them
 *  apart. A new admission sets admitted_at, so the person is no longer listed as not admitted at all. */
export type AdmissionEnd = { subject_user: string | null; email: string; decided_at: string };
/** The time of the latest admission end of each person, by user id or by email. */
export function admissionEnds(rows: readonly AdmissionEnd[], key: "subject_user" | "email"): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows) {
    const k = r[key]; const at = new Date(r.decided_at).toISOString();
    if (k && (!m.has(k) || at > m.get(k)!)) m.set(k, at);
  }
  return m;
}
/** S's admission items of My work, each one of a person whose admission ended marked ADMISSION_ENDED (its subject is the
 *  person's email). A failed read (null) marks nothing. */
export function markEndedAdmissions<T extends { subject?: string | null; detail?: string | null }>(items: readonly T[], ends: readonly AdmissionEnd[] | null): T[] {
  const ended = admissionEnds(ends ?? [], "email");
  return items.map((i) => (typeof i.subject === "string" && ended.has(i.subject) ? { ...i, detail: ADMISSION_ENDED } : i));
}
/** Reads the admission-ended decisions, of one person when `subjectUser` is given. Null when the read failed: then no person is
 *  said to be ended, and the screen shows the waiting state as before. */
export async function readAdmissionEnds(db: SupabaseClient, subjectUser?: string): Promise<AdmissionEnd[] | null> {
  let q = db.from("installation_decisions").select("subject_user, email, decided_at").eq("method", "admission-ended");
  if (subjectUser) q = q.eq("subject_user", subjectUser);
  const { data, error } = await q;
  if (error) { console.error("admission ends: read failed:", error.message); return null; }
  return (data ?? []) as AdmissionEnd[];
}
