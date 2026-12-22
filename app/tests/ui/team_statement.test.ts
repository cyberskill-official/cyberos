// T-TEAM01-07 deciding evidence, plan §6 row DAY-10, the screen part (REQ-TEAM-09, AC-DAY-10; migration 0129): the People tab states
// the case the current members make in team.ts's words — one person, two people, three or more, the setting on — with each higher-case
// package by title, case and reason; the Organization screen's project roles show the same statement with each such package by its
// identifier and never its title; every team refusal shows its declared sentence and who clears it, the code only in the detail, and a
// gate blocker carrying a team code shows it only in the detail too. Accessible names on the statement and its list.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement as h_, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { teamFixtures, rid } from "../team-fixtures";
import { U } from "../db";
import { CASE_TEXT, STATEMENT_TEXT, TEAM_CODES, type TeamCode, type TeamStatementView } from "@/domain/team";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), notFound: () => { throw new Error("not found"); } }));
import { TeamStatement, statementText } from "@/ui/TeamStatement";
import { Plain, refusal, refusalDetail, refusalSentence } from "@/ui/refusal";
import ProjectPage from "@/app/projects/[projectId]/page";
import AdminPage from "@/app/admin/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const t = teamFixtures(() => state.db!);
const V = (o: Partial<TeamStatementView>): TeamStatementView => ({ counted: 1, case: "one", full_separation_required: false, approver: "a@example.test", evidence_reviewer: null, packages: [], ...o });
const html = (v: TeamStatementView, projectId?: string) => renderToStaticMarkup(TeamStatement({ view: v, name: "Alpha", projectId }));

describe("the statement per case, in team.ts's words", () => {
  it("one person: you approve and accept your own work, an independent review before each gate, no second person reviewed", () => {
    const h = html(V({}));
    expect(h).toContain(esc(`${STATEMENT_TEXT.counted(1)}: ${CASE_TEXT.one}.`));
    expect(h).toContain(esc(STATEMENT_TEXT.one));
    expect(STATEMENT_TEXT.one).toMatch(/approve and accept your own work[^]*independent review[^]*no second person reviewed/);
  });
  it("two people: who reviews and who assesses, the evidence reviewer named; with none designated, the organization owner designates one", () => {
    expect(statementText(V({ counted: 2, case: "two", evidence_reviewer: "b@example.test" }))).toBe(STATEMENT_TEXT.two("a@example.test", "b@example.test"));
    expect(STATEMENT_TEXT.two("a@example.test", "b@example.test")).toMatch(/a@example\.test\)[^]*other person reviews[^]*b@example\.test\) records the assessments/);
    expect(STATEMENT_TEXT.two("a@example.test", null)).toMatch(/the organization owner designates one/);   // T-DAY01-10: the role in words (REQ-UI-05 (1)), found by the first-day walk
    expect(html(V({ counted: 2, case: "two" }))).toContain(esc(`${STATEMENT_TEXT.counted(2)}: ${CASE_TEXT.two}.`));
  });
  it("three or more: the separation of roles; the setting on: the organization owner requires full separation", () => {
    expect(statementText(V({ counted: 4, case: "full" }))).toBe(STATEMENT_TEXT.full);
    expect(statementText(V({ counted: 1, case: "full", full_separation_required: true }))).toBe(`${STATEMENT_TEXT.required} ${STATEMENT_TEXT.full}`);
    expect(html(V({ counted: 1, case: "full", full_separation_required: true }))).toContain(esc(STATEMENT_TEXT.required));
  });
  it("higher-case packages: by title and link for members, by identifier only without a title; accessible names", () => {
    const p = { package_id: "00000000-0000-4000-8000-0000000000c1", case: "full" as const, former_members: 1, declared_non_members: 2 };
    const member = html(V({ packages: [{ ...p, title: "Plan X" }] }), "00000000-0000-4000-8000-0000000000a1");
    expect(member).toContain('aria-label="Who counts on Alpha"');
    expect(member).toContain('aria-label="Packages of Alpha with a higher case"');
    expect(member).toContain(`href="/projects/00000000-0000-4000-8000-0000000000a1/packages/${p.package_id}">Plan X</a>`);
    expect(member).toContain(esc(`${CASE_TEXT.full}: ${STATEMENT_TEXT.reason(1, 2)}.`));
    expect(STATEMENT_TEXT.reason(1, 2)).toBe("1 former member and 2 declared non-members still count");
    const admin = html(V({ packages: [p] }));
    expect(admin).toContain(`<code data-shown-value="package identifier">${p.package_id}</code>`); expect(admin).not.toContain("<a ");
  });
});

