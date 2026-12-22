// ux-fixes review lows: the primary action's look and mark are declared once (src/ui/primary.ts); no screen writes them itself.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PRIMARY } from "@/ui/primary";

const SRC = new URL("../../src", import.meta.url).pathname;
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });

describe("one primary action declaration", () => {
  it("holds the button look and the mark", () => expect(PRIMARY).toEqual({ className: "cs-button", "data-variant": "primary", "data-primary-action": true }));
  it("no other module writes the primary mark", () => {
    const own = walk(SRC).filter((p) => !p.endsWith(join("ui", "primary.ts")) && /data-primary-action/.test(readFileSync(p, "utf8")));
    expect(own.map((p) => p.slice(SRC.length))).toEqual([]);
  });
});
