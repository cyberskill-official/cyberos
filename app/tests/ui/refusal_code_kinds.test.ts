// Review L-11 of N2: plain() moves every declared rule code into the Rules detail. The kinds it knows are exactly the prefixes the
// migrations write and the routes' own codes, so a new prefix in a migration fails here until plain() knows it.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CODE_KINDS, plain } from "@/ui/refusal";
import { GOD_ROUTE_CODES } from "@/domain/god";

const MIG = join(__dirname, "..", "..", "supabase", "migrations");
const declared = new Set<string>();
for (const f of readdirSync(MIG).filter((x) => x.endsWith(".sql")))
  for (const m of readFileSync(join(MIG, f), "utf8").matchAll(/\[([a-z]+):[a-z_]+(?::off)?\]/g)) declared.add(m[1]);
for (const c of Object.keys(GOD_ROUTE_CODES)) declared.add(c.split(":")[0]);

describe("the code kinds plain() moves into the Rules detail (review L-11)", () => {
  it("are exactly the prefixes the migrations write and the routes' own", () => {
    expect([...CODE_KINDS].sort()).toEqual([...declared].sort());
  });
  it("each kind's code leaves the sentence and goes to the detail, :off included", () => {
    for (const k of CODE_KINDS) {
      expect(plain(`[${k}:some_rule] Refused.`)).toEqual({ text: "Refused.", refs: [`${k}:some_rule`] });
      expect(plain(`[${k}:some_rule:off] Off.`)).toEqual({ text: "Off.", refs: [`${k}:some_rule:off`] });
    }
    expect(plain("[other:some_rule] Kept.")).toEqual({ text: "[other:some_rule] Kept.", refs: [] });
  });
});
