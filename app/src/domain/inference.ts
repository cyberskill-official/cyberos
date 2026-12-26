// Selected context, neutral request capture and allowance (REQ-J02-03, REQ-AI-02/06/07; AC-05, AC-07).
// No inference is executed in this wave: no profile is enabled and the shared cap is USD 0 (DEC-021).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { REQUEST_KEY_REFUSALS } from "./keys";
import { CONTEXT_REF_TYPES, inSet, type RefType, type RouteClass } from "./valueSets";
import { ADAPTER_NAMES, adapterOf, cloudEndpointIssue } from "./providers/registry";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export type { RefType };
export function requireRefType(v: unknown): RefType {
  if (!inSet(CONTEXT_REF_TYPES, v)) throw new DomainError("UNPROCESSABLE", `refType must be ${CONTEXT_REF_TYPES.join(" or ")}`);
  return v;
}

/** Selects a reference as context. `unchanged`: the same reference with the same content is selected already, and `selection_id` is that
 *  selection (T-STATE02-09). */
export const selectContext = (db: SupabaseClient, a: { conversationId: string; refType: RefType; refId: string; actorId: string; requestId: string }) =>
  call<{ status: "selected" | "unchanged"; selection_id: string; content_sha256: string }>(db, "select_context", { p_conversation: a.conversationId, p_ref_type: a.refType, p_ref_id: a.refId, p_actor: a.actorId, p_request_id: a.requestId });
export const deselectContext = (db: SupabaseClient, a: { selectionId: string; actorId: string; requestId: string }) =>
  call<{ status: "removed" }>(db, "deselect_context", { p_selection: a.selectionId, p_actor: a.actorId, p_request_id: a.requestId });

/** An inference job's statuses and the reasons a request is refused, declared once (DEC-248 clause 1): pinned to the database's
 *  inference_jobs_status_check and inference_jobs_refusal_reason_check in tests/value_sets.test.ts. 'paused' and
 *  'profile_unavailable' are the creation conditions (inference_request_refusal, 0105), which also end a queued request and
 *  refuse a result (REQ-AI-13); 'cap' is the allowance refused at creation; 'holding_revoked' ends a waiting request when S revokes
 *  the GOD holding whose act queued it (REQ-GOD-01; T-GOD03-11). */
