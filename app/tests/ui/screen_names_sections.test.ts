// ux01-evidence-nb NB-2 (REQ-UI-03 (1) and (4)): the trail and the list of a draft name each discovery, also one with no intent; a
// save conflict adds no sixth section to the discovery screen; the capabilities of a project are parts of one section.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DraftPage from "@/app/projects/[projectId]/drafts/[draftId]/page";
import ProjectPage from "@/app/projects/[projectId]/page";
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import CapabilitiesPage from "@/app/projects/[projectId]/capabilities/page";
import { ConflictState } from "@/app/projects/[projectId]/drafts/[draftId]/ConflictState";
import { discoveryName, when } from "@/ui/ItemList";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const headings = (html: string, n: number) => [...html.matchAll(new RegExp(`<h${n}(?: [^>]*)?>([^<]*)</h${n}>`, "g"))].map((m) => m[1]);
beforeAll(async () => { await boot(); as(U.demo); });

describe("a discovery is named by its record, never by its kind (REQ-UI-03 (1))", () => {
  it("the trail and the draft's list show the intent, or the start time of a discovery with no intent", async () => {
    const draft = (await q("create_draft", [state.project, "Names", U.demo, rid()])).draft_id;
    const id = async (intent: string) => (await q("start_conversation", [state.project, draft, intent, U.demo, rid()])).conversation_id as string;
    const [named, blank] = [await id("payments"), await id("")];
    const at = (await state.db!.query<{ created_at: string }>("select created_at::text from conversations where id = $1", [blank])).rows[0].created_at;
    const last = async (c: string) => { const html = renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: c }) }));
      return [.../<nav aria-label="Trail"[\s\S]*?<\/nav>/.exec(html)![0].matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]).at(-1); };
    expect(await last(named)).toBe("Discovery: payments");
    expect(await last(blank)).toBe(`Discovery of ${when(at)}`);
    const list = renderToStaticMarkup(await DraftPage({ params: Promise.resolve({ projectId: state.project, draftId: draft }), searchParams: Promise.resolve({ tab: "discover" }) }));
    expect(list).toContain(`href="/projects/${state.project}/discovery/${blank}">Discovery of ${when(at)}</a>`);
    expect(list).toContain(`href="/projects/${state.project}/discovery/${named}">Discovery: payments</a>`);
    // the list of the project screen gives the same names (L-A review L-3)
    const project = renderToStaticMarkup(await ProjectPage({ params: Promise.resolve({ projectId: state.project }) }));
    expect(project).toContain(`href="/projects/${state.project}/discovery/${blank}">Discovery of ${when(at)}</a>`);
    expect(project).toContain(`href="/projects/${state.project}/discovery/${named}">Discovery: payments</a>`);
  });
  it("an intent of spaces is no name", () => {
    expect(discoveryName("  ", "2026-12-25T02:00:00Z")).toBe("Discovery of 25 Dec 2026, 09:00 GMT+7");
    expect(discoveryName(null, null)).toBe("Discovery without a name");
  });
});

describe("at most five sections (REQ-UI-03 (4))", () => {
  const conflict = { status: "conflict" as const, yours: { base_version: 1, content: { intent: "mine" } }, current: { version: 2, content: { intent: "theirs" } } };
  const props = { conflict: conflict as never, onRetryOnCurrent: () => undefined, onKeepMine: () => undefined };
  it("the conflict notice is a section in the draft editor, and a part of the proposal section on the discovery screen", () => {
    const own = renderToStaticMarkup(createElement(ConflictState, props));
    expect([headings(own, 2), headings(own, 3)]).toEqual([["A newer version exists"], ["Current version", "Your text"]]);
    const nested = renderToStaticMarkup(createElement(ConflictState, { ...props, nested: true }));
    expect([headings(nested, 2), headings(nested, 3), headings(nested, 4)]).toEqual([[], ["A newer version exists"], ["Current version", "Your text"]]);
    const src = readFileSync(join(__dirname, "../../src/app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx"), "utf8");
    expect(src.match(/<ConflictState [^\n]*/g)).toEqual([expect.stringMatching(/ nested /)]);
  });
  it("six capabilities make one section, each with its own heading in it, beside the releases", async () => {
    as(U.stephen);
    const names = [1, 2, 3, 4, 5, 6].map((n) => `CAP-SECTIONS-${n}`);
    const pkg = (await q("create_package", [state.project, "Six capabilities", U.demo, rid()])).package_id;
    const page = async () => renderToStaticMarkup(await CapabilitiesPage({ params: Promise.resolve({ projectId: state.project }) }));
    const empty = await page();
    expect(headings(empty, 2)).toEqual(["Capabilities", "Releases"]);
    expect(empty).toContain("A capability shows here when the plan approval (Gate 1) approves a revision that lists it.");
    const rev = await q("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "S", text: "t" }, policy_version: "CONST-SDD-001 v0.4", adr_refs: ["ADR-007"], capabilities: names,
      criteria: [{ id: "AC-1", text: "renders", check: "smoke" }], plan: { text: "p" }, tasks: [{ id: "T-1", title: "t", criteria: ["AC-1"] }] }), U.demo, rid()]);
    await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
    await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
    const html = await page();
    expect(headings(html, 2)).toEqual(["Capabilities", "Releases"]);
    expect(headings(html, 3)).toEqual(expect.arrayContaining(names));
  });
});
