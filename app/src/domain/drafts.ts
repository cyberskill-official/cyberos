// Discovery draft persistence — the proof slice (architecture §8; REQ-J02-04; AC-08).
// All writes go through the save_draft transition function; this module carries no authority of its own.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { requireUuid, UUID } from "./membership";

export type DraftContent = Record<string, unknown>;
export type SaveResult =
  | { status: "saved"; version: number; content_sha256: string }
  | { status: "conflict"; current: { version: number; content: DraftContent }; yours: { base_version: number; content: DraftContent; content_sha256: string } };

export interface SaveDraftInput {
  projectId: string; draftId: string; expectedVersion: number; content: DraftContent; actorId: string; requestId: string;
}

export async function saveDraft(db: SupabaseClient, input: SaveDraftInput): Promise<SaveResult> {
  const { data, error } = await db.rpc("save_draft", {
    p_project: input.projectId, p_draft: input.draftId, p_expected_version: input.expectedVersion,
    p_content: input.content, p_actor: input.actorId, p_request_id: input.requestId,
  });
  if (error) throw fromPostgres(error);
  return data as SaveResult;
}

export async function createDraft(db: SupabaseClient, projectId: string, title: string, actorId: string, requestId: string) {
  const { data, error } = await db.rpc("create_draft", { p_project: projectId, p_title: title, p_actor: actorId, p_request_id: requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "created"; draft_id: string; version: number };
}

export type DraftView = {
  id: string; project_id: string; title: string; current_version: number;
  current: { version: number; content: DraftContent; content_sha256: string; created_by: string; created_at: string } | null;
  /** The actor's own save conflict still to reconcile, as the conflict state shows it (REC-AUDIT-005 db-discovery-ai-1#0). */
  conflict: Extract<SaveResult, { status: "conflict" }> | null;
};

/** One draft for the actor: the page, the browser and each credential read it here. draft_view (migration 0276) checks the current
 *  membership of the actor, as save_draft does. A person who is not a member gets the answer of a draft that does not exist. */
export async function readDraft(db: SupabaseClient, projectId: string, draftId: string, actorId: string): Promise<DraftView> {
  if (!UUID.test(projectId) || !UUID.test(draftId)) throw new DomainError("NOT_FOUND");   // a malformed id names no draft (and is no query error)
  const { data, error } = await db.rpc("draft_view", { p_project: projectId, p_draft: draftId, p_actor: actorId });
  if (error) throw fromPostgres(error);   // a failed read is an error, not a missing draft (REC-AUDIT-005 ui-server-1#1)
  return data as DraftView;
}

export function validateSaveBody(body: unknown): { expectedVersion: number; content: DraftContent; requestId: string } {
  const b = body as Record<string, unknown>;
  if (!b || typeof b !== "object") throw new DomainError("UNPROCESSABLE", "body must be an object");
  if (!Number.isInteger(b.expectedVersion) || (b.expectedVersion as number) < 0) throw new DomainError("UNPROCESSABLE", "expectedVersion must be a non-negative integer");
  if (!b.content || typeof b.content !== "object" || Array.isArray(b.content)) throw new DomainError("UNPROCESSABLE", "content must be an object");
  return { expectedVersion: b.expectedVersion as number, content: b.content as DraftContent, requestId: requireUuid(b.requestId, "requestId") };
}
