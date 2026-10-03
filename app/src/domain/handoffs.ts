// Agent handoffs (T-AIPORT01-01; spec v0.3 §8 REQ-HND-01/02/03; AC-26). The server renders the package from the exact approved
// revision and records it through record_handoff (migration 0024), which re-checks membership, current approval, digest, active
// authorization, bounded scope and file integrity. A handoff grants nothing; verification is asked again before continuing.
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderHandoff, type HandoffSource } from "@/handoff/render";
import { DomainError, fromPostgres } from "./errors";
import { requireText, requireUuid } from "./membership";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
const opt = (v: unknown, name: string, max = 500): string | null => {
  if (v == null || v === "") return null;
  if (typeof v !== "string" || v.length > max) throw new DomainError("UNPROCESSABLE", `${name} must be text up to ${max} characters`);
  return v.trim() || null;
};

export async function createHandoff(db: SupabaseClient, revisionId: string, b: Record<string, unknown>, actorId: string, appOrigin = "") {
  if (!Array.isArray(b.taskIds) || b.taskIds.length === 0 || b.taskIds.some((x) => typeof x !== "string" || !x.trim()))
    throw new DomainError("UNPROCESSABLE", "taskIds must name at least one task of the revision");
  const input = { taskIds: Array.from(new Set((b.taskIds as string[]).map((x) => x.trim()))), baseRef: requireText(b.baseRef, "baseRef", 500),
    patchRef: opt(b.patchRef, "patchRef"), fromAgent: opt(b.fromAgent, "fromAgent", 200), toAgent: opt(b.toAgent, "toAgent", 200),
    previousId: b.previousId == null || b.previousId === "" ? null : requireUuid(b.previousId, "previousId"), appOrigin };
  const requestId = requireUuid(b.requestId, "requestId");
  const src = await call<HandoffSource>(db, "handoff_source", { p_revision: revisionId, p_actor: actorId });
  const { checkpoint, files } = renderHandoff(src, input);
  return call<{ status: "exported"; handoff_id: string; export_id: string; manifest_sha256: string; files: number }>(db, "record_handoff", {
    p_revision: revisionId, p_revision_sha256: src.revision.content_sha256, p_task_jsonb: input.taskIds, p_base_ref: input.baseRef, p_patch_ref: input.patchRef,
    p_from_agent: input.fromAgent, p_to_agent: input.toAgent, p_previous: input.previousId, p_checkpoint: checkpoint, p_files: files, p_actor: actorId, p_request_id: requestId });
}
export const verifyHandoff = (db: SupabaseClient, handoffId: string, actorId: string) =>
  call<{ may_continue: boolean; reasons: string[]; authorization: string; revision_id: string; current_revision_id: string }>(db, "verify_handoff", { p_handoff: handoffId, p_actor: actorId });
export const handoffFiles = (db: SupabaseClient, handoffId: string, actorId: string) => call<{ files: unknown[]; manifest: unknown }>(db, "handoff_files", { p_handoff: handoffId, p_actor: actorId });
export const packageHandoffs = (db: SupabaseClient, packageId: string, actorId: string) => call<unknown[]>(db, "package_handoffs", { p_package: packageId, p_actor: actorId });
