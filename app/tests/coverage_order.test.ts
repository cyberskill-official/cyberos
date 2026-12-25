// Defect coverage-version-order (PRG-449, migration 0032): a unit's current version is the last one written, also when two of
// its versions share a created_at. Since 0266 each version of record_coverage_unit has
// its own time, so the tie here is made on purpose: two rows inserted with the same created_at and ids chosen so that the old order
// (created_at desc, id desc) picks the older row.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
type Unit = { id: string; unit: string; classification: string; rationale: string; created_at: string; seq: string; last_proof_id: string | null };
type InventoryEntry = { unit: string; classification: string; rationale: string; versions: number };
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const current = async (unit: string) => (await db.query<Unit>(`select * from current_coverage_units($1) where unit = $2`, [project, unit])).rows;
const versions = async (unit: string) => (await db.query<Unit>(`select * from coverage_units where project_id = $1 and unit = $2 order by seq`, [project, unit])).rows;
/** Two versions of `unit` with the same created_at; the older one's id starts with f and the newer one's with 0, so the old
 *  tie-breaker (id desc) picks the older one. */
const tiedInsert = async (unit: string, cls = "generated") => {
  const at = "2026-10-06T03:00:00Z";
  await db.query(`insert into coverage_units (id, project_id, unit, classification, rationale, eligibility, created_at, created_by) values ($1, $2, $3, $4, 'older', 'eligible', $5, $6)`,
    ["f" + randomUUID().slice(1), project, unit, cls, at, U.demo]);
  await db.query(`insert into coverage_units (id, project_id, unit, classification, rationale, eligibility, created_at, created_by) values ($1, $2, $3, 'transitional', 'newer', 'eligible', $4, $5)`,
    ["0" + randomUUID().slice(1), project, unit, at, U.demo]);
};

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("coverage unit current version is deterministic under a created_at tie (PRG-449, 0032)", () => {
  it("two versions written in one transaction: the second is current, and its time is not earlier", async () => {
    const unit = "app/src/tx";
    await db.exec(`begin;
      select record_coverage_unit('${project}', '${unit}', 'generated', 'first', '{}', 'eligible', '${U.stephen}', '${randomUUID()}');
      select record_coverage_unit('${project}', '${unit}', 'transitional', 'second', '{}', 'eligible', '${U.stephen}', '${randomUUID()}');
      commit;`);
    const v = await versions(unit);
    expect(v).toHaveLength(2);
    expect(new Date(v[0].created_at).getTime()).toBeLessThanOrEqual(new Date(v[1].created_at).getTime());   // since 0266 each has its own time
    expect(await current(unit)).toEqual([expect.objectContaining({ classification: "transitional", rationale: "second" })]);
  });

  it("same created_at, older row with the higher id: current_coverage_units, the inventory and its version follow insert order", async () => {
    const unit = "app/src/tied";
    await tiedInsert(unit);
    const v = await versions(unit);
    expect(v.map((x) => x.rationale)).toEqual(["older", "newer"]);
    expect(v[0].id > v[1].id).toBe(true);                                                   // the old tie-breaker would pick "older"
    expect(await current(unit)).toEqual([expect.objectContaining({ id: v[1].id, rationale: "newer" })]);
    const inv = (await rpc<InventoryEntry[]>("coverage_inventory", [project, U.stephen])).filter((x) => x.unit === unit);
    expect(inv).toEqual([expect.objectContaining({ classification: "transitional", rationale: "newer", versions: 2 })]);   // listed once
    // REQ-SRC-08 (AC-59; 0103): the newer version took the unit out of generated scope, but U.demo, who wrote it directly, is not
    // the approver of that time, so Gate 2 still counts the unit as generated (was: [], the classification of the current version alone)
    expect(await rpc<string[]>("generated_units_changed", [project, [`${unit}/a.ts`]])).toEqual([unit]);
  });

  it("record_proof copies the current version of a tied unit", async () => {
    const unit = "app/src/proved";
    await tiedInsert(unit, "generated");
    const k = await rpc("create_generation_contract", [project, null, "gen-order", "a".repeat(64), "[]", "{}", "{}", "[]", JSON.stringify([{ check: "c1", criterion: "AC-42" }]), U.demo, randomUUID()]);
    const r = await rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", JSON.stringify({ package: "x" }), "{}", "[]", "{}", "regen", "env-01", "{}", "commit P",
      JSON.stringify({ [`${unit}/a.ts`]: "b".repeat(64) }), JSON.stringify([{ check: "c1", criterion: "AC-42", outcome: "pass" }]), "[]", "[]", U.demo, randomUUID()]);
    await rpc("record_proof", [r.run_manifest_id, "pass", "checked", JSON.stringify([unit]), U.stephen, randomUUID()]);
    const v = await versions(unit);
    expect(v.map((x) => x.rationale)).toEqual(["older", "newer", "newer"]);
    expect(await current(unit)).toEqual([expect.objectContaining({ classification: "transitional", rationale: "newer", last_proof_id: expect.any(String) })]);
  });
});
