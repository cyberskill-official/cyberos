// T-DAY01-01 (plan §6 rows DAY-05 and 77, the declaration part): the roles are declared once, each with its words and a sentence
// taken from the glossary; ROLE_LAYOUT is REQ-DAY-02's table, and arrange() gives each viewer the union of their roles' up-front
// entries with the rest behind "More". The screens' comparison with this table is added with the collapse (T-DAY01-03).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { LAYOUT_ENTRIES, ROLES, ROLE_LAYOUT, arrange, layoutOf, projectRoles, roleDoes, roleSentence, type LayoutScreen } from "@/ui/roles";
import { OTHER_ACTS, PRIMARY_ACTIONS, SCREEN_WORDS, STAGES } from "@/ui/steps";
import { TERMS, explainOf } from "@/ui/terms";

describe("the roles' declaration (REQ-DAY-01, REQ-DAY-02)", () => {
  it("six roles, each with words and its glossary sentence; the four new terms are in the glossary", () => {
    expect(ROLES.map((r) => r.id)).toEqual(["member", "project-approver", "evidence-reviewer", "approver-work-reviewer", "organization-owner", "rule-override"]);
    for (const r of ROLES) { expect(r.words).toMatch(/^[A-Z]/); expect(roleSentence(r.id, () => true)).toBe(TERMS.find((x) => x.term === r.term)!.explain); }
    for (const t of ["Member", "Reviewer of the approver's work", "Independent review", "Full separation"]) expect(TERMS.some((x) => x.term === t)).toBe(true);
  });
  it("the organization owner's core-only forms, declared once beside the full ones, are chosen by what is offered (review round 2, L1)", () => {
    const sddOff = (href: string) => href !== "/admin?tab=projects";
    const term = TERMS.find((t) => t.term === "Organization owner")!;
    expect(term.alone!.unless).toBe("/admin?tab=projects");
    expect(explainOf(term, () => true)).toBe(term.explain);
    // left out, nothing is offered (fail closed; T-MOD01-08 audit, L-6): the core-only forms
    expect(explainOf(term)).toBe(term.alone!.explain);
    expect(roleSentence("organization-owner")).toBe(term.alone!.explain);
    expect(roleDoes(ROLES.find((r) => r.id === "organization-owner")!)).toBe(ROLES.find((r) => r.id === "organization-owner")!.alone!.does);
    expect(explainOf(term, sddOff)).toBe(term.alone!.explain);
    expect(roleSentence("organization-owner", sddOff)).toBe(term.alone!.explain);
    const owner = ROLES.find((r) => r.id === "organization-owner")!;
    expect(roleDoes(owner, sddOff)).toBe(owner.alone!.does);
    expect(roleDoes(owner, () => true)).toBe(owner.does);
    // the core-only forms name the core's parts only: people and their admission, the settings, the modules; no project
    for (const s of [term.alone!.explain, roleDoes(owner, sddOff)]) { expect(s).not.toMatch(/project|approver|reviewer/i); expect(s).toMatch(/admi/); expect(s).toMatch(/module/); }
    expect(layoutOf(owner, sddOff)).toEqual({ frame: ["My work"], organization: ["People", "Modules"] });
    expect(layoutOf(owner)).toBe(ROLE_LAYOUT["organization-owner"]);
    expect(arrange("organization", ["organization-owner"], {}, false, sddOff)).toEqual({ upFront: ["People", "Modules"], more: ["Projects", "AI", "Maintenance"] });
    // a term or role without a core-only form is the same whatever is offered
    for (const t of TERMS.filter((x) => !x.alone)) expect(explainOf(t, () => false)).toBe(t.explain);
    expect(roleSentence("member", () => false)).toBe(roleSentence("member"));
    expect(layoutOf(ROLES[0], () => false)).toBe(ROLE_LAYOUT.member);
  });
  // REQ-DAY-07 (review of PR #593, L-5): help's words for a role are the declared acts, by screen, and nothing else
  it("what a role does is built from the primary-action table, the stages and the other acts: each act and each screen named is declared", () => {
    const acts = (id: string) => ROLES.find((r) => r.id === id)!.does;
    expect(acts("project-approver")).toBe("On Revision: Approve this plan; Resolve the finding. On Delivery: Accept this delivery. On Capabilities and releases: Record the reconciliation. On Package: Open the revision to decide; Resume external work; Open the delivery to decide; Pause external work. On Project: Add or remove members and pause AI assistance.");
    expect(acts("organization-owner")).toBe("On Capabilities and releases: Record a release. On Organization: Admit the first person waiting; Create a project and choose its approver; Designate the evidence reviewer.");
    expect(acts("evidence-reviewer")).toBe("On Delivery: Record the next assessment or proof. On Package: Open the delivery.");
    expect(acts("approver-work-reviewer")).toBe("On Revision: Record the review. On Delivery: Record review.");
    for (const [id, viewers] of [["member", ["member", "submitter"]], ["project-approver", ["project approver"]], ["evidence-reviewer", ["evidence reviewer"]], ["organization-owner", ["organization owner"]]] as const)
      for (const r of PRIMARY_ACTIONS.filter((x) => x.action && x.screen !== "package" && (viewers as readonly string[]).includes(x.viewer))) {
        expect(acts(id), r.when).toContain(r.action!); expect(acts(id)).toContain(`On ${SCREEN_WORDS[r.screen]}: `);
      }
    for (const r of ROLES.filter((x) => x.id !== "rule-override")) expect(r.does, r.id).toMatch(/^On [A-Z]/);
    for (const s of Object.values(STAGES)) if (s.action) expect(ROLES.map((r) => r.does).join(" ")).toContain(s.action);
    expect(acts("member")).toContain("Record the review; Resolve the finding; Export the handoff.");   // the finding that the member raised
    expect(acts("member")).toMatch(/On Package: Write the first revision; Open the revision; Submit a delivery; Submit a new version\./);
    for (const r of ROLES) expect(r.does, r.id).not.toMatch(/The next step of the stage/);   // the row's words point to the list; a role names the acts
    expect(PRIMARY_ACTIONS.filter((r) => /STAGES|\([A-Z]+\)/.test(r.action ?? ""))).toEqual([]);   // help shows the row to a person
  });
  it("each control of the other acts is on a screen of the app (review of N2b, L-5)", () => {
    const src = ["app/admin/AdminActions.tsx", "app/projects/[projectId]/packages/[packageId]/PackageActions.tsx"].map((f) => readFileSync(join(__dirname, "../../src", f), "utf8")).join("\n");
    for (const a of OTHER_ACTS) for (const c of a.controls) expect(src, `${a.action}: ${c}`).toContain(`>${c}<`);
  });
  it("every entry the table names exists on its screen", () => {
    for (const layout of [...Object.values(ROLE_LAYOUT), ...ROLES.flatMap((r) => r.alone ? [r.alone.layout] : [])]) for (const [screen, entries] of Object.entries(layout))
      for (const e of entries!) expect(LAYOUT_ENTRIES[screen as LayoutScreen]).toContain(e);
  });
});

