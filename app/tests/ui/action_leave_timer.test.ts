// REC-AUDIT-006 UI-4, review round 1 L-b: the shared action hook itself, run with fake timers. A success with `leaves` keeps the
// area busy until the component leaves the screen; after LEAVE_MS the triggers are enabled again; when the component leaves the
// screen first, its timer is cleared. The suite has no DOM, so a small hook runner below stands in for React: useState keeps one
// slot per call, useEffect runs after each render when its dependencies change, and unmount runs every cleanup.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
const { useAction, LEAVE_MS } = await import("@/ui/announce");

/** One render of the hook, then the effects it scheduled. */
function render() { h.i = 0; h.e = 0; h.due = []; const out = useAction(); for (const f of h.due) f(); return out; }
function unmount() { for (const x of h.effects) if (x?.cleanup) x.cleanup(); h.effects = []; }

beforeEach(() => {
  h.slots = []; h.effects = [];
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  // the hook reads these browser globals when it begins and settles an action
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } });
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: "d1" }), { status: 201 })));
});
afterEach(() => { unmount(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("an action that navigates on success stays busy until it leaves the screen (UI-4, L-b)", () => {
  it("busy stays true after the success, still true just before LEAVE_MS, and false at LEAVE_MS", async () => {
    expect(render().busy).toBe(false);
    const r = await render().run({ url: "/api/v1/projects/p1/drafts", body: { title: "D" } }, "Draft started.", { refresh: false, leaves: true });
    expect(r?.ok).toBe(true);
    expect(render().busy).toBe(true);
    vi.advanceTimersByTime(LEAVE_MS - 1); expect(render().busy).toBe(true);
    vi.advanceTimersByTime(1); expect(render().busy).toBe(false);
  });
  it("a success without leaves is not held, and a refusal with leaves is not held either", async () => {
    await render().run({ url: "/api/v1/x", body: {} }, "Done.", { refresh: false });
    expect(render().busy).toBe(false);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: "UNPROCESSABLE", message: "no" }), { status: 422 }));
    await render().run({ url: "/api/v1/y", body: {} }, "Done.", { refresh: false, leaves: true });
    expect(render().busy).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("when the component leaves the screen first, the timer is cleared", async () => {
    render();
    await render().run({ url: "/api/v1/projects/p1/packages", body: { title: "P" } }, "Package made.", { refresh: false, leaves: true });
    expect(render().busy).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
