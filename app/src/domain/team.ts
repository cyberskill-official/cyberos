// Review rules by team size, declared once (spec §23 REQ-TEAM-10, DEC-248; ADR-013): the cases, the label fields and texts, and
// the refusal codes with their plain sentence and who clears each. The database derives the case (team_case, project_team_case,
// migration 0122) and raises `[team:<code>]`; tests/team_declaration.test.ts holds the two sides equal.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

/** The case of a package (REQ-TEAM-01): one counted person, two, or full separation (three or more, or the setting on). */
export const TEAM_CASES = ["one", "two", "full"] as const;
export type TeamCase = (typeof TEAM_CASES)[number];
export const CASE_TEXT: Record<TeamCase, string> = { one: "One person", two: "Two people", full: "Full separation" };

/** What team_case and project_team_case answer (ADR-013 point 1). */
export type TeamCaseView = { case: TeamCase; counted: string[]; full_separation_required: boolean };

/** The label a gate verdict records (REQ-TEAM-06; ADR-013 point 6): the fields of `decisions.team_label`. */
export const TEAM_LABEL_FIELDS = ["case", "counted", "full_separation_required", "independent_review_id", "assessed_by", "reviewed_by"] as const;
export type TeamLabel = { case: TeamCase; counted: string[]; full_separation_required: boolean; independent_review_id: string | null; assessed_by: string[]; reviewed_by: string[] };

/** The label texts (REQ-TEAM-06): what happened, never an override. A full-separation verdict shows nothing new. */
export const LABEL_TEXT = {
  one: "One person: no second person reviewed",
  oneByReview: (identity: string) => `independent review by ${identity}`,
  oneByOverride: "a rule override of the review by another member stood in",
  twoAssessed: (name: string) => `Two people: assessed by ${name}`,
  twoReviewed: (name: string) => `Two people: reviewed by ${name}`,
  alsoReviewed: (name: string) => `reviewed by ${name}`,
} as const;

/** The refusal codes (REQ-TEAM-10), each with its plain sentence and who clears it (REQ-TEAM-09). The database raises
 *  `[team:<code>] <sentence>`, the sentence first and equal (tests/team_declaration.test.ts); where a code has a second clearing
 *  variant, the database writes that variant's text after the sentence and teamClears reads it back. */
export const TEAM_CODES = {
  independent_review_missing: { sentence: "No independent review of this exact subject is recorded.",
    clears: "The approver records an independent review of it, or a rule-override holder records an override of the review by another member on it." },
  independent_review_subject: { sentence: "The independent review does not name this subject's current fingerprint.",
    clears: "The approver records an independent review of the subject as it is now." },
  independent_review_incomplete: { sentence: "Every field of an independent review must be filled, with a report you uploaded and verified for this project.",
    clears: "The approver fills every field and attaches a verified report that they uploaded." },
  independent_review_names_actor: { sentence: "The independent reviewer's identity names you; an independent review is by someone else.",
    clears: "The approver records the review of another reviewer, agent or person." },
  not_one_person_case: { sentence: "This is only for a package whose case is one person.",
    clears: "Nobody: the package's case follows the people counted for it, and its usual review rules apply." },
  other_person_not_member: { sentence: "The other counted person must review this subject, and they are not a current member.",
    clears: "The approver adds them as a member again, or a rule-override holder records an override of the review by another member.",
    // the variant the database writes when the person's admission was ended: the organization owner acts first (REQ-TEAM-03, DEC-314 Q6)
    clearsNotAdmitted: "The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member." },
  no_evidence_reviewer: { sentence: "No evidence reviewer is designated for this project.",
    clears: "The organization owner designates a current member other than the approver as the evidence reviewer." },
  assessor_not_allowed: { sentence: "The case of this package does not allow this person to record its assessments.",
    clears: "The person the case names records the assessment: the approver for one person, the evidence reviewer otherwise." },
  proof_not_allowed: { sentence: "The case of this package does not allow this person to record the regeneration proof.",
    clears: "The person the case names records the proof: the approver for one person, the evidence reviewer otherwise." },
  removal_lowers_case: { sentence: "This removal would lower the case the project's current members make.",
    clears: "The organization owner removes the member from the Organization screen." },
  not_owner: { sentence: "Only the organization owner may do this: turn \"Require full separation\" on or off, or remove a member from the Organization screen.",
    clears: "The organization owner, on the Organization screen." },
} as const satisfies Record<string, { sentence: string; clears: string; clearsNotAdmitted?: string }>;
export type TeamCode = keyof typeof TEAM_CODES;
export const isTeamCode = (c: unknown): c is TeamCode => typeof c === "string" && Object.hasOwn(TEAM_CODES, c);
/** Who clears a refusal: the variant the database's message names, else the code's own (other_person_not_member, M-3). */
export function teamClears(code: TeamCode, message?: string): string {
  const c: { clears: string; clearsNotAdmitted?: string } = TEAM_CODES[code];
  return c.clearsNotAdmitted && message?.includes(c.clearsNotAdmitted) ? c.clearsNotAdmitted : c.clears;
}

/** A recorded proof Gate 2 does not count (delivery_view uncounted_proof, 0133): the sentence, and the reason by
 *  generation_proof_assessor_ok's check that refuses it (no reason when another check does). */
