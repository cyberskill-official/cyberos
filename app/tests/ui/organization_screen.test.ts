// T-UX01-08 (plan §6 row 68; REQ-UI-04, AC-68 on this screen): Organization in four tabs — People (admission, the rule-override
// right, the owner handover), Projects (create, approver and evidence reviewer), AI (profiles, attestations), Maintenance (recovery
// mode, recovery import, seed load, owner recovery) — all in the markup, the others hidden; admitting the first person waiting is the
// one primary action, none when nobody waits; /admin#admission still lands on admission (the People tab is the default).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const page = async (tab?: string) => renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab }) }));
const shown = (html: string, t: string) => !new RegExp(`aria-label="${t} tab" hidden=""`).test(html);
const primaries = (html: string) => [...html.matchAll(/<button[^>]*data-primary-action="true"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe("the Organization screen (PGlite)", () => {
  beforeAll(async () => { await boot(); as(U.stephen); });

  it("four tabs, People shown first with admission, the others in the markup hidden", async () => {
    const html = await page();
    expect(html).toContain("<h1>Organization</h1>");
    for (const t of ["People", "Projects", "AI", "Maintenance"]) expect(html).toContain(`>${t}</a>`);
    expect(["People", "Projects", "AI", "Maintenance"].map((t) => shown(html, t))).toEqual([true, false, false, false]);
    expect(html).toMatch(/aria-label="People tab">[\s\S]*<section id="admission">/);   // /admin#admission lands on it
    for (const h of ["Rule override right", "Owner handover"]) expect(html).toMatch(new RegExp(`aria-label="People tab">[\\s\\S]*<h2>${h}</h2>[\\s\\S]*aria-label="Projects tab"`));
  });

  it("admitting the first person waiting is the one primary action", async () => {
    const html = await page();
    expect(html).toContain("One person waits for admission.");
    expect(primaries(html)).toEqual(["Admit this person"]);   // T-DAY01-09 (DEC-314, Q5)
    expect(html).toMatch(/aria-label="Admit pending@example\.test" class="cs-button" data-variant="primary" data-primary-action="true"/);
  });

  it("each other tab is the same address with its query value", async () => {
    for (const [tab, label, heading] of [["projects", "Projects", "Project roles"], ["ai", "AI", "AI profiles"], ["maintenance", "Maintenance", "Recovery mode"]]) {
      const html = await page(tab);
      expect(shown(html, label)).toBe(true);
      expect(shown(html, "People")).toBe(false);
      expect(html).toMatch(new RegExp(`aria-current="page" href="/admin\\?tab=${tab}">${label}</a>`));
      expect(html).toContain(`<h2>${heading}</h2>`);
    }
  });
});
