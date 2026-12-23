// home-signout-nesting (PRG-991, C-33 bug path): the sign-out control is a form (audit4-F039), and HTML lets a form sit only where
// flow content may; the home page put it in a <p> and the Shell in a <span>, so React logged "<form> cannot be a descendant of <p>"
// and regenerated the home page on the client after a hydration mismatch. Each page that renders it is checked as server markup.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
// The markup is what is under test, so the home page reads a stub client: an admitted organization admin with one project. The
// shared harness runs each rpc as SQL on PGlite but returns only the first row's value (tests/api/_harness.ts, rows[0]), so a
// set-returning rpc such as my_projects reaches the page as one record, not a list (pr306-lows, review low 1).
vi.mock("@/db/server", () => {
  const rpc: Record<string, unknown> = {
    my_projects: [{ project_id: "p1", name: "Project", is_approver: true }],
    is_org_admin: true,
    resume_view: { projects: [], admission: [] },
  };
  const client = {
    rpc: async (fn: string) => ({ data: rpc[fn] ?? null, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "s@example.test", admitted_at: "2026-10-01T00:00:00Z" } }) }) }) }),
  };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Home from "@/app/page";
import { Shell } from "@/ui/Shell";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

/** The phrasing-only elements open around each <form> in `html` (a tag walk; the markup is React's, so tags are well formed). */
function formParents(html: string): string[][] {
  const PHRASING = new Set(["p", "span", "a", "button", "label", "small", "strong", "em", "h1", "h2", "h3", "h4", "h5", "h6"]);
  const VOID = new Set(["br", "hr", "img", "input", "meta", "link"]);
  const open: string[] = [], found: string[][] = [];
  for (const [whole, close, name] of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g)) {
    const tag = name.toLowerCase();
    if (close) { const at = open.lastIndexOf(tag); if (at >= 0) open.splice(at); continue; }   // an unmatched close drops nothing (nit 1)
    if (tag === "form" || whole.includes("data-sign-out")) found.push(open.filter((t) => PHRASING.has(t)));   // the control is a <div> now
    if (!VOID.has(tag)) open.push(tag);
  }
  return found;
}

describe("the sign-out control is never inside phrasing content (home-signout-nesting)", () => {
  it("on the home page", async () => {
    const forms = formParents(renderToStaticMarkup(await Home({})));
    expect(forms).toHaveLength(1);
    expect(forms[0]).toEqual([]);
  });
  it("in the Shell every other page uses", () => {
    const forms = formParents(renderToStaticMarkup(Shell({ trail: [{ href: "/p", label: "Project" }], children: null })));
    expect(forms).toHaveLength(1);
    expect(forms[0]).toEqual([]);
  });
});
