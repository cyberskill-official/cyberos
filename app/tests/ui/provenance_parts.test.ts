// pr427-provenance-rest, review 1b L-1: bootstrap_provenances_of takes at most 500 rows (0226). loadProvenances sends the rows in
// parts of 500, one read each. It then joins the maps. So a page with more rows still shows every provenance line.
import { describe, it, expect, vi } from "vitest";

const calls: Array<Array<{ table: string; id: string }>> = [];
vi.mock("@/ui/load", async (orig) => {
  const m = await orig<typeof import("@/ui/load")>();
  return { ...m, loadView: async <T,>(fn: string, args: Record<string, unknown>) => {
    if (fn !== "bootstrap_provenances_of") return m.loadView<T>(fn, args);
    const rows = args.p_rows as Array<{ table: string; id: string }>;
    calls.push(rows);
    if (rows.length > 500) return { actorId: "a", error: "error" };   // as the database refuses it (sdd:input_shape)
    const line = { source_ref: "DEC-1", original_actor: "a", original_at: "2026-10-01T00:00:00Z", loaded_by: "b", loaded_at: "2026-10-02T00:00:00Z" };
    return { actorId: "a", data: Object.fromEntries(rows.map((r) => [r.id, line])) as T };
  } };
});
import { PROVENANCE_PART, loadProvenances } from "@/ui/Provenance";

describe("loadProvenances sends parts of at most 500 rows (review 1b L-1)", () => {
  it("1201 rows: three reads of 500, 500 and 201 rows, and one map with every row", async () => {
    calls.length = 0;
    const rows = Array.from({ length: 1201 }, (_, i) => ["evidence_items", `row-${i}`] as const);
    const m = await loadProvenances("p", rows);
    expect(PROVENANCE_PART).toBe(500);
    expect(calls.map((c) => c.length)).toEqual([500, 500, 201]);
    expect(m.size).toBe(1201);
    expect(m.get("row-1200")).toMatchObject({ source_ref: "DEC-1" });
  });
  it("no rows: no read", async () => {
    calls.length = 0;
    expect((await loadProvenances("p", [])).size).toBe(0);
    expect(calls).toEqual([]);
  });
});
