// Discovery draft persistence — the proof slice (architecture §8; REQ-J02-04; AC-08).
// All writes go through the save_draft transition function; this module carries no authority of its own.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { UUID } from "./membership";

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

/** Member-scoped read under RLS with the user's own session (per-retrieval check, T-GUI01-04). */
export async function readDraft(session: SupabaseClient, projectId: string, draftId: string) {
  if (!UUID.test(projectId) || !UUID.test(draftId)) throw new DomainError("NOT_FOUND");   // a malformed id names no draft (and is no query error)
  const { data: draft, error } = await session.from("drafts").select("id, project_id, title, current_version").eq("id", draftId).eq("project_id", projectId).maybeSingle();
  if (error) throw fromPostgres(error);   // a failed read is an error, not a missing draft (REC-AUDIT-005 ui-server-1#1)
  if (!draft) throw new DomainError("NOT_FOUND"); // RLS makes non-member reads indistinguishable from absent
  const { data: current } = await session.from("draft_versions").select("version, content, content_sha256, created_by, created_at")
    .eq("draft_id", draftId).eq("kind", "accepted").eq("version", draft.current_version).maybeSingle();
  return { ...draft, current };
}

export function validateSaveBody(body: unknown): { expectedVersion: number; content: DraftContent; requestId: string } {
  const b = body as Record<string, unknown>;
  if (!b || typeof b !== "object") throw new DomainError("UNPROCESSABLE", "body must be an object");
  if (!Number.isInteger(b.expectedVersion) || (b.expectedVersion as number) < 0) throw new DomainError("UNPROCESSABLE", "expectedVersion must be a non-negative integer");
  if (!b.content || typeof b.content !== "object" || Array.isArray(b.content)) throw new DomainError("UNPROCESSABLE", "content must be an object");
  if (typeof b.requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.requestId)) throw new DomainError("UNPROCESSABLE", "requestId must be a UUID");
  return { expectedVersion: b.expectedVersion as number, content: b.content as DraftContent, requestId: b.requestId };
}
