// Project-scoped reads and per-retrieval attachment access (architecture §4; spec §7 rule 4; REQ-J01-01; AC-02).
import { withoutHidden } from "../../installer/unseen.mjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { finalExportRefusal } from "./channels";
import { DomainError, fromPostgres, serviceRefusal } from "./errors";

export const EVIDENCE_BUCKET = process.env.SUPABASE_EVIDENCE_BUCKET ?? "evidence";
export const ACCESS_URL_SECONDS = 60;

/** A storage error that is not "the object is not there" (REC-AUDIT-005 db-storage-ops-1#6). Absent is only a 404, or the 400 Storage
 *  answers a missing object with (storage-js 2.117.2: StorageApiError, message "Object not found", statusCode "404", code
 *  "NoSuchKey" when the server sends one), and never a missing bucket (same statusCode, message "Bucket not found"). Anything else is
 *  the store unavailable: no answer (StorageUnknownError: a network failure, an abort or a timeout), a 5xx, a wrong service key
 *  (401, 403) or a wrong bucket. Structural, so it takes a StorageError or a plain {message}. */
export const storageUnavailable = (e: { name?: string; status?: unknown; statusCode?: unknown; code?: unknown; message?: string } | null): boolean => {
  if (!e) return false;
  const msg = e.message ?? "";
  // a 400 whose statusCode is "404" is a missing object too, whatever its message says (sm-mediums-a-review-lows N4)
  const absent = e.code !== "NoSuchBucket" && !/bucket not found/i.test(msg)
    && (e.status === 404 || (e.status === 400 && (e.code === "NoSuchKey" || e.statusCode === "404" || /object not found/i.test(msg))));
  return !absent;
};

const LEFT_OUT = "message left out: it can contain a credential";
const CREDENTIAL_SIGN = /eyJ|sb_|https?[^\w\s]|:\\*\/\\*\/|%(?:25)*(?:3A|2F)|token|bearer|basic|authorization|signature|secret|password|key|credential/i;
/** Whole messages of the store that have a sign and no value. */
const SAFE_MESSAGES = /^(?:invalid key|the specified key does not exist|invalid api key|invalid signature|signature verification failed|no token returned by api)\.?$/i;

/** A message for the server log: one line, cut after 200 characters, or one fixed sentence when the message has a sign of a
 *  credential or an address. A credential with none of these signs stays in the message. A character that draws nothing can stand
 *  inside a sign, so the sign is also looked for in the message without such characters (unseen-other-scans). */
export function loggableMessage(text: string): string {
  const line = text.replace(/[\s\p{Cc}]+/gu, " ").trim();
  if ((CREDENTIAL_SIGN.test(line) || CREDENTIAL_SIGN.test(withoutHidden(text))) && !SAFE_MESSAGES.test(line)) return LEFT_OUT;
  return line.length > 200 ? `${line.slice(0, 200)}...` : line;
}

/** The storage's failure for the server log: the act, the error's name and status, and its message as loggableMessage gives it.
 *  A refusal to the person never holds them. */
export function logStorageError(what: string, e: { name?: string; status?: unknown; message?: string } | null): void {
  const message = loggableMessage(e?.message ?? "no data");
  console.error(`storage failed: ${what}: ${e?.name ?? "no error name"}, status ${String(e?.status ?? "none")}: ${message}`);
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export type AccessDecision =
  | { allowed: true; storage_path: string; mime: string; size_bytes: number; expires_in_seconds: number }
  | { allowed: false; reason: "C-06-membership" | "sdd:record_missing" | "channel:approval_needs_session" };   // T-GOD02-04c: a rule, then a fact (DEC-403)

export function requireSha256(v: unknown): string {
  if (typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v)) throw new DomainError("UNPROCESSABLE", "sha must be 64 lowercase hex chars");
  return v;
}

/** Re-checks membership for this retrieval, records the decision, and returns a short-lived signed URL. */
export async function objectAccess(db: SupabaseClient, a: { sha: string; projectId: string; actorId: string }) {
  const d = await call<AccessDecision>(db, "authorize_object_access", { p_sha: a.sha, p_project: a.projectId, p_actor: a.actorId });
  if (!d.allowed && d.reason === "channel:approval_needs_session") throw new DomainError("FORBIDDEN", finalExportRefusal());   // DEC-618
  if (!d.allowed) throw new DomainError("NOT_FOUND");   // a non-member and an unbound sha alike: no existence probe (DEC-160)
  // signed as a download (Content-Disposition: attachment), so the bytes are never rendered inline on the storage origin
  const { data, error } = await db.storage.from(EVIDENCE_BUCKET).createSignedUrl(d.storage_path, ACCESS_URL_SECONDS, { download: true });
  // the storage failed, not the request (REC-AUDIT-005 domain-1#1)
  if (error || !data) {
    logStorageError("signed download address", error);
    throw serviceRefusal("core:storage_unavailable", "It gave no download address; try again later.");
  }
  return { url: data.signedUrl, expires_in_seconds: ACCESS_URL_SECONDS, mime: d.mime, size_bytes: d.size_bytes };
}

export const myProjects = (db: SupabaseClient, actorId: string) =>
  call<Array<{ project_id: string; name: string; is_approver: boolean }>>(db, "my_projects", { p_actor: actorId });

export const projectDrafts = (db: SupabaseClient, projectId: string, actorId: string) =>
  call<Array<{ draft_id: string; title: string; current_version: number; updated_at: string }>>(db, "project_drafts", { p_project: projectId, p_actor: actorId });
