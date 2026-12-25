// T-DAY01-02 (plan §6 rows DAY-01 and 77, the panel part; REQ-DAY-01): My work's first-run panel names, per project, the
// person's roles in words with the glossary's sentence, who holds the other roles and the next step or that nothing waits; the
// owner sees each open setup step and no other; the rule-override right is said to its holder; a project's part is open until the
// person's first recorded action in it and collapsed, still present, after; a failed read is said, never shown as no role; the
// page writes nothing and the panel is a server part (no browser storage).
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { roleSentence } from "@/ui/roles";
import { FirstRun, setupSteps, type SetupView } from "@/ui/FirstRun";
import { GATE_SCREEN, ROLES as ALL_ROLES, roleDoes } from "@/ui/roles";
import { offeredIn } from "@/domain/modules";
import { screenOff } from "@/ui/load";
import { offScreen } from "@/ui/ModuleOff";

type S = { view: unknown; viewError: boolean; owner: boolean; god: boolean; admin: unknown; adminError: boolean; writes: string[]; sdd: string };
const st = vi.hoisted(() => ({ view: null, viewError: false, owner: false, god: false, admin: null, adminError: false, writes: [] as string[], sdd: "on" }) as S);
vi.mock("@/db/server", () => {
  const client = {
    rpc: async (fn: string) => {
      if (fn === "resume_view") return st.viewError ? { data: null, error: { message: "boom" } } : { data: st.view, error: null };
      if (fn === "org_admin_view") return st.adminError ? { data: null, error: { message: "boom" } } : { data: st.admin, error: null };
      if (fn === "my_projects") return { data: [], error: null };
      if (fn === "is_org_admin") return { data: st.owner, error: null };
      if (fn === "is_current_god") return { data: st.god, error: null };
      if (fn === "module_state") return { data: st.sdd, error: null };   // every module on unless a test says: a state the mock did not answer reads as off
      if (fn === "entitlement_state") return { data: "entitled", error: null };
      return { data: false, error: null };
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "p@example.test", admitted_at: "2026-11-01T00:00:00Z" }, error: null }) }) }),
      insert: () => { st.writes.push("insert"); }, update: () => { st.writes.push("update"); }, delete: () => { st.writes.push("delete"); } }),
  };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Home from "@/app/page";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

const decide = { kind: "decide", label: "x", href: "/projects/p1/packages/k/revisions/r", at: "2026-11-03T00:00:00Z", subject: "Billing — revision #2", package: "Billing", detail: null };
const project = (o: Record<string, unknown> = {}) => ({ project_id: "p1", name: "Pilot", is_approver: false, is_evidence_reviewer: false, approver: "Ann", evidence_reviewer: "Rae",
  project_team_case: "two", waiting: [], in_progress: [], recent: [], ...o });
