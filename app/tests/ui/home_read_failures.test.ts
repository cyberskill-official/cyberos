// REC-AUDIT-005 ui-server-1 #3 and #5: home told an admitted member to ask for admission whenever the read of their user row
// failed (devices already guards it), and said "No projects assigned." when the read of their projects failed. The reads are
// stubbed as in tests/ui/home_queues.test.ts; `broken` names the read that fails.
import { describe, it, expect, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
const broken = vi.hoisted(() => ({ reads: [] as string[] }));
vi.mock("@/db/server", () => {
  const error = { message: "connection terminated unexpectedly" };
  const rpc: Record<string, unknown> = { my_projects: [], is_org_admin: false, resume_view: { admission: [], projects: [] },
    module_state: "on" };   // every module on: a state the mock did not answer reads as off
  const client = {
    rpc: async (fn: string) => (broken.reads.includes(fn) ? { data: null, error } : { data: rpc[fn] ?? null, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => (broken.reads.includes("users") ? { data: null, error }
      : { data: { email: "s@example.test", admitted_at: "2026-10-01T00:00:00Z" }, error: null }) }) }) }),
  };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Home from "@/app/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const home = async (...reads: string[]) => { broken.reads = reads; return renderToStaticMarkup(await Home({})); };
afterEach(() => { broken.reads = []; });

describe("home: a failed user read is not 'not admitted' (ui-server-1 #3)", () => {
  it("an admitted member whose user read fails is not told to ask for admission", async () => {
    expect(await home()).not.toContain("not yet admitted");
    expect(await home("users")).not.toContain("not yet admitted");
  });
});

describe("home: a failed projects read is said, not shown as none (ui-server-1 #5)", () => {
  it("says the projects are unavailable, and the resume line no longer points to a list that is not there", async () => {
    expect(await home()).toContain("No projects assigned. The approver of a project adds you as a member; then the project shows here.");
    const html = await home("my_projects");
    expect(html).toContain("Your projects are unavailable right now; try again shortly.");
    expect(html).not.toContain("No projects assigned.");
    expect(await home("resume_view")).toContain("Your work queue is unavailable right now; your projects are listed below.");
    expect(await home("resume_view", "my_projects")).not.toContain("listed below");
  });
});
