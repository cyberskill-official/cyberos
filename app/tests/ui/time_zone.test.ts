// W3 (DEC-202, AC-55): every time the app shows names its zone, from one helper, the same on server and client.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { when } from "@/ui/ItemList";

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });

describe("W3 times name their zone", () => {
  it("when() shows the time with its zone", () => {
    expect(when("2026-11-02T08:05:07Z")).toBe("2 Nov 2026, 15:05 GMT+7");
    expect(when(null)).toBe("");
  });
  it("no page formats a time without a zone: every date goes through when()", () => {
    const offenders = files(join(__dirname, "../../src")).filter((p) => /toLocale(String|DateString|TimeString)\(|Intl\.DateTimeFormat|\{[\w.]*(_at|\.at)\}<\/time>|\bat \{[\w.]*_at\}/.test(readFileSync(p, "utf8")) && !p.endsWith(join("ui", "ItemList.tsx")));
    expect(offenders).toEqual([]);
  });
});
