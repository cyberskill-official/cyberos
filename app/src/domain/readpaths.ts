// Project-scoped reads and per-retrieval attachment access (architecture §4; spec §7 rule 4; REQ-J01-01; AC-02).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

export const EVIDENCE_BUCKET = process.env.SUPABASE_EVIDENCE_BUCKET ?? "evidence";
export const ACCESS_URL_SECONDS = 60;

/** A storage error that is not "the object is not there": the store did not answer (a network failure, an abort or a timeout,
 *  which storage-js wraps as StorageUnknownError) or answered a server error (5xx). Any other answer (Storage says "Object not
 *  found" with 400) reads as absent (REC-AUDIT-005 db-storage-ops-1#6). Structural, so it takes a StorageError or a plain {message}. */
export const storageUnavailable = (e: { name?: string; status?: unknown } | null): boolean =>
  !!e && (e.name === "StorageUnknownError" || (typeof e.status === "number" && e.status >= 500));

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export type AccessDecision =
  | { allowed: true; storage_path: string; mime: string; size_bytes: number; expires_in_seconds: number }
  | { allowed: false; reason: "forbidden" | "not_found" };

export function requireSha256(v: unknown): string {
  if (typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v)) throw new DomainError("UNPROCESSABLE", "sha must be 64 lowercase hex chars");
  return v;
}

/** Re-checks membership for this retrieval, records the decision, and returns a short-lived signed URL. */
export async function objectAccess(db: SupabaseClient, a: { sha: string; projectId: string; actorId: string }) {
  const d = await call<AccessDecision>(db, "authorize_object_access", { p_sha: a.sha, p_project: a.projectId, p_actor: a.actorId });
  if (!d.allowed) throw new DomainError("NOT_FOUND");   // a non-member and an unbound sha alike: no existence probe (DEC-160)
  // signed as a download (Content-Disposition: attachment), so the bytes are never rendered inline on the storage origin
  const { data, error } = await db.storage.from(EVIDENCE_BUCKET).createSignedUrl(d.storage_path, ACCESS_URL_SECONDS, { download: true });
  if (error || !data) throw new DomainError("UNPROCESSABLE", `could not sign URL: ${error?.message ?? "unknown"}`);
  return { url: data.signedUrl, expires_in_seconds: ACCESS_URL_SECONDS, mime: d.mime, size_bytes: d.size_bytes };
}

export const myProjects = (db: SupabaseClient, actorId: string) =>
  call<Array<{ project_id: string; name: string; is_approver: boolean }>>(db, "my_projects", { p_actor: actorId });

export const projectDrafts = (db: SupabaseClient, projectId: string, actorId: string) =>
  call<Array<{ draft_id: string; title: string; current_version: number; updated_at: string }>>(db, "project_drafts", { p_project: projectId, p_actor: actorId });
