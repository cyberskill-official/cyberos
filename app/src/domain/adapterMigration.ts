// Adapter version migration (T-ADAPT01-04; spec v0.3 §9 REQ-ADP-06; AC-28; baseline v0.2 §7 "Compatibility and upstream changes").
// A dry-run re-projects every current approved revision with the pinned and the target adapter versions side by side — nothing is
// published — and reports the semantic difference: changed, added and removed files, stable ids lost, gained or remapped, newly
// dropped fields, target validation errors, and a rollback rehearsal (the pinned version reproduces the published bytes). Apply
// takes exactly the latest successful dry-run, recomputed and unchanged; rollback re-pins the previous version. Approved subjects,
// decisions and acceptance are never touched; published projections are kept.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ADAPTER_VERSIONS, adapterAt, type VersionRegistry } from "@/adapters";
import { readProjectionManifest } from "@/adapters/manifest";
import type { ExternalToolConfig, Projection } from "@/adapters/types";
import { DomainError, fromPostgres } from "./errors";
import { GOD_SDD_CODES } from "./god";
import { requireUuid } from "./membership";
import { requireSha } from "./packages";
import { pinnedVersion, probeFor, replayed, toRevisionInput } from "./projections";
import { inSet, TOOLKIT_ADAPTERS, type MigrationStep } from "./valueSets";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
type Cfg = { enabled: boolean; generation: number; declared: ExternalToolConfig; probe: unknown; adapter_version: string | null };
type Sources = { config: Cfg; sources: Array<Parameters<typeof toRevisionInput>[0] & { published: { id: string; manifest: unknown; config_generation: number } | null }> };

const files = (p: Projection | null) => new Map((p?.files ?? []).map((f) => [f.path, f.sha256]));
const ids = (p: Projection | null) => new Map((p?.mapping ?? []).map((m) => [`${m.kind}:${m.native}`, m.projected]));
const lossFields = (p: Projection | null) => new Set((p?.loss.losses ?? []).map((l) => l.field));
const sorted = <T>(xs: Iterable<T>) => Array.from(xs).sort();

/** Deterministic report (no clock, no request ids) so applying can verify it is unchanged. */
export function migrationReport(src: Sources, adapter: string, from: string | null, to: string, registry: VersionRegistry) {
  const A = adapterAt(registry, adapter, from); const B = adapterAt(registry, adapter, to);
  if (!B) throw new DomainError("UNPROCESSABLE", `target ${adapter} version ${to} is not shipped in this build`);
  const gen = src.config.generation;
  const revisions = src.sources.map((s) => {
    const input = toRevisionInput(s);
    const fp = A ? A.project(input, { configGeneration: gen }) : null; const tp = B.project(input, { configGeneration: gen });
    const toErrors = B.validateProjection(tp, input).filter((d) => d.severity === "error").map((d) => `${d.code}: ${d.message}`);
    const ff = files(fp); const tf = files(tp); const fi = ids(fp); const ti = ids(tp); const fl = lossFields(fp); const tl = lossFields(tp);
    let rehearsal: { comparable: boolean; identical: boolean | null; reason?: string };
    if (!A) rehearsal = { comparable: false, identical: null, reason: `pinned version ${from ?? "(none)"} is not shipped; rollback cannot be rehearsed` };
    else if (!s.published) rehearsal = { comparable: false, identical: null, reason: "nothing published with the pinned version yet" };
    else {
      const m = readProjectionManifest(s.published.manifest);
      if (!m.usable) rehearsal = { comparable: false, identical: null, reason: m.reason };
      else {   // re-project with the pinned version at the generation the published copy names: rollback must reproduce those bytes
        const again = A.project(input, { configGeneration: s.published.config_generation });
        rehearsal = { comparable: true, identical: JSON.stringify(sorted(m.files.map((f) => `${f.path}=${f.sha256}`))) === JSON.stringify(sorted(again.files.map((f) => `${f.path}=${f.sha256}`))) };
      }
    }
    return { revision_id: input.revisionId, rev: input.rev, content_sha256: input.contentSha256,
      files: { added: sorted([...tf.keys()].filter((k) => !ff.has(k))), removed: sorted([...ff.keys()].filter((k) => !tf.has(k))),
               changed: sorted([...tf.keys()].filter((k) => ff.has(k) && ff.get(k) !== tf.get(k))) },
      ids: { lost: sorted([...fi.keys()].filter((k) => !ti.has(k))), gained: sorted([...ti.keys()].filter((k) => !fi.has(k))),
             remapped: sorted([...ti.keys()].filter((k) => fi.has(k) && fi.get(k) !== ti.get(k))) },
      dropped_fields: sorted([...tl].filter((k) => !fl.has(k))), recovered_fields: sorted([...fl].filter((k) => !tl.has(k))),
      target_errors: toErrors, rollback_rehearsal: rehearsal };
  });
  const ok = revisions.every((r) => r.target_errors.length === 0 && r.rollback_rehearsal.identical !== false);
  return { schema: "cyberos-adapter-migration/1", adapter, from: from ? { version: from, template_digest: A?.describe().pins.templateDigest ?? null } : null,
    to: { version: to, template_digest: B.describe().pins.templateDigest, toolkit: B.describe().pins.toolkit }, config_generation: gen, ok,
    summary: { revisions: revisions.length, changed_files: revisions.reduce((n, r) => n + r.files.changed.length + r.files.added.length + r.files.removed.length, 0),
      lost_ids: revisions.reduce((n, r) => n + r.ids.lost.length, 0), dropped_fields: revisions.reduce((n, r) => n + r.dropped_fields.length, 0),
      target_errors: revisions.reduce((n, r) => n + r.target_errors.length, 0) },
    revisions };
}