describe("arrange: up front and behind More (REQ-DAY-02's table)", () => {
  it("member: project Work up front; Capabilities and releases, Coverage, People and settings, Records behind More", () => {
    expect(arrange("project", ["member"])).toEqual({ upFront: ["Work"], more: ["Capabilities and releases", "Coverage", "People and settings", "Records"] });
    expect(arrange("package", ["member"])).toEqual({ upFront: ["Plan", "Work", "Deliveries"], more: ["History"] });
  });
  it("approver: the member's plus People and settings; still Capabilities and releases, Coverage behind More", () => {
    expect(arrange("project", ["member", "project-approver"]).more).toEqual(["Capabilities and releases", "Coverage", "Records"]);
  });
  it("evidence reviewer: the assessments first on a delivery", () => {
    expect(arrange("delivery", ["member", "evidence-reviewer"]).upFront[0]).toBe("Assessments");
  });
  it("one-person approver: assessments first; a member and an approver of two people keep the delivery's order; nothing behind More", () => {
    expect(arrange("delivery", ["member", "project-approver"], {}, true)).toEqual({ upFront: ["Assessments", "Delivery"], more: [] });
    expect(arrange("delivery", ["member", "project-approver"])).toEqual({ upFront: ["Delivery", "Assessments"], more: [] });
  });
  it("conditions: Discover with AI on, My workstation with a profile selected, AI and Maintenance once they exist", () => {
    expect(arrange("draft", ["member"]).more).toEqual(["Discover"]);
    expect(arrange("draft", ["member"], { ai: true }).more).toEqual([]);
    expect(arrange("frame", ["member"]).more).toEqual(["My workstation"]);
    expect(arrange("frame", ["member"], { workstation: true }).more).toEqual([]);
    expect(arrange("organization", ["organization-owner"])).toEqual({ upFront: ["People", "Projects"], more: ["AI", "Maintenance", "Modules"] });
    expect(arrange("organization", ["organization-owner"], { profile: true, maintenance: true }).more).toEqual(["Modules"]);   // T-MOD01-02: no condition brings it up front
  });
  it("a role the screen does not list leaves everything up front (the rule-override holder: unchanged)", () => {
    expect(arrange("project", ["rule-override"]).more).toEqual([]);
  });
});

