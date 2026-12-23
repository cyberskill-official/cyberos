// T-UX01-04 (plan §6 row 66; REQ-J01-06, AC-66): My work shows every item of the home view in three groups — your turn, in progress,
// for your information — one sentence each that starts with the act and names the subject, the project and since when; the first
// item of "your turn" is the one primary action; with nothing in the first two groups the screen says so and lists the projects.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { groupQueue, QUEUE_KINDS, type QueueView } from "@/ui/steps";

const view = vi.hoisted(() => ({ current: null as unknown, projectsFail: false }));
vi.mock("@/db/server", () => {
  const client = {
    // every module on (module_state): a state the mock did not answer reads as off
    rpc: async (fn: string) => ({ data: fn === "resume_view" ? view.current : fn === "my_projects" ? (view.projectsFail ? null : [{ project_id: "p1", name: "Pilot", is_approver: true }]) : fn === "module_state" ? "on" : false,
      error: fn === "my_projects" && view.projectsFail ? { message: "read failed" } : null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "s@example.test", admitted_at: "2026-10-01T00:00:00Z" }, error: null }) }) }) }),
  };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Home from "@/app/page";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

const item = (kind: string, at: string, subject: string, detail: string | null = null) => ({ kind, label: `old ${kind}`, href: `/r/${kind}`, at, subject, package: null, detail });
// the view's admission item has no address of its own: the screen links it to the Organization screen's admission section
const FULL: QueueView = { admission: [{ ...item("admission", "2026-11-01T00:00:00Z", "new@example.test"), href: undefined }], projects: [{ project_id: "p1", name: "Pilot",
  waiting: [item("decide", "2026-11-03T00:00:00Z", "Billing — revision #2"), item("review_recorded", "2026-11-04T00:00:00Z", "Billing — revision #2", "by r@example.test, blocking findings: 0"),
    item("assessment", "2026-11-05T00:00:00Z", "Export — version 1", "AC-1: satisfied — fine")],
  in_progress: [item("deliver", "2026-11-02T00:00:00Z", "Invoices — revision #1")] }] };
const since = (at?: string | null) => (at ? at.slice(0, 10) : "");

describe("the three groups (REQ-J01-06)", () => {
  it("every declared kind sits in its group, the longest waiting first; a kind not declared keeps its label", () => {
    const g = groupQueue({ ...FULL, projects: [{ ...FULL.projects[0], waiting: [...FULL.projects[0].waiting, item("future_kind", "2026-11-06T00:00:00Z", "x")] }] }, since);
    expect(g["your turn"].map((x) => x.kind)).toEqual(["admission", "decide"]);
    expect(g["in progress"].map((x) => x.kind)).toEqual(["deliver"]);
    expect(g["for your information"].map((x) => x.kind)).toEqual(["future_kind", "assessment", "review_recorded"]);
    expect(g["for your information"][0].sentence).toBe("old future_kind");
    expect(g["your turn"][1].sentence).toBe("Decide on the plan: Billing — revision #2 in Pilot, since 2026-11-03.");
    expect(g["your turn"][0].sentence).toBe("Admit the person waiting: new@example.test in the organization, since 2026-11-01.");
    expect(g["for your information"][1].sentence).toBe("An assessment was recorded: Export — version 1 (AC-1: satisfied — fine) in Pilot, since 2026-11-05.");
    expect(Object.keys(QUEUE_KINDS)).toContain("deliver");
  });
  it("items that wait since the same time: admission, paused, blocked, then the override act (revision v0.35, DEC-541; AC-83)", () => {
    const at = "2026-11-03T00:00:00Z";
    const g = groupQueue({ admission: [item("admission", at, "a@example.test")], god_acts: [item("god_act", at, "add member on P")],
      projects: [{ project_id: "p1", name: "Pilot", waiting: [item("blocked", at, "Billing — revision #2", "1 unresolved blocking finding; the raiser or you resolve each"), item("paused", at, "Export")] }] }, since);
    expect(g["your turn"].map((x) => x.sentence)).toEqual([
      "Admit the person waiting: a@example.test in the organization, since 2026-11-03.",
      "Resume external work: Export in Pilot, since 2026-11-03.",
      "Resolve the blocking findings: Billing — revision #2 (1 unresolved blocking finding; the raiser or you resolve each) in Pilot, since 2026-11-03.",
      "Approve or cancel the override act: add member on P, since 2026-11-03."]);
    expect(g["for your information"]).toEqual([]);
    expect(g["your turn"].map((x) => x.href)).toEqual(["/r/admission", "/r/paused?tab=work", "/r/blocked", "/r/god_act"]);   // Resume is on the Work tab
  });
});

describe("My work", () => {
  it("shows the groups, each item one linked sentence, the first item of your turn as the one primary action", async () => {
    view.current = { ...FULL, projects: FULL.projects.map((p) => ({ ...p, is_approver: true, recent: [] })) };
    const html = renderToStaticMarkup(await Home({}));
    for (const h of ["Your turn", "In progress", "For your information", "Your projects"]) expect(html).toContain(`<h2>${h}</h2>`);
    // the first item's sentence is plain text; its primary button is the one link to the place (ux01-04 review)
    expect(html).toContain('<li>Admit the person waiting: new@example.test in the organization, since ');
    expect(html.match(/href="\/admin#admission"/g)).toHaveLength(1);
    expect(html.match(/data-primary-action/g)).toHaveLength(1);
    expect(html).toContain('<a class="cs-button" data-variant="primary" data-primary-action="true" href="/admin#admission">Admit the person waiting</a>');
    expect(html).toContain('<a href="/r/deliver">Hand off or deliver the approved work: Invoices — revision #1 in Pilot, since ');
    expect(html).not.toContain("old decide");
    // the count of items that wait, as the old panel title said (pr566 review L5)
    const n = (html.split("<h2>Your turn</h2>")[1] ?? "").split("</ul>")[0].match(/<li>/g)?.length ?? 0;
    expect(n).toBeGreaterThan(1);
    expect(html).toContain(`<h2>Your turn</h2><p>${n} items wait on you.</p><ul`);
  });
  it("with nothing in your turn or in progress: says nothing waits, no primary action, and lists the projects", async () => {
    view.current = { admission: [], projects: [{ project_id: "p1", name: "Pilot", is_approver: true, waiting: [item("finding", "2026-11-05T00:00:00Z", "Export — version 1", "F-1")], in_progress: [], recent: [] }] };
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toContain("Nothing waits on you and nothing is in progress.");
    expect(html).not.toContain("data-primary-action");
    expect(html).toContain("<h2>For your information</h2>");
    expect(html).toContain('<a href="/projects/p1">Pilot</a>');
    expect(html).toContain("Only the projects you are assigned to are listed.");   // the rule the old heading carried, as a sentence
  });
  // ux01-04 review L2: a failed project-list read is stated when the queue still names a project, and not stated otherwise
  it("a failed project-list read: the projects come from the work queue, and the screen says so", async () => {
    const SENT = "Your project list could not be read just now, so these come from your work queue.";
    view.projectsFail = true;
    try {
      view.current = FULL;
      expect(renderToStaticMarkup(await Home({}))).toContain(SENT);
      view.current = { admission: [], projects: [] };
      expect(renderToStaticMarkup(await Home({}))).not.toContain(SENT);
    } finally { view.projectsFail = false; }
  });
});
