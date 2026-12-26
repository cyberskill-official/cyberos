// Trusted recovery import of one project archive (T-PORT01-03; REQ-EXP-02, REQ-EXP-04, AC-23; migration 0093). The authority
// is import_project_archive: S only, destination = the archive's own project, integrity, provenance, identity mapping and
// duplicate checks in one transaction, imported assertions stored as claims only. This module reads the zip (as downloaded from
// the project archive export: manifest.json, history.ndjson, persons.json, records/**.json, objects/<sha256>) and hands the function the
// manifest, the record files, the history events and the SHA-256 of each object's bytes, computed here from the bytes.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unzip } from "@/ui/zip";
import { DomainError, fromPostgres } from "./errors";
import type { RecoveryProvenance } from "./valueSets";

export type RecoveryArchive = { manifest: Record<string, unknown>; files: Record<string, unknown>; history: unknown[]; objects: Record<string, string>;
  /** The exact text of the manifest and of each file: the database reads the digests from it, because a JavaScript number does not keep 0.050000. */
  texts?: Record<string, string> };
export type RecoveryImport = {
  status: "imported"; import_id: string; project_id: string; export_id: string; manifest_sha256: string;
  provenance: RecoveryProvenance; complete: boolean;
  records: { held: number; differs: number; claim: number; claimed_before: number; missing: number };
  events: { present: number; claimed_before: number; claim: number };
  attachments: { held: number; bytes_verified: number; missing: number };
  actors: { mapped: string[]; unmapped: string[] }; note: string;
  /** An archive of 1.1.0 only: each type that the import does not restore, with its count (REQ-EXP-04). */
  not_restored?: Array<{ type: string; count: number }>;
};

const parse = (path: string, b: Uint8Array): unknown => {
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b)); }
  catch { throw new DomainError("UNPROCESSABLE", `${path} is not UTF-8 JSON`); }
};

/** The zip's entries → the archive the import function checks. A damaged zip, a file that is not JSON, or object bytes that no
 *  attachment of the manifest lists, is refused here (the database refuses an unlisted record file; PR #363 review, finding 8). */
export function readArchive(zipBytes: Uint8Array): RecoveryArchive {
  let entries: Map<string, Uint8Array>;
  try { entries = unzip(zipBytes); } catch (e) { throw new DomainError("UNPROCESSABLE", `archive refused: ${(e as Error).message}`); }
  const m = entries.get("manifest.json");
  if (!m) throw new DomainError("UNPROCESSABLE", "archive refused: no manifest.json");
  const manifest = parse("manifest.json", m);
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw new DomainError("UNPROCESSABLE", "manifest.json is not an object");
  const historyName = typeof (manifest as { history?: unknown }).history === "string" ? (manifest as { history: string }).history : "history.ndjson";
  const h = entries.get(historyName);
  if (!h) throw new DomainError("UNPROCESSABLE", `archive refused: the manifest names ${historyName}, which is not in the archive`);
  const history = new TextDecoder().decode(h).split("\n").filter((l) => l.trim() !== "").map((l, i) => {
    try { return JSON.parse(l) as unknown; } catch { throw new DomainError("UNPROCESSABLE", `${historyName} line ${i + 1} is not JSON`); }
  });
  const text = (b: Uint8Array) => new TextDecoder().decode(b);
  const texts: Record<string, string> = { "manifest.json": text(m) };
  const files: Record<string, unknown> = {}; const objects: Record<string, string> = {};
  for (const [path, bytes] of entries) {
    if (path === "manifest.json" || path === historyName) continue;
    if (path.startsWith("objects/")) objects[path] = createHash("sha256").update(bytes).digest("hex");
    else { files[path] = parse(path, bytes); texts[path] = text(bytes); }
  }
  const attachments = (manifest as { attachments?: unknown }).attachments;
  const listed = new Set((Array.isArray(attachments) ? attachments : []).map((a: unknown) => (a as { path?: unknown } | null)?.path));
  const unlisted = Object.keys(objects).filter((p) => !listed.has(p)).length;
  if (unlisted) throw new DomainError("UNPROCESSABLE", `[sdd:input_shape] archive refused: ${unlisted} file${unlisted === 1 ? "" : "s"} under objects/ ${unlisted === 1 ? "is" : "are"} not listed in the manifest's attachments`);
  return { manifest: manifest as Record<string, unknown>, files, history, objects, texts };
}

export async function importProjectArchive(db: SupabaseClient, a: { projectId: string; archive: RecoveryArchive; identityMap: Record<string, string> | null; origin: string | null; actorId: string; requestId: string }) {
  const { texts, history, objects } = a.archive;   // one copy of each file, so the size limit counts it one time
  const { data, error } = await db.rpc("import_project_archive", { p_project: a.projectId, p_archive: texts ? { texts, history, objects } : a.archive, p_identity_map: a.identityMap,
    p_origin: a.origin, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as RecoveryImport;
}

/** The request body's optional fields: an identity map {archive actor id: user id here} and the origin S states. */
export function requireIdentityMap(v: unknown): Record<string, string> | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object" || Array.isArray(v) || Object.values(v).some((x) => typeof x !== "string"))
    throw new DomainError("UNPROCESSABLE", "identityMap maps archive actor ids to user ids");
  return v as Record<string, string>;
}
export function requireOrigin(v: unknown): string | null {
  if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v !== "string" || v.length > 500 || /[\r\n]/.test(v)) throw new DomainError("UNPROCESSABLE", "origin is one line of at most 500 characters");
  return v.trim();
}
