// T-DIST01-03 (ADR-009 Decision 1, ADR-008 point 5): the release's privilege-catalog.json is generated from the one catalog
// the sweep imports (supabase/privilege-catalog.ts), so the release and the sweep cannot disagree.
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PRIVILEGE_CATALOG } from "../supabase/privilege-catalog";
import { CATALOG_FILE, catalogStandaloneProblem, loadPrivilegeCatalog } from "../scripts/privilege-catalog.mjs";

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

describe("the reader runs the catalog only while it is data (mod01-catalog-loader-lows; review of 1ff41a9e6, M2)", () => {
  it("the catalog of the repository is data only", () => {
    expect(catalogStandaloneProblem(readFileSync(CATALOG_FILE, "utf8"))).toBeNull();
  });
  it("a comment or a string that holds the word from is not an import (the former check refused it)", () => {
    expect(catalogStandaloneProblem(`// read from the sweep\nexport const PRIVILEGE_CATALOG = [{ reason: "granted from 0025" }];`)).toBeNull();
  });
  it("the check refuses an import, a name that the catalog does not declare, and syntax that is not data", () => {
    for (const source of [
      `import{platform}from"node:os";`,                                          // no space after import
      `/* x */ import { platform } from "node:os";`,                              // a comment before it
      `export * from "./x";`, `export { a } from "./x";`, `const r = require("x");`, `export const x = await import("node:os");`,
      `export const u = import.meta.url;`,
      `export const P = [globalThis];`, `export const P = [process.env];`,         // a runtime name
      `export const P = [[].constructor];`, `export const P = []["constructor"];`, // the way to Function without a name
      `export const P = [1].map((x) => x).filter(Boolean);`,                       // a method other than map and flatMap
      `const f = (x: number) => x; export const P = [f(1)];`,                      // a call of a function
      `export const P = new Array(1);`, "export const P = String.raw`x`;", `export class C {}`,
      // review round 2 of the catalog, M-1: a global function under the name map, and the names that the runtime calls
      `const timer = { map: setInterval };\nexport const P = [timer.map(() => [1].map((x) => x), 1000)];`,
      `const o = { map: queueMicrotask }; export const P = [o.map(() => 1)];`, `export const P = [Iterator];`,
      `export const P = [WebAssembly];`, `export const P = [{ "__proto__": [] }];`, `export const P = [{ toJSON: structuredClone }];`,
      "const o = { toString: 1 }; export const P = [`${o}`];", `const [f] = [setInterval]; export const P = [f];`,
      `export const then = 1;`, `const g = (x: number) => x; export const P = [g];`, `export const P = [[1].map((x = setTimeout) => x)];`,
      `export const P = [[1].map((x) => x, globalThis)];`, `export const P = [{ ["a"]: 1 }];`, `let x = 1; export const P = [x];`,
      `const L = { map: 1 }; export const P = [L.map];`,
      // review round 3 of the catalog, M-1: .map as a value, a parameter default, a parameter with the name of a constant
      `const L = [1]; export const P = [{ grantee: "anon", f: L.map }];`, `export const P = [[1].map];`, `export const P = [[1].flatMap];`,
      `const L = [1]; export const P = [1].map((x, i, a, f = L.map) => f);`, `const L = [1]; export const P = [[]].map(([f = L.map]) => f);`,
      `const L = [1]; export const P = [{ map: L.flatMap, length: 1, "0": [9] }].flatMap((L) => L.map((x) => x));`,
      `const L = [1]; export const P = [[2]].map((L) => L.map((x) => x));`,
    ]) expect(catalogStandaloneProblem(source), source).not.toBeNull();
  });
  it("the forms that the catalog uses pass: a const list, a chain of .map and .flatMap, destructured parameters and as const", () => {
    for (const source of [
      `export const P = [[1, 2]].map(([a, b]) => ({ a, b }));`, `const L = [1] as const; export const P = L.map((x) => ({ x }));`,
      `const A = [1]; const B = A.map((x) => x); export const P = B.flatMap((y) => [y]);`,
    ]) expect(catalogStandaloneProblem(source), source).toBeNull();
  });
  it("loadPrivilegeCatalog refuses such a file and runs nothing of it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "catalog-"));
    try {
      const file = join(dir, "privilege-catalog.ts");
      writeFileSync(file, `export const PRIVILEGE_CATALOG = [globalThis.process.getBuiltinModule("node:child_process")];\n`);
      await expect(loadPrivilegeCatalog(file)).rejects.toThrow(/does not stand alone: .*The catalog is data only/);
      // the second check, on the result (review round 3, M-1): a value that is not a string or true
      writeFileSync(file, `export const PRIVILEGE_CATALOG = [{ grantee: "anon", n: 1 }];\n`);
      await expect(loadPrivilegeCatalog(file)).rejects.toThrow(/entry 0 has the field n, which is not a string or true/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