const adapterOf = (b: Record<string, unknown>) => {
  if (!inSet(TOOLKIT_ADAPTERS, b.adapter)) throw new DomainError("UNPROCESSABLE", `adapter must be ${TOOLKIT_ADAPTERS.join(" or ")}`);
  return b.adapter;
};
const versionOf = (v: unknown) => { if (typeof v !== "string" || !/^[0-9A-Za-z.+-]{1,40}$/.test(v)) throw new DomainError("UNPROCESSABLE", "toVersion must be an adapter version"); return v; };

export async function dryRunMigration(db: SupabaseClient, projectId: string, b: Record<string, unknown>, actorId: string, registry: VersionRegistry = ADAPTER_VERSIONS) {
  const adapter = adapterOf(b); const to = versionOf(b.toVersion); const requestId = requireUuid(b.requestId, "requestId");
  type DryRun = { status: Extract<MigrationStep, "dry_run" | "failed">; migration_id: string; report_sha256: string };
  // A retry of a dry-run already recorded gets the stored answer. It has no `report`: a new one can be different after an apply, and then it
  // does not agree with `report_sha256`.
  const stored = await replayed<DryRun>(db, requestId, "record_migration_dry_run", actorId);
  if (stored) return stored;
  const src = await call<Sources>(db, "project_projection_sources", { p_project: projectId, p_adapter: adapter, p_actor: actorId });
  const report = migrationReport(src, adapter, pinnedVersion(src.config), to, registry);
  const r = await call<DryRun>(db, "record_migration_dry_run", {
    p_project: projectId, p_adapter: adapter, p_from: pinnedVersion(src.config), p_to: to, p_report: report, p_ok: report.ok, p_actor: actorId, p_request_id: requestId }).catch((e: unknown) => {
    // The server reads the pin itself, so a target equal to the pin tells of a newer state: another session applied the migration first. The
    // screen then reads the page again. The database refuses it last, so a person who is not the approver still gets 403. The declared
    // sentence speaks of another version, so this case has its own words.
    if (to === pinnedVersion(src.config) && e instanceof DomainError && e.reason === "sdd:input_shape")
      throw new DomainError("STALE", `[sdd:adapter_pinned] The project is already pinned to ${adapter} version ${to}, so there is nothing to migrate; reload the page`);
    throw e;
  });
  return { ...r, report };
}

export async function applyMigration(db: SupabaseClient, projectId: string, b: Record<string, unknown>, actorId: string, registry: VersionRegistry = ADAPTER_VERSIONS) {
  const adapter = adapterOf(b); const to = versionOf(b.toVersion); const sha = requireSha(b.reportSha256, "reportSha256"); const requestId = requireUuid(b.requestId, "requestId");
  type Applied = { status: "applied"; from_version: string; to_version: string; generation: number; backup_generation: number };
  const stored = await replayed<Applied>(db, requestId, "apply_adapter_migration", actorId);   // before the recomputed report, which a done apply changes
  if (stored) return stored;
  const src = await call<Sources>(db, "project_projection_sources", { p_project: projectId, p_adapter: adapter, p_actor: actorId });
  const again = migrationReport(src, adapter, pinnedVersion(src.config), to, registry);
  const againSha = await call<string>(db, "canonical_sha256", { p: again });
  if (againSha !== sha) {
    const first = await replayed<Applied>(db, requestId, "apply_adapter_migration", actorId);   // a copy of this request can have applied it since the look above
    if (first) return first;
    throw new DomainError("STALE", "the revisions, adapters or configuration changed since the dry-run; dry-run again");
  }
  return call<Applied>(db, "apply_adapter_migration", {
    p_project: projectId, p_adapter: adapter, p_to: to, p_report_sha256: sha, p_probe: probeFor(registry, adapter, to, src.config.declared ?? {}), p_actor: actorId, p_request_id: requestId });
}

export async function rollbackMigration(db: SupabaseClient, projectId: string, b: Record<string, unknown>, actorId: string, registry: VersionRegistry = ADAPTER_VERSIONS) {
  const adapter = adapterOf(b); const requestId = requireUuid(b.requestId, "requestId");
  type RolledBack = { status: "rolled_back"; from_version: string; to_version: string; generation: number };
  const stored = await replayed<RolledBack>(db, requestId, "rollback_adapter_migration", actorId);   // before the newest-step check, which a done rollback changes
  if (stored) return stored;
  const v = await call<{ adapters: Array<Cfg & { adapter: string }>; migrations: Array<{ adapter: string; step: string; from_version: string; to_version: string }> }>(db, "project_adapters", { p_project: projectId, p_actor: actorId });
  const last = v.migrations.find((m) => m.adapter === adapter && (m.step === "applied" || m.step === "rolled_back"));
  if (!last || last.step !== "applied") {
    const first = await replayed<RolledBack>(db, requestId, "rollback_adapter_migration", actorId);   // a copy of this request can have rolled it back since the look above
    if (first) return first;
    throw new DomainError("UNPROCESSABLE", `[sdd:no_migration] ${GOD_SDD_CODES.no_migration} Detail: no applied migration to roll back for the pinned version`);
  }
  const cfg = v.adapters.find((a) => a.adapter === adapter)!;
  return call<RolledBack>(db, "rollback_adapter_migration", {
    p_project: projectId, p_adapter: adapter, p_probe: probeFor(registry, adapter, last.from_version, cfg.declared ?? {}), p_actor: actorId, p_request_id: requestId });
}
