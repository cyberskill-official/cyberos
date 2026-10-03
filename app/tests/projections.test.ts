// T-ADAPT01-01 deciding evidence, publication half: AC-25 (projections are exports — they cannot change approvals, scope or
// acceptance) and the atomic/idempotent publication and late-write rules of REQ-ADP-04 that the projection relies on (spec v0.3 §9;
// baseline v0.2 §7 configuration table; Gate 1 DEC-063). Toggle combinations and disable-in-flight are T-ADAPT01-03.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import { speckit } from "@/adapters/speckit";
import { openspec } from "@/adapters/openspec";
import { file } from "@/adapters/types";
import { toRevisionInput } from "@/domain/projections";

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = JSON.stringify({ spec_set: { title: "Projected", text: "A spec." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: ["ADR-002"], plan: { text: "plan" },
  tasks: [{ id: "T-ADAPT01-01", title: "Spec Kit projection", criteria: ["AC-25"] }], criteria: [{ id: "AC-25", text: "semantics preserved", check: "projections.test" }],
  capabilities: ["CAP-adapters"] });
const configure = (enabled: boolean, actor = U.stephen) => rpc("set_adapter_config", [project, "speckit", enabled, JSON.stringify({ version: "1.0.14.dev0" }), actor, randomUUID()]);
async function compute(revisionId = rev.revision_id, actor = U.demo, name: "speckit" | "openspec" = "speckit") {
  const a = name === "speckit" ? speckit : openspec;
  const src = await rpc("projection_source", [revisionId, name, actor]);
  const input = toRevisionInput(src); const p = a.project(input, { configGeneration: src.config.generation });
  return { p, d: a.validateProjection(p, input), src };
}
const publish = (p: any, d: any, o: { revision?: string; sha?: string; gen?: number; files?: unknown; actor?: string; req?: string } = {}) =>
  rpc("record_projection", [o.revision ?? rev.revision_id, o.sha ?? p.sourceSha256, p.adapter, p.adapterVersion, p.templateDigest, o.gen ?? p.configGeneration, p.namespace,
    JSON.stringify(o.files ?? p.files), JSON.stringify(p.mapping), JSON.stringify(p.loss), JSON.stringify(d), o.actor ?? U.demo, o.req ?? randomUUID()]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Adapters", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, content, U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
});

