// REC-AUDIT-006 review round 4 L-b (REQ-TEAM-05; DEC-248 clauses 4 and 5; L-9, DEC-417): the file handler of IndependentReviewForm,
// run with a fake api. The stage answer "already_bound" with no upload id means that another member's upload, or no upload, bound
// these bytes. Then the report stays "none", the alert asks for a new file, and nothing is uploaded or bound. With the person's own
// upload id, the report is bound to that upload. The suite has no DOM. A small hook runner stands in for React, as in
// action_leave_timer.test.ts: useState keeps one slot per call, and the effects run after each render.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ReactElement, ReactNode } from "react";

type Effect = { deps: unknown[] | undefined; cleanup: (() => void) | void };
const h = { slots: [] as unknown[], effects: [] as Effect[], due: [] as Array<() => void>, i: 0, e: 0 };
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = h.i++;
    if (!(k in h.slots)) h.slots[k] = typeof init === "function" ? (init as () => unknown)() : init;
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useEffect: (fn: () => (() => void) | void, deps?: unknown[]) => {
    const k = h.e++; const prev = h.effects[k];
    if (prev && deps && prev.deps && deps.every((d, j) => Object.is(d, prev.deps![j]))) return;
    h.due.push(() => { if (prev?.cleanup) prev.cleanup(); h.effects[k] = { deps, cleanup: fn() }; });
  },
  useCallback: (f: unknown) => f,
  useMemo: (f: () => unknown) => f(),
  useContext: () => null,
  useTransition: () => [false, (f: () => void) => f()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), forbidden: () => undefined, notFound: () => undefined }));
const api = vi.fn();
vi.mock("@/ui/api", () => ({ api: (...a: unknown[]) => api(...a), rid: () => crypto.randomUUID() }));
const { IndependentReviewForm } = await import("@/ui/IndependentReviewForm");

const PROJECT = "11111111-1111-4111-8111-111111111111";
const props = { projectId: PROJECT, kind: "revision" as const, subjectId: "22222222-2222-4222-8222-222222222222", subjectSha: "a".repeat(64), reviews: [], canRecord: true, teamCase: "one" as const, fullSeparation: false, decided: false, otherNeeded: false };

/** One render of the form, then the effects it scheduled. */
function render(): ReactElement { h.i = 0; h.e = 0; h.due = []; const out = IndependentReviewForm(props); for (const f of h.due) f(); return out; }
function unmount() { for (const x of h.effects) if (x?.cleanup) x.cleanup(); h.effects = []; }
/** Every host element of the tree, depth first. Component elements are not expanded. */
function elements(n: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(n)) return n.flatMap(elements);
  if (!n || typeof n !== "object" || !("props" in n)) return [];
  const el = n as ReactElement<Record<string, unknown>>;
  return [el, ...elements(el.props.children as ReactNode)];
}
const text = (n: ReactNode): string => Array.isArray(n) ? n.map(text).join("") : typeof n === "string" || typeof n === "number" ? String(n)
  : n && typeof n === "object" && "props" in n ? text((n as ReactElement<{ children?: ReactNode }>).props.children) : "";
const alertText = (tree: ReactElement) => text(elements(tree).find((e) => e.props.role === "alert")?.props.children as ReactNode);
/** The report as the form holds it: the one state slot with a report state. */
const report = () => h.slots.find((s): s is { state: string } => !!s && typeof s === "object" && "state" in s && ["none", "uploading", "bound"].includes((s as { state: string }).state));
const recordButton = (tree: ReactElement) => elements(tree).find((e) => e.type === "button" && text(e.props.children as ReactNode).startsWith("Record the independent review"))!;
const statusText = (tree: ReactElement) => text(elements(tree).find((e) => e.props.role === "status")?.props.children as ReactNode);
/** Pick a file in the report input. Wait until the handler shows its result, then until the area is no longer busy. */
async function pick(bytes: string): Promise<{ value: string }> {
  const box = { value: "report.txt", files: [new File([bytes], "report.txt", { type: "text/plain" })] };
  const input = elements(render()).find((e) => e.type === "input" && e.props.type === "file")!;
  (input.props.onChange as (e: unknown) => void)({ target: box });
  await vi.waitFor(() => { const t = render(); expect(alertText(t) + statusText(t)).not.toBe(""); });
  await vi.waitFor(() => expect(elements(render()).find((e) => e.type === "input" && e.props.type === "file")!.props.disabled).toBe(false));
  return box;
}

