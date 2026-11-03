// W3 (DEC-202, AC-55): every time the app shows names its zone, from one helper, the same on server and client.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fromZoneInput, when } from "@/ui/ItemList";

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });

describe("W3 times name their zone", () => {
  it("when() shows the time with its zone", () => {
    expect(when("2026-11-02T08:05:07Z")).toBe("2 Nov 2026, 15:05 GMT+7");
    expect(when(null)).toBe("");
  });
  it("an observation time typed into the form is read in the shown zone, whatever the browser's zone", () => {
    expect(fromZoneInput("2026-11-02T15:05")).toBe("2026-11-02T08:05:00.000Z");
    expect(fromZoneInput("2026-11-02T15:05:30")).toBe("2026-11-02T08:05:30.000Z");
  });
  // a raw time shown as JSX text (any {…_at}, {….at}, {…since}, also sliced, not an attribute such as dateTime=) or cut from an ISO/UTC string (PR #425 review low 3)
  const RAW_JSX = /(?<![=$])\{[\w.]*(_at|\.at|since)(\.slice\([^)]*\))?\}|toUTCString\(|toISOString\(\)\.slice/;
  it("the check catches the raw-time shapes the review found", () => {
    for (const s of ["<td>({r.at})</td>", "decided on {s.decided_at}", "<b>{x.at.slice(0, 16)}</b>", "open {o.since}", "{d.toUTCString()}", "{t.toISOString().slice(0, 10)}"]) expect(RAW_JSX.test(s), s).toBe(true);
    for (const s of ["<time dateTime={h.at}>{when(h.at)}</time>", "`${p.at}`", "<input value={e.observed_at} />"]) expect(RAW_JSX.test(s), s).toBe(false);
  });
  it("no page formats a time without a zone: every date goes through when()", () => {
    const offenders = files(join(__dirname, "../../src")).filter((p) => !p.endsWith(join("ui", "ItemList.tsx")) && (/toLocale(String|DateString|TimeString)\(|Intl\.DateTimeFormat/.test(readFileSync(p, "utf8")) || p.endsWith(".tsx") && RAW_JSX.test(readFileSync(p, "utf8"))));
    expect(offenders).toEqual([]);
  });
});
