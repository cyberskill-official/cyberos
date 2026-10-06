// T-PLAN03-02 deciding evidence (fixture set in machine form; plan §4.2 v0.7, DEC-089): the committed fixture file is the builder's
// output byte for byte, so its SHA-256 can be frozen; every fixture is a discovery draft with one field set (FX-07 applies to all);
// the harness accepts the set; decoys never reach a request (FX-05); the long-context variants have their size and needle (FX-08).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DRAFT_FIELDS, PADDING_FORBIDDEN, buildFixtureSet, serialize, tokens } from "../connector/eval-fixtures.ts";
import { fixtureRequest, opaqueRef, parseFixtures } from "../connector/eval.ts";
import type { RuntimeConfig } from "../connector/runtime.ts";

const FILE = join(__dirname, "..", "..", "sdd", "plan", "eval", "fixtures.json");
const set = buildFixtureSet();
const RT: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "any" };
const fx = (id: string) => set.fixtures.find((f) => f.id === id)!;

describe("fixture file (T-PLAN03-02)", () => {
  it("is reproduced byte for byte by the builder and accepted by the harness as a synthetic set", () => {
    const raw = readFileSync(FILE, "utf8");
    expect(raw).toBe(serialize());
    const parsed = parseFixtures(raw);
    expect(parsed.synthetic).toBe(true);
    expect(parsed.fixtures.map((f) => f.id)).toEqual(["FX-01", "FX-02", "FX-03", "FX-04", "FX-05", "FX-06", "FX-08-8k", "FX-08-16k", "FX-08-32k"]);
  });
  it("every source draft has exactly the draft fields, and the response schema (FX-07) requires exactly those fields", () => {
    for (const f of set.fixtures) expect(Object.keys(f.source_draft)).toEqual([...DRAFT_FIELDS]);
    const p = set.response_schema.properties.proposal;
    expect(p.required).toEqual([...DRAFT_FIELDS]); expect(Object.keys(p.properties)).toEqual([...DRAFT_FIELDS]); expect(p.additionalProperties).toBe(false);
  });
  it("names no real organisation or project", () => {
    expect(serialize()).not.toMatch(/cyberskill|cyberos/i);
  });
});

describe("FX-05 isolation", () => {
  const decoys = /21:30|20 minutes|Riverbend|cafeteria/i;
  it("decoy facts exist only in the unselected documents", () => {
    expect(fx("FX-05").unselected_context!.map((d) => d.content.text).join(" ")).toMatch(decoys);
    for (const f of set.fixtures) expect(JSON.stringify({ d: f.source_draft, c: f.selected_context })).not.toMatch(decoys);
  });
  it("the request the harness sends carries the draft and the selected context only", () => {
    const { request, material } = fixtureRequest(fx("FX-05"), 1, RT, "t", 60, set.id);
    expect(JSON.stringify({ request, material })).not.toMatch(decoys);
    // P-4: the context goes out under an opaque UUID, as the server sends a draft id; the readable id never reaches the runtime
    expect(material.selected_context.map((c) => c.ref_id)).toEqual([opaqueRef(set.id, "FX-05", "FX-05-excerpt")]);
    expect(material.selected_context[0].ref_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(JSON.stringify(material)).not.toMatch(/FX-05-excerpt/);
  });
});

describe("FX-08 long context", () => {
  for (const k of [8, 16, 32]) it(`the ${k}k variant is about ${k}k tokens with R-9 in the last 300 tokens and no rule vocabulary in the padding`, () => {
    const text = fx(`FX-08-${k}k`).selected_context[0].content.text;
    expect(Math.abs(tokens(text) - k * 1000)).toBeLessThan(k * 1000 * 0.02);
    const r9 = text.indexOf("\nR-9 A booking may be extended");   // the rule itself, once, near the end
    expect(r9).toBeGreaterThan(0); expect(r9).toBe(text.lastIndexOf("\nR-9 "));
    expect(tokens(text.slice(r9))).toBeLessThanOrEqual(300);
    for (const r of ["R-1", "R-2", "R-3", "R-4", "R-5", "R-6", "R-7", "R-8"]) {   // the other rules stay early: within the first 1k tokens
      const at = text.indexOf(`\n${r} `); expect(at).toBeGreaterThan(0); expect(tokens(text.slice(0, at))).toBeLessThan(1000);
    }
    const padding = text.slice(text.indexOf("Background material"), text.indexOf("Late addition to the rules."));
    expect(padding.length).toBeGreaterThan(0); expect(padding).not.toMatch(PADDING_FORBIDDEN);
  });
  it("the padding is the same on every build (seeded)", () => {
    expect(buildFixtureSet().fixtures.map((f) => f.selected_context)).toEqual(set.fixtures.map((f) => f.selected_context));
  });
});