const render = async (projects: unknown[], o: Partial<S> = {}) => {
  Object.assign(st, { viewError: false, owner: false, god: false, admin: null, adminError: false, sdd: "on", ...o, view: { projects, admission: [] } });
  return renderToStaticMarkup(await Home({}));
};
const esc = (s: string) => s.replace(/'/g, "&#x27;");
const part = (html: string, id: string) => html.slice(html.indexOf(`data-first-run="${id}"`) - 20).split("</details>")[0];

describe("roles in words, the other roles' holders and the next step (AC-DAY-01)", () => {
  it("member only: Member with its sentence; the approver and evidence reviewer by name; nothing waits", async () => {
    const html = part(await render([project()]), "p1");
    expect(html).toContain(">Member</a>.</strong> " + esc(roleSentence("member")));
    expect(html).not.toContain(">Project approver</a>.</strong>");
    expect(html).toContain(">Project approver</a>: Ann.");
    expect(html).toContain(">Evidence reviewer</a>: Rae.");
    expect(html).toContain("Nothing waits on you in this project.");
  });
  it("approver: Project approver with its sentence, the next step is the first item of their turn, linked", async () => {
    const html = part(await render([project({ is_approver: true, approver: "Me", waiting: [decide] })]), "p1");
    expect(html).toContain(">Project approver</a>.</strong> " + esc(roleSentence("project-approver")));
    expect(html).toContain("You are the project approver.");
    expect(html).toContain('Your next step: <a href="/projects/p1/packages/k/revisions/r">Decide on the plan: Billing — revision #2 in Pilot');
  });
  it("evidence reviewer; reviewer of the approver's work on two or more people", async () => {
    const html = part(await render([project({ is_evidence_reviewer: true, evidence_reviewer: "Me" })]), "p1");
    expect(html).toContain(">Evidence reviewer</a>.</strong> " + esc(roleSentence("evidence-reviewer")));
    expect(html).toContain("You are the evidence reviewer.");
    expect(html).toContain(">Reviewer of the approver&#x27;s work</a>.</strong>");
  });
  it("a project of one person says no evidence reviewer is needed, with its exception; none designated is said", async () => {
    // W1R-F1 (DEC-349): the resume view knows the case, not the packages that count more, so the rule is said with its exception
    expect(part(await render([project({ is_approver: true, project_team_case: "one", evidence_reviewer: null })]), "p1"))
      .toContain("While one person counts, no evidence reviewer is needed, except for a package that still counts more people.");
    const html = part(await render([project({ approver: null, evidence_reviewer: null, project_team_case: "full" })]), "p1");
    expect(html).toContain("No project approver is designated yet."); expect(html).toContain("No evidence reviewer is designated yet.");
  });
  it("the organization owner in no project sees the setup steps; the rule-override holder is told the right", async () => {
    const html = await render([], { owner: true, god: true, admin: { pending: [{}], projects: [] } });
    expect(html).toContain("You are in no project yet.");
    expect(part(html, "organization")).toContain("One person waits for admission.");
    expect(part(html, "organization")).toContain("There is no project yet: create the first one.");
    expect(html).toContain('data-first-run="rule-override"');
    expect(html).toContain(roleDoes(ALL_ROLES.find((r) => r.id === "rule-override")!, () => true));
    expect(html).toContain("its control stays in the detail of a screen where a gate is blocked.");
  });
  it("with SDD off, the owner's setup part gives the core-only sentence and no project step (review round 2, L1)", async () => {
    const off = (h: string) => h !== "/admin?tab=projects";
    const html = await render([], { owner: true, admin: { pending: [{}], projects: [] }, sdd: "off" });
    expect(part(html, "organization")).toContain(roleSentence("organization-owner", off));
    expect(roleSentence("organization-owner", off)).not.toBe(roleSentence("organization-owner", () => true));
    expect(part(html, "organization")).not.toMatch(/project/i);
    // the owner's term is SDD's, so help does not list it: My work links no term while SDD is off (review round 4, M-1)
    expect(html).not.toMatch(/href="\/help#term-/);
    expect(part(await render([], { owner: true, admin: { pending: [{}], projects: [] } }), "organization")).toContain(roleSentence("organization-owner", () => true));
  });
  it("with SDD off, the rule-override holder is told the right in its core-only form, naming no gate's screen (review round 3, L-C; review round 6, L2)", async () => {
    const html = await render([], { owner: true, god: true, admin: { pending: [], projects: [] }, sdd: "off" });
    const god = ALL_ROLES.find((r) => r.id === "rule-override")!;
    expect(html).toContain('data-first-run="rule-override"');
    expect(html).toContain(god.alone!.does);
    expect(html).not.toContain("where a gate is blocked");
    expect(offeredIn({ sdd: "on" }, GATE_SCREEN)).toBe(true);
    expect(offeredIn({ sdd: "off" }, GATE_SCREEN)).toBe(false);
  });
  it("FirstRun given no offered offers the core and no module's part: the core-only forms, the core's setup steps, none a module owns (fail closed; review round 10, L1; round 11, L-a)", () => {
    const god = ALL_ROLES.find((r) => r.id === "rule-override")!;
    const html = renderToStaticMarkup(createElement(FirstRun, { projects: undefined, god: true,
      setup: { pending: [{}], projects: [] } as unknown as SetupView }));
    expect(html).toContain(god.alone!.does);
    expect(html).not.toContain("where a gate is blocked");
    expect(part(html, "organization")).toContain(roleSentence("organization-owner", (h) => offeredIn({}, h)));
    expect(part(html, "organization")).toContain('href="/admin#admission"');
    expect(part(html, "organization")).toContain("One person waits for admission.");
    expect(part(html, "organization")).not.toContain("Every setup step is done.");
    expect(part(html, "organization")).not.toMatch(/project/i);
  });
  it("SDD's state unread: My work hides the projects as for off, but says the state could not be read, with no module_off code (review round 3, L-E)", async () => {
    const html = await render([], { sdd: "maybe" });   // an answer outside on and off reads as unread (moduleStates)
    expect(html).toContain('<div role="status" data-module-unread="sdd"><p>Whether SDD (Spec-Driven Delivery) is on could not be read just now; try again shortly.</p></div>');
    expect(html).not.toContain("data-module-off");
    expect(html).not.toContain("module_off");
    expect(html).not.toContain("is off on this installation");
    expect(html).not.toContain("Your projects");
    const off = await render([], { sdd: "off" });
    expect(off).toContain('data-module-off="sdd"'); expect(off).toContain("module_off [module:sdd:off]");
  });
  it("an SDD screen with SDD's state unread: the gate hides it and says unread, never off (review round 3, L-E)", async () => {
    Object.assign(st, { sdd: "maybe" });
    expect(await screenOff("/projects/[projectId]")).toMatchObject({ module: { id: "sdd" }, why: "unread" });
    const html = renderToStaticMarkup((await offScreen("/projects/[projectId]"))!);
    expect(html).toContain("<h1>SDD (Spec-Driven Delivery)</h1>");
    expect(html).toContain('data-module-unread="sdd"');
    expect(html).not.toContain("module_off");
    Object.assign(st, { sdd: "off" });
    expect(await screenOff("/projects/[projectId]")).toMatchObject({ module: { id: "sdd" }, why: "off" });
    Object.assign(st, { sdd: "on" });
    expect(await screenOff("/projects/[projectId]")).toBeNull();
  });
  it("neither owner nor holder: no setup part, no right said", async () => {
    const html = await render([project()]);
    expect(html).not.toContain('data-first-run="organization"'); expect(html).not.toContain('data-first-run="rule-override"');
  });
});

describe("the owner's setup steps: each open step and no other (plan row DAY-01)", () => {
  it("no approver; two or more members without an evidence reviewer; never for a project of one person, whatever else it needs (REQ-DAY-01's list)", () => {
    const t = (counted: number, extra: Partial<{ case: string; full_separation_required: boolean; packages: unknown[] }> = {}) =>
      ({ counted, case: counted === 1 ? "one" : counted === 2 ? "two" : "full", full_separation_required: false, packages: [] as unknown[], ...extra });
    expect(setupSteps({ pending: [], projects: [] }).map((s) => s.text)).toEqual(["There is no project yet: create the first one."]);
    expect(setupSteps({ pending: [], projects: [
      { project_id: "a", name: "A", approver: null, evidence_reviewer: null, team: t(1) },
      { project_id: "b", name: "B", approver: {}, evidence_reviewer: null, team: t(2) },
      { project_id: "c", name: "C", approver: {}, evidence_reviewer: {}, team: t(3) },
      { project_id: "d", name: "D", approver: {}, evidence_reviewer: null, team: t(1, { case: "full", full_separation_required: true }) },
      { project_id: "e", name: "E", approver: {}, evidence_reviewer: null, team: t(1, { packages: [{ package_id: "k" }] }) }] }).map((s) => s.text))
      .toEqual(["A has no project approver.", "B has 2 current members and no evidence reviewer."]);
    // no statement read: the member count as before, never a claim from missing data
    expect(setupSteps({ pending: [], projects: [{ project_id: "f", name: "F", approver: {}, evidence_reviewer: null, members: [{}, {}], team: null }] }).map((s) => s.text))
      .toEqual(["F has 2 current members and no evidence reviewer."]);
  });
  it("a failed read of the owner's view is said", async () => {
    expect(await render([], { owner: true, adminError: true })).toContain("The organization&#x27;s setup steps could not be read just now.");
  });
});

describe("open until the first recorded action, collapsed after, never gone (AC-77)", () => {
  it("no recorded action: open; one: collapsed and still present", async () => {
    expect(await render([project()])).toMatch(/<details open="" data-first-run="p1">/);
    const html = await render([project({ recent: [{ operation: "save_draft", at: "2026-11-02T00:00:00Z" }] })]);
    expect(html).toMatch(/<details data-first-run="p1">/);
  });
});

describe("a failed read and what the page writes (AC-DAY-01, AC-77)", () => {
  it("a failed resume read says the roles could not be read, never no role", async () => {
    const html = await render([], { viewError: true });
    expect(html).toContain("Your roles could not be read just now");
    expect(html).not.toContain("You are in no project yet.");
  });
  it("loading My work writes no row; the panel is a server part that touches no browser storage", async () => {
    st.writes = [];
    await render([project()], { owner: true, admin: { pending: [], projects: [] } });
    expect(st.writes).toEqual([]);
    const src = readFileSync(new URL("../../src/ui/FirstRun.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/use client|localStorage|sessionStorage|indexedDB|document\.cookie/);
  });
});
