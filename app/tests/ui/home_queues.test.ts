// T-PILOT01-07 (AC-47, REQ-J01-05): on the home page each "last action" links to its record, and a blocked revision is shown with
// its blocked label (the queue items come from resume_view, tests/complete_queues.test.ts).
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
vi.mock("@/db/server", () => {
  const rpc: Record<string, unknown> = {
    my_projects: [], is_org_admin: false, module_state: "on",   // every module on: a state the mock did not answer reads as off
    resume_view: { admission: [], projects: [{ project_id: "p1", name: "Project", is_approver: true,
      waiting: [{ kind: "blocked", label: "Blocked — 1 unresolved blocking finding (the raiser or you resolve each): P — revision #1", href: "/projects/p1/packages/k1/revisions/r1", at: null,
        subject: "P — revision #1", package: "P", detail: "1 unresolved blocking finding; the raiser or you resolve each" },
        // T-STATE01-05 (REQ-J05-08, AC-61): a run awaiting a proof opens the delivery page whose latest undecided version names it
        { kind: "proof", label: "Run awaiting a proof: 1. clean-regeneration run recorded by evidence.synthetic@example.test for c1 — D — version 1", href: "/projects/p1/packages/k1/deliveries/d2", at: null,
          subject: "D — version 1", package: "P", detail: "1. clean-regeneration run recorded by evidence.synthetic@example.test for c1" }],
      recent: [{ operation: "submit_delivery", at: "2026-10-18T00:00:00Z", href: "/projects/p1/packages/k1/deliveries/d1" }, { operation: "old_operation", at: "2026-10-17T00:00:00Z" }, { operation: "gate1_approve", at: "2026-10-16T00:00:00Z" }] }] },
  };
  const client = {
    rpc: async (fn: string) => ({ data: rpc[fn] ?? null, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "s@example.test", admitted_at: "2026-10-01T00:00:00Z" } }) }) }) }),
  };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Home from "@/app/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

describe("home: complete queues (AC-47)", () => {
  it("links each last action that names a record, and lists a blocked revision as blocked", async () => {
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toMatch(/<a href="\/projects\/p1\/packages\/k1\/deliveries\/d1">submitted a delivery \(/);
    expect(html).toContain("recorded an action (");   // an operation with no phrase never shows its name (review L2)
    expect(html).not.toContain("old operation");
    // a last action reads as plain words, never the operation name the records keep (F-UX-04, AC-70)
    expect(html).toContain("approved a plan (");
    expect(html).not.toMatch(/gate1[ _]approve|submit_delivery/);
    // one sentence per item, composed from the view's values (T-UX01-04, REQ-J01-06)
    expect(html).toContain('<a href="/projects/p1/packages/k1/revisions/r1">Resolve the blocking findings: P — revision #1 (1 unresolved blocking finding; the raiser or you resolve each) in Project.</a>');
    expect(html).not.toContain("Ready for your Gate 1 decision");
    expect(html).not.toContain("<h2>For your information</h2>");   // the blocked revision waits in "your turn" (revision v0.35)
  });
  it("links a run awaiting a proof to the delivery page that names it (REQ-J05-08)", async () => {
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toContain('<a href="/projects/p1/packages/k1/deliveries/d2">Record a proof of the run: D — version 1 (1. clean-regeneration run recorded by evidence.synthetic@example.test for c1) in Project.</a>');
  });
});
