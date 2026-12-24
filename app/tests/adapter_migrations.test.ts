// T-ADAPT01-04 deciding evidence: AC-28 (spec v0.3 §9 REQ-ADP-06; baseline v0.2 §7 "Compatibility and upstream changes"; Gate 1
// DEC-063). Version pins with no automatic upgrade; capability/format detection against the declared configuration with unknown
// fields failing safe; migration dry-run with semantic diff, dropped fields and rollback rehearsal; apply only the latest unchanged
// successful dry-run; rollback; failed or interrupted migrations leave the current configuration and approved subjects unchanged.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { asRole, open, seed, U, type Db } from "./db";
import { ADAPTER_VERSIONS, type VersionRegistry } from "@/adapters";
import { speckit } from "@/adapters/speckit";
import { readProjectionManifest } from "@/adapters/manifest";
import { file, type ToolkitAdapter } from "@/adapters/types";
import { projectRevision, setAdapterConfig } from "@/domain/projections";
import { pageStateMoved } from "@/ui/outcomes";
import { applyMigration, dryRunMigration, rollbackMigration } from "@/domain/adapterMigration";

// Fixture adapter versions: 0.2.0 renames a tasks heading and newly drops a field (valid); 0.3.0 forges a task line (invalid).
const variant = (version: string, edit: (p: ReturnType<ToolkitAdapter["project"]>) => ReturnType<ToolkitAdapter["project"]>): ToolkitAdapter => ({
  ...speckit,
  describe: () => ({ ...speckit.describe(), adapterVersion: version, pins: { ...speckit.describe().pins, templateDigest: `${version.replace(/\D/g, "")}`.padEnd(64, "e") } }),
  project: (r, o) => {
    const p = edit(speckit.project(r, o));
    const files = p.files.map((f) => {                                   // the sidecar states this version and its losses
      if (!f.path.endsWith("cyberos.sidecar.json")) return f;
      const s = JSON.parse(f.content); s.adapter.version = version; s.losses = p.loss.losses; return file(f.path, JSON.stringify(s, null, 2) + "\n");
    });
    return { ...p, files, adapterVersion: version, templateDigest: `${version.replace(/\D/g, "")}`.padEnd(64, "e") };
  },
});
const v020 = variant("0.2.0", (p) => ({ ...p, files: p.files.map((f) => (f.path.endsWith("tasks.md") ? file(f.path, f.content.replace("## Tasks (CyberOS bounded tasks of this revision)", "## Tasks")) : f)),
  loss: { ...p.loss, losses: [...p.loss.losses, { field: "adr_refs", reason: "0.2.0 no longer projects ADR references", preservedIn: p.files[4].path }] } }));
const v030 = variant("0.3.0", (p) => ({ ...p, files: p.files.map((f) => (f.path.endsWith("tasks.md") ? file(f.path, f.content + "- [ ] T999 forged by a bad template\n") : f)) }));
const REG: VersionRegistry = { speckit: { "0.1.0": speckit, "0.2.0": v020, "0.3.0": v030 }, openspec: ADAPTER_VERSIONS.openspec };

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const client = () => ({ rpc: async (fn: string, args: Record<string, unknown>) => {
  const keys = Object.keys(args); const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
  try { const r = await db.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, vals); return { data: r.rows[0]?.r ?? null, error: null }; }
  catch (e) { return { data: null, error: { message: (e as Error).message } }; }
} }) as unknown as SupabaseClient;
const project_ = (reg: VersionRegistry = REG) => projectRevision(client(), rev.revision_id, { adapter: "speckit", requestId: randomUUID() }, U.demo, reg);
const dry = async (toVersion: string, actor = U.stephen, reg = REG) => {
  const r = await dryRunMigration(client(), project, { adapter: "speckit", toVersion, requestId: randomUUID() }, actor, reg);
  if (!("report" in r)) throw new Error("a new request id got a stored answer");
  return r;
};
const apply = (toVersion: string, reportSha256: string, reg = REG) => applyMigration(client(), project, { adapter: "speckit", toVersion, reportSha256, requestId: randomUUID() }, U.stephen, reg);
const rollback = (reg = REG) => rollbackMigration(client(), project, { adapter: "speckit", requestId: randomUUID() }, U.stephen, reg);
const cfg = () => rpc("adapter_config", [project, "speckit"]);
const core = async () => (await db.query<{ s: string }>(`select (select count(*) from decisions)::text || '/' ||
    (select string_agg(id::text || status || content_sha256, ',' order by id) from package_revisions) || '/' ||
    (select string_agg(coalesce(current_approved_revision::text, '-'), ',' order by id) from packages) || '/' || (select count(*) from authorizations)::text as s`)).rows[0].s;
