// W3 (DEC-202, AC-55): every time the app shows names its zone, from one helper, the same on server and client.
import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fromZoneInput, when } from "@/ui/ItemList";

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });

describe("W3 times name their zone", () => {
  it("when() shows the time with its zone", () => {
    expect(when("2026-11-02T08:05:07Z")).toBe("2 Nov 2026, 15:05 GMT+7");
    expect(when(null)).toBe("");
  });
  it("when() takes no month name or offset from the ICU build (en-GB 'Sept' vs 'Sep' across CLDR; review L2)", () => {
    const icu = vi.spyOn(Date.prototype, "toLocaleString").mockReturnValue("2 Sept 2026, 15:05 UTC+7");
    try { expect(when("2026-09-02T08:05:07Z")).toBe("2 Sep 2026, 15:05 GMT+7"); } finally { icu.mockRestore(); }
    expect(when("2026-12-31T17:00:00Z")).toBe("1 Jan 2027, 00:00 GMT+7");
  });
  it("an observation time typed into the form is read in the shown zone, whatever the browser's zone", () => {
    expect(fromZoneInput("2026-11-02T15:05")).toBe("2026-11-02T08:05:00.000Z");
    expect(fromZoneInput("2026-11-02T15:05:30")).toBe("2026-11-02T08:05:30.000Z");
    expect(fromZoneInput("2026-13-45T99:99")).toBeNull();   // a value the browser let through is refused, not thrown (review L3)
  });
  // a raw time shown as JSX text (any {…_at}, {….at}, {…since}, also sliced, not an attribute such as dateTime=) or cut from an ISO/UTC string (PR #425 review low 3)
  const RAW_JSX = /(?<![=$])\{[\w.?]*(_at|\.at|since)(\??\.(slice|substring|replace)\([^)]*\))?\}|toUTCString\(|toISOString\(\)\.slice/;
  it("the check catches the raw-time shapes the review found", () => {
    for (const s of ["<td>({r.at})</td>", "decided on {s.decided_at}", "<b>{x.at.slice(0, 16)}</b>", "open {o.since}", "{d.toUTCString()}", "{t.toISOString().slice(0, 10)}", "{r?.decided_at}", "{x.at?.substring(0, 10)}", "{s.since.replace(\"T\", \" \")}"]) expect(RAW_JSX.test(s), s).toBe(true);
    for (const s of ["<time dateTime={h.at}>{when(h.at)}</time>", "`${p.at}`", "<input value={e.observed_at} />"]) expect(RAW_JSX.test(s), s).toBe(false);
  });
  it("no page formats a time without a zone: every date goes through when()", () => {
    const offenders = files(join(__dirname, "../../src")).filter((p) => !p.endsWith(join("ui", "ItemList.tsx")) && (/toLocale(String|DateString|TimeString)\(|Intl\.DateTimeFormat/.test(readFileSync(p, "utf8")) || p.endsWith(".tsx") && RAW_JSX.test(readFileSync(p, "utf8"))));
    expect(offenders).toEqual([]);
  });
});
