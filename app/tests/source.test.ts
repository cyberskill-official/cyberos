// T-SOURCE01-01/02 deciding evidence: AC-31 (governing inputs, generated/transitional/excluded boundaries, rationale and
// provenance identifiable; slice has bounded checks before implementation) and the record checks for AC-32/33
// (contract frozen by hash; run manifest rejected on mismatched contract, undeclared inputs or replaced checks;
// proof assessed independently; coverage limits exposed without deleting history).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let contract: any;
const rpc = async (fn: string, args: unknown[]) => { const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const recipe = readFileSync(join(__dirname, "..", "generation", "gen-draft-v1.md"));
const ALLOWED = [{ ref: "spec.md#J-02", sha256: "a".repeat(64) }, { ref: "architecture.md#1-4", sha256: "b".repeat(64) }, { ref: "app/generation/gen-draft-v1.md", sha256: sha(recipe) }];
const CHECKS = [{ check: "AC-08 race", criterion: "AC-08" }, { check: "AC-02 denial subset", criterion: "AC-02" }, { check: "schema conformance", criterion: "REQ-J02-04" }, { check: "API conformance", criterion: "arch §3" }, { check: "conflict UI both versions", criterion: "spec §13" }];
const results = (outcome = "pass") => CHECKS.map((c) => ({ ...c, outcome, evidence: "tests/reports/vitest.json" }));
const run = (over: Record<string, unknown> = {}, actor = U.demo) => rpc("record_run_manifest", [
  contract.contract_id, over.contract_sha256 ?? contract.contract_sha256, over.kind ?? "clean-regeneration",
  JSON.stringify({ package: "2da52a92", policy: "8a73cc8e", adr: ["9c9cac70"] }), JSON.stringify({ slice: "discovery draft persistence" }),
  JSON.stringify(over.actual_inputs ?? ALLOWED), JSON.stringify({ node: "22.23.2", npm: "10.9.8", lockfile_sha256: "c".repeat(64) }), "agent: follow app/generation/gen-draft-v1.md",
  "fresh-clone-container-01", JSON.stringify({ agent: "unspecified", model: "gemma4:e4b", digest: null }), "deadbeef", JSON.stringify(over.output_hashes ?? { "supabase/migrations/0001.sql": "d".repeat(64) }),
  JSON.stringify(over.results ?? results()), JSON.stringify(["model digest not reported by runtime"]), JSON.stringify(["memory disabled", "no MCP tools"]), actor, randomUUID()]);

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("AC-31 coverage inventory", () => {
  it("records governing inputs, generated, transitional and excluded units with rationale and provenance; latest version is current, history kept", async () => {
    for (const [unit, cls, why] of [["sdd/specs/sdd-first-gui/spec.md", "governing-input", "authoritative input (REQ-SRC-01)"], ["app/supabase/migrations/0001_schema_v0_people_and_drafts.sql", "generated", "proof slice output"], ["app/src/ui/Shell.tsx", "transitional", "hand-maintained UI chrome until the UI slice is covered"], ["node_modules/next", "external-dependency", "framework, pinned in lockfile"], [".github/", "excluded", "not part of the product"]] as const)
      await rpc("record_coverage_unit", [project, unit, cls, why, JSON.stringify({ commit: "98848a41" }), "eligible", U.demo, randomUUID()]);
    await rpc("record_coverage_unit", [project, "app/src/ui/Shell.tsx", "transitional", "still hand-maintained; UI slice not yet proven", JSON.stringify({ commit: "98848a41" }), "eligible", U.demo, randomUUID()]);
    const inv = await rpc("coverage_inventory", [project, U.stephen]);
    expect(inv.map((x: any) => x.classification).sort()).toEqual(["excluded", "external-dependency", "generated", "governing-input", "transitional"]);
    expect(inv.find((x: any) => x.unit === "app/src/ui/Shell.tsx")).toMatchObject({ rationale: "still hand-maintained; UI slice not yet proven", versions: 2 });
    await expect(rpc("coverage_inventory", [project, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

// REC-AUDIT-005 H5 (REQ-SRC-08, AC-59; migration 0103): only the approver takes a unit out of generated scope, and Gate 2 counts
// a unit as generated unless the version that took it out was recorded by the approver of that time.
describe("REQ-SRC-08 leaving generated scope (AC-59)", () => {
  const rec = (unit: string, cls: string, actor: string, why = "h5") => rpc("record_coverage_unit", [project, unit, cls, why, "{}", "eligible", actor, randomUUID()]);
  const direct = (unit: string, cls: string, actor: string, at = "now()") =>
    db.query(`insert into coverage_units (project_id, unit, classification, rationale, eligibility, created_at, created_by) values ($1, $2, $3, 'written directly', 'eligible', ${at}, $4)`, [project, unit, cls, actor]);
  const counted = (unit: string) => rpc("generated_units_changed", [project, [`${unit}/a.ts`]]);
  it("record_coverage_unit refuses a non-approver taking a generated unit out; the approver's, a member's keeping it generated and another unit are stored", async () => {
    expect((await rec("app/src/s5", "generated", U.demo)).status).toBe("recorded");               // entering generated scope stays open
    for (const c of ["governing-input", "transitional", "excluded", "external-dependency"]) await expect(rec("app/src/s5", c, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    expect((await rec("app/src/s5", "generated", U.demo, "rationale edited")).status).toBe("recorded");
    expect((await rec("app/src/s5-other", "excluded", U.demo)).status).toBe("recorded");
    expect(await counted("app/src/s5")).toEqual(["app/src/s5"]);
    expect((await rec("app/src/s5", "transitional", U.stephen)).status).toBe("recorded");
    expect(await counted("app/src/s5")).toEqual([]);
    expect((await rec("app/src/s5", "excluded", U.demo)).status).toBe("recorded");                // already out of generated scope
    expect(await counted("app/src/s5")).toEqual([]);
  });
  it("a unit taken out by anyone but the approver of that time, written directly, still counts as generated scope", async () => {
    await direct("app/src/d5", "generated", U.demo); await direct("app/src/d5", "transitional", U.demo);
    expect(await counted("app/src/d5")).toEqual(["app/src/d5"]);
    expect(await rpc("generated_changes", [project, ["app/src/d5/a.ts", "app/src/elsewhere.ts"]])).toEqual(["app/src/d5/a.ts"]);
    // a later version of any other person does not take it out, by the writer (the current version is not generated) or directly
    await rec("app/src/d5", "governing-input", U.demo); await direct("app/src/d5", "excluded", U.demo);
    expect(await counted("app/src/d5")).toEqual(["app/src/d5"]);
    // the approver's next version does (T-STATE02-04; REQ-SRC-08 of revision v0.26.8; before 0266 the approver had no such version)
    await rec("app/src/d5", "excluded", U.stephen);
    expect(await counted("app/src/d5")).toEqual([]);
    // generated again, by anyone: counted again, until the approver records a later version
    await rec("app/src/d5", "generated", U.demo); await direct("app/src/d5", "transitional", U.demo);
    expect(await counted("app/src/d5")).toEqual(["app/src/d5"]);
    // S, but before S was the approver: not the approver of that time
    await direct("app/src/t5", "generated", U.demo, "'2000-01-01'"); await direct("app/src/t5", "transitional", U.stephen, "'2000-01-02'");
    expect(await counted("app/src/t5")).toEqual(["app/src/t5"]);
    await rec("app/src/t5", "excluded", U.stephen); expect(await counted("app/src/t5")).toEqual([]);   // the same person, now the approver
    // the time of a version is the time after its wait for the lock, not the start of the transaction (review of bd75992e4, L-1)
    await db.query("begin"); await db.query(`select pg_sleep(0.05)`); await rec("app/src/w5", "excluded", U.stephen);
    const late = await db.query(`select created_at >= now() + interval '40 milliseconds' as later from coverage_units where unit = 'app/src/w5'`);
    await db.query("commit"); expect(late.rows).toEqual([{ later: true }]);
    await direct("app/src/a5", "generated", U.demo); await direct("app/src/a5", "transitional", U.stephen);
    expect(await counted("app/src/a5")).toEqual([]);
  });
});

describe("AC-32/33 contract, run manifest and proof records", () => {
  it("a contract is frozen by hash with deciding checks approved before generation; checks are mandatory", async () => {
    await expect(rpc("create_generation_contract", [project, null, "gen-draft-v1", sha(recipe), JSON.stringify(ALLOWED), JSON.stringify({ lockfile_sha256: "c".repeat(64) }), JSON.stringify({ profiles: "any eligible local" }), JSON.stringify(["registry.npmjs.org", "inference endpoint"]), JSON.stringify([]), U.demo, randomUUID()])).rejects.toThrow(/deciding checks must be approved/);
    contract = await rpc("create_generation_contract", [project, null, "gen-draft-v1", sha(recipe), JSON.stringify(ALLOWED), JSON.stringify({ lockfile_sha256: "c".repeat(64) }), JSON.stringify({ profiles: "any eligible local" }), JSON.stringify(["registry.npmjs.org", "inference endpoint"]), JSON.stringify(CHECKS), U.demo, randomUUID()]);
    expect(contract).toMatchObject({ status: "frozen", version: 1 }); expect(contract.contract_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  // REC-AUDIT-005 H6 (REQ-SRC-09, AC-60; migration 0104): binding a contract to a revision is the approver's, whatever its status
  it("only the approver binds a contract to a revision; a member's unbound contract is stored", async () => {
    const pkg = (await rpc("create_package", [project, "Contracts", U.stephen, randomUUID()])).package_id;
    const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-60", text: "t", check: "c" }] });
    const r = await rpc("create_revision", [pkg, null, content, U.demo, randomUUID()]);
    const bind = (revision: string | null, actor: string) => rpc("create_generation_contract", [project, revision, "gen-bound", sha(recipe), JSON.stringify(ALLOWED), "{}", "{}", "[]", JSON.stringify(CHECKS), actor, randomUUID()]);
    await expect(bind(r.revision_id, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    expect((await db.query<{ n: number }>(`select count(*)::int n from generation_contracts where revision_id = $1`, [r.revision_id])).rows[0].n).toBe(0);
    expect(await bind(null, U.demo)).toMatchObject({ status: "frozen" });
    expect(await bind(r.revision_id, U.stephen)).toMatchObject({ status: "frozen" });
  });
  it("a run manifest citing the frozen contract with declared inputs and exactly the approved checks is recorded", async () => {
    const r = await run(); expect(r).toMatchObject({ status: "recorded", all_checks_passed: true });
  });
  it("mismatched proofs are rejected: wrong contract digest, undeclared input, replaced/dropped checks, no output hashes (code-only patch)", async () => {
    await expect(run({ contract_sha256: "0".repeat(64) })).rejects.toThrow(/mismatched proof/);
    await expect(run({ actual_inputs: [...ALLOWED, { ref: "chat-history.txt", sha256: "e".repeat(64) }] })).rejects.toThrow(/undeclared or changed inputs/);
    await expect(run({ actual_inputs: [{ ref: "spec.md#J-02", sha256: "f".repeat(64) }] })).rejects.toThrow(/undeclared or changed inputs/);
    await expect(run({ results: results().slice(1) })).rejects.toThrow(/exactly the approved deciding checks/);
    await expect(run({ results: [...results().slice(1), { check: "my easier check", criterion: "AC-08", outcome: "pass" }] })).rejects.toThrow(/exactly the approved deciding checks/);
    await expect(run({ output_hashes: {} })).rejects.toThrow(/output hashes required/);
  });
  it("a proof is assessed independently (not by the run creator) and links the units; a failed proof marks them ineligible without deleting history", async () => {
    const r = await run({}, U.demo);
    await expect(rpc("record_proof", [r.run_manifest_id, "pass", "checked", JSON.stringify(["app/supabase/migrations/0001_schema_v0_people_and_drafts.sql"]), U.demo, randomUUID()])).rejects.toThrow(/independently/);
    const p = await rpc("record_proof", [r.run_manifest_id, "pass", "all five checks reproduced", JSON.stringify(["app/supabase/migrations/0001_schema_v0_people_and_drafts.sql"]), U.stephen, randomUUID()]);
    expect(p.status).toBe("pass");
    let inv = await rpc("coverage_inventory", [project, U.stephen]);
    expect(inv.find((x: any) => x.unit.endsWith("0001_schema_v0_people_and_drafts.sql"))).toMatchObject({ eligibility: "eligible", last_proof: { verdict: "pass", run_manifest_id: r.run_manifest_id }, versions: 2 });
    const r2 = await run({ kind: "repair", results: results("fail") }, U.demo);
    await rpc("record_proof", [r2.run_manifest_id, "fail", "repair did not survive regeneration", JSON.stringify(["app/supabase/migrations/0001_schema_v0_people_and_drafts.sql"]), U.stephen, randomUUID()]);
    inv = await rpc("coverage_inventory", [project, U.stephen]);
    expect(inv.find((x: any) => x.unit.endsWith("0001_schema_v0_people_and_drafts.sql"))).toMatchObject({ eligibility: "ineligible", last_proof: { verdict: "fail" }, versions: 3 });
    expect((await db.query<{ n: number }>(`select count(*)::int as n from proofs`)).rows[0].n).toBe(2);   // history retained
  });
  // REC-AUDIT-005 db-source-adapters-1#5+6 (REQ-SRC-03; 0109): each unit links its last proof and its current eligibility
  it("a re-recorded unit keeps its last proof; a failing proof leaves a retired or unavailable unit as it was", async () => {
    const find = async (u: string) => (await rpc("coverage_inventory", [project, U.stephen])).find((x: any) => x.unit === u);
    const unit = "app/supabase/migrations/0001_schema_v0_people_and_drafts.sql";
    const before = await find(unit);
    await rpc("record_coverage_unit", [project, unit, "generated", "rationale edited after the proofs", "{}", "eligible", U.stephen, randomUUID()]);
    expect(await find(unit)).toMatchObject({ rationale: "rationale edited after the proofs", eligibility: "eligible", last_proof: before.last_proof });
    for (const e of ["retired", "unavailable"]) {
      const u = `app/src/${e}-unit.ts`;
      await rpc("record_coverage_unit", [project, u, "generated", `${e} on purpose`, "{}", e, U.stephen, randomUUID()]);
      const r = await run({ kind: "repair", results: results("fail") }, U.demo);
      await rpc("record_proof", [r.run_manifest_id, "fail", "repair failed", JSON.stringify([u]), U.stephen, randomUUID()]);
      expect(await find(u), e).toMatchObject({ eligibility: e, last_proof: { verdict: "fail" } });
    }
  });
});