const filesOf = async (id: string) => (await rpc("projection_files", [id, U.demo])).files.map((f: any) => `${f.path}=${f.sha256}`).sort();
let before: string; let first: { projection_id: string };

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Pins", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "Pins", text: "Pinned adapters." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: ["ADR-002"],
    plan: { text: "p" }, tasks: [{ id: "T-ADAPT01-04", title: "Pins and migrations" }], criteria: [{ id: "AC-28", text: "fail safely", check: "adapter_migrations.test" }] }), U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
  await setAdapterConfig(client(), project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen, ADAPTER_VERSIONS);
  before = await core();
});

describe("AC-28 pins and detection: no automatic upgrade; unknown versions and fields fail safely", () => {
  it("the first enablement pins the version shipped then; a build shipping newer versions keeps projecting with the pin", async () => {
    expect((await cfg()).adapter_version).toBe("0.1.0");
    first = await project_();
    expect((await rpc("revision_projections", [rev.revision_id, U.demo])).projections[0].adapter_version).toBe("0.1.0");
    const c = await setAdapterConfig(client(), project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen, REG);
    expect(c.adapter_version).toBe("0.1.0");                                                   // re-declaring keeps the pin (newest shipped is 0.3.0)
    await expect(rpc("set_adapter_config", [project, "speckit", true, "{}", U.stephen, randomUUID(), null, "0.2.0"])).rejects.toThrow(/changing it is a migration/);
    first = await project_();
  });

  it("unknown declared fields and unknown versions are not assumed compatible; projections stop, native work continues", async () => {
    const c = await setAdapterConfig(client(), project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0", extensions: ["x"] }, requestId: randomUUID() }, U.stephen, REG);
    expect(c.probe.compatible).toBe(false); expect(c.probe.reasons).toContain("unknown declared fields: extensions — not understood by this adapter version, so not assumed compatible");
    await expect(project_()).rejects.toThrow(/incompatible with the declared configuration/);
    expect((await rpc("export_task_bundle", [rev.revision_id, null, U.demo, randomUUID()])).status).toBe("exported");
    await setAdapterConfig(client(), project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen, REG);
    first = await project_();
  });

  it("a stored manifest of an unknown schema is readable but never compared or migrated; unknown optional fields survive", () => {
    const m = readProjectionManifest({ schema: "cyberos-projection/2", files: [{ path: "a", sha256: "b".repeat(64), bytes: 1 }], new_field: { kept: true } });
    expect(m).toMatchObject({ usable: false, schema: "cyberos-projection/2", extra: { new_field: { kept: true } } }); expect(m.reason).toMatch(/read-only/);
    expect(readProjectionManifest({ schema: "cyberos-projection/1", files: [], future_optional: 1 })).toMatchObject({ usable: true, extra: { future_optional: 1 } });
  });
});

describe("AC-28 migration: dry-run, apply exactly that dry-run, rollback; failures change nothing", () => {
  it("a target version that is not shipped is refused; only the approver migrates", async () => {
    await expect(dry("9.9.9")).rejects.toThrow(/not shipped in this build/);
    await expect(dry("0.2.0", U.demo)).rejects.toMatchObject({ code: "FORBIDDEN", reason: "sdd:not_approver", message: expect.stringMatching(/^\[sdd:not_approver\] .* Detail: only the designated approver migrates project adapters$/) });
  });

  it("a failed dry-run (target output invalid) is recorded as failed; apply is refused; the configuration and projections continue", async () => {
    const g = (await cfg()).generation;
    const r = await dry("0.3.0");
    expect(r.status).toBe("failed"); expect(r.report.ok).toBe(false); expect(r.report.revisions[0].target_errors[0]).toMatch(/^task-structure/);
    await expect(apply("0.3.0", r.report_sha256)).rejects.toThrow(/latest dry-run failed/);
    expect((await cfg()).generation).toBe(g); expect((await cfg()).adapter_version).toBe("0.1.0");
    expect((await project_()).status).toBe("unchanged");
  });

  it("a successful dry-run reports the semantic diff, newly dropped fields and a rollback rehearsal, and publishes nothing", async () => {
    const n = (await rpc("revision_projections", [rev.revision_id, U.demo])).projections.length;
    const r = await dry("0.2.0");
    expect(r.status).toBe("dry_run");
    const x = r.report.revisions[0];
    expect(x.files).toEqual({ added: [], removed: [], changed: ["specs/001-pins/cyberos.sidecar.json", "specs/001-pins/tasks.md"] });
    expect(x.ids).toEqual({ lost: [], gained: [], remapped: [] });
    expect(x.dropped_fields).toEqual(["adr_refs"]); expect(x.rollback_rehearsal).toEqual({ comparable: true, identical: true });
    expect(r.report.summary).toMatchObject({ revisions: 1, dropped_fields: 1, target_errors: 0 });
    expect((await rpc("revision_projections", [rev.revision_id, U.demo])).projections.length).toBe(n);
    expect(await core()).toBe(before);
  });

  it("apply is refused with another report digest or after the configuration changed; applying the fresh dry-run re-pins with the old generation kept as backup", async () => {
    let r = await dry("0.2.0");
    await expect(apply("0.2.0", "f".repeat(64))).rejects.toThrow(/changed since the dry-run/);
    // off and on again: a save of the same settings makes no new generation (T-STATE02-09)
    for (const enabled of [false, true]) await setAdapterConfig(client(), project, { adapter: "speckit", enabled, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen, REG);
    await expect(apply("0.2.0", r.report_sha256)).rejects.toThrow(/changed since the dry-run/);
    r = await dry("0.2.0");
    const g = (await cfg()).generation;
    const a = await apply("0.2.0", r.report_sha256);
    expect(a).toMatchObject({ status: "applied", from_version: "0.1.0", to_version: "0.2.0", generation: g + 1, backup_generation: g });
    expect((await cfg()).adapter_version).toBe("0.2.0");
    const p = await project_(); expect(p.status).toBe("published");
    const files = await rpc("projection_files", [p.projection_id, U.demo]);
    expect(files.files.find((f: any) => f.path.endsWith("tasks.md")).content).toContain("## Tasks\n");
    const list = (await rpc("revision_projections", [rev.revision_id, U.demo])).projections;
    expect(list.filter((x: any) => x.adapter_version === "0.1.0").every((x: any) => x.current_generation === false)).toBe(true);   // kept, out of date
    await expect(rpc("record_projection", [rev.revision_id, rev.content_sha256, "speckit", "0.1.0", "a".repeat(64), g + 1, "speckit",
      JSON.stringify([{ path: "x.md", content: "x", sha256: "2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881", bytes: 1 }]), "[]", "{}", "[]", U.demo, randomUUID()]))
      .rejects.toThrow(/pinned to speckit adapter version 0\.2\.0, not 0\.1\.0/);
    expect(await core()).toBe(before);
  });

  it("rollback re-pins the previous version, which reproduces the originally published bytes; a second rollback is refused", async () => {
    const r = await rollback();
    expect(r).toMatchObject({ status: "rolled_back", from_version: "0.2.0", to_version: "0.1.0" });
    expect((await cfg()).adapter_version).toBe("0.1.0");
    const p = await project_(); expect(p.status).toBe("published");
    // the same bytes for every projected document; the sidecar differs only in the configuration generation it names (provenance)
    const content = (xs: string[]) => xs.filter((x) => !x.includes("cyberos.sidecar.json"));
    expect(content(await filesOf(p.projection_id))).toEqual(content(await filesOf(first.projection_id)));
    const side = async (id: string) => { const s = JSON.parse((await rpc("projection_files", [id, U.demo])).files.find((f: any) => f.path.endsWith("sidecar.json")).content); delete s.config_generation; return s; };
    expect(await side(p.projection_id)).toEqual(await side(first.projection_id));
    await expect(rollback()).rejects.toMatchObject({ code: "UNPROCESSABLE", reason: "sdd:no_migration" });   // the code that the screen reads (review of 6bef89b0d, M-1)
    const m = (await rpc("project_adapters", [project, U.demo])).migrations.map((x: any) => x.step);
    expect(m.slice(0, 4)).toEqual(["rolled_back", "applied", "dry_run", "dry_run"]);
    await expect(db.exec(`update adapter_migrations set step = 'applied'`)).rejects.toThrow(/immutable/);
    expect(await core()).toBe(before);
  });

  it("a pinned version no longer shipped degrades to native (projections unavailable) and can still be migrated away from", async () => {
    const shrunk: VersionRegistry = { speckit: { "0.2.0": v020 }, openspec: REG.openspec };
    await expect(project_(shrunk)).rejects.toThrow(/speckit 0\.1\.0 is enabled for this project but unavailable in this build/);
    expect((await rpc("export_task_bundle", [rev.revision_id, null, U.demo, randomUUID()])).status).toBe("exported");
    const r = await dry("0.2.0", U.stephen, shrunk);
    expect(r.status).toBe("dry_run"); expect(r.report.revisions[0].rollback_rehearsal).toMatchObject({ comparable: false, identical: null });
    expect((await apply("0.2.0", r.report_sha256, shrunk)).to_version).toBe("0.2.0");
    expect((await project_(shrunk)).status).toBe("published");
  });

  it("anon and authenticated cannot execute the migration functions", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select record_migration_dry_run($1,'speckit','0.1.0','0.2.0','{}',true,$2,$3)`, [project, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select apply_adapter_migration($1,'speckit','0.2.0',$2,'{}',$3,$4)`, [project, "a".repeat(64), U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select project_projection_sources($1,'speckit',$2)`, [project, U.demo])).rejects.toThrow(/permission denied/);
      });
    }
  });
});

// REC-AUDIT-005 db-discovery-ai-4#3 (ADR-001: one idempotency boundary): a retry of a request that already succeeded gets its stored
// response, as the SQL writers give it (maintenance_guard, then replay, then the checks), before any check made in TypeScript: the
// recomputed report of an apply, the newest step of a rollback, the "not enabled" of a projection. Explicit request ids, so they replay.
describe("a retried request that already succeeded returns its stored response, not a refusal", () => {
  const rb = randomUUID(), ap = randomUUID(), pr = randomUUID();
  let applyBody: Record<string, unknown>;
  it("rollback, apply and projection retries replay; a projection retry replays after the adapter is disabled", async () => {
    const r1 = await rollbackMigration(client(), project, { adapter: "speckit", requestId: rb }, U.stephen, REG);
    expect(r1.status).toBe("rolled_back");
    expect(await rollbackMigration(client(), project, { adapter: "speckit", requestId: rb }, U.stephen, REG)).toEqual(r1);
    applyBody = { adapter: "speckit", toVersion: "0.2.0", reportSha256: (await dry("0.2.0")).report_sha256, requestId: ap };
    const a1 = await applyMigration(client(), project, applyBody, U.stephen, REG);
    expect(a1.status).toBe("applied");
    expect(await applyMigration(client(), project, applyBody, U.stephen, REG)).toEqual(a1);
    const p1 = await projectRevision(client(), rev.revision_id, { adapter: "speckit", requestId: pr }, U.demo, REG);
    expect(p1.status).toBe("published");
    await setAdapterConfig(client(), project, { adapter: "speckit", enabled: false, requestId: randomUUID() }, U.stephen, REG);
    expect(await projectRevision(client(), rev.revision_id, { adapter: "speckit", requestId: pr }, U.demo, REG))
      .toMatchObject({ status: "published", projection_id: p1.projection_id, manifest_sha256: p1.manifest_sha256 });
  });
  it("while recovery is in progress a retry is refused like the write itself (maintenance first), then replays again", async () => {
    await rpc("set_maintenance", [true, "restore drill", U.stephen, randomUUID()]);
    await expect(applyMigration(client(), project, applyBody, U.stephen, REG)).rejects.toMatchObject({ code: "UNAVAILABLE" });
    await rpc("set_maintenance", [false, null, U.stephen, randomUUID()]);
    expect((await applyMigration(client(), project, applyBody, U.stephen, REG)).status).toBe("applied");
  });
});

describe("a dry-run to the version that the project is pinned to (review of 98e1a8ead, L-1)", () => {
  it("another session applied the migration first: the refusal names the pin, so the screen reads the page again; a retry of the first dry-run gets its first answer", async () => {
    await setAdapterConfig(client(), project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen, REG);
    const pin = (await cfg()).adapter_version as string; const to = pin === "0.1.0" ? "0.2.0" : "0.1.0";
    const body = { adapter: "speckit", toVersion: to, requestId: randomUUID() }; const first = await dryRunMigration(client(), project, body, U.stephen, REG);
    await apply(to, first.report_sha256);
    await expect(dry(to)).rejects.toMatchObject({ code: "STALE", reason: "sdd:adapter_pinned", message: `[sdd:adapter_pinned] The project is already pinned to speckit version ${to}, so there is nothing to migrate; reload the page` });
    expect(pageStateMoved({ status: 412, data: { reason: "sdd:adapter_pinned" } })).toBe(true);
    expect(await dryRunMigration(client(), project, body, U.stephen, REG)).toEqual(Object.fromEntries(Object.entries(first).filter(([k]) => k !== "report")));   // no report that differs from its fingerprint
  });
});
