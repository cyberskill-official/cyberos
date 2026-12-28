// Deliveries and immutable submissions — the result form (T-GUI04-01; spec v0.3 REQ-J05-01, §6, §7; AC-15).
// Submitting records exact references, declarations and evidence; it never modifies approved content or accepts (C-15).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { requireUuid } from "./membership";
import { optionalRationale, requireSha } from "./packages";
import type { StoredResult } from "@/handoff/result";
import { FINDING_RESOLUTIONS, FINDING_SEVERITIES, inSet, type DeclarationRole, type FindingResolution } from "./valueSets";

export type Declaration = { human_id: string; role: DeclarationRole; agent_label: string | null };
export type Evidence = { criterion_id: string; result: StoredResult; summary: string; check_ref?: string | null; object_sha256?: string | null; performer?: string | null; observed_at?: string | null };
export type SubmitInput = { packageId: string; deliveryId: string | null; title: string | null; revisionId: string; revisionSha256: string; outputRef: string;
  outputSha256: string | null; toolLabel: string | null; declarations: Declaration[]; evidence: Evidence[]; note: string | null; actorId: string; requestId: string;
  /** The run manifests that produced the delivered version (DEC-133); the transition checks project and output commit. */
  runs: string[] };

/** Whose turn a blocker is on the stage of a package (StageFacts): the submitter's, with a new version; the person's who assesses;
 *  or, for a blocking finding, the project approver's or the raiser's, who resolve it (REQ-J05-02). */
export type BlockerTurn = "submitter" | "evidence reviewer" | "finding resolver";
/** Every code that acceptance_blockers returns (migration 0267, tested equal; REQ-J05-02, AC-101), with whose turn it is. A blocker is
 *  `[<code>] <sentence>`. A screen decides by the code, never by the sentence: the sentence holds text that people write, and its words
 *  can change. `assess`: the blocker asks for an assessment of a criterion, so the delivery stays in review (REQ-DAY-10).
 *  - The two run codes are the submitter's: a new version of an output with no such run, or of a revision whose tasks include the work,
 *    clears them. The evidence reviewer has no act that does (ux01-05-review-lows).
 *  - `team:no_evidence_reviewer` keeps the delivery in review. Its sentence names the organization owner, who clears it. */
export const ACCEPTANCE_BLOCKERS: Partial<Record<string, { turn: BlockerTurn; assess?: true }>> = {
  "sdd:revision_superseded": { turn: "submitter" },
  "sdd:attribution_missing": { turn: "submitter" },
  "sdd:evidence_missing": { turn: "submitter" },
  "sdd:evidence_not_passing": { turn: "submitter" },
  "sdd:criterion_not_satisfied": { turn: "submitter" },
  "sdd:attachment_not_bound": { turn: "submitter" },
  "sdd:run_outside_revision": { turn: "submitter" },
  "sdd:run_scope_unreadable": { turn: "submitter" },
  "sdd:criterion_not_assessed": { turn: "evidence reviewer", assess: true },
  "sdd:assessed_by_approver": { turn: "evidence reviewer", assess: true },
  "team:assessor_not_allowed": { turn: "evidence reviewer", assess: true },
  "team:no_evidence_reviewer": { turn: "evidence reviewer" },
  "sdd:finding_open": { turn: "finding resolver" },
};
/** The declaration of a blocker, read from the code at its start. A text with no declared code is the evidence reviewer's: a screen
 *  never says "decide" while Gate 2 still refuses. */
export const blockerOf = (blocker: string): { turn: BlockerTurn; assess?: true } => {
  const code = /^\[([a-z]+:[a-z_]+)\] /.exec(blocker)?.[1] ?? "";
  return ACCEPTANCE_BLOCKERS[code] ?? { turn: "evidence reviewer" };
};

const opt = (v: unknown, name: string, max = 500): string | null => {
  if (v == null || v === "") return null;
  if (typeof v !== "string" || v.length > max) throw new DomainError("UNPROCESSABLE", `${name} must be text up to ${max} characters`);
  return v;
};
const arr = (v: unknown, name: string): Record<string, unknown>[] => {
  if (!Array.isArray(v) || v.some((x) => !x || typeof x !== "object" || Array.isArray(x))) throw new DomainError("UNPROCESSABLE", `${name} must be an array of objects`);
  return v as Record<string, unknown>[];
};

/** Evidence items: shape only, plus an ISO 8601 observation time when one is given (a malformed time is a domain 422, not a
 *  database cast error; REC-AUDIT-004 F-050). Whether performer and time are required is the transition's rule (0052). */
function evidenceItems(v: unknown): Evidence[] {
  const items = arr(v, "evidence");
  for (const e of items) {
    const t = e.observed_at;
    if (t == null || t === "") { e.observed_at = null; continue; }
    if (typeof t !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(t) || Number.isNaN(Date.parse(t)))
      throw new DomainError("UNPROCESSABLE", "observed_at must be an ISO 8601 time with a time zone, e.g. 2026-10-12T09:30:00Z");
  }
  return items as unknown as Evidence[];
}

