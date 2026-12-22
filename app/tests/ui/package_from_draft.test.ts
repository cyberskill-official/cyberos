// T-PILOT01-01 (REQ-J03-05, AC-49): a revision is created from a draft's latest version or from its predecessor's content, with
// specification, criteria (id, text, check) and tasks (id, criteria covered) as labelled form fields, never a raw JSON template.
// Rendered as server markup of the real package page against the PGlite-backed harness, and posted through the real route.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock, req, res, ctx } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import { RevisionForm, draftToForm, contentToForm, formToContent, EMPTY_FORM, POLICY_MISSING, formRefusal, withoutFromDraft } from "@/app/projects/[projectId]/packages/[packageId]/RevisionForm";
import { refusalDetail, refusalSentence } from "@/ui/refusal";
import { POST as revisionsPost } from "@/app/api/v1/packages/[packageId]/revisions/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const DRAFT = { title: "Zip export", intent: "Members download handoffs as zip files.", answered_questions: [{ question: "Format?", answer: "zip" }],
  open_questions: [], assumptions: ["browsers unzip"], requirements: ["Zip holds the manifest", "JSON stays for the API"],
  acceptance_criteria: ["A handoff downloads as a zip", "The zip holds the manifest"], plan_tasks: ["Add the zip route", "Add the download button"],
  non_goals: ["No PDF export"] };

beforeAll(async () => { await boot(); as(U.stephen); });