export const JOB_STATUSES = ["refused", "queued", "claimed", "completed", "expired", "cancelled", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
/** A job in flight: what the database's one-request-in-flight rule counts per conversation (inference_jobs_one_in_flight). */
export const IN_FLIGHT_STATUSES = ["queued", "claimed"] as const satisfies readonly JobStatus[];
export const REFUSAL_REASONS = ["cap", "paused", "profile_unavailable", ...REQUEST_KEY_REFUSALS, "holding_revoked"] as const;   // the key reasons: REQ-KEY-06, 0113
export type RefusalReason = (typeof REFUSAL_REASONS)[number];
/** The code a refusal answers for each stored reason (T-GOD02-04c, DEC-403; the SQL's inference_refusal_code, tested equal). The
 *  stored refusal_reason keeps its value; a call that refuses answers the code. sdd:requester_not_member and
 *  sdd:holding_revoked are on the never list. */
export const INFERENCE_REFUSAL_CODES = { cap: "sdd:allowance_cap", paused: "sdd:ai_paused", profile_unavailable: "sdd:profile_unavailable",
  key_unavailable: "sdd:key_unavailable", key_invalid: "sdd:key_invalid", requester_not_member: "sdd:requester_not_member",
  holding_revoked: "sdd:holding_revoked" } as const satisfies Record<RefusalReason, string>;
export type InferenceRefusalCode = (typeof INFERENCE_REFUSAL_CODES)[RefusalReason];

/** The shared AI budget of the period, as an inference answer gives it. `runner_usd` is all runners' spending of the period
 *  (migration runners, REQ-RUN-04). It is absent from a response stored before that migration. */
export type InferenceAllowance = { cap_usd: string; reset_period: string; period: string; reserved_usd: string; settled_usd: string; runner_usd?: string };
/** The status of the answer to a request. `queued`: the job waits. `refused`: a check refused the request. `ended`: the request was
 *  created, and its job ended as refused in the same call, with the reason (REQ-AI-13; 0264). For example, a GOD act set the pause aside. */
export const INFERENCE_ANSWERS = ["queued", "refused", "ended"] as const;
export type InferenceRequestResult = {
  status: (typeof INFERENCE_ANSWERS)[number]; reason: InferenceRefusalCode | null; job_id: string;
  request: Record<string, unknown>; request_sha256: string;
  allowance: InferenceAllowance;
  /** The pause reason in force when a sdd:ai_paused refusal was made, else null (0109); absent from a response logged before 0109. */
  paused_reason?: string | null;
};
export const createInferenceRequest = (db: SupabaseClient, a: { conversationId: string; profileId: string | null; operation: string; promptVersion: string; actorId: string; requestId: string }) =>
  call<InferenceRequestResult>(db, "create_inference_request", { p_conversation: a.conversationId, p_profile: a.profileId, p_operation: a.operation, p_prompt_version: a.promptVersion, p_actor: a.actorId, p_request_id: a.requestId });

/** HTTP status for a captured request: 202 queued, 423 profile unavailable or AI paused, 402 cap (architecture §3). The cap is
 *  `sdd:allowance_cap` since migration 0156, and `cap` in a response stored before it (review of 29e77c747, L2). */
export const inferenceHttpStatus = (r: InferenceRequestResult) =>
  (r.status === "queued" ? 202 : r.reason === "sdd:allowance_cap" || (r.reason as string | null) === "cap" ? 402 : 423);

/** What the GUI shows for one job (0030; spec §13): waiting / running / completed / failed / expired / cancelled, or
 *  "unavailable" with its reason while no paired workstation of the requester is connected. Never rerouted. A claim's holder is a
 *  workstation, a service identity as its own connector, or the server (revision v0.26.2, migration 0147): `held_by` names it while
 *  claimed, `waiting_for` names who will take a queued job, and `identity` names the identity a job belongs to or is held by (an
 *  identity's queued local job waits for that identity, never for a workstation). A person's job that the person's GOD act queued
 *  waits for a workstation of that person, as each job of theirs does (DEC-422 option 2; T-GOD03-05). */
export const JOB_CLAIMANTS = ["workstation", "identity", "server"] as const;
/** The events of a job's availability log, each written by expire_jobs only: a lapsed lease requeued (`lease_lapsed`), a job that
 *  expired waiting or running, and a lapsed claim of an identity's job whose queuing act was used at the claim, which ends the job
 *  expired in place of a requeue (`lease_lapsed_used_act`; ADR-016 point 1a, DEC-368; T-GOD02-05). */
export const AVAILABILITY_EVENTS = ["lease_lapsed", "lease_lapsed_used_act", "expired_waiting", "expired_running"] as const;
export type AvailabilityEvent = (typeof AVAILABILITY_EVENTS)[number];
export type JobClaimant = (typeof JOB_CLAIMANTS)[number];
export type JobView = {   // reason: the refusal reason for refused, the failure reason for failed, plain text otherwise
  job_id: string; status: JobStatus; state: "waiting" | "unavailable" | "running" | "completed" | "failed" | "expired" | "cancelled" | "refused";
  reason: string | null; failure: { reason: string; detail: string } | null; attempts: number;
  availability: Array<{ at: string; event: AvailabilityEvent; device_id?: string | null; identity_id?: string; detail: string }>;
  expires_at: string | null; proposal_id: string | null; stale_draft: boolean | null; assurance_tier: string | null;
  workstation: { paired_devices: number; last_seen_at: string | null; connected: boolean }; manual_work_available: true;
  held_by?: JobClaimant | null; waiting_for?: JobClaimant | null; identity?: { identity_id: string; name: string } | null;
};
export const jobView = (db: SupabaseClient, jobId: string, actorId: string) => call<JobView>(db, "inference_job_view", { p_job: jobId, p_actor: actorId });
export const cancelJob = (db: SupabaseClient, jobId: string, actorId: string, requestId: string) =>
  call<{ status: "cancelled"; job_id: string; was: string }>(db, "cancel_inference_job", { p_job: jobId, p_actor: actorId, p_request_id: requestId });

/** The installation's profile catalog for S (0095; REQ-DIST-08, REQ-AI-01): the D-022 conditions text and each profile's state. */
export type ProfileCatalog = {
  conditions: string; conditions_sha256: string;
  profiles: Array<{ profile_id: string; name: string; runtime: string; route_class: RouteClass; model_id: string; paid: boolean; enabled: boolean;
    last_enabled: { at: string; by: string; conditions_sha256: string } | null }>;
};
/** S enables or disables one profile. An enable carries the SHA-256 of the D-022 conditions text S confirmed (profile_catalog_view);
 *  set_profile_enabled refuses it unless that is the current text's. */
export async function setProfileEnabled(db: SupabaseClient, a: { profileId: string; enabled: unknown; conditionsSha256: unknown; actorId: string; requestId: string }) {
  if (typeof a.enabled !== "boolean") throw new DomainError("UNPROCESSABLE", "enabled must be a boolean");
  if (a.conditionsSha256 !== undefined && a.conditionsSha256 !== null && (typeof a.conditionsSha256 !== "string" || !/^[0-9a-f]{64}$/.test(a.conditionsSha256)))
    throw new DomainError("UNPROCESSABLE", "conditionsSha256 must be a SHA-256 in hex");
  return call<{ status: "enabled" | "disabled" | "unchanged"; profile_id: string; enabled: boolean; conditions_sha256?: string | null }>(db, "set_profile_enabled",
    { p_profile: a.profileId, p_enabled: a.enabled, p_conditions_sha256: a.conditionsSha256 ?? null, p_actor: a.actorId, p_request_id: a.requestId });
}

const text = (v: unknown, name: string) => { if (typeof v !== "string" || !v.trim()) throw new DomainError("UNPROCESSABLE", `${name} must be a non-empty string`); return v; };
const optText = (v: unknown, name: string) => (v === undefined || v === null ? null : text(v, name));
/** S adds a catalog entry with its evaluation record (0100; REQ-AI-03, REQ-AI-04, AC-06); it starts disabled. A cloud entry
 *  (routeClass "cloud"; REQ-KEY-11, 0114) names an adapter of the registry and an HTTPS endpoint on that adapter's host, and its
 *  runtime is cloud:<adapter>, with its estimated cost per request above zero (estCostUsd; DEC-318, 0121); a wrong one is refused
 *  here with its code (CLOUD_PROFILE_REFUSALS), and again by the database. */
export async function addCatalogProfile(db: SupabaseClient, b: Record<string, unknown>, actorId: string, requestId: string) {
  if (typeof b.evaluationSha256 !== "string" || !/^[0-9a-f]{64}$/.test(b.evaluationSha256)) throw new DomainError("UNPROCESSABLE", "evaluationSha256 must be a SHA-256 in hex");
  // A real calendar date in UTC (2026-02-30 and bare numbers are refused here, not by the database as a 500)
  const at = typeof b.evaluatedAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(b.evaluatedAt) ? new Date(b.evaluatedAt) : null;
  if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== (b.evaluatedAt as string).slice(0, 10)) throw new DomainError("UNPROCESSABLE", "evaluatedAt must be a UTC date-time such as 2026-11-03T00:00:00Z");
  const cloud = b.routeClass === "cloud";
  const issue = cloud ? cloudEndpointIssue(b.adapter, b.endpoint) : null;
  if (issue) throw new DomainError("UNPROCESSABLE", `${issue}: ${issue === "adapter_unknown" ? `adapter must be one of ${ADAPTER_NAMES.join(", ")}` : `the endpoint must be https://${adapterOf(b.adapter)!.host}/…`}`);
  // DEC-318 (REQ-AI-07): a cloud entry's estimated cost per request in USD, reserved against the shared cap on the organization's key
  if (cloud && !(typeof b.estCostUsd === "number" && Number.isFinite(b.estCostUsd) && Math.round(b.estCostUsd * 1e4) > 0 && b.estCostUsd < 1e8))
    throw new DomainError("UNPROCESSABLE", "estimate_required: estCostUsd must be the estimated cost per request in USD, above zero");
  return call<{ status: "added"; profile_id: string; enabled: false }>(db, "add_catalog_profile", {
    p_name: text(b.name, "name"), p_runtime: cloud ? `cloud:${b.adapter as string}` : text(b.runtime, "runtime"), p_route_class: text(b.routeClass, "routeClass"), p_model_id: text(b.modelId, "modelId"),
    p_model_digest: optText(b.modelDigest, "modelDigest"), p_tier: optText(b.tier, "tier"), p_evaluation_ref: text(b.evaluationRef, "evaluationRef"),
    p_evaluation_sha256: b.evaluationSha256, p_evaluated_at: b.evaluatedAt, ...(cloud ? { p_adapter: b.adapter, p_endpoint: b.endpoint, p_est_cost_usd: b.estCostUsd } : {}),
    p_actor: actorId, p_request_id: requestId });
}
/** The approver selects or deselects an enabled profile for the project, optionally as its default (0100; U-04, AC-06). */
export async function selectProjectProfile(db: SupabaseClient, a: { projectId: string; profileId: string; selected: unknown; isDefault: unknown; actorId: string; requestId: string }) {
  if (typeof a.selected !== "boolean" || typeof a.isDefault !== "boolean") throw new DomainError("UNPROCESSABLE", "selected and isDefault must be booleans");
  return call<{ status: "selected" | "deselected"; project_id: string; profile_id: string; default_profile_id: string | null }>(db, "select_project_profile",
    { p_project: a.projectId, p_profile: a.profileId, p_selected: a.selected, p_default: a.isDefault, p_actor: a.actorId, p_request_id: a.requestId });
}