/** Named runs: absent means none; otherwise up to 100 run manifest ids. */
function runIds(v: unknown): string[] {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > 100) throw new DomainError("UNPROCESSABLE", "runs must be an array of up to 100 run manifest ids");
  return v.map((x, i) => requireUuid(x, `runs[${i}]`));
}

/** Validates the request body shape; the transition function checks authority, references, declarations and evidence. */
export function parseSubmission(b: Record<string, unknown>, packageId: string, actorId: string): SubmitInput {
  const outputRef = opt(b.outputRef, "outputRef", 300);
  if (!outputRef || !outputRef.trim()) throw new DomainError("UNPROCESSABLE", "outputRef (the delivered version, e.g. a commit id) is required");
  return {
    packageId, actorId,
    deliveryId: b.deliveryId == null || b.deliveryId === "" ? null : requireUuid(b.deliveryId, "deliveryId"),
    title: opt(b.title, "title", 200),
    revisionId: requireUuid(b.revisionId, "revisionId"),
    revisionSha256: requireSha(b.revisionSha256, "revisionSha256"),
    outputRef,
    outputSha256: b.outputSha256 == null || b.outputSha256 === "" ? null : requireSha(b.outputSha256, "outputSha256"),
    toolLabel: opt(b.toolLabel, "toolLabel", 200),
    declarations: arr(b.declarations, "declarations") as unknown as Declaration[],
    evidence: evidenceItems(b.evidence),
    note: opt(b.note, "note", 2000),
    requestId: requireUuid(b.requestId, "requestId"),
    runs: runIds(b.runs),
  };
}

export async function submitDelivery(db: SupabaseClient, a: SubmitInput) {
  const { data, error } = await db.rpc("submit_delivery", {
    p_package: a.packageId, p_delivery: a.deliveryId, p_title: a.title, p_revision: a.revisionId, p_revision_sha256: a.revisionSha256,
    p_output_ref: a.outputRef, p_output_sha256: a.outputSha256, p_tool_label: a.toolLabel, p_declarations: a.declarations, p_evidence: a.evidence,
    p_note: a.note, p_actor: a.actorId, p_request_id: a.requestId, p_runs: a.runs });
  if (error) throw fromPostgres(error);
  return data as { status: "submitted"; package_id: string; delivery_id: string; submission_id: string; version: number; content_sha256: string; blockers: string[] };
}

