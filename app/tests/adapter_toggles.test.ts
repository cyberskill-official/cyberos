// T-ADAPT01-03 deciding evidence: AC-24 (spec v0.3 §9 REQ-ADP-02/04; baseline v0.2 §7 configuration table; Gate 1 DEC-063).
// Independent toggles and the four combinations on isolated projections of the same core revision; enabled-but-unavailable and
// incompatible adapters explain why and disable only projections; disabling (also in flight) refuses late writes while prior
// exports and core work are kept; an interrupted publish is idempotent and never half-published.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seed, U, type Db } from "./db";
import { ADAPTER_VERSIONS as ADAPTERS } from "@/adapters";
import { projectRevision, setAdapterConfig } from "@/domain/projections";

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
type Hook = (fn: string, args: Record<string, unknown>, forward: () => Promise<{ data: unknown; error: { message: string } | null }>) => Promise<{ data: unknown; error: { message: string } | null }>;
const client = (hook?: Hook) => ({
  rpc: async (fn: string, args: Record<string, unknown>) => {
    const forward = async () => {
      const keys = Object.keys(args);
      const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
      try { const r = await db.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, vals); return { data: r.rows[0]?.r ?? null, error: null }; }
      catch (e) { return { data: null, error: { message: (e as Error).message } }; }
    };
    return hook ? hook(fn, args, forward) : forward();
  },
}) as unknown as SupabaseClient;
const configure = (adapter: string, enabled: boolean, declared: Record<string, unknown> = adapter === "speckit" ? { version: "1.0.14.dev0" } : { version: "1.13.2" }, registry = ADAPTERS) =>
  setAdapterConfig(client(), project, { adapter, enabled, declared, requestId: randomUUID() }, U.stephen, registry);
const projectWith = (adapter: string, o: { c?: SupabaseClient; req?: string; registry?: typeof ADAPTERS; revision?: string } = {}) =>
  projectRevision(o.c ?? client(), o.revision ?? rev.revision_id, { adapter, requestId: o.req ?? randomUUID() }, U.demo, o.registry ?? ADAPTERS);