describe("package from a draft (T-PILOT01-01, AC-49)", () => {
  it("a revision created from a draft carries its specification, criteria, plan, tasks and non-goals", async () => {
    const pkg = (await q("create_package", [state.project, "From draft", U.stephen, rid()])).package_id;
    const content = formToContent(draftToForm(DRAFT));
    const r = await res(revisionsPost(req("POST", { predecessorId: null, content, requestId: rid() }), ctx({ packageId: pkg })));
    expect(r.status).toBe(201);
    const stored = (await state.db!.query<{ content: Record<string, unknown> }>("select content from package_revisions where id = $1", [r.body.revision_id])).rows[0].content;
    expect(stored.spec_set).toEqual({ title: "Zip export", text: "Members download handoffs as zip files.", requirements: ["Zip holds the manifest", "JSON stays for the API"] });
    expect(stored.criteria).toEqual([{ id: "AC-01", text: "A handoff downloads as a zip", check: "" }, { id: "AC-02", text: "The zip holds the manifest", check: "" }]);
    expect(stored.plan).toEqual({ text: "Add the zip route\nAdd the download button" });
    expect(stored.tasks).toEqual([{ id: "T-01", title: "Add the zip route", criteria: [] }, { id: "T-02", title: "Add the download button", criteria: [] }]);
    expect(stored.non_goals).toEqual(["No PDF export"]);
    expect(stored.policy_version).toBe("");   // the form gives no default policy version (decision Q8)
  });

  it("a form round-trips a predecessor's content, keeping fields the form does not show", () => {
    const pred = { spec_set: { title: "S", text: "t" }, policy_version: "CONST-SDD-001 v0.7", adr_refs: ["ADR-001"], open_inputs: [{ id: "OI-1", owner: "x" }],
      criteria: [{ id: "AC-01", text: "c", check: "k" }], plan: { text: "p" }, tasks: [{ id: "T-1", criteria: ["AC-01"] }] };
    expect(formToContent(contentToForm(pred))).toEqual(pred);
  });

  it("nested fields the form does not show survive the round trip, and an edit changes only the edited field (review M1)", () => {
    const pred = { spec_set: { title: "T", text: "x", version: 3 }, policy_version: "CONST-SDD-001 v0.7",
      criteria: [{ id: "AC-1", text: "t", check: "vitest", priority: "must" }], plan: { text: "p", milestones: ["m1"] },
      tasks: [{ id: "T-1", title: "a", criteria: ["AC-1"], text: "task text", description: "task description", estimate: "1d" }] };
    expect(formToContent(contentToForm(pred))).toEqual(pred);
    const f = contentToForm(pred);
    const edited = formToContent({ ...f, tasks: f.tasks.map((t) => ({ ...t, title: "b" })) });
    expect(edited).toEqual({ ...pred, tasks: [{ ...pred.tasks[0], title: "b" }] });
  });

  it("a plan that is not {text: string} and list entries that are not strings survive the round trip (review L1)", () => {
    const base = { spec_set: { title: "T", text: "x" }, policy_version: "CONST-SDD-001 v0.7", criteria: [], tasks: [] };
    for (const plan of ["p", { t: "plan" }, { text: 3, steps: ["s"] }, ["a", "b"]]) expect(formToContent(contentToForm({ ...base, plan }))).toEqual({ ...base, plan });
    const lists = { ...base, spec_set: { ...base.spec_set, requirements: [1, "r", { id: "R-2" }] }, plan: { text: "p" },
      tasks: [{ id: "T-1", criteria: ["AC-1", { id: "AC-2", weight: 2 }, null] }] };
    expect(formToContent(contentToForm(lists))).toEqual(lists);
    const f = contentToForm({ ...base, plan: "p" });
    expect(f.plan).toBe("p");   // shown as written, no quotes
    expect(formToContent({ ...f, plan: "q" }).plan).toBe("q");   // an edited string plan stays a string
    const g = contentToForm(lists);   // edited lists keep the entries the form cannot show, after the edited ones
    const e = formToContent({ ...g, requirements: "r\ns", tasks: g.tasks.map((t) => ({ ...t, criteria: "AC-1, AC-3" })) });
    expect((e.spec_set as Record<string, unknown>).requirements).toEqual(["r", "s", 1, { id: "R-2" }]);
    expect((e.tasks as Array<Record<string, unknown>>)[0].criteria).toEqual(["AC-1", "AC-3", { id: "AC-2", weight: 2 }, null]);
    const j = contentToForm({ ...base, plan: { t: "plan" } });
    expect(formToContent({ ...j, plan: '{"t":"new"}' }).plan).toEqual({ t: "new" });   // a JSON plan is edited as JSON
    expect(() => formToContent({ ...j, plan: "not json" })).toThrow(/plan/i);
    expect(formToContent(draftToForm(DRAFT, j)).plan).toEqual({ text: DRAFT.plan_tasks.join("\n") });   // a draft's plan is plain text again
  });

  it("a list stored as something other than an array survives the round trip when the form leaves it unedited (#317 review L3)", () => {
    const base = { spec_set: { title: "T", text: "x" }, policy_version: "CONST-SDD-001 v0.7", criteria: [], plan: { text: "p" }, tasks: [] };
    for (const v of ["R-1", { id: "R-2" }, 3, null]) {
      const c = { ...base, spec_set: { ...base.spec_set, requirements: v }, tasks: [{ id: "T-1", criteria: v }] };
      expect(formToContent(contentToForm(c))).toEqual(c);
    }
  });

  it("the package page pre-fills the form from the current approved predecessor, as labelled fields with no JSON template", async () => {
    const pkg = (await q("create_package", [state.project, "Predecessor", U.stephen, rid()])).package_id;
    const c = { spec_set: { title: "Pred title", text: "Pred text" }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [],
      criteria: [{ id: "AC-07", text: "Pred criterion", check: "Pred check" }], plan: { text: "Pred plan" }, tasks: [{ id: "T-07", criteria: ["AC-07"] }] };
    const r = await q("create_revision", [pkg, null, JSON.stringify(c), U.demo, rid()]);
    await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
    const draft = (await q("create_draft", [state.project, "A draft", U.demo, rid()])).draft_id;
    const html = renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }) }));
    for (const v of ["Pred title", "Pred text", "AC-07", "Pred criterion", "Pred check", "Pred plan", "T-07"]) expect(html).toContain(v);
    expect(html).toMatch(/<input[^>]*aria-label="Task 1 criteria covered"[^>]*value="AC-07"/);
    expect(html).toContain("Fill the form from draft");
    expect(html).toContain(`<option value="${draft}" selected="">A draft</option>`);
    expect(html).not.toContain("&quot;spec_set&quot;");   // no raw JSON template to edit
  });

  it("every control of the revision form has a label (REQ-UI-01)", () => {
    const form = draftToForm(DRAFT);
    const html = renderToStaticMarkup(createElement(RevisionForm, { projectId: "p", packageId: "k", currentApproved: null, revisions: [], drafts: [{ draft_id: "d", title: "D" }], initial: form }));
    expect(html).toMatch(/<input/);
    const outside = html.replace(/<label\b[^>]*>[\s\S]*?<\/label>/g, "").match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
    expect(outside.filter((t) => !/aria-label="[^"]+"/.test(t))).toEqual([]);
  });

  it("the policy version starts empty and is required; an empty one is refused with a code (decision Q8, drill D6b)", () => {
    expect(EMPTY_FORM.policy).toBe("");
    expect(draftToForm(DRAFT).policy).toBe("");
    const html = renderToStaticMarkup(createElement(RevisionForm, { projectId: "p", packageId: "k", currentApproved: null, revisions: [], drafts: [] }));
    expect(html).toMatch(/Policy version \(required\) <input required="" value=""/);
    expect(refusalSentence(POLICY_MISSING)).toBe("Policy version missing; name the policy version.");
    expect(refusalDetail(POLICY_MISSING)).toBe("UNPROCESSABLE (422): policy version missing; name the policy version");
    // the form's own check before it sends (N2 review L-1): an empty or blank policy version is refused, a named one is not
    expect(formRefusal({ policy: "" })).toBe(POLICY_MISSING);
    expect(formRefusal({ policy: "   " })).toBe(POLICY_MISSING);
    expect(formRefusal({ policy: "CONST-SDD-001 v0.7" })).toBeNull();
    expect(formRefusal(EMPTY_FORM)).toBe(POLICY_MISSING);
  });
  it("after the arrival fill, the address loses fromDraft only, so a reload does not fill again over the edits (ux01-05 review)", () => {
    expect(withoutFromDraft("https://h.test/projects/p/packages/k?fromDraft=d1")).toBe("/projects/p/packages/k");
    expect(withoutFromDraft("https://h.test/projects/p/packages/k?tab=work&fromDraft=d1#revise")).toBe("/projects/p/packages/k?tab=work#revise");
    expect(withoutFromDraft("https://h.test/projects/p/packages/k?tab=work")).toBe("/projects/p/packages/k?tab=work");
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "RevisionForm.tsx"), "utf8");
    const fill = src.slice(src.indexOf("const fillFromDraft"), src.indexOf("const filled = useRef"));
    expect(fill).toMatch(/setForm\([\s\S]*window\.history\.replaceState\(window\.history\.state, "", withoutFromDraft\(window\.location\.href\)\)/);
  });
});
