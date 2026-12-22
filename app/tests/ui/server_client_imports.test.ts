// A server page may render a client module's components, but it cannot call a client module's functions: Next.js gives the server
// only a reference for each export of a "use client" module. The delivery page called placedRun from ReviewActions and failed to
// render (N2 e2e run all5). This test reads each server page and fails when it imports a lower-case name (a function or a value)
// from a "use client" module. Types and components (capitalised) are allowed.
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

describe("a server page calls no function of a client module", () => {
  it("imports only components and types from a \"use client\" module", () => {
    const found: string[] = [];
    for (const page of files(join(SRC, "app")).filter((p) => /[\\/](page|layout)\.tsx$/.test(p) && !isClient(p))) {
      for (const m of readFileSync(page, "utf8").matchAll(/^import\s+(type\s+)?\{([^}]*)\}\s+from\s+"([^"]+)";/gm)) {
        if (m[1]) continue;
        const target = resolve(page, m[3]);
        if (!target || !isClient(target)) continue;
        for (const name of m[2].split(",").map((x) => x.trim()).filter(Boolean)) {
          if (name.startsWith("type ")) continue;
          if (/^[a-z]/.test(name.split(/\s+as\s+/)[0])) found.push(`${page.slice(SRC.length)}: ${name} from ${m[3]}`);
        }
      }
    }
    expect(found).toEqual([]);
  });
});
