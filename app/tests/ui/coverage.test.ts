// T-STATE02-04, plan row 95 (REQ-SRC-08, AC-95; finding DB1-4): the coverage page marks each unit that Gate 2 counts as generated scope,
// and offers the approver the control that records the unit's next version with a classification other than generated.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, req, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import CoveragePage from "@/app/projects/[projectId]/coverage/page";
import { LEAVING_CLASSES, unitCall } from "@/app/projects/[projectId]/coverage/CoverageActions";
import { POST } from "@/app/api/v1/projects/[projectId]/coverage/route";
import { CLASSES } from "@/domain/source";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
/** The row of a unit on the page, as the person sees it. */
const row = async (who: string, unit: string) => { as(who); const html = renderToStaticMarkup(await CoveragePage({ params: Promise.resolve({ projectId: state.project }) }));
  const r = html.split("<tr>").find((x) => x.includes(`<td><code>${unit}</code>`)); expect(r, unit).toBeDefined(); return r!; };
const send = async (who: string, c: ReturnType<typeof unitCall>) => { as(who); expect(c.url).toBe(`/api/v1/projects/${state.project}/coverage`);
  return (await res(POST(req("POST", { ...c.body, requestId: randomUUID() }), ctx({ projectId: state.project })))).status; };
const record = (who: string, unit: string, cls: string) => send(who, unitCall(state.project, unit, cls, "synthetic", "eligible"));
const counted = async (unit: string) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from generated_scope_units($1) u where u = $2`, [state.project, unit])).rows[0].n === 1;
const MARK = "<strong>Generated scope</strong> at delivery acceptance (Gate 2)"; const CONTROL = "Take out of generated scope";
beforeAll(async () => { await boot(); });

describe("generated scope on the coverage page (AC-95)", () => {
  it("each counted unit has the mark, for every member; only the approver has the control; no other unit has either", async () => {
    expect(await record(U.demo, "app/src/g1", "generated")).toBe(201); expect(await record(U.demo, "app/src/h1", "transitional")).toBe(201);
    for (const who of [U.stephen, U.demo]) { expect(await row(who, "app/src/g1")).toContain(MARK); expect(await row(who, "app/src/h1")).not.toContain(MARK); }
    expect(await row(U.stephen, "app/src/g1")).toContain(CONTROL);
    expect(await row(U.demo, "app/src/g1")).not.toContain(CONTROL); expect(await row(U.stephen, "app/src/h1")).not.toContain(CONTROL);
  });
  it("the control offers each classification but generated and chooses none; the approver's record takes the unit out, a member's is refused", async () => {
    expect(LEAVING_CLASSES).toEqual(CLASSES.filter((c) => c !== "generated"));
    const html = await row(U.stephen, "app/src/g1"); const select = html.match(/<select aria-label="New classification of app\/src\/g1">(.*?)<\/select>/)![1];
    expect([...select.matchAll(/<option[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(["Choose a classification", ...LEAVING_CLASSES]);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Record the new classification</);
    for (const c of LEAVING_CLASSES) expect(await record(U.demo, "app/src/g1", c)).toBe(403);
    expect(await record(U.stephen, "app/src/g1", "excluded")).toBe(201);
    const after = await row(U.stephen, "app/src/g1"); expect(after).not.toContain(MARK); expect(after).not.toContain(CONTROL); expect(await counted("app/src/g1")).toBe(false);
  });
  it("a unit that another person took out keeps the mark, which says why, and the control; the approver's next version takes it out", async () => {
    await record(U.demo, "app/src/g2", "generated");
    await state.db!.query(`insert into coverage_units (project_id, unit, classification, rationale, eligibility, created_by) values ($1, 'app/src/g2', 'transitional', 'written directly', 'eligible', $2)`, [state.project, U.demo]);
    const html = await row(U.stephen, "app/src/g2"); expect(html).toContain(`${MARK}: the project approver did not record the change to this classification`); expect(html).toContain(CONTROL);
    expect(await record(U.demo, "app/src/g2", "excluded")).toBe(201); expect(await counted("app/src/g2")).toBe(true); expect(await row(U.demo, "app/src/g2")).toContain(MARK);
    expect(await record(U.stephen, "app/src/g2", "transitional")).toBe(201); expect(await counted("app/src/g2")).toBe(false); expect(await row(U.stephen, "app/src/g2")).not.toContain(MARK);
  });
});
