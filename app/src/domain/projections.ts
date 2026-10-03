// Toolkit projections (T-ADAPT01-01; spec v0.3 §9; AC-25). The server reads the exact revision, computes the projection with the
// pinned adapter, validates it, and publishes it atomically through record_projection (migration 0021), which re-checks membership,
// the approved digest, the configuration generation and file integrity. This module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { adapterFor } from "@/adapters";
import type { Diagnostics, Projection, RevisionInput } from "@/adapters/types";
import { DomainError, fromPostgres } from "./errors";
import { requireUuid } from "./membership";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
type Source = { revision_id: string; rev: number; status: string; content: Record<string, unknown>; content_sha256: string; created_at: string; package_id: string;
  package_title: string; project_id: string; project_name: string; package_ordinal: number; config: { enabled: boolean; generation: number };
  predecessor: { revision_id: string; rev: number; content: Record<string, unknown>; content_sha256: string } | null };

export const toRevisionInput = (s: Source): RevisionInput => ({ revisionId: s.revision_id, rev: s.rev, contentSha256: s.content_sha256, createdAt: s.created_at,
  status: s.status, packageId: s.package_id, packageTitle: s.package_title, packageOrdinal: Number(s.package_ordinal), projectName: s.project_name, content: s.content ?? {},
  predecessor: s.predecessor ? { revisionId: s.predecessor.revision_id, rev: s.predecessor.rev, contentSha256: s.predecessor.content_sha256, content: s.predecessor.content ?? {} } : null });

export class ProjectionInvalid extends DomainError {
  constructor(public readonly diagnostics: Diagnostics) { super("UNPROCESSABLE", "the projection failed validation; nothing was published"); }
}

/** Compute, validate and publish a projection of one approved revision. */
export async function projectRevision(db: SupabaseClient, revisionId: string, b: Record<string, unknown>, actorId: string) {
  const name = typeof b.adapter === "string" ? b.adapter : "";
  const adapter = adapterFor(name);
  if (!adapter) throw new DomainError("UNPROCESSABLE", "adapter must be one this build ships (speckit, openspec)");
  const requestId = requireUuid(b.requestId, "requestId");
  const src = await call<Source>(db, "projection_source", { p_revision: revisionId, p_adapter: name, p_actor: actorId });
  if (!src.config.enabled) throw new DomainError("UNPROCESSABLE", `adapter ${name} is not enabled for this project; native work is unaffected`);
  const input = toRevisionInput(src);
  const p: Projection = adapter.project(input, { configGeneration: src.config.generation });
  const diagnostics = adapter.validateProjection(p, input);
  if (diagnostics.some((d) => d.severity === "error")) throw new ProjectionInvalid(diagnostics);
  const r = await call<{ status: "published" | "unchanged"; projection_id: string; manifest_sha256: string; files: number }>(db, "record_projection", {
    p_revision: revisionId, p_revision_sha256: p.sourceSha256, p_adapter: p.adapter, p_adapter_version: p.adapterVersion, p_template_digest: p.templateDigest,
    p_config_generation: p.configGeneration, p_namespace: p.namespace, p_files: p.files, p_mapping: p.mapping, p_loss: p.loss, p_diagnostics: diagnostics,
    p_actor: actorId, p_request_id: requestId });
  return { ...r, losses: p.loss.losses.length, gaps: p.loss.gaps.length, diagnostics };
}

export const setAdapterConfig = (db: SupabaseClient, projectId: string, b: Record<string, unknown>, actorId: string) => {
  if (typeof b.enabled !== "boolean") throw new DomainError("UNPROCESSABLE", "enabled must be true or false");
  if (b.declared != null && (typeof b.declared !== "object" || Array.isArray(b.declared))) throw new DomainError("UNPROCESSABLE", "declared must be an object");
  return call<{ status: "configured"; adapter: string; enabled: boolean; generation: number }>(db, "set_adapter_config", {
    p_project: projectId, p_adapter: typeof b.adapter === "string" ? b.adapter : null, p_enabled: b.enabled, p_declared: b.declared ?? {}, p_actor: actorId,
    p_request_id: requireUuid(b.requestId, "requestId") });
};
