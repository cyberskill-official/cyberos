// T-DIST01-03 (ADR-009 Decision 1, ADR-008 point 5): the release's privilege-catalog.json is generated from the one catalog
// the sweep imports (supabase/privilege-catalog.ts), so the release and the sweep cannot disagree.
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { PRIVILEGE_CATALOG } from "../supabase/privilege-catalog";

describe("privilege-catalog-json: the release's catalog is the sweep's catalog", () => {
  it("prints every PRIVILEGE_CATALOG entry, sorted, as JSON with the same fields", () => {
    const out = execFileSync(process.execPath, [join(__dirname, "..", "scripts", "privilege-catalog-json.mjs")], { encoding: "utf8" });
    const got = JSON.parse(out) as Array<Record<string, unknown>>;
    expect(got).toHaveLength(PRIVILEGE_CATALOG.length);
    const key = (e: Record<string, unknown>) => [e.grantee, e.kind, e.object, e.privilege].join("\u0000");
    expect(got.map(key)).toEqual([...PRIVILEGE_CATALOG].map((e) => key(e)).sort());
    expect(got.map(key)).toEqual([...got.map(key)].sort());
    for (const e of PRIVILEGE_CATALOG) expect(got).toContainEqual({ ...e });
  });
});
