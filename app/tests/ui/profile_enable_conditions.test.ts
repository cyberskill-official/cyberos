// T-DIST01-07 (REQ-DIST-08, D-022): enabling a profile shows S the D-022 conditions first. A profile not yet enabled renders the
// conditions text before its Enable control, which stays disabled until S ticks the confirmation that refers to that text; an
// enabled profile renders only its Disable control. The server refuses an unconfirmed enable (tests/profile_enablement.test.ts).
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { ProfileControl } from "@/app/admin/AdminActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const CONDITIONS = "Before you enable this profile, confirm that its provider does not train on your inputs or outputs and keeps them 30 days or less.";

describe("enabling a profile shows the D-022 conditions first", () => {
  it("a disabled profile: the conditions, then the confirmation that refers to them, then a disabled Enable button", () => {
    const html = renderToStaticMarkup(createElement(ProfileControl, { profileId: "p1", name: "cloud-x", enabled: false, conditions: CONDITIONS, conditionsSha256: "a".repeat(64) }));
    const at = (s: string | RegExp) => html.search(typeof s === "string" ? s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : s);
    expect(at(CONDITIONS)).toBeGreaterThan(-1);
    expect(at(/<input type="checkbox"/)).toBeGreaterThan(at(CONDITIONS));
    expect(at(/<button[^>]*>Enable cloud-x<\/button>/)).toBeGreaterThan(at(/<input type="checkbox"/));
    expect(html).toMatch(/<p id="conditions-p1">/);
    expect(html).toMatch(/<input type="checkbox"[^>]*aria-describedby="conditions-p1"/);
    expect(html).toMatch(/<button disabled="">Enable cloud-x<\/button>/);
  });
  it("an enabled profile: a Disable control and no conditions", () => {
    const html = renderToStaticMarkup(createElement(ProfileControl, { profileId: "p1", name: "cloud-x", enabled: true, conditions: CONDITIONS, conditionsSha256: "a".repeat(64) }));
    expect(html).toMatch(/^<div><button>Disable cloud-x<\/button>/);   // the same wrapper as the disabled state: the result region stays mounted
    expect(html).not.toContain(CONDITIONS);
  });
});
