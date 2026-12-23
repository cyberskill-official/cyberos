// A server page may render a client module's components, but it cannot call a client module's functions: Next.js gives the server
// only a reference for each export of a "use client" module. The delivery page called placedRun from ReviewActions and failed to
// render (N2 e2e run all5). This test starts at each server page and layout, follows the imports through every server module it
// reaches, and fails when one imports a function, a value or a constant from a "use client" module. Types and components are allowed.
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const SRC = join(__dirname, "..", "..", "src");
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p]; });
const isClient = (p: string) => /^\s*["']use client["']/.test(readFileSync(p, "utf8"));
const resolve = (from: string, spec: string): string | null => {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? join(dirname(from), spec) : null;
  if (!base) return null;
  for (const ext of ["", ".tsx", ".ts", "/index.tsx", "/index.ts"]) if (existsSync(base + ext) && statSync(base + ext).isFile()) return base + ext;
  return null;
};

/** A name a server module may take from a client module: a component (PascalCase). Not a function or value (lower case) and not a
 *  constant (all capitals), since the server gets only a reference for it (review R-7 of N2). */
const component = (name: string) => /^[A-Z]/.test(name) && !/^[A-Z0-9_]+$/.test(name);

describe("a server page calls no function of a client module", () => {
  it("each server module that a page or layout reaches imports only components and types from a \"use client\" module", () => {
    const found: string[] = [];
    const seen = new Set<string>();
    const todo = files(join(SRC, "app")).filter((p) => /[\\/](page|layout)\.tsx$/.test(p) && !isClient(p));
    while (todo.length > 0) {
      const mod = todo.pop()!;
      if (seen.has(mod)) continue;
      seen.add(mod);
      const src = readFileSync(mod, "utf8");
      // every import that names a module, with its named imports when it has them
      for (const m of src.matchAll(/^import\s+(type\s+)?(?:[\w$]+\s*,\s*)?(?:\{([^}]*)\}\s*)?(?:from\s+)?"([^"]+)";/gm)) {
        if (m[1]) continue;
        const target = resolve(mod, m[3]);
        if (!target) continue;
        if (!isClient(target)) { todo.push(target); continue; }   // a server module: follow its imports too
        for (const name of (m[2] ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
          if (name.startsWith("type ")) continue;
          const local = name.split(/\s+as\s+/)[0];
          if (!component(local)) found.push(`${mod.slice(SRC.length)}: ${name} from ${m[3]}`);
        }
      }
    }
    expect(seen.size).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });
  it("tells a component from a function or a constant", () => {
    expect(["RunId", "ReviewActions", "Panel"].map(component)).toEqual([true, true, true]);
    expect(["placedRun", "tokenStateText", "UNREAD_SELECTIONS", "PRIMARY", "A"].map(component)).toEqual([false, false, false, false, false]);
  });
});
