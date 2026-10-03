// Deliveries and immutable submissions — the result form (T-GUI04-01; spec v0.3 REQ-J05-01, §6, §7; AC-15).
// Submitting records exact references, declarations and evidence; it never modifies approved content or accepts (C-15).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { requireUuid } from "./membership";
import { requireSha } from "./packages";

export type Declaration = { human_id: string; role: "contributor" | "operator"; agent_label: string | null };
export type Evidence = { criterion_id: string; result: "pass" | "fail" | "not_run"; summary: string; check_ref?: string | null; object_sha256?: string | null; performer?: string | null; observed_at?: string | null };
export type SubmitInput = { packageId: string; deliveryId: string | null; title: string | null; revisionId: string; revisionSha256: string; outputRef: string;
  outputSha256: string | null; toolLabel: string | null; declarations: Declaration[]; evidence: Evidence[]; note: string | null; actorId: string; requestId: string };

const opt = (v: unknown, name: string, max = 500): string | null => {
  if (v == null || v === "") return null;
  if (typeof v !== "string" || v.length > max) throw new DomainError("UNPROCESSABLE", `${name} must be text up to ${max} characters`);
  return v;
};
const arr = (v: unknown, name: string): Record<string, unknown>[] => {
  if (!Array.isArray(v) || v.some((x) => !x || typeof x !== "object" || Array.isArray(x))) throw new DomainError("UNPROCESSABLE", `${name} must be an array of objects`);
  return v as Record<string, unknown>[];
};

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
    evidence: arr(b.evidence, "evidence") as unknown as Evidence[],
    note: opt(b.note, "note", 2000),
    requestId: requireUuid(b.requestId, "requestId"),
  };
}

export async function submitDelivery(db: SupabaseClient, a: SubmitInput) {
  const { data, error } = await db.rpc("submit_delivery", {
    p_package: a.packageId, p_delivery: a.deliveryId, p_title: a.title, p_revision: a.revisionId, p_revision_sha256: a.revisionSha256,
    p_output_ref: a.outputRef, p_output_sha256: a.outputSha256, p_tool_label: a.toolLabel, p_declarations: a.declarations, p_evidence: a.evidence,
    p_note: a.note, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "submitted"; package_id: string; delivery_id: string; submission_id: string; version: number; content_sha256: string; blockers: string[] };
}
