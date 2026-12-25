// sm-mediums-b review (REC-AUDIT-005 db-source-adapters-1#3): the handoff chain never forks, so the panel's "continues" default is
// the newest handoff. tests/handoffs.test.ts checked this by the source text only; this test renders the panel.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { HandoffPanel, type HandoffRow } from "@/app/projects/[projectId]/packages/[packageId]/HandoffPanel";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

const row = (id: string, at: string, previous: string | null): HandoffRow => ({ id, revision_id: "r1", task_ids: ["T-1"], base_ref: "abc", patch_ref: null,
  from_agent: null, to_agent: null, previous_id: previous, by: "a@example.test", at, verify: { may_continue: true, reasons: [] } });

describe("the handoff panel's continuation default", () => {
  it("the newest handoff is selected; no handoff, no continuation control", () => {
    const html = renderToStaticMarkup(createElement(HandoffPanel, { revisionId: "r1", tasks: [{ id: "T-1", title: "t" }], authorization: "active",
      handoffs: [row("h2", "2026-12-02T00:00:00Z", "h1"), row("h1", "2026-12-01T00:00:00Z", null)] }));
    expect(html).toMatch(/<option value="h2" selected="">continues /);
    expect(html).not.toMatch(/<option value="h1" selected="">/);
    const none = renderToStaticMarkup(createElement(HandoffPanel, { revisionId: "r1", tasks: [{ id: "T-1", title: "t" }], authorization: "active", handoffs: [] }));
    expect(none).not.toContain('aria-label="Continues handoff"');
  });
  // ux01-evidence-nb NB-3 (REQ-UI-05 (5)): the empty state and the two blocked states say what is next, and who does it where
  it("with no handoff, the panel says what to do next, or who clears what blocks the export", () => {
    const show = (revisionId: string | null, authorization: string) => renderToStaticMarkup(createElement(HandoffPanel, { revisionId, tasks: [{ id: "T-1", title: "t" }], authorization, handoffs: [] }));
    expect(show("r1", "active")).toContain("<p>No handoffs yet. Export one below.</p>");
    const paused = show("r1", "paused");
    expect(paused).toContain("<p>No handoffs yet.</p>"); expect(paused).toContain("Implementation is paused: no handoff of paused work. The project approver resumes external work on this tab.");
    // the list could not be read: never shown as empty, and an export is offered only where the panel has one (L-A review L-2)
    const unread = (revisionId: string | null, authorization: string) => renderToStaticMarkup(createElement(HandoffPanel, { revisionId, tasks: [{ id: "T-1", title: "t" }], authorization, handoffs: null }));
    expect(unread("r1", "active")).toContain("<p>The handoffs are unavailable right now; you can still export a new one.</p>");
    expect(unread("r1", "active")).toContain(">Export handoff</button>");
    for (const html of [unread("r1", "paused"), unread(null, "active")]) expect(html).toContain("<p>The handoffs are unavailable right now.</p>");
    for (const html of [unread("r1", "active"), unread("r1", "paused"), unread(null, "active")]) { expect(html).not.toContain("No handoffs yet"); expect(html).not.toContain('aria-label="Continues handoff"'); }
    const none = show(null, "active");
    expect(none).toContain("<p>No handoffs yet.</p>"); expect(none).toContain("No approved revision to hand off yet. The project approver approves a revision first, at plan approval (Gate 1).");
  });
});
