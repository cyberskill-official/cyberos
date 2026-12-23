// ux-fixes review lows: the primary action's look and mark are declared once (src/ui/primary.ts); no screen writes them itself.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PRIMARY } from "@/ui/primary";

const SRC = new URL("../../src", import.meta.url).pathname;
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });

describe("one primary action declaration", () => {
  it("holds the button look and the mark", () => expect(PRIMARY).toEqual({ className: "cs-button", "data-variant": "primary", "data-primary-action": true }));
  it("a plain button takes the primary button's text size and height (ux-fixes review: the primary button was the smaller)", () => {
    const css = readFileSync(join(SRC, "app", "globals.css"), "utf8");
    const rule = css.match(/button:not\(\.cs-button\) \{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/font: 600 var\(--text-ui-size\) \/ 1\.2 var\(--font-sans\);/);
    expect(rule).toMatch(/min-height: var\(--control-md\);/);
  });
  it("no other module writes the primary mark", () => {
    const own = walk(SRC).filter((p) => !p.endsWith(join("ui", "primary.ts")) && /data-primary-action/.test(readFileSync(p, "utf8")));
    expect(own.map((p) => p.slice(SRC.length))).toEqual([]);
  });
});
