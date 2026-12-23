// T-TEAM01-05 deciding evidence, plan §6 row 82's screen part (spec REQ-TEAM-08, AC-82; REQ-UI-01; DEC-248 clause 5): the
// Organization screen's project roles carry S's removal control for each member other than the current approver, each with an
// accessible name, sending DELETE /api/v1/admin/projects/:id/members/:userId through the shared action hook (one request id per
// intent). The People tab's approver removal sends through the same hook, so its removal_lowers_case refusal shows the declared
// sentence and who clears it (tests/api/remove_member).
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { ProjectRoles, type AdminUser } from "@/app/admin/AdminActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const src = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "AdminActions.tsx"), "utf8");
const roles = src.slice(src.indexOf("export function ProjectRoles"), src.indexOf("/** S starts or ends recovery"));
const users: AdminUser[] = [1, 2, 3].map((n) => ({ user_id: `u${n}`, email: `person${n}@example.test`, admitted_at: "2026-11-01T00:00:00Z", is_god: false, is_org_admin: n === 1 }));

describe("S's removal control on the Organization screen (AC-82)", () => {
  const html = renderToStaticMarkup(createElement(ProjectRoles, { projectId: "p1", name: "Alpha", approverId: "u2", reviewerId: "", users,
    members: [{ user_id: "u2", email: "person2@example.test" }, { user_id: "u3", email: "person3@example.test" }] }));
  it("renders a named Remove control for each member but the current approver", () => {
    expect(html).toContain('<ul aria-label="Members of Alpha"><li>person3@example.test <button aria-label="Remove from project: person3@example.test (Alpha)" aria-expanded="false">Remove from project</button></li></ul>');
    expect(html).not.toContain("person2@example.test (Alpha)");
    expect(html).toMatch(/<div role="status"[^>]*><\/div><div role="alert"/);   // the result's live regions
  });
  it("sends through the shared action hook to S's route, with the hook's intent id (no rid() per click)", () => {
    expect(roles).toContain('run({ url: `/api/v1/admin/projects/${projectId}/members/${m.user_id}`, key: `member-remove:${projectId}:${m.user_id}`, stateful: true, body: {}, method: "DELETE" }');
  });
  it("the People tab's approver removal sends through the same hook, whose refusal() shows a team code's sentence", () => {
    const panel = src.slice(src.indexOf("export function ProjectAdminPanel"));
    expect(panel).toMatch(/const \{ run, region, busy \} = useAdminAction\(\)/);
    expect(panel).toContain('run({ url: `/api/v1/projects/${projectId}/members/${m.user_id}`, key: `member-remove:${projectId}:${m.user_id}`, stateful: true, body: {}, method: "DELETE", idIn: "query" }');   // the intent form (T-STATE02-02)
  });
  // w1f1 review L3: the removal step was tested only as source; it is rendered here with the step open
  it("an open removal states the removal, then offers the named Remove and a Cancel; the destructive button does not take focus", () => {
    const open = renderToStaticMarkup(createElement(ProjectRoles, { projectId: "p1", name: "Alpha", approverId: "u2", reviewerId: "", users,
      members: [{ user_id: "u2", email: "person2@example.test" }, { user_id: "u3", email: "person3@example.test" }], initialOpen: { remove: "u3" } }));
    expect(open).toMatch(/<button[^>]*aria-label="Remove from project: person3@example.test \(Alpha\)" aria-expanded="true"[^>]*>Remove from project<\/button>/);
    expect(open).toMatch(/<span id="removal-p1-u3" tabindex="-1">[^<]*person3@example.test[^<]*<\/span>/);
    expect(open).toMatch(/<button aria-label="Remove person3@example.test from Alpha" aria-describedby="removal-p1-u3"[^>]*>Remove person3@example.test<\/button> <button>Cancel<\/button>/);
    expect(open).not.toMatch(/<button[^>]*autofocus[^>]*>Remove person3/i);
    expect(html).not.toContain('id="removal-p1-u3"');   // closed by default
  });
});
