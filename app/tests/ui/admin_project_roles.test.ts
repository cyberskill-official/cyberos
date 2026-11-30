// W1-F1 of T-DAY01-11's walk (DEC-346, DEC-347; audit item 1, sdd/plan/ops/ux-audit-2026-11-30.md): on the Organization screen each
// project role is a read-only line with its own action. No person can be chosen for a role until that role's action is pressed, the
// change is stated before it is sent (who takes the role, who it replaces, that the person replaced stays a member), and a member's
// removal is stated and confirmed. The walk's owner chose a person in the approver control meaning the evidence reviewer, which
// replaced the approver at once, then removed himself from the members listed; both are now one step further and stated.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { ProjectRoles, roleChangeText, type AdminUser } from "@/app/admin/AdminActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const src = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "AdminActions.tsx"), "utf8");
const roles = src.slice(src.indexOf("export function ProjectRoles"), src.indexOf("/** S starts or ends recovery"));
const users: AdminUser[] = [1, 2, 3].map((n) => ({ user_id: `u${n}`, email: `person${n}@example.test`, admitted_at: "2026-11-01T00:00:00Z", is_god: false, is_org_admin: n === 1 }));
const render = (approverId: string, reviewerId: string, members = [{ user_id: "u2", email: "person2@example.test" }, { user_id: "u3", email: "person3@example.test" }]) =>
  renderToStaticMarkup(createElement(ProjectRoles, { projectId: "p1", name: "Alpha", approverId, reviewerId, users, members }));

describe("Project roles: each role a line with its own action (W1-F1)", () => {
  it("shows who holds each role and offers no person to choose until a role's action is pressed", () => {
    const html = render("u2", "u3");
    expect(html).toContain("Approver: <strong>person2@example.test</strong>");
    expect(html).toMatch(/Evidence reviewer<\/a>: <strong>person3@example\.test<\/strong>/);
    expect(html).toMatch(/<button[^>]*>Change approver<\/button>/);
    expect(html).toMatch(/<button[^>]*>Change evidence reviewer<\/button>/);
    expect(html).not.toContain("<select");
    expect(html).not.toMatch(/>Appoint approver</);
    expect(html).not.toMatch(/>Designate evidence reviewer</);
  });
  it("names a missing role as none, with the action to fill it", () => {
    const html = render("u2", "");
    expect(html).toMatch(/Evidence reviewer<\/a>: <strong>none<\/strong>/);
    expect(html).toMatch(/<button[^>]*>Choose an evidence reviewer<\/button>/);
  });
  it("says why no evidence reviewer can be chosen when the approver is the only member", () => {
    const html = render("u2", "", [{ user_id: "u2", email: "person2@example.test" }]);
    expect(html).toMatch(/<button disabled=""[^>]*>Choose an evidence reviewer<\/button> No member other than the approver yet\./);
  });
  it("states a role change before it is sent: who replaces whom, and that the person replaced stays a member", () => {
    expect(roleChangeText("approver", "Alpha", "b@example.test", "a@example.test")).toBe("b@example.test replaces a@example.test as approver of Alpha. a@example.test stays a member.");
    expect(roleChangeText("evidence reviewer", "Alpha", "b@example.test", null)).toBe("b@example.test becomes evidence reviewer of Alpha.");
  });
  it("opens each role's form on its own, so the two roles' controls are never side by side", () => {
    expect(roles).toContain('{open === "approver" && <div role="group" aria-label={`Change the approver of ${name}`}>');
    expect(roles).toContain('{open === "reviewer" && <div role="group" aria-label={`Change the evidence reviewer of ${name}`}>');
    expect(roles.indexOf('aria-label={`Approver of ${name}`}')).toBeGreaterThan(roles.indexOf('{open === "approver"'));
    expect(roles.indexOf('aria-label={`Evidence reviewer of ${name}`}')).toBeGreaterThan(roles.indexOf('{open === "reviewer"'));
  });
  it("the evidence reviewer is chosen among members other than the approver and the current reviewer; sends through the shared hook", () => {
    expect(roles).toContain("members.filter((m) => m.user_id !== approverId && m.user_id !== reviewerId)");
    expect(roles).toContain("run(api(`/api/v1/projects/${projectId}/approver`, { userId: pick, requestId: rid() })");
    expect(roles).toContain("run(api(`/api/v1/projects/${projectId}/evidence-reviewer`, { userId: pick, requestId: rid() })");
  });
  it("a member's removal is stated and confirmed before it is sent", () => {
    expect(roles).toContain("`${m.email} stops being a member of ${name}.`");
    expect(roles).toContain(">Remove {m.email}</button>");
  });
});
