// T-STATE02-08, review of 1c0cfd2a8, L-2 (REQ-J02-02; DEC-248 clause 4): the loaded AI proposal stays loaded when the page no longer
// lists it. Then the box holds text, so "Load it into the box" of each other proposal is disabled, and the screen must say why.
// The suite has no DOM. A small hook runner stands in for React, as in independent_review_attach.test.ts.
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import type { ReactElement, ReactNode } from "react";

const h = { slots: [] as unknown[], i: 0 };
const slot = (init: () => unknown) => { const k = h.i++; if (!(k in h.slots)) h.slots[k] = init(); return k; };
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = slot(() => (typeof init === "function" ? (init as () => unknown)() : init));
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useRef: (v: unknown) => h.slots[slot(() => ({ current: v }))],
  useEffect: () => undefined,
  useCallback: (f: unknown) => f,
  useMemo: (f: () => unknown) => f(),
  useContext: () => null,
  useTransition: () => [false, (f: () => void) => f()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), forbidden: () => undefined, notFound: () => undefined }));
const { Discovery } = await import("@/app/projects/[projectId]/discovery/[conversationId]/Discovery");

const ai = (id: string) => ({ id, source: "ai" as const, status: "proposed" as const, content: { intent: id }, created_at: "2026-12-23T10:00:00.000Z" });
const render = (listed: string[]): ReactElement => {
  h.i = 0;
  return Discovery({ conversationId: "c1", draftId: "d1", draftVersion: 1, aiState: { available: true }, proposals: listed.map(ai) });
};
/** Every host element of the tree, depth first. Component elements are not expanded. */
function elements(n: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(n)) return n.flatMap(elements);
  if (!n || typeof n !== "object" || !("props" in n)) return [];
  const el = n as ReactElement<Record<string, unknown>>;
  return [el, ...elements(el.props.children as ReactNode)];
}
const text = (n: ReactNode): string => Array.isArray(n) ? n.map(text).join("") : typeof n === "string" || typeof n === "number" ? String(n)
  : n && typeof n === "object" && "props" in n ? text((n as ReactElement<{ children?: ReactNode }>).props.children) : "";
const loadButtons = (tree: ReactElement) => elements(tree).filter((e) => e.type === "button" && text(e.props.children as ReactNode) === "Load it into the box");
const WHY = "The box already holds text; clear it to load one.";

describe("a disabled \"Load it into the box\" says why (review of 1c0cfd2a8, L-2)", () => {
  // the hook reads the control that has the focus; there is none here
  beforeAll(() => { vi.stubGlobal("HTMLElement", class {}); vi.stubGlobal("document", { activeElement: null, body: null }); });
  afterAll(() => { vi.unstubAllGlobals(); });
  it("no reason while the loaded proposal is listed; the reason when the page no longer lists it; none after the box is clear", () => {
    const first = render(["p1", "p2"]);
    expect(loadButtons(first).map((b) => b.props.disabled)).toEqual([false, false]);
    (loadButtons(first)[0].props.onClick as () => void)();                    // the person loads p1
    const loaded = render(["p1", "p2"]);
    expect(text(loaded)).toContain("In the box: applying saves this proposal with your edits.");
    expect(text(loaded)).not.toContain(WHY);
    const unlisted = render(["p2"]);                                          // a read of the page no longer lists p1
    expect(loadButtons(unlisted).map((b) => b.props.disabled)).toEqual([true]);
    expect(text(unlisted)).toContain(WHY);
    const box = elements(unlisted).find((e) => e.type === "textarea" && e.props["aria-label"] === "Proposal (JSON)")!;
    (box.props.onChange as (e: unknown) => void)({ target: { value: "" } });
    const clear = render(["p2"]);
    expect(loadButtons(clear).map((b) => b.props.disabled)).toEqual([false]);
    expect(text(clear)).not.toContain(WHY);
  });
});