const count = async (sql: string) => (await db.query<{ n: number }>(`select count(*)::int n from ${sql}`)).rows[0].n;
const core = async () => (await db.query<{ s: string }>(`select (select count(*) from decisions)::text || '/' ||
    (select string_agg(id::text || status || content_sha256, ',' order by id) from package_revisions) || '/' ||
    (select string_agg(coalesce(current_approved_revision::text, '-'), ',' order by id) from packages) || '/' || (select count(*) from authorizations)::text as s`)).rows[0].s;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Toggles", U.stephen, randomUUID()])).package_id;
  const content = JSON.stringify({ spec_set: { title: "Toggles", text: "Both, either or neither." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: ["ADR-002"],
    plan: { text: "p" }, tasks: [{ id: "T-ADAPT01-03", title: "Toggles" }], criteria: [{ id: "AC-24", text: "four combinations", check: "adapter_toggles.test" }] });
  rev = await rpc("create_revision", [pkg, null, content, U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
});

describe("AC-24: four combinations on isolated projections of the same core revision", () => {
  it("neither enabled: the native loop works and every projection is refused", async () => {
    await expect(projectWith("speckit")).rejects.toThrow(/not enabled/);
    await expect(projectWith("openspec")).rejects.toThrow(/not enabled/);
    expect((await rpc("export_task_bundle", [rev.revision_id, null, U.demo, randomUUID()])).status).toBe("exported");
    expect((await rpc("export_project_archive", [project, U.stephen, randomUUID()])).status).toBe("exported");
    const pkg2 = (await rpc("create_package", [project, "Native only", U.stephen, randomUUID()])).package_id;
    const r = await rpc("create_revision", [pkg2, null, JSON.stringify({ spec_set: { title: "n", text: "n" }, policy_version: "P", plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-22", text: "t", check: "c" }] }), U.demo, randomUUID()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
    expect((await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null])).status).toBe("approved");
    expect(await count("adapter_configs")).toBe(0); expect(await count("projections")).toBe(0);
  });

  it("Spec Kit only: Spec Kit projects without loading or configuring OpenSpec", async () => {
    const c = await configure("speckit", true);
    expect(c.probe).toMatchObject({ compatible: true, adapterVersion: "0.1.0" });
    expect((await projectWith("speckit")).status).toBe("published");
    await expect(projectWith("openspec")).rejects.toThrow(/openspec is not enabled/);
    expect(await count("adapter_configs where adapter = 'openspec'")).toBe(0);
  });

  it("OpenSpec only: Spec Kit off, OpenSpec projects; the earlier Spec Kit export is retained", async () => {
    await configure("speckit", false); await configure("openspec", true);
    expect((await projectWith("openspec")).status).toBe("published");
    await expect(projectWith("speckit")).rejects.toThrow(/speckit is not enabled/);
    expect(await count("projections where adapter = 'speckit'")).toBe(1);
  });

  it("both enabled: separate manifests and namespaces with disjoint paths from the same source digest; no competing core writer", async () => {
    const before = await core();
    await configure("speckit", true);
    const [a, b] = await Promise.all([projectWith("speckit"), projectWith("openspec")]);
    expect(b.status).toBe("unchanged"); expect(a.status).toBe("published");                       // OpenSpec at the same generation: idempotent
    const list = (await rpc("revision_projections", [rev.revision_id, U.demo])).projections.filter((p: any) => p.current_generation);
    const sk = list.find((p: any) => p.adapter === "speckit"); const os = list.find((p: any) => p.adapter === "openspec");
    expect([sk.namespace, os.namespace]).toEqual(["speckit", "openspec"]);
    expect(sk.manifest.source.content_sha256).toBe(os.manifest.source.content_sha256);
    expect(sk.manifest_sha256).not.toBe(os.manifest_sha256);
    const paths = (p: any) => new Set(p.manifest.files.map((f: any) => f.path));
    expect([...paths(sk)].filter((x) => paths(os).has(x))).toEqual([]);
    expect(await core()).toBe(before);
  });
});

describe("enabled but unavailable or incompatible: reason and range shown, only projections disabled", () => {
  it("an incompatible declaration is recorded with its probe and refuses projections with the reasons and supported range", async () => {
    const c = await configure("speckit", true, { version: "0.0.30" });
    expect(c.probe.compatible).toBe(false); expect(c.probe.supportedRange).toMatch(/=1\.0\.14\.dev0/);
    await expect(projectWith("speckit")).rejects.toThrow(/incompatible with the declared configuration \(declared 0\.0\.30 is outside the supported range =1\.0\.14\.dev0/);
    const a = await rpc("project_adapters", [project, U.demo]);
    expect(a.adapters.find((x: any) => x.adapter === "speckit").probe.compatible).toBe(false);
    expect((await rpc("export_task_bundle", [rev.revision_id, null, U.demo, randomUUID()])).status).toBe("exported");   // native unaffected
    expect((await projectWith("openspec")).status).toBe("unchanged");                                                  // the other adapter unaffected
  });

  it("the database refuses an incompatible or stale probe even when the server-side check is bypassed", async () => {
    const src = await rpc("projection_source", [rev.revision_id, "speckit", U.demo]);
    const call = (gen: number, ver = "0.1.0") => rpc("record_projection", [rev.revision_id, rev.content_sha256, "speckit", ver, "a".repeat(64), gen, "speckit",
      JSON.stringify([{ path: "x.md", content: "x", sha256: "2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881", bytes: 1 }]), "[]", "{}", "[]", U.demo, randomUUID()]);
    await expect(call(src.config.generation)).rejects.toThrow(/incompatible with the declared tool configuration \(declared 0\.0\.30/);
    await rpc("set_adapter_config", [project, "speckit", true, JSON.stringify({ version: "1.0.14.dev0" }), U.stephen, randomUUID(),
      JSON.stringify({ compatible: true, reasons: [], supportedRange: "=1.0.14.dev0", adapterVersion: "0.0.9" })]);
    await expect(call(src.config.generation + 1)).rejects.toThrow(/probed against adapter version 0\.0\.9, not 0\.1\.0/);
  });

  it("an adapter enabled for the project but absent from this build is unavailable: refused with the reason; its probe says so", async () => {
    const { openspec: _drop, ...without } = ADAPTERS;
    const c = await configure("openspec", true, { version: "1.13.2" }, without as typeof ADAPTERS);
    expect(c.probe.compatible).toBe(false); expect(c.probe.reasons).toEqual(["adapter openspec 0.1.0 is unavailable in this build"]);   // pinned version, absent here
    await expect(projectWith("openspec", { registry: without as typeof ADAPTERS })).rejects.toThrow(/enabled for this project but unavailable in this build/);
    await configure("speckit", true); await configure("openspec", true);                                                // restore
  });
});

describe("disable after use and in flight; interrupted and retried publication", () => {
  it("disabling between computation and publication refuses the late write; nothing is half-published; prior exports stay", async () => {
    const before = await count("projections");
    const reconfigureFirst: Hook = async (fn, _args, forward) => { if (fn === "record_projection") await configure("speckit", true, { version: "1.0.14.dev0", formats: ["constitution.md", "spec.md", "plan.md", "tasks.md"] }); return forward(); };
    await expect(projectWith("speckit", { c: client(reconfigureFirst) })).rejects.toThrow(/configuration changed \(generation \d+ now \d+\)/);   // still enabled, newer generation
    const disableFirst: Hook = async (fn, _args, forward) => { if (fn === "record_projection") await configure("speckit", false); return forward(); };
    await expect(projectWith("speckit", { c: client(disableFirst) })).rejects.toThrow(/not enabled for this project/);
    expect(await count("projections")).toBe(before);
    const list = (await rpc("revision_projections", [rev.revision_id, U.demo])).projections;
    expect(list.filter((p: any) => p.adapter === "speckit").length).toBeGreaterThan(0);
    expect(list.filter((p: any) => p.adapter === "speckit").every((p: any) => p.current_generation === false)).toBe(true);
    await expect(projectWith("speckit")).rejects.toThrow(/not enabled/);
  });

  it("publication racing a disable resolves by order: published under the old generation (kept, marked out of date) or refused", async () => {
    await configure("speckit", true);
    const [p, d] = await Promise.allSettled([projectWith("speckit"), configure("speckit", false)]);
    expect(d.status).toBe("fulfilled");
    if (p.status === "fulfilled") expect(p.value.status).toBe("published");
    else expect(String(p.reason)).toMatch(/configuration changed|not enabled/);
    const cfg = await rpc("adapter_config", [project, "speckit"]);
    expect(cfg.enabled).toBe(false);
    expect(await count(`projections where adapter = 'speckit' and config_generation > ${cfg.generation}`)).toBe(0);
  });

  it("a response lost after commit is recovered by retrying the same request; a failure before commit leaves nothing and the retry publishes once", async () => {
    await configure("speckit", true);
    const req = randomUUID();
    const lose: Hook = async (fn, _a, forward) => { const r = await forward(); return fn === "record_projection" ? { data: null, error: { message: "connection reset" } } : r; };
    await expect(projectWith("speckit", { c: client(lose), req })).rejects.toThrow();
    const n = await count("projections");
    const retried = await projectWith("speckit", { req });
    expect(retried.status).toBe("published"); expect(await count("projections")).toBe(n);           // replay: the committed projection, not a second one
    await configure("speckit", true);                                                                 // new generation → new key
    const breakFiles: Hook = async (fn, args, forward) => {
      if (fn !== "record_projection") return forward();
      (args.p_files as Array<Record<string, unknown>>)[2].sha256 = "0".repeat(64); return forward();    // corrupted in transit
    };
    const req2 = randomUUID();
    await expect(projectWith("speckit", { c: client(breakFiles), req: req2 })).rejects.toThrow(/does not match its digest/);
    expect(await count("projections")).toBe(n);
    expect((await projectWith("speckit", { req: req2 })).status).toBe("published");
    expect(await count("projections")).toBe(n + 1);
  });

  it("members read the adapter states and history; only the approver configures; anon and authenticated cannot call the functions", async () => {
    const a = await rpc("project_adapters", [project, U.demo]);
    expect(a.is_approver).toBe(false); expect(a.history.length).toBeGreaterThan(8);
    await expect(rpc("project_adapters", [project, U.outsider])).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(setAdapterConfig(client(), project, { adapter: "speckit", enabled: false, requestId: randomUUID() }, U.demo)).rejects.toThrow();
    const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
    const pinned = (f: () => Promise<void>) => (pin ? pin(f) : f());
    for (const role of ["anon", "authenticated"]) {
      await pinned(async () => {
        await db.exec(`set role ${role}`);
        try {
          await expect(db.query(`select project_adapters($1,$2)`, [project, U.demo])).rejects.toThrow(/permission denied/);
          await expect(db.query(`select set_adapter_config($1,'speckit',true,'{}',$2,$3,null)`, [project, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        } finally { await db.exec(`reset role`); }
      });
    }
  });
});
