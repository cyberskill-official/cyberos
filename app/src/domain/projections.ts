// Toolkit projections (T-ADAPT01-01; spec v0.3 §9; AC-25). The server reads the exact revision, computes the projection with the
// pinned adapter, validates it, and publishes it atomically through record_projection (migration 0021), which re-checks membership,
// the approved digest, the configuration generation and file integrity. This module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ADAPTER_VERSIONS, adapterAt, latestVersion, type VersionRegistry } from "@/adapters";
import type { Diagnostics, ExternalToolConfig, Projection, ProbeResult, RevisionInput } from "@/adapters/types";
import { DomainError, fromPostgres } from "./errors";
import { requireUuid } from "./membership";
import { inSet, TOOLKIT_ADAPTERS } from "./valueSets";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
/** The stored response of a request already done, or null. A retry gets it before any check made here, in the order the SQL
 *  writers keep (maintenance_guard, then replay, then the checks; ADR-001): recovery in progress still refuses it, another
 *  operation or actor on the id is ERR_CONFLICT (REC-AUDIT-005 db-discovery-ai-4#3). */
export async function replayed<T>(db: SupabaseClient, requestId: string, op: string, actorId: string): Promise<T | null> {
  await call(db, "maintenance_guard", {});
  return call<T | null>(db, "replay", { p_request_id: requestId, p_op: op, p_actor: actorId });
}
type Source = { revision_id: string; rev: number; status: string; content: Record<string, unknown>; content_sha256: string; created_at: string; package_id: string;
  package_title: string; project_id: string; project_name: string; package_ordinal: number; config: { enabled: boolean; generation: number; declared: ExternalToolConfig; probe: unknown; adapter_version: string | null };
  predecessor: { revision_id: string; rev: number; content: Record<string, unknown>; content_sha256: string } | null };

export const toRevisionInput = (s: Source): RevisionInput => ({ revisionId: s.revision_id, rev: s.rev, contentSha256: s.content_sha256, createdAt: s.created_at,
  status: s.status, packageId: s.package_id, packageTitle: s.package_title, packageOrdinal: Number(s.package_ordinal), projectName: s.project_name, content: s.content ?? {},
  predecessor: s.predecessor ? { revisionId: s.predecessor.revision_id, rev: s.predecessor.rev, contentSha256: s.predecessor.content_sha256, content: s.predecessor.content ?? {} } : null });

export class ProjectionInvalid extends DomainError {
  constructor(public readonly diagnostics: Diagnostics) { super("UNPROCESSABLE", "the projection failed validation; nothing was published"); }
}

/** The recorded probe of one adapter version's pinned contract against the declared configuration (nothing executed — baseline §7). */
export function probeFor(registry: VersionRegistry, name: string, version: string | null, declared: ExternalToolConfig): ProbeResult & { adapterVersion: string | null; templateDigest: string | null } {
  const a = adapterAt(registry, name, version);
  if (!a) return { compatible: false, declaredVersion: declared.version ?? "undeclared", supportedRange: "none",
    reasons: [version ? `adapter ${name} ${version} is unavailable in this build` : `adapter ${name} is unavailable in this build`], adapterVersion: version, templateDigest: null };
  const d = a.describe();
  return { ...a.probe(declared), adapterVersion: d.adapterVersion, templateDigest: d.pins.templateDigest };
}
/** The adapter version a configuration is pinned to (older rows: the version their probe was made with). */
export const pinnedVersion = (cfg: { adapter_version?: string | null; probe?: unknown }) =>
  cfg.adapter_version ?? ((cfg.probe as { adapterVersion?: string } | null)?.adapterVersion ?? null);

/** Compute, validate and publish a projection of one approved revision. Only the dependent action fails when the adapter is
 *  disabled, unavailable or incompatible; native work is never affected (REQ-ADP-04). */