describe("adapter configuration: off by default; the approver enables; every change is a generation", () => {
  it("absent configuration is disabled at generation 0; only A configures; adapters outside the catalog are refused", async () => {
    expect(await rpc("adapter_config", [project, "speckit"])).toMatchObject({ enabled: false, generation: 0 });
    await expect(configure(true, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(rpc("set_adapter_config", [project, "kiro", true, "{}", U.stephen, randomUUID()])).rejects.toThrow(/catalog/);
    const { p, d } = await compute();
    await expect(publish(p, d)).rejects.toThrow(/not enabled for this project/);
    expect(await configure(true)).toMatchObject({ status: "configured", enabled: true, generation: 1 });
  });
});

describe("AC-25 publication: atomic, exact, idempotent, and never authority", () => {
  it("publishes the files, mapping and losses of the exact approved revision in one immutable row", async () => {
    const { p, d } = await compute();
    expect(d.filter((x) => x.severity === "error")).toEqual([]);
    const r = await publish(p, d);
    expect(r).toMatchObject({ status: "published", files: 5 });
    const list = await rpc("revision_projections", [rev.revision_id, U.demo]);
    expect(list.projections[0].manifest).toMatchObject({ schema: "cyberos-projection/1", adapter: "speckit", config_generation: 1,
      source: { revision_id: rev.revision_id, content_sha256: rev.content_sha256 } });
    expect(list.projections[0].manifest.files.map((f: any) => f.path)).toEqual([...p.files.map((f) => f.path)].sort());
    expect(list.projections[0].loss.losses.map((l: any) => l.field)).toContain("capabilities");
    const files = await rpc("projection_files", [r.projection_id, U.stephen]);
    expect(files.files.find((f: any) => f.path.endsWith("tasks.md")).content).toContain("- [ ] T001 Spec Kit projection (CyberOS T-ADAPT01-01; criteria AC-25)");
    await expect(db.exec(`update projections set namespace = 'x'`)).rejects.toThrow(/immutable/);
    await expect(db.exec(`delete from adapter_configs`)).rejects.toThrow(/immutable/);
  });

  it("a retry (same request, or same revision/adapter/version/template/generation) returns the one projection", async () => {
    const { p, d } = await compute(); const req = randomUUID();
    const a = await publish(p, d, { req }); expect(await publish(p, d, { req })).toEqual(a);
    expect(a.status).toBe("unchanged");
    expect((await db.query<{ n: number }>(`select count(*)::int n from projections`)).rows[0].n).toBe(1);
  });

  it("refuses a stale digest, an unapproved revision, tampered or unsafe files, failed validation, and non-members", async () => {
    const { p, d } = await compute();
    await expect(publish(p, d, { sha: "f".repeat(64) })).rejects.toThrow(/ERR_STALE/);
    const draft = await rpc("create_revision", [pkg, rev.revision_id, content.replace("A spec.", "Edited."), U.demo, randomUUID()]);
    const dr = await compute(draft.revision_id);
    await expect(publish(dr.p, dr.d, { revision: draft.revision_id })).rejects.toThrow(/only an approved revision/);
    await configure(true); const fresh = await compute();                                              // generation 2: a new key
    const tampered = fresh.p.files.map((f, i) => (i === 1 ? { ...f, content: f.content + "x" } : f));
    await expect(publish(fresh.p, fresh.d, { files: tampered })).rejects.toThrow(/does not match its digest/);
    await expect(publish(fresh.p, fresh.d, { files: [...fresh.p.files, file("../escape.md", "x")] })).rejects.toThrow(/unsafe projected path/);
    await expect(publish(fresh.p, [{ severity: "error", code: "task-structure", message: "forged" }])).rejects.toThrow(/failed validation; nothing was published/);
    await expect(publish(fresh.p, fresh.d, { actor: U.outsider })).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(rpc("projection_source", [rev.revision_id, "speckit", U.outsider])).rejects.toThrow(/ERR_FORBIDDEN/);
    expect((await db.query<{ n: number }>(`select count(*)::int n from projections where config_generation = 2`)).rows[0].n).toBe(0);   // nothing half-published
  });

  it("a projection computed under an older configuration generation is refused after a change (late write)", async () => {
    const { p, d } = await compute();                       // generation 2
    await configure(true);                                  // generation 3
    await expect(publish(p, d)).rejects.toThrow(/configuration changed \(generation 2 now 3\)/);
    await configure(false);                                 // generation 4: disabled
    await expect(publish(p, d, { gen: 4 })).rejects.toThrow(/not enabled/);
    const list = await rpc("revision_projections", [rev.revision_id, U.demo]);
    expect(list.projections).toHaveLength(1); expect(list.projections[0].current_generation).toBe(false);   // prior exports retained
  });

  it("projecting changes no approval, scope, authorization or acceptance; editing the projected files changes nothing in CyberOS", async () => {
    const snap = async () => (await db.query<{ s: string }>(`select (select count(*) from decisions)::text || '/' ||
        (select string_agg(id::text || status || content_sha256, ',' order by id) from package_revisions) || '/' ||
        (select coalesce(current_approved_revision::text, '') from packages where id = '${pkg}') || '/' || (select count(*) from authorizations)::text as s`)).rows[0].s;
    const before = await snap();
    await configure(true); const { p, d } = await compute(); await publish(p, d);
    const appended = p.files.map((f) => (f.path.endsWith("tasks.md") ? file(f.path, f.content.replace("- [ ] T001", "- [x] T001") + "- [ ] T002 appended by converge\n") : f));
    expect(speckit.validateProjection({ ...p, files: appended }, toRevisionInput(await rpc("projection_source", [rev.revision_id, "speckit", U.demo])))
      .map((x) => x.code)).toEqual(expect.arrayContaining(["checked-task", "task-structure"]));   // an external edit is a proposal at most, flagged, never applied
    expect(await snap()).toBe(before);
  });

  it("T-ADAPT01-02: an OpenSpec projection of a replacement revision is a delta against its predecessor, in its own namespace and configuration", async () => {
    const next = await rpc("create_revision", [pkg, rev.revision_id, content.replace('"text":"semantics preserved"', '"text":"semantics and stable ids preserved"').replace("A spec.", "A spec, revised."), U.demo, randomUUID()]);
    await rpc("declare_contribution", [next.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [next.revision_id, next.content_sha256, U.demo, randomUUID()]);
    await rpc("gate1_approve", [next.revision_id, next.content_sha256, U.stephen, randomUUID(), null]);
    const { p: off, d: offD } = await compute(next.revision_id, U.demo, "openspec");
    await expect(publish(off, offD, { revision: next.revision_id })).rejects.toThrow(/adapter openspec is not enabled/);   // its own toggle, independent of Spec Kit
    await rpc("set_adapter_config", [project, "openspec", true, JSON.stringify({ version: "1.13.2" }), U.stephen, randomUUID()]);
    const { p, d, src } = await compute(next.revision_id, U.demo, "openspec");
    expect(src.predecessor.revision_id).toBe(rev.revision_id);
    expect(d.filter((x) => x.severity === "error")).toEqual([]);
    expect(p.files.find((f) => f.path.endsWith("spec.md"))!.content).toContain("## MODIFIED Requirements\n\n### Requirement: AC-25\nsemantics and stable ids preserved");
    const r = await publish(p, d, { revision: next.revision_id });
    expect(r.status).toBe("published");
    const list = await rpc("revision_projections", [next.revision_id, U.demo]);
    expect(list.projections.map((x: any) => [x.adapter, x.namespace, x.config_generation])).toEqual([["openspec", "openspec", 1]]);
    expect(list.projections[0].manifest.files.every((f: any) => f.path.startsWith("openspec/changes/"))).toBe(true);
    rev = next;
  });

  it("anon and authenticated cannot execute the functions", async () => {
    const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
    const pinned = (f: () => Promise<void>) => (pin ? pin(f) : f());
    for (const role of ["anon", "authenticated"]) {
      await pinned(async () => {
        await db.exec(`set role ${role}`);
        try {
          await expect(db.query(`select set_adapter_config($1,'speckit',true,'{}',$2,$3)`, [project, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
          await expect(db.query(`select projection_source($1,'speckit',$2)`, [rev.revision_id, U.demo])).rejects.toThrow(/permission denied/);
          await expect(db.query(`select record_projection($1,$2,'speckit','0.1.0',$3,1,'speckit','[]','[]','{}','[]',$4,$5)`,
            [rev.revision_id, rev.content_sha256, "a".repeat(64), U.demo, randomUUID()])).rejects.toThrow(/permission denied/);
        } finally { await db.exec(`reset role`); }
      });
    }
  });
});
