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

export type Finding = { file: string; line: number; what: string; text: string };
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
}
/** Every line of every file under `root` that matches the deny-list. */
export function scanForCyberSkillValues(root: string): Finding[] {
  const out: Finding[] = [];
  for (const f of files(root)) {
    readFileSync(f, "utf8").split("\n").forEach((text, i) => {
      for (const [what, re] of DENY) if (re.test(text)) out.push({ file: relative(root, f), line: i + 1, what, text: text.trim().slice(0, 160) });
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
});

// PR #425 review low 2: test addresses use the reserved @example.test, never the real organization's domain; the files listed
// are owned elsewhere (logical export) or name the domain on purpose (this file's seeded values).
const DOMAIN_ALLOWED = new Set(["no_cyberskill_values.test.ts", "logical_export.test.ts"]);
it("no test file outside the allowlist holds an address at the organization's domain", () => {
  expect(files(__dirname).filter((f) => !DOMAIN_ALLOWED.has(relative(__dirname, f)) && /@cyberskill\\?\.world/i.test(readFileSync(f, "utf8"))).map((f) => relative(__dirname, f))).toEqual([]);
});
