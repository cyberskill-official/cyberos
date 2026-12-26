// Identified exports (manifest v1), trace and lessons (architecture §5; REQ-EXP-01..05; AC-12, AC-23, AC-29; U-04).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres, serviceRefusal } from "./errors";
import { EVIDENCE_BUCKET, logStorageError } from "./readpaths";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export type Manifest = { schemaVersion: "1.0.0" | "1.1.0"; kind: "task-bundle" | "project-archive" | "handoff" | "review-bundle"; project: { id: string; name: string }; export: Record<string, unknown>; records: unknown[]; attachments: Array<{ sha256: string; path: string; size: number | null; present: boolean }>; history: string; trace: string; completeness: { complete: boolean; missing: string[]; externalOnly: string[] }; extensions: Record<string, unknown>;
  /** The GOD record's head when the export was made, and for the complete archive the check of the chain (migration 0149). */
  god_record?: { head: { seq: number; entry_sha256: string } } & Record<string, unknown> };

export const exportTaskBundle = (db: SupabaseClient, a: { revisionId: string; taskIds: string[] | null; actorId: string; requestId: string }) =>
  call<{ status: "exported"; export_id: string; manifest: Manifest; manifest_sha256: string; files: Record<string, unknown> }>(db, "export_task_bundle", { p_revision: a.revisionId, p_task_ids: a.taskIds, p_actor: a.actorId, p_request_id: a.requestId });
/** The review bundle (DEC-314, Q7; REQ-TEAM-05; ADR-013 point 7): the exact revision or delivery version, for the independent reviewer. */
export const exportReviewBundle = (db: SupabaseClient, a: { subjectKind: "revision" | "delivery"; subjectId: string; actorId: string; requestId: string }) =>
  call<{ status: "exported"; export_id: string; manifest: Manifest; manifest_sha256: string; files: Record<string, unknown> }>(db, "export_review_bundle", { p_kind: a.subjectKind, p_subject: a.subjectId, p_actor: a.actorId, p_request_id: a.requestId });
/** The complete archive; `godAnchor` is the GOD record's anchor read outside the database (src/ops/godRecord.ts godAnchor), which the
 *  database checks the record against and records in the manifest (`god_record`; migration 0149, REQ-GOD-07). `absent`: the files that the
 *  store has lost; without it no file is called present. `brief`: the answer has the id and the digest only (archivePage gives the rest). */
export const exportProjectArchive = (db: SupabaseClient, a: { projectId: string; actorId: string; requestId: string; godAnchor?: unknown; absent?: string[]; brief?: boolean }) =>
  call<{ status: "exported"; export_id: string; manifest: Manifest; manifest_sha256: string; files: Record<string, unknown>; history: unknown[] }>(db, "export_project_archive", { p_project: a.projectId, p_actor: a.actorId, p_request_id: a.requestId, p_god_anchor: a.godAnchor ?? null, p_absent: a.absent ?? null, p_brief: a.brief ?? false });
/** One page of a stored archive (T-ENT01-07): the text of its files in parts, below the size limit of one answer. The database checks the
 *  right again for each page. `next` is null on the last page. */
export const archivePage = (db: SupabaseClient, a: { exportId: string; actorId: string; from: number }) =>
  call<{ status: "exported"; export_id: string; manifest_sha256: string; parts: Array<{ path: string; text: string }>; next: number | null }>(db, "export_archive_page", { p_export: a.exportId, p_actor: a.actorId, p_from: a.from });
/** The browser saved the file of an archive that this person exported (T-ENT01-07). The list of the Modules tab shows this time. */
export const recordArchiveSaved = (db: SupabaseClient, a: { exportId: string; actorId: string; requestId: string }) =>
  call<{ status: "recorded"; export_id: string; project_id: string }>(db, "record_archive_saved", { p_export: a.exportId, p_actor: a.actorId, p_request_id: a.requestId });
/** The SHA-256 of each attached file of the project whose bytes the store does not have any more. A store that gives no answer is a
 *  refusal: the archive must not say that a file is gone when nobody looked. */
export async function absentObjects(db: SupabaseClient, projectId: string, actorId: string): Promise<string[]> {
  const objects = await call<Array<{ sha256: string; storage_path: string }>>(db, "archive_object_paths", { p_project: projectId, p_actor: actorId });
  const absent: string[] = [];
  for (let i = 0; i < objects.length; i += 500) {
    const some = objects.slice(i, i + 500);
    // the store signs only a path that it holds, so one request asks for many files; nobody gets these links
    const { data, error } = await db.storage.from(EVIDENCE_BUCKET).createSignedUrls(some.map((o) => o.storage_path), 60);
    if (error || !data || data.length !== some.length) {
      logStorageError("check of the files of an archive", error);
      throw serviceRefusal("core:storage_unavailable", "The archive was not made; try again later.");
    }
    some.forEach((o, n) => { if (!data[n].signedUrl) absent.push(o.sha256); });
  }
  return absent;
}
export const traceRevision = (db: SupabaseClient, revisionId: string, actorId: string) =>
  call<Record<string, unknown>>(db, "trace_revision", { p_revision: revisionId, p_actor: actorId });
export const recordLesson = (db: SupabaseClient, a: { projectId: string; packageId: string | null; revisionId: string | null; text: string; actorId: string; requestId: string }) =>
  call<{ status: "proposed"; lesson_id: string }>(db, "record_lesson", { p_project: a.projectId, p_package: a.packageId, p_revision: a.revisionId, p_text: a.text, p_actor: a.actorId, p_request_id: a.requestId });

export function requireKind(v: unknown): "task-bundle" | "project-archive" | "review-bundle" {
  if (v !== "task-bundle" && v !== "project-archive" && v !== "review-bundle") throw new DomainError("UNPROCESSABLE", "kind must be task-bundle, project-archive or review-bundle; a handoff bundle is not an export kind");
  return v;
}