// Assessments, findings and resolutions (T-GUI04-02; REQ-J05-02; AC-16): versioned, bound to one exact submission digest.
async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
const text = (v: unknown, name: string, max = 4000): string => {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new DomainError("UNPROCESSABLE", `${name} must be non-empty text up to ${max} characters`);
  return v;
};
export const recordAssessment = (db: SupabaseClient, submissionId: string, b: Record<string, unknown>, actorId: string) => {
  if (b.verdict !== "satisfied" && b.verdict !== "not_satisfied") throw new DomainError("UNPROCESSABLE", "verdict must be satisfied or not_satisfied");
  return call<{ status: "assessed"; assessment_id: string; criterion_id: string; version: number; verdict: string }>(db, "record_assessment", {
    p_submission: submissionId, p_submission_sha256: requireSha(b.submissionSha256, "submissionSha256"), p_criterion: text(b.criterionId, "criterionId", 50),
    p_verdict: b.verdict, p_rationale: text(b.rationale, "rationale"), p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
};
export const raiseFinding = (db: SupabaseClient, submissionId: string, b: Record<string, unknown>, actorId: string) => {
  if (!inSet(FINDING_SEVERITIES, b.severity)) throw new DomainError("UNPROCESSABLE", `severity must be ${FINDING_SEVERITIES.join(" or ")}`);
  return call<{ status: "raised"; finding_id: string; code: string; severity: string }>(db, "raise_finding", {
    p_submission: submissionId, p_submission_sha256: requireSha(b.submissionSha256, "submissionSha256"), p_severity: b.severity,
    p_criterion: b.criterionId == null || b.criterionId === "" ? null : text(b.criterionId, "criterionId", 50), p_text: text(b.text, "text"),
    p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
};
export const resolveFinding = (db: SupabaseClient, findingId: string, b: Record<string, unknown>, actorId: string) => {
  if (!inSet(FINDING_RESOLUTIONS, b.status)) throw new DomainError("UNPROCESSABLE", `status must be ${FINDING_RESOLUTIONS.join(" or ")}`);
  return call<{ status: FindingResolution; resolution_id: string; code: string; version: number }>(db, "resolve_finding", {
    p_finding: findingId, p_status: b.status, p_rationale: text(b.rationale, "rationale"), p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
};

// Gate 2 (T-GUI04-03; spec §6 "Gate 2 accept"; AC-10/14/16/17/18): only the current approver accepts one exact, latest submission.
export const recordSubmissionReview = (db: SupabaseClient, submissionId: string, b: Record<string, unknown>, actorId: string) =>
  call<{ status: "reviewed"; review_id: string }>(db, "record_submission_review", {
    p_submission: submissionId, p_submission_sha256: requireSha(b.submissionSha256, "submissionSha256"), p_examined: text(b.examined, "examined"),
    p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
/** The generated-scope statement every Gate 2 decision carries (AC-42; T-EVID01-01, migration 0026). */
export type GeneratedScope = { applies: boolean; condition: "proof" | "not_applicable" | "overridden" | "god_act"; coverage_version: string; changed_units: string[];
  generated_units: string[]; generated_changes: string[]; contract_id: string | null; run_manifest_id: string | null; proof_id: string | null;
  override_id: string | null; overridden_conditions: string[]; acknowledged_runs?: string[] };
/** A machine path in a changed unit (W4, DEC-202; PR #425 review 5748356193 low 4); gate2_accept (0101) applies the same pattern
 *  (tests/machine-paths.ts): absolute, UNC and drive paths; ~/ and ~user/ home forms (a ~/ alias cannot be told from them); URIs,
 *  one slash after the scheme being enough; ${…}, upper-case $VAR and %VAR% variables; a .. segment. $lib/x and "X: export" pass. */
const MACHINE_PATH = /^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(\/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:\/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)/;
/** Shape check only; whether the statement holds against the coverage inventory, and the proof, are the database's (gate2_accept).
 *  An absent statement is passed on as absent, so the refusal of a decision silent on generated scope comes from one place. */
export function parseGeneratedScope(v: unknown): Record<string, unknown> | null {
  if (v == null) return null;
  if (typeof v !== "object" || Array.isArray(v)) throw new DomainError("UNPROCESSABLE", "generatedScope must be an object {applies, changedUnits, coverageVersion, contractId?, runManifestId?, acknowledgedRuns?}");
  const g = v as Record<string, unknown>;
  if (typeof g.applies !== "boolean") throw new DomainError("UNPROCESSABLE", "generatedScope.applies must be true or false");
  if (!Array.isArray(g.changedUnits) || g.changedUnits.length === 0 || g.changedUnits.length > 500
      || g.changedUnits.some((u) => typeof u !== "string" || !u.trim() || u.length > 500))
    throw new DomainError("UNPROCESSABLE", "generatedScope.changedUnits must list the units the delivery changes (paths or components)");
  // W4 (DEC-202): a machine path would put the approver's file system into a permanent record and match no inventory unit
  const bad = (g.changedUnits as string[]).find((u) => MACHINE_PATH.test(u));
  if (bad !== undefined) throw new DomainError("UNPROCESSABLE", `generatedScope.changedUnits must be repository-relative paths (no leading /) or component names, not "${bad.slice(0, 80)}"`
    + (/^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~/.test(bad) ? " (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)" : ""));
  const id = (x: unknown, name: string) => (x == null || x === "" ? null : requireUuid(x, name));
  // DEC-136: the uncounted out-of-scope runs of the delivered output the approver acknowledges; which ones is the database's
  if (g.acknowledgedRuns != null && (!Array.isArray(g.acknowledgedRuns) || g.acknowledgedRuns.length > 200))
    throw new DomainError("UNPROCESSABLE", "generatedScope.acknowledgedRuns must list run manifest ids");
  const acknowledged = g.acknowledgedRuns == null ? {} : { acknowledged_runs: (g.acknowledgedRuns as unknown[]).map((x, i) => requireUuid(x, `generatedScope.acknowledgedRuns[${i}]`)) };
  return { applies: g.applies, changed_units: g.changedUnits.map((u: string) => u.trim()),
    // the version is checked by the database (missing or stale is refused there with the reason)
    coverage_version: g.coverageVersion == null || g.coverageVersion === "" ? null : requireSha(g.coverageVersion, "generatedScope.coverageVersion"),
    contract_id: id(g.contractId, "generatedScope.contractId"), run_manifest_id: id(g.runManifestId, "generatedScope.runManifestId"), ...acknowledged };
}
export const gate2Accept = (db: SupabaseClient, submissionId: string, b: Record<string, unknown>, actorId: string) =>
  call<{ status: "accepted" | "already_decided"; decision_id: string; subject_sha256?: string; verdict?: string; actor_id?: string; decided_at?: string;
         override_id?: string | null; override_rule?: string | null; overridden_blockers?: string[]; generated_scope?: GeneratedScope }>(db, "gate2_accept", {
    p_submission: submissionId, p_submission_sha256: requireSha(b.submissionSha256, "submissionSha256"), p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId"),
    // T-GOD-02b: a recorded GOD override on this exact delivered version that stands in for C-11 (review) or C-12 (evidence sufficiency)
    p_override: b.overrideId == null || b.overrideId === "" ? null : requireUuid(b.overrideId, "overrideId"),
    // T-EVID01-01 (AC-42): the generated-scope statement; required — the database refuses a decision silent on it
    p_generated_scope: parseGeneratedScope(b.generatedScope),
    p_rationale: optionalRationale(b.rationale) });   // REQ-J03-07: one line, stored with the decision
