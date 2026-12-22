// REC-AUDIT-004 F-061: the discovery screens parsed JSON unguarded, swallowed failures and removed a context selection from the
// list whatever the server answered (REQ-J02-03 and AC-05: the shown selected context must be what is sent; REQ-J02-04).
// Every call now goes through the guarded api() helper, failures are shown, and a removal changes the list only when the server
// removed the selection.
import { describe, it, expect, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createElement, type ReactElement, type ReactNode } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));   // the section uses the shared action hook (REC-AUDIT-006 UI-1)
import { ContextAndRequest, removeSelection, UNREAD_SELECTIONS, type ContextSelection } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";
import { api } from "@/ui/api";
import { applyRemoval } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";

const dir = join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]");

describe("discovery client calls are guarded and removals are not optimistic (audit4-F061)", () => {
  it("no client component of the discovery screens parses a response body itself (the guarded api() helper does)", () => {
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
      const src = readFileSync(join(dir, f), "utf8");
      if (!src.startsWith('"use client"')) continue;
      expect(src, `${f} parses JSON unguarded`).not.toMatch(/\.json\(\)/);
      expect(src, `${f} calls fetch directly`).not.toMatch(/\bfetch\(/);
    }
  });
  it("a refused removal keeps the selection listed with a message; an accepted one removes it", () => {
    const sel = [{ id: "a", refType: "draft", refId: "d1", sha: "x" }, { id: "b", refType: "draft", refId: "d2", sha: "y" }];
    const still = " It is still part of the context.";   // worded by the refusal module (AC-55)
    const forbidden = { ok: false, status: 403, data: { error: "FORBIDDEN" } };
    expect(applyRemoval(sel, "a", forbidden)).toEqual({ selections: sel, message: refusal(forbidden, "Not removed: ", still) });
    expect(applyRemoval(sel, "a", null)).toEqual({ selections: sel, message: refusal(null, "Not removed: ", still) });
    expect(applyRemoval(sel, "a", { ok: true, status: 200, data: { status: "removed" } })).toEqual({ selections: [sel[1]], message: "" });
  });
  it("api() resolves to a not-ok result when the request gets no answer, so every caller's not-ok branch runs; a body that cannot be serialized still throws (REC-AUDIT-005 H12)", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
    try {
      expect(await api("/api/v1/anything", { a: 1 })).toEqual({ ok: false, status: 0, data: null });
      const loop: Record<string, unknown> = {}; loop.self = loop;
      await expect(api("/api/v1/anything", loop)).rejects.toThrow(TypeError);
    } finally { globalThis.fetch = real; }
  });
});

describe("the context list stays what is sent (REC-AUDIT-005 H4, review round 1)", () => {
  const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
  const sel = (id: string): ContextSelection => ({ id, refType: "draft", refId: `d-${id}`, sha: "0123456789abcdef" });
  const removed = { ok: true, status: 200, data: { status: "removed" } };

  it("two quick removals whose answers cross remove both: each is applied to the list as it is when its answer arrives", async () => {
    let list = [sel("a"), sel("b")]; const said: ReactNode[] = [];
    const deps = (answer: Promise<typeof removed>) => ({ remove: () => answer, setSelections: (u: (cur: ContextSelection[]) => ContextSelection[]) => { list = u(list); },
      say: (m: ReactNode) => { said.push(m); }, fail: () => { throw new Error("no refusal expected"); } });
    let answerA!: (v: typeof removed) => void;
    const first = removeSelection("a", deps(new Promise((r) => { answerA = r; })));   // clicked first, answered last
    await removeSelection("b", deps(Promise.resolve(removed)));
    expect(list.map((x) => x.id)).toEqual(["a"]);
    answerA(removed); await first;
    expect(list).toEqual([]);
    expect(said).toEqual(["Removed from the context.", "Removed from the context."]);
  });
  it("a refused removal keeps the selection listed and announces the refusal", async () => {
    let list = [sel("a")]; const failed: ReactNode[] = [];
    const forbidden = { ok: false, status: 403, data: { error: "FORBIDDEN" } };
    await removeSelection("a", { remove: async () => forbidden, setSelections: (u) => { list = u(list); }, say: () => { throw new Error("no success expected"); }, fail: (m) => { failed.push(m); } });
    expect(list.map((x) => x.id)).toEqual(["a"]);
    expect(failed).toEqual([refusal(forbidden, "Not removed: ", " It is still part of the context.")]);
  });
  it("when the page could not read the selections, the section says so and neither selects nor composes; it never shows an empty list as if nothing were sent", () => {
    const render = (initialSelections: ContextSelection[] | null) => renderToStaticMarkup(createElement(ContextAndRequest, { conversationId: "c1", draftId: "d1", initialSelections }));
    const unread = render(null);
    // the status container is always on the page; the first render leaves it empty in both states, so the sentence comes in after
    // the first render, from the state unread, and a screen reader speaks it (review M-3 and R-6). The effect step has no DOM test:
    // no DOM library is installed for vitest.
    const sentence = renderToStaticMarkup(createElement("p", null, UNREAD_SELECTIONS));
    expect(sentence).toMatch(/^<p><strong>The selected context could not be loaded<\/strong>[^<]*everything else on this screen still works\.<\/p>$/);
    expect(sentence).toContain("could not be loaded");
    expect(unread).toContain('<div role="status" data-unread-selections=""></div>');
    expect(unread).not.toContain("could not be loaded");
    expect(unread).toMatch(/<button disabled="">Add to the context<\/button>/);   // T-UX01-09 wording
    expect(unread).toMatch(/<button disabled="">Send AI request/);
    const read = render([sel("a")]);
    expect(read).not.toContain("could not be loaded");
    expect(read).toContain('<div role="status" data-unread-selections=""></div>');
    expect(read).not.toMatch(/<button disabled=""/);
    expect(read).toContain("<code>draft:d-a</code>");
  });
});