beforeEach(() => {
  h.slots = []; h.effects = []; api.mockReset();
  // the action hook reads these browser globals when it begins and settles an action
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } });
  vi.stubGlobal("HTMLElement", class {});
  // nothing may be put to storage: the stage answer has no upload URL
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no upload expected"); }));
});
afterEach(() => { unmount(); vi.unstubAllGlobals(); });

describe("a file already bound by another upload is refused by the form (REQ-TEAM-05; L-b)", () => {
  it("already_bound with upload_id null: the report stays none, the alert asks for a new file, nothing is uploaded or bound", async () => {
    api.mockResolvedValueOnce({ ok: true, status: 200, data: { status: "already_bound", project_id: PROJECT, sha256: "b".repeat(64), upload_id: null } });
    await pick("synthetic report bound by another member\n");
    expect(api).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0][0]).toBe(`/api/v1/projects/${PROJECT}/attachments`);
    expect(fetch).not.toHaveBeenCalled();
    expect(report()).toEqual({ state: "none" });
    const tree = render();
    expect(alertText(tree)).toBe("Report not attached: this exact file is already in the project, and you did not upload it. Attach the report as a new file (for example with its date in it).");
    expect(elements(tree).some((e) => e.type === "small" && text(e.props.children as ReactNode).startsWith("bound"))).toBe(false);
    expect(recordButton(tree).props.disabled).toBe(true);
  });
  it("already_bound with the person's own upload id: the report is bound to that upload and no alert shows", async () => {
    const own = "33333333-3333-4333-8333-333333333333";
    api.mockResolvedValueOnce({ ok: true, status: 200, data: { status: "already_bound", project_id: PROJECT, sha256: "b".repeat(64), upload_id: own } });
    expect((await pick("synthetic report bound by the approver\n")).value).toBe("report.txt");
    expect(api).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(report()).toMatchObject({ state: "bound", uploadId: own });
    const tree = render();
    expect(alertText(tree)).toBe("");
    expect(statusText(tree)).toBe("Report already in this project and verified; this review uses it.");
  });
  it("the session ended: the alert says to choose the file again, and the input is empty, so the same file gives a change", async () => {
    api.mockResolvedValueOnce({ ok: false, status: 401, data: { error: "UNAUTHENTICATED", message: "session ended; sign in again" } });
    const box = await pick("synthetic report\n");
    expect(alertText(render())).toContain("Report not attached: Session ended; sign in again in another tab, then choose the file again. What you typed stays here."); expect(alertText(render())).not.toContain("press the button");
    expect(box.value).toBe(""); expect(report()).toEqual({ state: "none" });
  });
  const staged = () => {
    api.mockResolvedValueOnce({ ok: true, status: 200, data: { status: "staged", upload_id: "u1", upload_url: "https://storage.example.test/u1", mime: "text/plain" } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
  };
  it("the session ended at the bind step: the alert says to choose the file again", async () => {
    staged(); api.mockResolvedValueOnce({ ok: false, status: 401, data: { error: "UNAUTHENTICATED", message: "session ended; sign in again" } });
    expect((await pick("synthetic report\n")).value).toBe(""); expect(alertText(render())).toContain("then choose the file again.");
  });
  it("a normal upload keeps its file in the input; after the review is recorded the input is a new, empty one", async () => {
    staged(); api.mockResolvedValueOnce({ ok: true, status: 200, data: {} });
    expect((await pick("synthetic report\n")).value).toBe("report.txt"); expect(report()).toMatchObject({ state: "bound", uploadId: "u1" });
    const key = () => elements(render()).find((e) => e.type === "input" && e.props.type === "file")!.key; const before = key();
    api.mockResolvedValueOnce({ ok: true, status: 201, data: {} }); (recordButton(render()).props.onClick as () => void)();
    await vi.waitFor(() => expect(statusText(render())).toBe("Independent review recorded.")); expect(key()).not.toBe(before); expect(report()).toEqual({ state: "none" });
  });
});
