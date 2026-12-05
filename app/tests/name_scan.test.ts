// T-MOD01-06 — the name (spec §24 REQ-MOD-10, AC-MOD-01 name part; plan §6 row MOD-01; D-046, DEC-331): where the application,
// help and the operator guide spell SDD out they say "Spec-Driven Delivery", never "Spec-Driven Development". The scan reads the
// application's source `app/src` (every file: pages, routes, components, and help's declarations, which help renders from - the
// glossary terms, stages, queue kinds, primary actions and roles) and `docs/guide/operator.md`. It does not read a Next.js build
// output: the build only compiles these strings, and the release's own archive check is the release builder's (T-DIST01-03).
// The check passes on the tree and fails on a seeded "Spec-Driven Development" in any spelling.
import { describe, it, expect } from "vitest";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { MODULES } from "@/domain/modules";

const APP_SRC = join(__dirname, "..", "src");
const OPERATOR_GUIDE = join(__dirname, "..", "..", "docs", "guide", "operator.md");
export const NAME = "Spec-Driven Delivery";

/** Any spelling of the name "Spec-Driven <word>": hyphen, space or underscore between the words, any case. */
const SPELLED = /spec[\s_-]*driven[\s_-]+([a-z]+)/gi;

export type Finding = { file: string; line: number; text: string };
function files(path: string): string[] {
  return statSync(path).isDirectory() ? readdirSync(path).flatMap((n) => files(join(path, n))) : [path];
}
/** Every place under the given roots where the name is spelled out other than exactly "Spec-Driven Delivery". */
export function scanName(roots: string[], base: string): { wrong: Finding[]; right: Finding[] } {
  const wrong: Finding[] = [], right: Finding[] = [];
  for (const f of roots.flatMap(files)) {
    readFileSync(f, "utf8").split("\n").forEach((text, i) => {
      for (const m of text.matchAll(SPELLED)) (m[0] === NAME ? right : wrong).push({ file: relative(base, f), line: i + 1, text: m[0] });
    });
  }
  return { wrong, right };
}

describe("the name is Spec-Driven Delivery (REQ-MOD-10, AC-MOD-01 name part)", () => {
  it("app/src and the operator guide spell it only as Spec-Driven Delivery, and never Spec-Driven Development", () => {
    expect(files(APP_SRC).length).toBeGreaterThan(50);
    const { wrong, right } = scanName([APP_SRC, OPERATOR_GUIDE], join(__dirname, "..", ".."));
    expect(wrong).toEqual([]);
    // the declaration, which help and the switch read, and the operator guide each spell it out
    expect(right.map((r) => r.file)).toEqual(expect.arrayContaining([join("app", "src", "domain", "modules.ts"), join("docs", "guide", "operator.md")]));
  });

  it("the module declaration spells SDD out as Spec-Driven Delivery", () => {
    expect(MODULES.find((m) => m.id === "sdd")?.fullName).toBe(NAME);
  });

  it("fails on a seeded Spec-Driven Development, in any spelling", () => {
    const dir = mkdtempSync(join(tmpdir(), "name-scan-"));
    try {
      cpSync(APP_SRC, join(dir, "src"), { recursive: true });
      const guide = join(dir, "operator.md");
      writeFileSync(guide, readFileSync(OPERATOR_GUIDE, "utf8") + "\nSDD (spec driven development) is the first module.\n");
      const help = join(dir, "src", "ui", "help.ts");
      writeFileSync(help, readFileSync(help, "utf8") + '\nexport const SEEDED = "Spec-Driven Development";\n');
      const { wrong } = scanName([join(dir, "src"), guide], dir);
      expect(wrong.map((w) => [w.file, w.text])).toEqual(expect.arrayContaining([
        ["operator.md", "spec driven development"], [join("src", "ui", "help.ts"), "Spec-Driven Development"]]));
      expect(wrong).toHaveLength(2);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
