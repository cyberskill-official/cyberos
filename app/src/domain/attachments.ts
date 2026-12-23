// Attachment stage and bind (REC-AUDIT-004 F-052, DEC-120; spec section 7 steps 1-2; architecture section 4 steps 1-2; AC-15).
// Stage returns a signed upload URL to the private bucket; the browser puts the bytes there directly (never through a function
// body). Bind reads the stored bytes back with the service role, measures length and SHA-256, and lets the transition function
// bind the object only when both equal the staged intent. Retrieval stays objectAccess (60 s URL after a membership recheck).
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres, serviceRefusal } from "./errors";
import { requireUuid } from "./membership";
import { EVIDENCE_BUCKET, logStorageError, requireSha256, storageUnavailable } from "./readpaths";

export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export type Staged =
  | { status: "staged"; upload_id: string; project_id: string; sha256: string; size_bytes: number; mime: string; storage_path: string; expires_at: string }
  | { status: "already_bound"; project_id: string; sha256: string; upload_id?: string | null };

export function parseStage(b: Record<string, unknown>) {
  const size = b.size;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1) throw new DomainError("UNPROCESSABLE", "size must be a positive integer (bytes)");
  if (size > MAX_ATTACHMENT_BYTES) throw new DomainError("UNPROCESSABLE", "an attachment is at most 100 MB (104857600 bytes)");
  if (typeof b.mime !== "string" || !b.mime.trim() || b.mime.length > 100) throw new DomainError("UNPROCESSABLE", "mime must be a media type");
  return { sha256: requireSha256(b.sha256), size, mime: b.mime.trim().toLowerCase(), requestId: requireUuid(b.requestId, "requestId") };
}

/** The person's own upload that bound these bytes to the project, read back so a form can name the report that the person bound
 *  before a reload (REC-AUDIT-006 L-9, option A; DEC-417). Only the actor's own upload counts. Null when another member's upload or
 *  no upload (a restore or seed load) bound them: then the form refuses the file and asks for a new one (REQ-TEAM-05). */
async function boundUpload(db: SupabaseClient, projectId: string, sha256: string, actorId: string): Promise<string | null> {
  const { data, error } = await db.from("object_uploads").select("id").eq("project_id", projectId).eq("sha256", sha256).eq("status", "bound")
    .eq("created_by", actorId).order("bound_at", { ascending: false }).limit(1);
  if (error) throw fromPostgres(error);
  return ((data ?? [])[0]?.id as string | undefined) ?? null;
}

/** Stage an upload intent and issue the signed upload URL for it (nothing is bound or eligible yet). */
export async function stageAttachment(db: SupabaseClient, a: { projectId: string; sha256: string; size: number; mime: string; actorId: string; requestId: string }) {
  const s = await call<Staged>(db, "stage_attachment", { p_project: a.projectId, p_sha256: a.sha256, p_size: a.size, p_mime: a.mime, p_actor: a.actorId, p_request_id: a.requestId });
  if (s.status === "already_bound") return { ...s, upload_id: await boundUpload(db, a.projectId, a.sha256, a.actorId) };
  // upsert false stated (agent review 6130228167 medium 3): the token outlives the intent, so it must never replace bound bytes.
  const { data, error } = await db.storage.from(EVIDENCE_BUCKET).createSignedUploadUrl(s.storage_path, { upsert: false });
  // the storage failed, not the request (REC-AUDIT-005 domain-1#1)
  if (error || !data) {
    logStorageError("signed upload address", error);
    throw serviceRefusal("core:storage_unavailable", "It gave no upload address; try again later.");
  }
  return { ...s, upload_url: data.signedUrl, upload_token: data.token };
}

/** The one parser of a stored Content-Type: a single type/subtype of RFC 9110 token characters, optionally followed by a
 *  charset parameter and nothing else; returns the lower-cased essence ("Text/Plain; charset=UTF-8" -> "text/plain"), or null
 *  for anything else. A comma, any other parameter, or an empty value is refused: a browser extracts the MIME type of a header
 *  value by splitting on commas and keeping the last valid one, so "text/plain;,text/html" renders as text/html. */
const TOKEN = "[!#$%&'*+.^_`|~0-9A-Za-z-]+";
const MEDIA_TYPE = new RegExp(`^[ \\t]*(${TOKEN})/(${TOKEN})[ \\t]*(?:;[ \\t]*charset=(?:${TOKEN}|"[0-9A-Za-z._-]+")[ \\t]*)?$`, "i");
export function parseMediaType(contentType: string | null | undefined): string | null {
  const m = MEDIA_TYPE.exec(contentType ?? "");
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
}

/** Length, SHA-256 and stored media type of the bytes, streamed; null when nothing is stored at the path. A storage that does not
 *  answer is not "nothing stored": it is refused 503, so the person keeps the upload and binds again (REC-AUDIT-005 db-storage-ops-1#1). */
export async function measureStored(db: SupabaseClient, path: string): Promise<{ size: number; sha256: string; mime: string | null; contentType: string } | null> {
  const { data, error } = await db.storage.from(EVIDENCE_BUCKET).download(path);
  if (storageUnavailable(error)) {
    logStorageError("read of an uploaded file", error);
    throw serviceRefusal("core:storage_unavailable", "Nothing was changed; try again later.");
  }
  if (error || !data) return null;
  const h = createHash("sha256"); let size = 0;
  const reader = data.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength; h.update(value);
  }
  return { size, sha256: h.digest("hex"), mime: parseMediaType(data.type), contentType: data.type };
}

/** Bind a staged upload after verifying the stored bytes against it (spec section 7 step 2). */
export async function bindAttachment(db: SupabaseClient, a: { uploadId: string; actorId: string; requestId: string }) {
  const s = await call<{ storage_path: string; status: string; mime: string }>(db, "staged_attachment", { p_upload: a.uploadId, p_actor: a.actorId });
  const m = s.status === "bound" ? null : await measureStored(db, s.storage_path);
  // the bytes must be stored with the staged type, so text/plain cannot carry text/html (agent review 6130228167, low)
  if (m && (m.mime === null || m.mime !== s.mime)) {   // exact essence, no prefix or substring match
    throw new DomainError("UNPROCESSABLE", `the upload's Content-Type (${JSON.stringify(m.contentType.slice(0, 100)) || "none"}) is not the staged type (${s.mime}); stage again with the right type; nothing was bound`);
  }
  return call<{ status: "bound"; upload_id: string; project_id: string; sha256: string; size_bytes: number; mime: string }>(db, "bind_attachment", {
    p_upload: a.uploadId, p_verified_size: m?.size ?? null, p_verified_sha256: m?.sha256 ?? null,   // an already bound upload answers without them
    p_actor: a.actorId, p_request_id: a.requestId });
}
