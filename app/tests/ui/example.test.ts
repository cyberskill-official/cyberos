// T-DAY01-08 (plan §6 rows DAY-06 and 77; REQ-DAY-09; AC-DAY-06, AC-77 example part): the example shows the fixed sample at all
// nine stages, each view marked "Example, not a record", the role's primary action stated as text; its rendered output and its
// source hold no form, no link to /api/, no action hook and no client component; the action inventory finds no request in it.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactElement } from "react";

const state = vi.hoisted(() => ({ actor: "00000000-0000-4000-8000-000000000001" as string | null, writes: [] as string[] }));
vi.mock("@/db/server", () => {
  const write = (what: string) => () => { state.writes.push(what); return Promise.resolve({ data: null, error: null }); };
  const query = { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "member@example.test" }, error: null }) }) }), insert: write("insert"), update: write("update"), upsert: write("upsert"), delete: write("delete") };
  // module_state: the page loader's module gate reads SDD's state (T-MOD01-03), a read answered "on" here
  const client = { from: () => query, rpc: async (fn: string) => { if (fn === "module_state") return { data: "on", error: null };
    if (!["is_org_admin", "member_keys_offered", "is_admitted", "agent_account_current"].includes(fn)) state.writes.push(fn); return { data: false, error: null }; } };
  return { currentUserId: async () => state.actor, transitionClient: () => client };
});
import Example from "@/app/help/example/page";
import Help from "@/app/help/page";
import { EXAMPLE, EXAMPLE_MARK } from "@/ui/example";
import { STAGES, stageOf } from "@/ui/steps";
import { ROLES } from "@/ui/roles";
import { inventory } from "../../scripts/action-inventory.mjs";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const page = async (q: Record<string, string>) => renderToStaticMarkup(await Example({ searchParams: Promise.resolve(q) }));
const APP = fileURLToPath(new URL("../..", import.meta.url));
const SOURCES = ["src/app/help/example/page.tsx", "src/ui/ExampleView.tsx", "src/ui/example.ts"];
const NO_ACT = /<form|\/api\/|"use client"|\buse[A-Z]\w*\(|fetch\(|onClick|onSubmit|<button|<input|<select|<textarea|localStorage|sessionStorage/;

describe("the example at every stage (AC-DAY-06)", () => {
  it("declares all nine stages, each with the statement the screens derive", () => {
    expect(Object.keys(EXAMPLE)).toEqual(Object.keys(STAGES));
    expect(Object.keys(EXAMPLE)).toHaveLength(9);
    for (const [id, at] of Object.entries(EXAMPLE)) expect(stageOf(at.facts).stage, id).toBe(id);
  });
  it("each stage shows its stage line and four views, each marked as an example; no form, /api/ link or control", async () => {
    for (const [id, s] of Object.entries(STAGES)) {
      const h = await page({ stage: id, role: "member" });
      expect(h, id).toContain(`data-stage="${id}"><strong>${s.title.replace(/'/g, "&#x27;")}.</strong>`);
      const views = h.split("data-example-view").slice(1);
      expect(views, id).toHaveLength(4);
      for (const v of views) expect(v.slice(0, v.indexOf("</section>"))).toContain(EXAMPLE_MARK);
      // the page's own content (the frame keeps its sign-out form, as on every screen)
      expect(h.slice(h.indexOf("<main>"))).not.toMatch(/<form|href="\/api\/|<button|<input|<select|<textarea|data-primary-action/);
    }
  });
  it("states each role's primary action as text: the stage's action for its actor, none for another", async () => {
    expect(await page({ stage: "plan-approval", role: "project-approver" })).toContain("your main action at this stage is “Open the revision to decide”.");
    expect(await page({ stage: "plan-approval", role: "member" })).toContain("nothing is yours to do at this stage; the project approver takes the next step.");
    expect(await page({ stage: "delivery-review", role: "evidence-reviewer" })).toContain("“Open the delivery”");
    // the delivery's parts in the role's own order, as on the delivery screen (review of PR #593, L-7)
    const order = async (role: string) => [...(await page({ stage: "delivery-review", role })).matchAll(/data-example-part="(\w+)"/g)].map((m) => m[1]);
    expect(await order("evidence-reviewer")).toEqual(["Assessments", "Delivery"]);
    expect(await order("member")).toEqual(["Delivery", "Assessments"]);
    expect(await page({ stage: "new-version", role: "member" })).toContain("“Submit a new version”");
    expect(await page({ stage: "accepted", role: "member" })).toContain("nothing is yours to do at this stage.");
    for (const r of ROLES) for (const id of Object.keys(STAGES)) expect(await page({ stage: id, role: r.id })).toContain("data-example-action");
  });
  it("an unknown stage or role shows the first stage as a member; signed out, the sign-in screen", async () => {
    expect(await page({ stage: "x", role: "y" })).toContain('data-stage="no-revision"');
    state.actor = null;
    try { const h = await page({ stage: "work" }); expect(h).toContain("<h1>Sign in</h1>"); expect(h).not.toContain(EXAMPLE_MARK); }
    finally { state.actor = "00000000-0000-4000-8000-000000000001"; }
  });
  it("the journey on /help links to the example at each stage", async () => {
    const h = renderToStaticMarkup(await Help({ searchParams: Promise.resolve({}) }));
    for (const id of Object.keys(STAGES)) expect(h).toContain(`href="/help/example?stage=${id}"`);
  });
});

describe("the example sends nothing (REQ-DAY-09)", () => {
  it("rendering every stage for every role writes nothing", async () => {
    state.writes.length = 0;
    for (const r of ROLES) for (const id of Object.keys(STAGES)) await page({ stage: id, role: r.id });
    expect(state.writes).toEqual([]);
  });
  it("its source holds no form, request, hook, control or client component", () => {
    for (const f of SOURCES) expect(readFileSync(join(APP, f), "utf8"), f).not.toMatch(NO_ACT);
  });
  it("the action inventory finds no request in it", () => {
    const app = mkdtempSync(join(tmpdir(), "example-inventory-"));
    for (const f of SOURCES) { mkdirSync(dirname(join(app, f)), { recursive: true }); cpSync(join(APP, f), join(app, f)); }
    mkdirSync(join(app, "src/app/api"), { recursive: true });
    expect(inventory(app)).toEqual([]);
  });
});
