// T-DIST01-01 — source check of AC-DIST-06 (spec §18 REQ-DIST-03, REQ-DIST-08; ADR-009 point 5; plan §6 DIST-06): the
// application source `app/src` holds no CyberSkill host or value — not its domain or name, an address at it, its Supabase
// organization or project references, or its preview host. Organization values come from the installation configuration
// (src/config/installation.ts); CyberSkill's own values belong in its environment, never in the code. The check passes on
// the tree and fails on a seeded value (a copy of the tree with one file changed).
import { describe, it, expect } from "vitest";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..", "src");

/** CyberSkill values that must never appear in `app/src` (case-insensitive). The release builder (T-DIST01-03) applies its
 *  own deny-list to the archive; this one guards the source. */
export const DENY: Array<[string, RegExp]> = [
  ["CyberSkill domain, name or address", /cyberskill/i],
  ["CyberSkill Supabase organization", /ykjpbrmkqikzgddcccir/i],
  ["CyberOS Supabase project (main)", /prkbpllelbuiuqntyelk/i],
  ["CyberOS Supabase branch staging", /aizqfuyuyghzzwgyiffm/i],
  ["CyberOS Supabase branch pilot", /fyqovubdjxlukxogjwoj/i],
  ["CyberSkill preview host", /cyberos-preview\.vercel\.app/i],
];

/** The one allowed name (plan §13, DEC-239; T-UI01-01): `@cyberskill/design`, in lower case exactly as written, as the module
 *  of an import whose keyword is on the same line (`… from`, a side-effect `import`, a dynamic `import(`, a CSS `@import`
 *  quoted or `url()`), followed by "/", a quote, an escaped quote or the end of the line. The scan removes that name alone and
 *  applies DENY to the rest of the line, the subpath included; DENY stays unchanged. */
export const ALLOWED_IMPORT = /(\bfrom\s*["']|\bimport\s*(?:\(\s*)?["']|@import\s+url\(\s*["']?)@cyberskill\/design(?=[/"']|\\"|$)/g;

export type Finding = { file: string; line: number; what: string; text: string };
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
}
/** Every line of every file under `root` that matches the deny-list. */
export function scanForCyberSkillValues(root: string): Finding[] {
  const out: Finding[] = [];
  for (const f of files(root)) {
    readFileSync(f, "utf8").split("\n").forEach((text, i) => {
      const rest = /^\s*(\/\/|\/\*|\*)/.test(text) ? text : text.replace(ALLOWED_IMPORT, "$1");   // a comment is not an import
      for (const [what, re] of DENY) if (re.test(rest)) out.push({ file: relative(root, f), line: i + 1, what, text: text.trim().slice(0, 160) });
    });
  }
  return out;
}

describe("no CyberSkill host or value in app/src (AC-DIST-06 source check)", () => {
  it("passes on the tree", () => {
    expect(files(SRC).length).toBeGreaterThan(50);
    expect(scanForCyberSkillValues(SRC)).toEqual([]);
  });

  it("fails on a seeded cyberskill.world default, and on each other deny-listed value", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-cyberskill-"));
    try {
      cpSync(SRC, dir, { recursive: true });
      const route = join(dir, "app", "auth", "signin", "route.ts");
      writeFileSync(route, readFileSync(route, "utf8") + '\nexport const SEEDED = process.env.GOOGLE_WORKSPACE_DOMAIN ?? "cyberskill.world";\n');
      const found = scanForCyberSkillValues(dir);
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ file: join("app", "auth", "signin", "route.ts"), what: "CyberSkill domain, name or address" });
      expect(found[0].text).toContain('"cyberskill.world"');

      const seeds = ["Sign in with your CyberSkill account", "https://prkbpllelbuiuqntyelk.supabase.co", "aizqfuyuyghzzwgyiffm", "fyqovubdjxlukxogjwoj",
        "ykjpbrmkqikzgddcccir", "https://cyberos-preview.vercel.app", "mailto:info@CYBERSKILL.WORLD"];
      for (const [i, s] of seeds.entries()) writeFileSync(join(dir, "ui", `seeded-${i}.ts`), `export const X = ${JSON.stringify(s)};\n`);
      const again = scanForCyberSkillValues(dir);
      for (const i of seeds.keys()) expect(again.some((f) => f.file === join("ui", `seeded-${i}.ts`)), seeds[i]).toBe(true);
      expect(new Set(again.map((f) => f.what))).toEqual(new Set(DENY.map(([w]) => w)));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("allows the design system's exact name only as an import's module, and scans its subpath (plan §13, T-UI01-01)", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-cyberskill-"));
    try {
      const allowed = ['import "@cyberskill/design/styles.css";', 'import { Button } from "@cyberskill/design";', "export { Button } from '@cyberskill/design/react';",
        'const m = await import("@cyberskill/design");', '@import "@cyberskill/design/styles.css";', "@import url(@cyberskill/design/tokens/colors.css);",
        '@import url("@cyberskill/design/styles.css") layer(ds);', "import {", "  Button,", '} from "@cyberskill/design";'];
      writeFileSync(join(dir, "allowed.tsx"), allowed.join("\n") + "\n");
      expect(scanForCyberSkillValues(dir)).toEqual([]);
      const refused = ['export const X = "@cyberskill/design";', 'import "@cyberskill/design-x";', 'import "@CyberSkill/design/styles.css";',
        'import "@cyberskill/DESIGN/styles.css";', "import { Button } from", '  "@cyberskill/design";', 'import x from "@cyberskill/design/cyberskill.world.css";',
        'import x from "@cyberskill/design/prkbpllelbuiuqntyelk";', '@import url("@cyberskill/design/x.css?h=fyqovubdjxlukxogjwoj");',
        'import "@cyberskill/design"; const home = "https://cyberskill.world";', '// see @cyberskill/design', 'import "@cyberskill/designer";',
        '// import "@cyberskill/design";', ' * @import url("@cyberskill/design/styles.css");'];
      writeFileSync(join(dir, "allowed.tsx"), refused.join("\n") + "\n");
      // every line but 5 ("import { Button } from" holds no value; its module string on line 6 is refused)
      expect([...new Set(scanForCyberSkillValues(dir).map((f) => f.line))]).toEqual([1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

// PR #425 review low 2: test addresses use the reserved @example.test, never the real organization's domain; the files listed
// are owned elsewhere (logical export) or name the domain on purpose (this file's seeded values).
const DOMAIN_ALLOWED = new Set(["no_cyberskill_values.test.ts"]);   // logical_export.test.ts seeds example.test since pr440-review-lows L2
it("no test file outside the allowlist holds an address at the organization's domain", () => {
  expect(files(__dirname).filter((f) => !DOMAIN_ALLOWED.has(relative(__dirname, f)) && /@cyberskill\\?\.world/i.test(readFileSync(f, "utf8"))).map((f) => relative(__dirname, f))).toEqual([]);
});