export const UNCOUNTED_PROOF_TEXT = {
  lead: "recorded, but it does not count at delivery acceptance (Gate 2), so the regeneration has no independent assessment",
  reasons: {
    submitter: "its recorder submitted this version",
    declared: "its recorder is a declared human of this version",
    approver: "its recorder is now the project approver",
  },
} as const;
export type UncountedProofReason = keyof typeof UNCOUNTED_PROOF_TEXT.reasons;

/** Full separation: the present evidence reviewer cannot record a proof that counts (delivery_view reviewer_refusal, 0267; AC-61), by the
 *  reason proof_person_refusal gives. The page says it to each reader, before the acceptance is refused. */
export const REVIEWER_REFUSAL_TEXT = {
  lead: "Another evidence reviewer must record the proof of this run. A proof by the present evidence reviewer does not count at delivery acceptance (Gate 2):",
  reasons: {
    submitter: "this person submitted this version",
    declared: "this person is a declared human of this version",
    approver: "this person is the project approver",
    creator: "this person recorded the run",
  },
  way: "The organization owner designates the evidence reviewer.",
} as const;
export type ReviewerRefusal = keyof typeof REVIEWER_REFUSAL_TEXT.reasons;

/** "Require full separation" (REQ-TEAM-07): what turning it on does, said beside the control. */
export const SEPARATION_STATEMENT = "When on, every project uses the full-separation rules whatever its size: a gate needing one rule override passes with it, a project of fewer than three people cannot pass a gate that needs two, and a one-person project cannot pass delivery acceptance (Gate 2). It governs verdicts recorded after the change; a recorded verdict keeps its label.";

export type SeparationView = { required: boolean; history: Array<{ required: boolean; effective_from: string; set_by: string }> };

/** The organization owner turns the setting on or off (set_full_separation, migration 0122; the authority is there, this module carries none). */
export async function setFullSeparation(db: SupabaseClient, a: { required: unknown; actorId: string; requestId: string }) {
  if (typeof a.required !== "boolean") throw new DomainError("UNPROCESSABLE", "required must be a boolean");
  const { data, error } = await db.rpc("set_full_separation", { p_required: a.required, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "set" | "unchanged"; required: boolean; effective_from?: string };
}

/** The statement of the case the current members make (REQ-TEAM-09; project_team_statement and org_admin_view, migration 0129). */
export type HigherPackage = { package_id: string; title?: string; case: TeamCase; former_members: number; declared_non_members: number };
export type TeamStatementView = { counted: number; case: TeamCase; full_separation_required: boolean; approver?: string | null;
  evidence_reviewer?: string | null; packages: HigherPackage[] };

/** Whether a project needs an evidence reviewer, from the server's statement of who counts (org_admin_view's team): the one function
 *  that the Organization screen and the first-run setup call to decide it (DEC-248 clause 2; W1R-F1, DEC-349). The first-run line
 *  about the project's case reads project_team_case only, and does not decide the need (w1r-review-lows L1). "not-needed": one person counts, the case is one and no package counts more
 *  (the approver assesses, an independent review before each gate); "second-person": one person counts but full separation is
 *  required or a package still counts more, and a reviewer must be a current member other than the approver; "designate": two or
 *  more count and none is designated; "designated": one is; "unknown": the statement could not be read, so nothing is claimed. */
export type ReviewerNeed = "designated" | "not-needed" | "second-person" | "designate" | "unknown";
export function reviewerNeed(t: { counted: number; case: string; full_separation_required: boolean; packages: unknown[] } | null | undefined,
  hasReviewer: boolean): ReviewerNeed {
  if (hasReviewer) return "designated";
  if (!t) return "unknown";
  if (t.counted >= 2) return "designate";
  return t.case === "one" && !t.full_separation_required && t.packages.length === 0 ? "not-needed" : "second-person";
}

/** Its words: how many count, the case, what each gate needs and from whom (REQ-TEAM-09), and why a package's case is higher. */
export const STATEMENT_TEXT = {
  counted: (n: number) => `${n} ${n === 1 ? "person counts" : "people count"} on this project now`,
  one: "You approve and accept your own work. Before each gate, attach an independent review of the exact revision or delivery version. Every verdict says that no second person reviewed.",
  // the same rule said to a viewer who is not the approver, such as the organization owner on the Organization screen (W1R-F1)
  oneOther: (approver: string) => `${approver} approves and accepts their own work. Before each gate they attach an independent review of the exact revision or delivery version. Every verdict says that no second person reviewed.`,
  two: (approver: string, reviewer: string | null) =>
    `When the approver (${approver}) contributed to a revision or a delivery version, the other person reviews it before the gate. `
    + (reviewer ? `The evidence reviewer (${reviewer}) records the assessments and regeneration proofs, also of what they contributed, submitted or ran; ` : "No evidence reviewer is designated: the organization owner designates one, and until then delivery acceptance (Gate 2) is blocked; ")
    + "the approver never assesses.",
  full: "Roles are separated: the approver decides each gate; another member reviews work the approver contributed to; the evidence reviewer, never the approver, a declared contributor, the submitter or the run's creator, records the assessments and regeneration proofs.",
  required: "The organization owner requires full separation: every project uses the full-separation rules whatever its size.",
  higherIntro: "These packages keep a higher case, because people who left or people declared on them still count for them:",
  reason: (former: number, declared: number) => [former ? `${former} former member${former === 1 ? "" : "s"}` : "", declared ? `${declared} declared non-member${declared === 1 ? "" : "s"}` : ""]
    .filter(Boolean).join(" and ") + (former + declared === 1 ? " still counts" : " still count"),
} as const;
