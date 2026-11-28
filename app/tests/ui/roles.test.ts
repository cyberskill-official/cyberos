// T-DAY01-01 (plan §6 rows DAY-05 and 77, the declaration part): the roles are declared once, each with its words and a sentence
// taken from the glossary; ROLE_LAYOUT is REQ-DAY-02's table, and arrange() gives each viewer the union of their roles' up-front
// entries with the rest behind "More". The screens' comparison with this table is added with the collapse (T-DAY01-03).
import { describe, it, expect } from "vitest";
import { LAYOUT_ENTRIES, ROLES, ROLE_LAYOUT, arrange, projectRoles, roleSentence, type LayoutScreen } from "@/ui/roles";
import { TERMS } from "@/ui/terms";

describe("the roles' declaration (REQ-DAY-01, REQ-DAY-02)", () => {
  it("six roles, each with words and its glossary sentence; the four new terms are in the glossary", () => {
    expect(ROLES.map((r) => r.id)).toEqual(["member", "project-approver", "evidence-reviewer", "approver-work-reviewer", "organization-owner", "rule-override"]);
    for (const r of ROLES) { expect(r.words).toMatch(/^[A-Z]/); expect(roleSentence(r.id)).toBe(TERMS.find((x) => x.term === r.term)!.explain); }
    for (const t of ["Member", "Reviewer of the approver's work", "Independent review", "Full separation"]) expect(TERMS.some((x) => x.term === t)).toBe(true);
  });
  it("every entry the table names exists on its screen", () => {
    for (const layout of Object.values(ROLE_LAYOUT)) for (const [screen, entries] of Object.entries(layout))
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
  it("one-person approver: assessments first and the independent-review form up front", () => {
    const a = arrange("delivery", ["member", "project-approver"], {}, true);
    expect(a.upFront[0]).toBe("Assessments"); expect(a.upFront).toContain("Independent review");
  });
  it("conditions: Discover with AI on, My workstation with a profile selected, AI and Maintenance once they exist", () => {
    expect(arrange("draft", ["member"]).more).toEqual(["Discover"]);
    expect(arrange("draft", ["member"], { ai: true }).more).toEqual([]);
    expect(arrange("frame", ["member"]).more).toEqual(["My workstation"]);
    expect(arrange("frame", ["member"], { workstation: true }).more).toEqual([]);
    expect(arrange("organization", ["organization-owner"])).toEqual({ upFront: ["People", "Projects"], more: ["AI", "Maintenance"] });
    expect(arrange("organization", ["organization-owner"], { profile: true, maintenance: true }).more).toEqual([]);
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
