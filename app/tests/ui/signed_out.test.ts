// unsaved-text (REQ-J02-04): the word of a sign-out between the tabs of one browser (src/ui/signedOut.ts). Each tab here is a new copy
// of the module, on one stand-in for BroadcastChannel and one for localStorage. The run in real tabs is e2e/kept_text.smoke.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ONE = "11111111-1111-4111-8111-111111111111", TWO = "22222222-2222-4222-8222-222222222222";
let open: Set<FakeChannel>, words: unknown[], store: Map<string, string>;
class FakeChannel {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor() { open.add(this); }
  postMessage(data: unknown) { words.push(data); for (const c of [...open]) if (c !== this) queueMicrotask(() => c.onmessage?.({ data })); }
  close() { open.delete(this); this.onmessage = null; }
}
const events = () => { const l: Array<[string, (e: unknown) => void]> = []; return {
  addEventListener: (t: string, f: (e: unknown) => void) => { l.push([t, f]); }, removeEventListener: () => undefined, fire: (t: string, e: unknown = {}) => { for (const [n, f] of [...l]) if (n === t) f(e); } }; };
let win: ReturnType<typeof events>;
beforeEach(() => {
  open = new Set(); words = []; store = new Map(); win = events();
  vi.stubGlobal("BroadcastChannel", FakeChannel); vi.stubGlobal("window", win); vi.stubGlobal("document", events());
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
});
afterEach(() => { vi.unstubAllGlobals(); });
/** A tab with a page of this person; `acts` holds the persons whose sign-out it heard. */
async function tab(person: string | null, holds = false) {
  vi.resetModules(); const m = await import("@/ui/signedOut"); const acts: string[] = [];
  m.hearSignOuts(person, (id) => { acts.push(id); }, (id) => holds && id === person); return { m, acts };
}
const settle = () => new Promise((r) => setTimeout(r));

describe("a sign-out is told to the other tabs", () => {
  it("the message holds only the id of the person, and the mark holds no text", async () => {
    const a = await tab(ONE), b = await tab(ONE);
    a.m.tellSignedOut(ONE); await settle();
    expect(words).toEqual([{ out: ONE }]); expect([...store.keys()]).toEqual([`cyberos:signed-out:${ONE}`]); expect([...store.values()][0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.acts).toEqual([ONE]); expect(b.m.signOuts()).toBe(1);
    expect(a.acts).toEqual([]);   // the tab that signed out leaves the page itself
  });
  it("a page of another person does not count it", async () => {
    const a = await tab(ONE), b = await tab(TWO);
    a.m.tellSignedOut(ONE); await settle();
    expect(b.m.signOuts()).toBe(0);
  });
  it("with no BroadcastChannel, the storage event tells it", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const b = await tab(ONE);
    win.fire("storage", { key: `cyberos:signed-out:${ONE}`, newValue: "x" }); win.fire("storage", { key: "other", newValue: "x" });
    expect(b.acts).toEqual([ONE]);
  });
  it("a tab that heard nothing learns it when it wakes", async () => {
    const b = await tab(ONE);
    win.fire("pageshow"); expect(b.acts).toEqual([]);
    store.set(`cyberos:signed-out:${ONE}`, "new"); win.fire("pageshow"); win.fire("pageshow");
    expect(b.acts).toEqual([ONE]);
  });
});

describe("the question to the other tabs", () => {
  it("yes when a tab of the person holds text, in its store or in its page; no otherwise", async () => {
    const a = await tab(ONE); expect(await a.m.askOtherTabs(ONE)).toBe("no");
    await tab(TWO, true); expect(await a.m.askOtherTabs(ONE)).toBe("no");
    const c = await tab(ONE); const stop = c.m.addTextHolder(() => true); expect(await a.m.askOtherTabs(ONE)).toBe("yes");
    stop(); expect(await a.m.askOtherTabs(ONE)).toBe("no");
    await tab(ONE, true); expect(await a.m.askOtherTabs(ONE)).toBe("yes");
  });
  it("unknown when the browser has no BroadcastChannel", async () => {
    const a = await tab(ONE); vi.stubGlobal("BroadcastChannel", undefined);
    expect(await a.m.askOtherTabs(ONE)).toBe("unknown");
  });
});
