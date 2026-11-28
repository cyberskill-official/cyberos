// T-SOURCE01-01 route conformance (AC-31): /projects/:id/coverage — the route existed only as an untracked file until
// 2026-10-04 because an unanchored `coverage/` ignore rule hid it (REC-AUDIT-002 F-04, PRG-046 correction).
// T-EVID01-03 (AC-31, REC-AUDIT-002 F-04) — coverage page decision: KEPT. The recovered page renders the inventory for members
// (classification groups, rationale, provenance, eligibility, last proof, versions) and denies non-members; the project home's
// link points at it, and every link on the home page points at a route that exists.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { ReactElement } from "react";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { GET, POST } from "@/app/api/v1/projects/[projectId]/coverage/route";
import CoveragePage from "@/app/projects/[projectId]/coverage/page";
import { classOptions, startingVersion } from "@/app/projects/[projectId]/coverage/CoverageActions";
import { CLASSES } from "@/domain/source";

beforeAll(async () => { await boot(); });

describe("AC-31 coverage routes", () => {
  it("201 records a unit and GET lists it · 422 bad classification or missing rationale · 404 non-member · 401 signed out", async () => {
    const post = (b: Record<string, unknown> = {}) => res(POST(req("POST", { unit: "app/src/domain/source.ts", classification: "transitional", rationale: "hand-written until the slice proof", requestId: randomUUID(), ...b }), ctx({ projectId: state.project })));
    as(U.stephen);
    const ok = await post(); expect(ok.status).toBe(201); expect(ok.body.status).toBe("recorded");
    const list = await res(GET(req("GET"), ctx({ projectId: state.project })));
    expect(list.status).toBe(200); expect(list.body.map((u: any) => u.unit)).toContain("app/src/domain/source.ts");
    expect((await post({ classification: "whatever" })).status).toBe(422);
    expect((await post({ rationale: "" })).status).toBe(422);
    as(U.outsider); expect((await post()).status).toBe(404); expect((await res(GET(req("GET"), ctx({ projectId: state.project })))).status).toBe(404);
    as(null); expect((await post()).status).toBe(401);
  });
});

// react-dom ships no type declarations here (@types/react-dom is not a dependency); load the server renderer through require with
// the one signature the test uses, rather than adding a dependency for a test.
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const appDir = fileURLToPath(new URL("../../src/app/", import.meta.url));
const renderPage = async (projectId: string) => renderToStaticMarkup(await CoveragePage({ params: Promise.resolve({ projectId }) }));