describe("the screens (People tab, Organization screen)", () => {
  let A: string; let B: string; let C: string; let project: string;
  beforeAll(async () => {
    await boot();
    A = await t.person(); B = await t.person(); C = await t.person();
    ({ project } = await t.project(A, [B, C]));
    await t.rpc("create_package", [project, "Secret plan 9", A, rid()]);
    await t.rpc("remove_member_by_owner", [project, C, U.stephen, rid()]);   // both packages keep the full case: C still counts
  });
  it("the People tab states the current members' case to every member, with the higher-case packages by title", async () => {
    for (const who of [A, B]) {
      as(who);
      const h = renderToStaticMarkup(await ProjectPage({ params: Promise.resolve({ projectId: project }), searchParams: Promise.resolve({ tab: "people" }) }));
      expect(h).toContain(esc(`${STATEMENT_TEXT.counted(2)}: ${CASE_TEXT.two}.`));
      expect(h).toContain(">Secret plan 9</a>");
      expect(h).toContain(esc(STATEMENT_TEXT.reason(1, 0)));
    }
  });
  it("the Organization screen's project roles show the statement and the packages by identifier, never the title", async () => {
    as(U.stephen);
    const h = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab: "projects" }) }));
    expect(h).toContain(esc(`${STATEMENT_TEXT.counted(2)}: ${CASE_TEXT.two}.`));
    expect(h).toContain(esc(STATEMENT_TEXT.higherIntro));
    expect(h).not.toContain("Secret plan 9");
  });
});

describe("each team refusal shows its rule and who clears it (REQ-TEAM-09, REQ-UI-02)", () => {
  it.each(Object.keys(TEAM_CODES) as TeamCode[])("%s: the declared sentence and who clears it; the code only in the detail", (code) => {
    const r = { ok: false, status: code === "not_owner" ? 403 : 422, data: { error: code === "not_owner" ? "FORBIDDEN" : "UNPROCESSABLE", reason: `team:${code}`, message: `[team:${code}] ${TEAM_CODES[code].sentence}` } };
    expect(refusalSentence(r)).toBe(`${TEAM_CODES[code].sentence} ${TEAM_CODES[code].clears}`);
    expect(refusalSentence(r)).not.toContain("team:");
    expect(refusalDetail(r)).toContain(`[team:${code}]`);
    const h = renderToStaticMarkup(h_("div", null, refusal(r, "Not accepted: ")));
    expect(h).toMatch(new RegExp(`^<div>Not accepted: ${esc(TEAM_CODES[code].sentence).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^<]*<details data-refusal=""><summary>Details</summary><code>[^<]*\\[team:${code}\\]`));
  });
  it("a gate's blocker or refusal listing a team rule shows its words, the code moved to the detail", () => {
    const b = "[team:no_evidence_reviewer] No evidence reviewer is designated for this project. The organization owner designates a current member other than the approver as the evidence reviewer.";
    const h = renderToStaticMarkup(h_("span", null, h_(Plain, { text: b })));
    expect(h.startsWith(`<span>${TEAM_CODES.no_evidence_reviewer.sentence}`)).toBe(true);
    expect(h).toMatch(/<details[^>]*><summary>Rules<\/summary>team:no_evidence_reviewer<\/details>/);
    const r = { ok: false, status: 422, data: { error: "UNPROCESSABLE", message: `not acceptable: ${b}` } };
    expect(refusalSentence(r)).not.toContain("[team:");
    expect(refusalSentence(r)).toContain(TEAM_CODES.no_evidence_reviewer.sentence);
  });
});

// W1R-F1 review round 2 M1 (DEC-349): on the Organization screen the viewer is the organization owner, who may not be the approver;
// the one-person rule then names the approver instead of addressing "you".
describe("the one-person statement names the approver to a viewer who is not the approver", () => {
  const v: TeamStatementView = { counted: 1, case: "one", full_separation_required: false, approver: "a@example.test", evidence_reviewer: null, packages: [] };
  it("says 'you' to the approver (the default) and names the approver to anyone else", () => {
    expect(statementText(v)).toBe(STATEMENT_TEXT.one);
    expect(statementText(v, false)).toBe("a@example.test approves and accepts their own work. Before each gate they attach an independent review of the exact revision or delivery version. Every verdict says that no second person reviewed.");
  });
});