export async function projectRevision(db: SupabaseClient, revisionId: string, b: Record<string, unknown>, actorId: string, registry: VersionRegistry = ADAPTER_VERSIONS) {
  const name = typeof b.adapter === "string" ? b.adapter : "";
  if (!inSet(TOOLKIT_ADAPTERS, name)) throw new DomainError("UNPROCESSABLE", `adapter must be ${TOOLKIT_ADAPTERS.join(" or ")} (catalog)`);
  const requestId = requireUuid(b.requestId, "requestId");
  type Published = { status: "published" | "unchanged"; projection_id: string; manifest_sha256: string; files: number };
  const stored = await replayed<Published>(db, requestId, "record_projection", actorId);   // its stored fields only: no losses, gaps or diagnostics
  if (stored) return stored;
  const src = await call<Source>(db, "projection_source", { p_revision: revisionId, p_adapter: name, p_actor: actorId });
  if (!src.config.enabled) throw new DomainError("UNPROCESSABLE", `adapter ${name} is not enabled for this project; native work is unaffected`);
  const pin = pinnedVersion(src.config) ?? latestVersion(registry, name);    // legacy rows without a pin: the newest shipped
  const adapter = adapterAt(registry, name, pin);
  if (!adapter) throw new DomainError("UNPROCESSABLE", `adapter ${name}${pin ? ` ${pin}` : ""} is enabled for this project but unavailable in this build; only projections are disabled, native work is unaffected — migrate to a shipped version`);
  const probe = adapter.probe(src.config.declared ?? {});
  if (!probe.compatible) throw new DomainError("UNPROCESSABLE", `adapter ${name} is incompatible with the declared configuration (${probe.reasons.join("; ")}; supported ${probe.supportedRange}); native work is unaffected`);
  const input = toRevisionInput(src);
  const p: Projection = adapter.project(input, { configGeneration: src.config.generation });
  const diagnostics = adapter.validateProjection(p, input);
  if (diagnostics.some((d) => d.severity === "error")) throw new ProjectionInvalid(diagnostics);
  const r = await call<Published>(db, "record_projection", {
    p_revision: revisionId, p_revision_sha256: p.sourceSha256, p_adapter: p.adapter, p_adapter_version: p.adapterVersion, p_template_digest: p.templateDigest,
    p_config_generation: p.configGeneration, p_namespace: p.namespace, p_files: p.files, p_mapping: p.mapping, p_loss: p.loss, p_diagnostics: diagnostics,
    p_actor: actorId, p_request_id: requestId });
  return { ...r, losses: p.loss.losses.length, gaps: p.loss.gaps.length, diagnostics };
}

/** Enable, disable or re-declare. A first configuration pins the newest shipped version; later calls keep the pin (no automatic
 *  upgrade — a version change is a migration, T-ADAPT01-04). `unchanged`: the newest settings version already has these settings,
 *  so nothing was recorded and `generation` is that version (T-STATE02-09). */
export async function setAdapterConfig(db: SupabaseClient, projectId: string, b: Record<string, unknown>, actorId: string, registry: VersionRegistry = ADAPTER_VERSIONS) {
  if (typeof b.enabled !== "boolean") throw new DomainError("UNPROCESSABLE", "enabled must be true or false");
  if (b.declared != null && (typeof b.declared !== "object" || Array.isArray(b.declared))) throw new DomainError("UNPROCESSABLE", "declared must be an object");
  const adapter = typeof b.adapter === "string" ? b.adapter : null; const declared = (b.declared ?? {}) as ExternalToolConfig;
  const requestId = requireUuid(b.requestId, "requestId");
  let pin: string | null = null;
  if (inSet(TOOLKIT_ADAPTERS, adapter)) {
    const cur = await call<{ adapter_version: string | null; probe: unknown }>(db, "adapter_config", { p_project: projectId, p_adapter: adapter });
    pin = pinnedVersion(cur) ?? latestVersion(registry, adapter);
  }
  return call<{ status: "configured" | "unchanged"; adapter: string; enabled: boolean; generation: number; adapter_version: string | null; probe: ReturnType<typeof probeFor> }>(db, "set_adapter_config", {
    p_project: projectId, p_adapter: adapter, p_enabled: b.enabled, p_declared: declared, p_actor: actorId, p_request_id: requestId,
    p_probe: adapter ? probeFor(registry, adapter, pin, declared) : null, p_adapter_version: pin });
}
