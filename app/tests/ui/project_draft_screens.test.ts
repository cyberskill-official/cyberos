// T-UX01-05 (plan §6 row 68; REQ-UI-03, REQ-UI-04, AC-68 on these screens): the project screen's five tabs, "Start a draft" as the
// Work tab's one primary action, each package with its stage and next step from stageOf(); members, AI and toolkit settings under
// People and settings, rule overrides and the archive under Records, all still in the screen's markup; the draft and its discoveries
// as two tabs under the draft's name, saving or making a package as the primary action; a delivery's blockers split by who clears them.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import ProjectPage from "@/app/projects/[projectId]/page";
import DraftPage from "@/app/projects/[projectId]/drafts/[draftId]/page";
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import { deliveryFacts } from "@/ui/stage";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const project = async (tab?: string) => renderToStaticMarkup(await ProjectPage({ params: Promise.resolve({ projectId: state.project }), searchParams: Promise.resolve({ tab }) }));
const panel = (html: string, name: string) => new RegExp(`<div data-tab-panel="true" role="region" aria-label="${name}"( hidden="")?>`).exec(html)?.[1] === undefined ? "shown" : "hidden";

describe("blockers by who clears them", () => {
  const sub = (blockers: string[], acceptance: string[], verdict: string | null = null) => ({ revision_id: "r1", is_latest: true, blockers, acceptance_blockers: acceptance, decision: verdict ? { verdict } : null });
  it("an unassessed criterion is the evidence reviewer's; an open blocking finding the approver's or the raiser's; a failed one or the version's own blocker the submitter's", () => {
    expect(deliveryFacts("d1", sub([], ["[sdd:criterion_not_assessed] criterion AC-1 not yet assessed"]))).toMatchObject({ assessmentOpen: true, blockedOnSubmitter: false, accepted: false });
    expect(deliveryFacts("d1", sub([], ["[sdd:finding_open] blocking finding F-1 open: x"]))).toMatchObject({ assessmentOpen: false, findingOpen: true, blockedOnSubmitter: false });
    expect(deliveryFacts("d1", sub([], ["[sdd:criterion_not_satisfied] criterion AC-1 assessed as not satisfied"]))).toMatchObject({ blockedOnSubmitter: true });
    expect(deliveryFacts("d1", sub(["[sdd:evidence_missing] criterion AC-2 has no evidence"], []))).toMatchObject({ blockedOnSubmitter: true });
    expect(deliveryFacts("d1", sub([], [], "accept"))).toMatchObject({ accepted: true, assessmentOpen: false, blockedOnSubmitter: false, revisionId: "r1" });
    // round 1 (review M1): the sentences acceptance_blockers also writes; one with no declared code is the evidence reviewer's, never "decide"
    expect(deliveryFacts("d1", sub([], ["[sdd:assessed_by_approver] criterion AC-1 was assessed by the current approver; the evidence reviewer reassesses it"]))).toMatchObject({ assessmentOpen: true, blockedOnSubmitter: false });
    expect(deliveryFacts("d1", sub([], ["[sdd:attachment_not_bound] criterion AC-1 evidence attachment 3f2a is no longer bound to this project"]))).toMatchObject({ blockedOnSubmitter: true, assessmentOpen: false });
    expect(deliveryFacts("d1", sub([], ["generated scope (AC-42): no proof for unit app/x.ts"]))).toMatchObject({ assessmentOpen: true, blockedOnSubmitter: false });
    expect(deliveryFacts("d1", sub([], ["a sentence no pattern names"]))).toMatchObject({ assessmentOpen: true });
  });
});