describe("projectRoles: the roles in one project from the resume view", () => {
  it("member only; approver; evidence reviewer; reviewer of the approver's work on two or more people with an approver", () => {
    expect(projectRoles({})).toEqual(["member"]);
    expect(projectRoles({ is_approver: true, approver: "A", project_team_case: "two" })).toEqual(["member", "project-approver"]);
    expect(projectRoles({ is_evidence_reviewer: true, approver: "A", project_team_case: "two" })).toEqual(["member", "evidence-reviewer", "approver-work-reviewer"]);
    expect(projectRoles({ approver: "A", project_team_case: "one" })).toEqual(["member"]);
    expect(projectRoles({ approver: null, project_team_case: "full" })).toEqual(["member"]);
  });
});

// T-DAY01-03 (plan §6 row DAY-05, the screens' part; AC-77 tab address): every screen reads its up-front tabs from roles.ts only, and a
// tab behind "More" named by the address opens with "More" expanded on it.
import { createElement, type ReactElement } from "react";
import { Tabs, projectTabs } from "@/ui/Tabs";
import { Frame } from "@/ui/Shell";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");

describe("the screens read the one table (REQ-DAY-02)", () => {
  const SCREENS: Array<[string, LayoutScreen]> = [
    ["app/projects/[projectId]/page.tsx", "project"], ["app/projects/[projectId]/capabilities/page.tsx", "project"], ["app/projects/[projectId]/coverage/page.tsx", "project"],
    ["app/projects/[projectId]/drafts/[draftId]/page.tsx", "draft"], ["app/projects/[projectId]/discovery/[conversationId]/page.tsx", "draft"],
    ["app/projects/[projectId]/packages/[packageId]/page.tsx", "package"], ["app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx", "delivery"],
    ["app/admin/page.tsx", "organization"], ["ui/Shell.tsx", "frame"]];
  it.each(SCREENS)("%s arranges its entries with arrange(\"%s\", …) and declares no list of its own", (file, screen) => {
    const s = src(file);
    expect(s).toContain(`arrange("${screen}"`);
    expect(s).not.toMatch(/upFront=\{\[/);   // never a literal list on a screen
  });
  it("each screen's tab labels are the table's entries for that screen", () => {
    expect(projectTabs("p").map((t) => t.label)).toEqual(LAYOUT_ENTRIES.project);
    expect(src("app/projects/[projectId]/packages/[packageId]/page.tsx")).toContain('[["plan", "Plan"], ["work", "Work"], ["deliveries", "Deliveries"], ["history", "History"]]');
    expect(src("app/admin/page.tsx")).toContain('[["people", "People"], ["projects", "Projects"], ["ai", "AI"], ["maintenance", "Maintenance"], ["modules", "Modules"]]');
  });
});

describe("one \"More\", opened by an address behind it (AC-77)", () => {
  const tabs = projectTabs("p"); const up = arrange("project", ["member"]).upFront;
  it("a member's project screen: Work up front, the rest in one closed More", () => {
    const html = renderToStaticMarkup(createElement(Tabs, { label: "Project", tabs, current: "/projects/p", upFront: up }));
    expect(html.match(/<details/g)).toHaveLength(1);
    expect(html).toMatch(/<details class="app-more" data-more="true"><summary>More<\/summary>/);
    expect(html.split("<details")[0]).toContain(">Work</a>");
    for (const l of ["Capabilities and releases", "Coverage", "People and settings", "Records"]) expect(html.split("<details")[1]).toContain(`>${l}</a>`);
  });
  it("the stored address of a tab behind More opens it expanded, the tab marked current", () => {
    const html = renderToStaticMarkup(createElement(Tabs, { label: "Project", tabs, current: "/projects/p?tab=records", upFront: up }));
    expect(html).toMatch(/<details class="app-more" data-more="true" open="">/);
    expect(html).toContain('<a aria-current="page" href="/projects/p?tab=records">Records</a>');
  });
  it("the frame: My workstation behind More until a workstation profile is selected", () => {
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], workstation: false }))).toMatch(/<details class="app-more" data-more="true"><summary>More<\/summary><a href="\/devices">My workstation<\/a><\/details>/);
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], workstation: true }))).not.toContain("<details");
    // on My workstation's own screen, More is open on it (review L-6)
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], workstation: false, here: "/devices" }))).toMatch(/<details class="app-more" data-more="true" open="">/);
  });
});
