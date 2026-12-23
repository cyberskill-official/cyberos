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
import { ProjectRoles, roleChangeText, removalText, type AdminUser } from "@/app/admin/AdminActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const src = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "AdminActions.tsx"), "utf8");
const roles = src.slice(src.indexOf("export function ProjectRoles"), src.indexOf("/** S starts or ends recovery"));
const users: AdminUser[] = [1, 2, 3].map((n) => ({ user_id: `u${n}`, email: `person${n}@example.test`, admitted_at: "2026-11-01T00:00:00Z", is_god: false, is_org_admin: n === 1 }));
const render = (approverId: string, reviewerId: string, members = [{ user_id: "u2", email: "person2@example.test" }, { user_id: "u3", email: "person3@example.test" }],
  team?: { counted: number; case: string; full_separation_required: boolean; packages: unknown[] }, viewerId = "") =>
  renderToStaticMarkup(createElement(ProjectRoles, { projectId: "p1", name: "Alpha", approverId, reviewerId, users, members, team, viewerId }));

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
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Choose an evidence reviewer<\/button> No member other than the approver yet\./);
  });
  it("states a role change before it is sent, as the server does it: who replaces whom, the person replaced stays a member, a non-member joins", () => {
    expect(roleChangeText("approver", "Alpha", "b@example.test", "a@example.test")).toBe("b@example.test replaces a@example.test as approver of Alpha. a@example.test stays a member.");
    expect(roleChangeText("evidence reviewer", "Alpha", "b@example.test", null)).toBe("b@example.test becomes evidence reviewer of Alpha.");
    expect(roleChangeText("approver", "Alpha", "c@example.test", "a@example.test", true)).toBe("c@example.test replaces a@example.test as approver of Alpha. a@example.test stays a member. c@example.test also becomes a member.");
  });
  it("states what ends with a removal: the membership, and the evidence reviewer's role when it is theirs", () => {
    expect(removalText("b@example.test", "Alpha", false)).toBe("b@example.test stops being a member of Alpha.");
    expect(removalText("b@example.test", "Alpha", true)).toBe("b@example.test stops being a member of Alpha. Their role as evidence reviewer ends too.");
  });
  it("each trigger stays in place with aria-expanded; each role's form opens on its own, focus into it, back on Cancel", () => {
    const html = render("u2", "u3");
    expect(html).toMatch(/<button aria-label="Change approver for Alpha" aria-expanded="false" aria-controls="approver-form-p1">Change approver<\/button>/);
    expect(html).toMatch(/<button aria-label="Change evidence reviewer for Alpha" aria-expanded="false" aria-controls="reviewer-form-p1" disabled="">Change evidence reviewer<\/button> No other member can be evidence reviewer\./);
    expect(html).toMatch(/aria-label="Remove from project: person3@example.test \(Alpha\)" aria-expanded="false">Remove from project<\/button>/);
    expect(roles).toContain('{open === "approver" && <div id={`approver-form-${projectId}`} role="group" aria-label={`New approver for ${name}`}>');
    expect(roles).toContain('{open === "reviewer" && <div id={`reviewer-form-${projectId}`} role="group" aria-label={`New evidence reviewer for ${name}`}>');
    expect(roles.indexOf("<label>Approver of {name} <select autoFocus")).toBeGreaterThan(roles.indexOf('{open === "approver"'));
    expect(roles.indexOf("<label>Evidence reviewer of {name} <select autoFocus")).toBeGreaterThan(roles.indexOf('{open === "reviewer"'));
    expect(roles).toContain('const cancel = (key: string) => { setOpen(null); setPick(""); triggers.current[key]?.focus(); };');
  });
  it("offers as approver no one the server refuses (the current approver and the current evidence reviewer)", () => {
    expect(roles).toContain("users.filter((u) => u.user_id !== approverId && u.user_id !== reviewerId)");
    expect(roles).toContain("members.filter((m) => m.user_id !== approverId && m.user_id !== reviewerId)");
  });
  it("sends through the shared action hook's { url, body } form, so one request id per intent (DEC-248 clause 5; no rid() per click)", () => {
    expect(roles).toContain("run({ url: `/api/v1/projects/${projectId}/approver`, key: `approver:${projectId}`, stateful: true, body: { userId: pickNow } }");
    expect(roles).toContain("run({ url: `/api/v1/projects/${projectId}/evidence-reviewer`, key: `evidence-reviewer:${projectId}`, stateful: true, body: { userId: pickNow } }");
    expect(roles).not.toContain("rid()");
  });
  it("says a non-member chosen as approver joins, and uses one value for what is shown, stated and sent (round 2 L1, L2)", () => {
    expect(roles).toContain('roleChangeText("approver", name, chosen, approver, !isMember(pickNow))');
    expect(roles).toContain("const pickNow = valid ? pick : \"\"; const chosen = pickNow ? emailOf(pickNow) : null;");
    expect(render("u2", "", [{ user_id: "u2", email: "person2@example.test" }])).toContain("<h4>Members</h4><p>No member other than the approver.</p>");
  });
  it("each statement describes its send button, so it is read before the change is sent (round 3 M1)", () => {
    expect(roles).toContain('<p id={`approver-change-${projectId}`}>');
    expect(roles).toContain('aria-describedby={chosen ? `approver-change-${projectId}` : undefined}');
    expect(roles).toContain('<p id={`reviewer-change-${projectId}`}>');
    expect(roles).toContain('aria-describedby={chosen ? `reviewer-change-${projectId}` : undefined}');
    expect(roles).toContain('aria-describedby={`removal-${projectId}-${m.user_id}`}');
  });
  it("a member's removal is stated and confirmed before it is sent", () => {
    expect(roles).toContain("removalText(m.email, name, m.user_id === reviewerId)");
    expect(roles).toContain("aria-label={`Remove ${m.email} from ${name}`} aria-describedby={`removal-${projectId}-${m.user_id}`}");
    expect(roles).toContain(">Remove {m.email}</button>");
    // focus lands on the statement, never on the destructive button (round 5 L2)
    expect(roles).toContain("<span id={`removal-${projectId}-${m.user_id}`} tabIndex={-1}>");
    expect(roles).toContain("useEffect(() => { if (removing) document.getElementById(`removal-${projectId}-${removing}`)?.focus(); }, [removing, projectId]);");
    expect(roles).not.toMatch(/<button autoFocus aria-label=\{`Remove /);
  });
});

// W1R-F1 of walk 1 again (DEC-349) and its review round 1: a project where one person counts needs no evidence reviewer; the screen
// says so from the server's statement of who counts (its case, the setting, packages that count more), names who assesses, and
// shows the way to a second person: a link for the approver, who alone adds members on the project page, the rule for anyone else.
describe("Project roles: the one-person case is stated, with the way to a second person (W1R-F1)", () => {
  const only = [{ user_id: "u2", email: "person2@example.test" }];
  const one = { counted: 1, case: "one", full_separation_required: false, packages: [] as unknown[] };
  it("to the approver: no evidence reviewer needed, you assess with an independent review per gate, a link to add a second person", () => {
    const html = render("u2", "", only, one, "u2");
    expect(html).toMatch(/Evidence reviewer<\/a>: <strong>not needed while one person counts on this project<\/strong>\./);
    expect(html).toMatch(/You assess deliveries, and each gate needs an <a[^>]*href="\/help#term-independent-review"[^>]*>independent review<\/a>\./);
    expect(html).toContain('<a href="/projects/p1?tab=people">Add a second person on the project page</a>');
    expect(html).not.toMatch(/>Choose an evidence reviewer</);
  });
  it("to an owner who is not the approver: names the approver as the one who assesses and who adds members, no link", () => {
    const html = render("u2", "", only, one, "u1");
    expect(html).toContain("person2@example.test assesses deliveries, and each gate needs an");
    expect(html).toContain("The approver (person2@example.test) adds members on the project&#x27;s People and settings tab; a person is admitted first, on this screen&#x27;s People tab.");
    expect(html).not.toContain('href="/projects/p1?tab=people"');
  });
  it("with full separation required: the reviewer is missing, not unneeded, and delivery acceptance stays blocked", () => {
    const html = render("u2", "", only, { ...one, case: "full", full_separation_required: true }, "u2");
    expect(html).toMatch(/Evidence reviewer<\/a>: <strong>none: a second person is needed<\/strong>\./);
    expect(html).toContain("delivery acceptance (Gate 2) stays blocked until a second person joins and is designated.");
    expect(html).not.toContain("not needed");
  });
  it("a package that still counts more people is not one person: no 'not needed' line", () => {
    const html = render("u2", "", only, { ...one, packages: [{ package_id: "k1" }] }, "u2");
    expect(html).not.toContain("not needed");
    expect(html).toMatch(/>Choose an evidence reviewer<\/button> No member other than the approver yet\./);
  });
  it("with the approver and the evidence reviewer as the only members: the disabled change says why and leads to adding a member", () => {
    const html = render("u2", "u3", undefined, { counted: 2, case: "two", full_separation_required: false, packages: [] }, "u2");
    expect(html).toMatch(/>Change evidence reviewer<\/button> No other member can be evidence reviewer\. <a href="\/projects\/p1\?tab=people">Add a member on the project page<\/a>/);
  });
  it("the Organization page passes the server's statement and the viewer, and the statement below names the approver (round 2 M1, L3)", () => {
    const page = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "page.tsx"), "utf8");
    expect(page).toContain("team={p.team} viewerId={l.actorId}");
    expect(page).toContain("viewerApproves={!!p.approver && p.approver.user_id === l.actorId}");
  });
  it("reads the case from the server's statement, never from the member count (DEC-248 clause 2)", () => {
    expect(roles).toContain("const need = reviewerNeed(team, !!reviewer);");
    expect(roles).not.toMatch(/members\.length === 1/);
  });
});

// W1R-F1 review round 3 M1: one function decides whether a project needs an evidence reviewer (DEC-248 clause 2)
import { reviewerNeed } from "@/domain/team";
describe("reviewerNeed: the one function for whether an evidence reviewer is needed", () => {
  const t = (counted: number, extra: Partial<{ case: string; full_separation_required: boolean; packages: unknown[] }> = {}) =>
    ({ counted, case: counted === 1 ? "one" : "two", full_separation_required: false, packages: [] as unknown[], ...extra });
  it("designated, not needed, second person, designate", () => {
    expect(reviewerNeed(t(2), true)).toBe("designated");
    expect(reviewerNeed(t(1), false)).toBe("not-needed");
    expect(reviewerNeed(t(1, { case: "full", full_separation_required: true }), false)).toBe("second-person");
    expect(reviewerNeed(t(1, { packages: [{}] }), false)).toBe("second-person");
    expect(reviewerNeed(t(2), false)).toBe("designate");
    expect(reviewerNeed(null, false)).toBe("unknown");
  });
  it("full separation to a viewer who is not the approver: the rule in words, no link; a package that counts more leads to adding a member", () => {
    const only = [{ user_id: "u2", email: "person2@example.test" }];
    const full = render("u2", "", only, { counted: 1, case: "full", full_separation_required: true, packages: [] }, "u1");
    expect(full).toContain("none: a second person is needed");
    expect(full).toContain("The approver (person2@example.test) adds members");
    expect(full).not.toContain('href="/projects/p1?tab=people"');
    const higher = render("u2", "", only, { counted: 1, case: "one", full_separation_required: false, packages: [{}] }, "u2");
    expect(higher).toContain('<a href="/projects/p1?tab=people">Add a member on the project page</a>');
  });
  it("Project roles and the owner's setup steps both call it", () => {
    expect(roles).toContain("reviewerNeed(team, !!reviewer)");
    expect(readFileSync(join(__dirname, "..", "..", "src", "ui", "FirstRun.tsx"), "utf8")).toContain("reviewerNeed(p.team, !!p.evidence_reviewer)");
  });
});