describe("T-EVID01-03 coverage page (AC-31): kept — the linked route serves members and denies non-members", () => {
  it("the project home links to /projects/:id/coverage and the route has a page", () => {
    const home = readFileSync(`${appDir}projects/[projectId]/page.tsx`, "utf8");
    // T-DAY01-03: the link is a tab of the Tabs component (possibly behind "More"), so its address is a prop value, not a JSX attribute
    expect(home).toContain("href: `/projects/${projectId}/coverage`");
    expect(existsSync(`${appDir}projects/[projectId]/coverage/page.tsx`)).toBe(true);
  });

  it("no link on the project home points at a missing route", () => {
    const home = readFileSync(`${appDir}projects/[projectId]/page.tsx`, "utf8");
    const hrefs = [...home.matchAll(/href=\{`\/projects\/\$\{projectId\}([^`]*)`\}/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) {
      // /drafts/${d.draft_id} → drafts/[draftId]: each ${…} segment is a dynamic segment; match it to the one directory there.
      let dir = `${appDir}projects/[projectId]`;
      for (const seg of h.split("/").filter(Boolean)) {
        if (seg.startsWith("${")) {
          const dyn = readdirDynamic(dir); expect(dyn, `${h}: dynamic segment under ${dir}`).not.toBeNull(); dir = `${dir}/${dyn}`;
        } else { dir = `${dir}/${seg}`; }
      }
      expect(existsSync(`${dir}/page.tsx`), `link ${h} has a page`).toBe(true);
    }
  });

  it("a member sees every classification group with unit, rationale, provenance and eligibility; history versions counted", async () => {
    as(U.stephen);
    const post = (b: Record<string, unknown>) => res(POST(req("POST", { requestId: randomUUID(), ...b }), ctx({ projectId: state.project })));
    expect((await post({ unit: "app/src/domain/drafts.ts", classification: "generated", rationale: "proof slice unit", provenance: { source_sha256: "ab".repeat(32), commit: "e30a9f98" } })).status).toBe(201);
    expect((await post({ unit: "app/src/domain/drafts.ts", classification: "generated", rationale: "proof slice unit (v2)", provenance: { source_sha256: "ab".repeat(32), commit: "e30a9f98" } })).status).toBe(201);
    expect((await post({ unit: "docs/vendor", classification: "excluded", rationale: "third-party docs" })).status).toBe(201);
    expect((await post({ unit: "sdd/specs/sdd-first-gui/spec.md", classification: "governing-input", rationale: "approved spec", provenance: { gate1: "DEC-075" } })).status).toBe(201);
    const html = await renderPage(state.project);
    for (const g of ["governing-input", "generated", "transitional", "external-dependency", "excluded"]) expect(html).toContain(`>${g}</h2>`);
    expect(html).toContain("app/src/domain/drafts.ts"); expect(html).toContain("proof slice unit");
    expect(html).toContain("source_sha256"); expect(html).toContain("ab".repeat(32)); expect(html).toContain("e30a9f98");   // provenance shown
    expect(html).toContain("gate1"); expect(html).toContain("DEC-075");
    expect(html).toContain("third-party docs"); expect(html).toContain("none recorded");                                     // empty provenance stated
    expect(html).toContain("eligible");
    expect(html).toContain("proof slice unit (v2)</td>"); expect(html).toMatch(/proof slice unit \(v2\)<\/td>.*?<td>2<\/td><\/tr>/);   // current version shown, 2 versions kept
    expect(html).not.toContain("You are not a current member");
  });

  it("a non-member is denied and sees no unit; a signed-out visitor is sent to sign in", async () => {
    as(U.outsider);
    // 404, the same answer as for a project that does not exist (denial-page-status, 1A): nothing of the page is rendered
    await expect(renderPage(state.project)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    as(null);
    expect(await renderPage(state.project)).toContain("Sign in to continue.");
    as(U.stephen);
  });
});

// REC-AUDIT-005 H5 (REQ-SRC-08, AC-59; migration 0103), through the route: only the approver takes a unit out of generated scope.
describe("REQ-SRC-08 leaving generated scope through the route (AC-59)", () => {
  const post = (b: Record<string, unknown>) => res(POST(req("POST", { requestId: randomUUID(), rationale: "h5", ...b }), ctx({ projectId: state.project })));
  it("403 for a member taking a generated unit to another classification · 201 for the approver's, a member's keeping it generated, another unit", async () => {
    as(U.demo); expect((await post({ unit: "app/src/r5", classification: "generated" })).status).toBe(201);
    for (const c of ["governing-input", "transitional", "excluded", "external-dependency"]) expect((await post({ unit: "app/src/r5", classification: c })).status).toBe(403);
    expect((await post({ unit: "app/src/r5", classification: "generated", rationale: "rationale edited" })).status).toBe(201);
    expect((await post({ unit: "app/src/r5-other", classification: "transitional" })).status).toBe(201);
    as(U.stephen); expect((await post({ unit: "app/src/r5", classification: "excluded" })).status).toBe(201);
    as(U.demo); expect((await post({ unit: "app/src/r5", classification: "transitional" })).status).toBe(201);   // already out
    as(U.stephen);
  });
  it("the control starts a re-record from the unit's current version, so a member editing a generated unit's rationale keeps it generated", async () => {
    as(U.stephen); expect((await post({ unit: "app/src/r5-gen", classification: "generated", eligibility: "ineligible" })).status).toBe(201);
    const units = (await res(GET(req("GET"), ctx({ projectId: state.project })))).body;
    expect(startingVersion(units, " app/src/r5-gen ")).toEqual({ classification: "generated", eligibility: "ineligible" });
    expect(startingVersion(units, "app/src/new-unit")).toBeUndefined();
    const html = await renderPage(state.project);
    expect(html).toMatch(/<input[^>]*aria-label="Unit \(path or component\)"[^>]*list="([^"]+)"/);
    expect(html).toContain('<option value="app/src/r5-gen">');
    // review round 1: the options come from CLASSES; a member who is not the approver is offered only generated for a generated unit
    expect(classOptions(units, " app/src/r5-gen ", false)).toEqual(["generated"]);
    expect(classOptions(units, "app/src/r5-gen", true)).toEqual(CLASSES);
    expect(classOptions(units, "app/src/new-unit", false)).toEqual(CLASSES);
    const offered = (h: string) => [...h.match(/<select aria-label="Classification"[^>]*>(.*?)<\/select>/)![1].matchAll(/<option[^>]*>([^<]+)<\/option>/g)].map((m) => m[1]);
    expect(offered(html)).toEqual([...CLASSES]);   // the approver, no unit chosen
    as(U.demo); const member = await renderPage(state.project); as(U.stephen);
    expect(offered(member)).toEqual([...CLASSES]);   // no unit chosen yet: nothing to keep generated
    expect(member).not.toContain("only the approver takes a unit out of generated scope");
  });
});

function readdirDynamic(dir: string): string | null {
  const d = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.startsWith("[")).map((e) => e.name);
  return d.length === 1 ? d[0] : null;
}