describe("the project, draft and discovery screens (PGlite)", () => {
  let draft: string; let pkg: string;
  beforeAll(async () => {
    await boot(); as(U.stephen);
    draft = (await q("create_draft", [state.project, "Tabs draft", U.stephen, rid()])).draft_id;
    pkg = (await q("create_package", [state.project, "Tabs package", U.stephen, rid()])).package_id;
  });

  it("five tabs, the current one marked; Work shown with Start a draft as the one primary action; the other panels in the markup, hidden", async () => {
    const html = await project();
    for (const t of ["Work", "Capabilities and releases", "Coverage", "People and settings", "Records"]) expect(html).toContain(`>${t}</a>`);
    expect(html).toMatch(new RegExp(`aria-current="page" href="/projects/${state.project}">Work</a>`));
    expect([panel(html, "Work"), panel(html, "People and settings"), panel(html, "Records")]).toEqual(["shown", "hidden", "hidden"]);
    expect(html.match(/data-primary-action/g)).toHaveLength(1);
    expect(html).toMatch(/data-primary-action="true"[^>]*>Start a draft<\/button>/);
    expect(html).toContain("Members and AI assistance");   // still on the screen, under People and settings
  });

  it("each package shows its stage and next step, with the link for the person who takes it", async () => {
    const html = await project();
    expect(html).toContain('data-stage="no-revision"><strong><a href="/help?stage=no-revision#stage-no-revision">No plan yet</a>.</strong> A member writes the first revision of the plan.');
    expect(html).toContain(`href="/projects/${state.project}/packages/${pkg}#new-revision">Write the first revision</a>`);
  });

  it("People and settings and Records are tabs of the same address", async () => {
    const people = await project("people");
    expect([panel(people, "Work"), panel(people, "People and settings")]).toEqual(["hidden", "shown"]);
    expect(people).toMatch(/aria-current="page" href="[^"]+\?tab=people">People and settings<\/a>/);
    const records = await project("records");
    expect(panel(records, "Records")).toBe("shown");
    expect(records).toContain("Rule overrides recorded: <strong>");
    expect(records).toContain("Export complete project archive");   // the project approver's
  });

  it("the draft workspace: Write and Discover under the draft's name; Save first, Make a package once it has content", async () => {
    const page = async (tab?: string) => renderToStaticMarkup(await DraftPage({ params: Promise.resolve({ projectId: state.project, draftId: draft }), searchParams: Promise.resolve({ tab }) }));
    let html = await page();
    expect(html).toContain("<h1>Tabs draft</h1>");
    expect(html).toMatch(/aria-current="page" href="[^"]+\/drafts\/[^"]+">Write<\/a>/);
    expect(html).toContain(`href="/projects/${state.project}/drafts/${draft}?tab=discover">Discover</a>`);
    expect(html.match(/data-primary-action/g)).toHaveLength(1);
    expect(html).toMatch(/data-primary-action="true">Save<\/button>/);
    await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "tabs" }), U.stephen, rid()]);
    html = await page();
    expect(html.match(/data-primary-action/g)).toHaveLength(1);
    expect(html).toMatch(/data-primary-action="true"[^>]*>Make a package from this draft<\/button>/);
    const discover = await page("discover");
    expect(discover).toMatch(/data-primary-action="true"[^>]*>Start a discovery<\/button>/);
    expect(discover).toMatch(/aria-current="page" href="[^"]+\?tab=discover">Discover<\/a>/);
  });

  it("a discovery is the Discover tab of its draft, titled by the draft's name", async () => {
    const conv = (await q("start_conversation", [state.project, draft, "who reads it", U.stephen, rid()])).conversation_id;
    const html = renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conv }) }));
    expect(html).toContain("<h1>Tabs draft</h1>");
    expect(html).toContain(`aria-current="page" href="/projects/${state.project}/discovery/${conv}">Discover</a>`);
    expect(html).toContain("this discovery: who reads it");
    const draftHtml = renderToStaticMarkup(await DraftPage({ params: Promise.resolve({ projectId: state.project, draftId: draft }) }));
    expect(draftHtml).toContain(`href="/projects/${state.project}/discovery/${conv}">Discover</a>`);   // the latest discovery
  });
});
