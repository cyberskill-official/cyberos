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
const LAST = "cyberos:last-sign-out";
/** The keys of the store without the value of the last sign-out, which stays. */
const keys = () => [...store.keys()].filter((k) => k !== LAST);
let win: ReturnType<typeof events>, doc: ReturnType<typeof events>, reload: ReturnType<typeof vi.fn>;
beforeEach(() => {
  open = new Set(); words = []; store = new Map(); win = events();
  vi.spyOn(performance, "now").mockReturnValue(0);   // each page asked the server now
  vi.stubGlobal("BroadcastChannel", FakeChannel); reload = vi.fn(); doc = Object.assign(events(), { documentElement: { style: {} } });
  vi.stubGlobal("window", Object.assign(win, { location: { reload } })); vi.stubGlobal("document", doc);
  vi.stubGlobal("localStorage", { get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
/** A tab with a page of this person; `acts` holds the persons whose sign-out it heard. */
async function tab(person: string | null, holds = false) {
  vi.resetModules(); const m = await import("@/ui/signedOut"); const acts: string[] = [];
  m.hearSignOuts(person, (id) => { acts.push(id); }, (id) => holds && id === person); return { m, acts };
}
const tabStore = (texts: Map<string, string>) => ({ get length() { return texts.size; }, key: (i: number) => [...texts.keys()][i] ?? null, getItem: (k: string) => texts.get(k) ?? null,
  setItem: (k: string, v: string) => { texts.set(k, v); }, removeItem: (k: string) => { texts.delete(k); } });
const settle = () => new Promise((r) => setTimeout(r));

describe("a sign-out is told to the other tabs", () => {
  it("the message holds only the id of the person; a load makes no mark; the mark holds no text and goes at the sign-out", async () => {
    const a = await tab(ONE), b = await tab(ONE);
    expect(store.size).toBe(0); a.m.ensureMark(ONE);
    expect([...store.keys()]).toEqual([`cyberos:signed-in:${ONE}`]); expect([...store.values()][0]).toMatch(/^[0-9a-f-]{36}$/);
    a.m.tellSignedOut(ONE); await settle();
    expect(words).toEqual([{ out: ONE }]); expect([...store.keys()]).toEqual([LAST]); expect(store.get(LAST)).toMatch(/^\d{13} [0-9a-f-]{36}$/);   // the time and a random part, no person
    expect(b.acts).toEqual([ONE]);
    expect(a.acts).toEqual([]);   // the tab that signed out leaves the page itself
  });
  it("a page of another person hears it, and a page of another person with text stays", async () => {
    const a = await tab(ONE), b = await tab(TWO); b.m.ensureMark(TWO);
    a.m.tellSignedOut(ONE); await settle();
    expect(b.acts).toEqual([ONE]); expect(reload).not.toHaveBeenCalled();
  });
  it("with no BroadcastChannel, the storage event tells it", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const b = await tab(ONE);
    win.fire("storage", { key: `cyberos:signed-in:${ONE}`, newValue: "x" }); win.fire("storage", { key: "other", newValue: null }); expect(b.acts).toEqual([]);
    win.fire("storage", { key: `cyberos:signed-in:${ONE}`, newValue: null });
    expect(b.acts).toEqual([ONE]);
  });
  it("a tab that heard nothing learns it when it wakes", async () => {
    const b = await tab(ONE); win.fire("pageshow"); store.set(`cyberos:signed-in:${ONE}`, "other tab"); win.fire("pageshow"); expect(b.acts).toEqual([]);   // a page with no text
    b.m.ensureMark(ONE); win.fire("pageshow"); expect(b.acts).toEqual([]);
    store.set(`cyberos:signed-in:${ONE}`, "new"); win.fire("pageshow"); win.fire("pageshow");
    expect(b.acts).toEqual([ONE]);
    store.set(`cyberos:signed-in:${ONE}`, "third"); doc.fire("visibilitychange"); expect(b.acts).toHaveLength(2);
    store.set(`cyberos:signed-in:${ONE}`, "fourth"); doc.fire("resume"); expect(b.acts).toHaveLength(3);
  });
  it("a page that heard nothing of a sign-out makes no new mark, and learns it at the next wake", async () => {
    const b = await tab(ONE); const mark = b.m.ensureMark(ONE); expect(b.m.ensureMark(ONE)).toBe(mark);
    store.clear(); expect(b.m.ensureMark(ONE)).toBeNull(); expect(store.size).toBe(0);
    win.fire("pageshow"); expect(b.acts).toEqual([ONE]);
  });
  it("after its own sign-out a page makes no mark, also when it had none before", async () => {
    const a = await tab(ONE); a.m.tellSignedOut(ONE); store.delete(LAST); expect(a.m.ensureMark(ONE)).toBeNull(); expect(keys()).toEqual([]);   // also when the browser did not take the value
  });
  it("the page of the sign-out itself acts only when the browser shows it again", async () => {
    const a = await tab(ONE); a.m.tellSignedOut(ONE);
    doc.fire("visibilitychange"); expect(a.acts).toEqual([]);
    const b = await tab(ONE); b.m.tellSignedOut(ONE); win.fire("pageshow", { persisted: true }); expect(b.acts).toEqual([ONE]);
  });
});

describe("a page with no mark that heard nothing of a sign-out", () => {
  const MARK = `cyberos:signed-in:${ONE}`; const field = () => ({ value: "", defaultValue: "", isConnected: true, matches: () => true, closest: (q: string) => q === "main" ? {} : null });
  /** The frame of a page with its text, in a tab with its own store. */
  const frame = async (person: string) => {
    const texts = new Map<string, string>(); vi.stubGlobal("sessionStorage", tabStore(texts)); vi.resetModules();
    const { keptText, ownText, unsavedKey } = await import("@/ui/keptText"); const m = await import("@/ui/signedOut"); ownText(person); return { m, texts, keptText, key: unsavedKey(person, "d1") };
  };
  /** The sign-out in another tab, whose message and storage event this page never gets. */
  const lostSignOut = async (person: string, changed = false) => { const mine = [...open]; for (const c of mine) open.delete(c); (await tab(null)).m.tellSignedOut(person, changed); await settle(); for (const c of mine) open.add(c); };
  const WAKES = [["pageshow", () => win.fire("pageshow")], ["the Back button", () => win.fire("pageshow", { persisted: true })], ["visibilitychange", () => doc.fire("visibilitychange")], ["resume", () => doc.fire("resume")]] as const;
  it("loads again at each kind of wake, and not without a sign-out", async () => {
    for (const [name, wake] of WAKES) {
      win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win); doc = Object.assign(events(), { documentElement: { style: {} } }); vi.stubGlobal("document", doc); reload.mockClear();
      await frame(ONE); wake(); expect(reload, name).not.toHaveBeenCalled(); await lostSignOut(ONE); wake(); expect(reload, name).toHaveBeenCalled();
    }
  });
  it("keeps no text and makes no mark when the person types first, in the draft and in a field; then the wake loads it again", async () => {
    const p = await frame(ONE); await lostSignOut(ONE); const before = [...store];
    p.keptText.set(p.key, "late"); doc.fire("input", { target: field() }); expect([...store]).toEqual(before); expect(p.texts.size).toBe(0);
    win.fire("pageshow"); expect(reload).toHaveBeenCalledTimes(1);
  });
  it("does not take the mark of a new sign-in as its own, and the texts and marks of another person stay", async () => {
    for (const next of [ONE, TWO]) {
      const p = await frame(ONE); await lostSignOut(ONE); reload.mockClear();
      const now = await tab(next); now.m.ensureMark(next); now.m.noteText(next, "tab-n"); const before = [...store];
      p.keptText.set(p.key, "late"); expect(p.texts.size).toBe(0); win.fire("pageshow"); expect(reload).toHaveBeenCalled(); expect([...store]).toEqual(before);
      win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win); store.clear();
    }
  });
  it("a wake after a new sign-in of the same person: one load, and the page keeps nothing under the new mark", async () => {
    const p = await frame(ONE); await lostSignOut(ONE); (await tab(ONE)).m.ensureMark(ONE); const before = [...store]; win.fire("pageshow"); expect(reload).toHaveBeenCalledTimes(1);
    p.keptText.set(p.key, "late"); expect(p.texts.size).toBe(0); expect([...store]).toEqual(before);
  });
  it("takes the storage event of the value when the message is lost; the message comes first when there is one, and says why", async () => {
    const p = await frame(ONE); await lostSignOut(ONE); win.fire("storage", { key: LAST, newValue: "x" }); await new Promise((r) => setTimeout(r, p.m.ASK_MS + 50)); expect(reload).toHaveBeenCalledTimes(1); expect(p.texts.size).toBe(0);
    open.clear(); reload.mockClear(); win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win); const q = await frame(ONE);
    store.set(LAST, "changed"); win.fire("storage", { key: LAST, newValue: "changed" }); await new Promise((r) => setTimeout(r, 50)); new FakeChannel().postMessage({ out: ONE, changed: true });   // the event comes before the message
    await new Promise((r) => setTimeout(r, q.m.ASK_MS + 50)); expect(reload).toHaveBeenCalledTimes(1); expect([...q.texts]).toEqual([["cyberos-account-changed", "1"]]);
  });
  it("with no BroadcastChannel, the storage event of the value loads it again", async () => {
    vi.stubGlobal("BroadcastChannel", undefined); await frame(ONE); (await tab(null)).m.tellSignedOut(ONE); win.fire("storage", { key: LAST, newValue: "x" }); await new Promise((r) => setTimeout(r, 250)); expect(reload).toHaveBeenCalledTimes(1);
  });
  it("a page with a mark acts on the storage event when the message is lost", async () => {
    const p = await frame(ONE); p.keptText.set(p.key, "mine"); await lostSignOut(ONE); win.fire("storage", { key: LAST, newValue: "x" }); await new Promise((r) => setTimeout(r, p.m.ASK_MS + 50));
    expect(reload).toHaveBeenCalledTimes(1); expect(p.texts.size).toBe(0);
  });
  it("a sign-out of another person: a page with text stays and keeps it", async () => {
    const q = await frame(ONE); q.keptText.set(q.key, "mine"); (await tab(null)).m.tellSignedOut(TWO); await settle(); win.fire("storage", { key: LAST, newValue: "x" }); await new Promise((r) => setTimeout(r, q.m.ASK_MS + 50)); win.fire("pageshow");
    expect(q.keptText.get(q.key)).toBe("mine"); expect(reload).not.toHaveBeenCalled(); store.clear(); open.clear(); reload.mockClear(); win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win);
    const p = await frame(ONE); p.keptText.set(p.key, "mine"); await lostSignOut(TWO); win.fire("pageshow"); expect(p.keptText.get(p.key)).toBe("mine"); expect(reload).not.toHaveBeenCalled();
  });
  it("a sign-out of another person: the next page of the same document loads again at most one time, and the kept text is there after the load", async () => {
    const p = await frame(ONE); p.keptText.set(p.key, "mine"); (await tab(null)).m.tellSignedOut(TWO); await settle();
    p.m.hearSignOuts(ONE, () => undefined, () => false); expect(reload).toHaveBeenCalledTimes(1);
    vi.resetModules(); const { keptText, ownText } = await import("@/ui/keptText"); ownText(ONE); expect(reload).toHaveBeenCalledTimes(1); expect(keptText.get(p.key)).toBe("mine");
  });
  it("a sign-out of another person: a page with no mark loads again one time, also when it missed its own sign-out before", async () => {
    for (const before of [false, true]) {
      const p = await frame(ONE); if (before) await lostSignOut(ONE); (await tab(null)).m.tellSignedOut(TWO); await settle(); expect(reload).toHaveBeenCalledTimes(1); win.fire("storage", { key: LAST, newValue: "x" }); await new Promise((r) => setTimeout(r, p.m.ASK_MS + 50));
      expect(reload).toHaveBeenCalledTimes(1); p.keptText.set(p.key, "late"); expect(p.texts.size).toBe(0); open.clear(); reload.mockClear(); win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win);
    }
  });
  it("a sign-out of another person: a page whose first text came in the wait stays, and keeps none of it; for its own person it loads again; with no channel too", async () => {
    for (const channel of [true, false]) for (const who of [TWO, ONE]) for (const order of ["event first", "word first"]) {
      if (!channel) vi.stubGlobal("BroadcastChannel", undefined); store.clear(); const p = await frame(ONE); const name = `${channel} ${who === ONE ? "own" : "other"} ${order}`;
      store.set(LAST, "changed"); const event = () => { win.fire("storage", { key: LAST, newValue: "changed" }); }, word = () => { if (channel) new FakeChannel().postMessage({ out: who }); else win.fire("storage", { key: `cyberos:signed-in:${who}`, newValue: null }); };
      const f = field(); doc.fire("input", { target: f }); f.value = "typed"; expect(p.m.pageHolds(ONE)).toBe(true);
      if (order === "event first") { event(); word(); } else { word(); await settle(); event(); }
      await new Promise((r) => setTimeout(r, p.m.ASK_MS + 50)); expect(reload.mock.calls.length, name).toBe(who === ONE ? 1 : 0); expect(p.texts.size).toBe(0); expect(store.has(MARK)).toBe(false);
      if (who === TWO) { win.fire("pageshow"); expect(reload, name).toHaveBeenCalledTimes(1); }   // the next wake decides
      open.clear(); reload.mockClear(); win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win); doc = Object.assign(events(), { documentElement: { style: {} } }); vi.stubGlobal("document", doc);
    }
  });
  it("a page that started after a sign-out, and that the server made before it, loads again one time and keeps nothing", async () => {
    const now = Date.now(); store.set(LAST, `${now - 1_000} a`);
    vi.spyOn(performance, "now").mockReturnValue(500); let p = await frame(ONE); expect(reload).not.toHaveBeenCalled(); p.keptText.set(p.key, "mine"); expect(p.keptText.get(p.key)).toBe("mine"); store.delete(MARK);   // older than the page
    vi.spyOn(performance, "now").mockReturnValue(5_000); p = await frame(ONE); expect(reload).toHaveBeenCalledTimes(1); p.keptText.set(p.key, "late"); expect(p.texts.size).toBe(0); expect(store.has(MARK)).toBe(false);
  });
  it("a time in the future: one load and no kept text before it, then as usual; also when the browser does not say how the page came", async () => {
    store.set(LAST, `${Date.now() + 3_600_000} a`); const type = vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: "navigate" } as unknown as PerformanceEntry]);
    let p = await frame(ONE); expect(reload).toHaveBeenCalledTimes(1); p.keptText.set(p.key, "late"); expect(p.texts.size).toBe(0);
    for (const entries of [[{ type: "reload" }], []]) { type.mockReturnValue(entries as unknown as PerformanceEntry[]); store.delete(MARK); win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win); reload.mockClear();
    p = await frame(ONE); win.fire("pageshow"); p.keptText.set(p.key, "mine"); expect(p.keptText.get(p.key)).toBe("mine"); expect(reload).not.toHaveBeenCalled(); }
  });
  it("a browser whose store cannot be read or written keeps no text, and the message still tells the sign-out", async () => {
    const refuse = () => { throw new Error("no store"); };
    for (const store2 of [{ getItem: refuse, setItem: refuse, removeItem: refuse, key: refuse, length: 0 }, { getItem: () => null, setItem: refuse, removeItem: () => undefined, key: () => null, length: 0 }]) {
      vi.stubGlobal("localStorage", store2); const p = await frame(ONE); reload.mockClear(); p.texts.set(p.key, " tab\nold"); expect(p.keptText.get(p.key)).toBeNull();
      p.keptText.set(p.key, "first"); expect(p.texts.size).toBe(0); win.fire("pageshow"); expect(reload).not.toHaveBeenCalled();
      (await tab(null)).m.tellSignedOut(ONE); await settle(); expect(reload).toHaveBeenCalledTimes(1); open.clear(); win = Object.assign(events(), { location: { reload } }); vi.stubGlobal("window", win);
    }
  });
  it("a store that cannot be read: a sign-out of another person leaves the page, and the text in its fields", async () => {
    const refuse = () => { throw new Error("no store"); }; vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse, removeItem: refuse, key: refuse, length: 0 });
    const p = await frame(ONE); const f = field(); doc.fire("input", { target: f }); f.value = "typed"; expect(p.m.pageHolds(ONE)).toBe(true); (await tab(null)).m.tellSignedOut(TWO); await settle(); expect(reload).not.toHaveBeenCalled();
  });
  it("the sign-out writes the value first, then removes the marks, then sends the message; a full store takes the value after the marks", async () => {
    const a = await tab(ONE); a.m.ensureMark(ONE); a.m.noteText(ONE, "tab-x"); const order: string[] = []; const real = localStorage; let full = false;
    vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k), setItem: (k: string, v: string) => { if (full && store.size > 0) throw new Error("full"); order.push(k); real.setItem(k, v); }, removeItem: (k: string) => { order.push(`-${k}`); real.removeItem(k); } });
    const post = vi.spyOn(FakeChannel.prototype, "postMessage").mockImplementation(() => { order.push("message"); });
    a.m.tellSignedOut(ONE); expect(order).toEqual([LAST, `-${MARK}`, `-cyberos:holds-text:${ONE}:tab-x`, "message"]); post.mockRestore();
    store.clear(); store.set(MARK, "m"); full = true; a.m.tellSignedOut(ONE); expect([...store.keys()]).toEqual([LAST]);
  });
  it("a page that comes back after the sign-in screen of the same document loads again when somebody signed out meanwhile, heard or not, also with a mark of now", async () => {
    for (const heard of [true, false]) for (const mark of [false, true]) {
      const { m } = await tab(ONE); const leave = m.hearSignOuts(null, () => undefined, () => false); m.hearSignOuts(ONE, () => undefined, () => false)(); expect(reload).not.toHaveBeenCalled();
      if (heard) { (await tab(null)).m.tellSignedOut(ONE); await settle(); } else await lostSignOut(ONE);
      leave(); reload.mockClear(); if (mark) store.set(MARK, "new"); const before = [...store];
      m.hearSignOuts(ONE, () => undefined, () => false); expect(reload).toHaveBeenCalledTimes(1); expect(m.ensureMark(ONE)).toBeNull(); expect([...store]).toEqual(before);
      open.clear(); store.clear(); reload.mockClear();
    }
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
  it("unknown when no tab answers and a tab left the mark that it keeps text; the sign-out removes the mark", async () => {
    const a = await tab(ONE); a.m.noteText(ONE, "tab-x");
    expect(await a.m.askOtherTabs(ONE)).toBe("unknown"); expect(await a.m.askOtherTabs(TWO)).toBe("no");
    a.m.unnoteText(ONE, "tab-x"); expect(await a.m.askOtherTabs(ONE)).toBe("no");
    a.m.noteText(ONE, "tab-x"); a.m.noteText(TWO, "tab-y"); a.m.tellSignedOut(ONE);
    expect(keys()).toEqual([`cyberos:holds-text:${TWO}:tab-y`]);
  });
  it("unknown when the browser has no BroadcastChannel", async () => {
    const a = await tab(ONE); vi.stubGlobal("BroadcastChannel", undefined);
    expect(await a.m.askOtherTabs(ONE)).toBe("unknown");
  });
});

describe("the mark and the kept text", () => {
  const own = () => { const texts = new Map<string, string>(); vi.stubGlobal("sessionStorage", tabStore(texts)); return texts; };
  it("the mark that a tab keeps text holds no text, and goes when the tab keeps no more", async () => {
    const texts = own(); await tab(ONE); const { keptText, unsavedKey } = await import("@/ui/keptText"); const a = unsavedKey(ONE, "d1"), b = unsavedKey(ONE, "d2");
    const marks = () => [...store].filter(([k]) => k.startsWith("cyberos:holds-text:"));
    keptText.set(a, "first"); keptText.set(b, "second"); expect(marks()).toHaveLength(1);
    expect(marks()[0][0]).toMatch(new RegExp(`^cyberos:holds-text:${ONE}:[0-9a-f-]{36}$`)); expect(marks()[0][1]).toBe("1");
    vi.resetModules(); const again = (await import("@/ui/keptText")).keptText;   // the tab loads another page
    again.set(a, "third"); expect(marks()).toHaveLength(1); expect(again.get(b)).toBe("second");
    again.del(a); expect(marks()).toHaveLength(1); again.del(b); expect(marks()).toHaveLength(0);
    again.set(a, "fourth"); again.keepOnly(TWO); expect(marks()).toHaveLength(0); expect(texts.size).toBe(0);
  });
  it("the frame keeps only the text of its person, and a sign-out deletes the text and loads the page again", async () => {
    const texts = own(); vi.resetModules(); const { keptText, ownText, unsavedKey } = await import("@/ui/keptText"); const signed = await import("@/ui/signedOut");
    signed.ensureMark(ONE); signed.ensureMark(TWO);
    keptText.set(unsavedKey(ONE, "d1"), "first"); keptText.set(unsavedKey(TWO, "d1"), "other");
    ownText(ONE); expect([...texts.keys()]).toEqual([unsavedKey(ONE, "d1")]);
    const b = await tab(TWO); b.m.tellSignedOut(TWO); await settle(); expect(reload).not.toHaveBeenCalled(); expect(texts.size).toBe(1);
    b.m.tellSignedOut(ONE); await settle(); expect(texts.size).toBe(0); expect(reload).toHaveBeenCalledTimes(1);
  });
  it("the sign-in screen hears a sign-out too: it deletes the text and does not load again", async () => {
    const texts = own(); vi.resetModules(); const { keptText, ownText, unsavedKey } = await import("@/ui/keptText"); (await import("@/ui/signedOut")).ensureMark(ONE);
    keptText.set(unsavedKey(ONE, "d1"), "first"); ownText(); expect(texts.size).toBe(1);
    const b = await tab(null); b.m.tellSignedOut(ONE); await settle(); expect(texts.size).toBe(0); expect(reload).not.toHaveBeenCalled();
  });
  it("a page of another person in the same document loads again, and deletes nothing", async () => {
    const texts = own(); vi.resetModules(); const { keptText, ownText, unsavedKey } = await import("@/ui/keptText"); (await import("@/ui/signedOut")).ensureMark(TWO);
    ownText(TWO)(); keptText.set(unsavedKey(TWO, "d1"), "first"); ownText(TWO)(); expect(reload).not.toHaveBeenCalled();
    ownText(ONE); expect(reload).toHaveBeenCalledTimes(1); expect([...texts.keys()]).toEqual([unsavedKey(TWO, "d1"), "cyberos-account-changed"]);
  });
  it("another account is signed in now: the word says so, and the other page of the person brings the line; the sign-in screen takes the mark away", async () => {
    const texts = own(); vi.resetModules(); const { ownText } = await import("@/ui/keptText"); ownText(ONE);
    const b = await tab(TWO); b.m.tellSignedOut(ONE, true); win.fire("storage", { key: `cyberos:signed-in:${ONE}`, newValue: null }); await settle();
    expect(words).toEqual([{ out: ONE, changed: true }]); expect(reload).toHaveBeenCalledTimes(1); expect([...texts]).toEqual([["cyberos-account-changed", "1"]]);
    vi.resetModules(); (await import("@/ui/keptText")).ownText(); expect(texts.size).toBe(0);
  });
  it("the mark that this tab keeps text comes back when a copied tab takes it away, and at a load; not without text", async () => {
    own(); vi.resetModules(); const { keptText, ownText, unsavedKey } = await import("@/ui/keptText"); (await import("@/ui/signedOut")).ensureMark(ONE);
    const k = unsavedKey(ONE, "d1"); keptText.set(k, "first"); const mark = [...store.keys()].find((x) => x.startsWith("cyberos:holds-text:"))!;
    const stop = ownText(ONE); store.delete(mark); win.fire("storage", { key: mark, newValue: null }); expect(store.has(mark)).toBe(true);
    stop(); store.delete(mark); ownText(ONE); expect(store.has(mark)).toBe(true);
    keptText.del(k); win.fire("storage", { key: mark, newValue: null }); expect(store.has(mark)).toBe(false);
  });
  it("a field whose text was sent does not count, until the person types again", async () => {
    own(); vi.resetModules(); const { ownText, textSent } = await import("@/ui/keptText"); const { pageHolds } = await import("@/ui/signedOut"); ownText(ONE);
    const type = (value: string) => { const f = { value: "", defaultValue: "", isConnected: true, matches: () => true, closest: (q: string) => q === "main" ? {} : null }; doc.fire("input", { target: f }); f.value = value; return f; };
    for (const [value, body] of [["1.2.3", { version: "1.2.3" }], ["10.50", { cap: 10.5 }], [" a \n\nb", { tasks: [{ lines: ["a", "b"] }] }], ["C-1, C-2", { codes: ["C-1", "C-2"] }]] as const) {
      const f = type(value); expect(pageHolds(ONE)).toBe(true); textSent({ other: "x" }); expect(pageHolds(ONE)).toBe(true); textSent(body); expect(pageHolds(ONE)).toBe(false);
      f.value = `${value} more`; expect(pageHolds(ONE)).toBe(true); f.isConnected = false;
    }
  });
  it("each kind of text field counts, a password too; no other control does", async () => {
    const { TYPED } = await import("@/ui/keptText"); expect(TYPED.split(", ")).toEqual(["textarea", "input:not([type])", ...["text", "url", "email", "tel", "number", "password"].map((t) => `input[type=${t}]`)]);
  });
  it("text that is typed in a field of the page counts, until the field is empty, as before, or gone", async () => {
    own(); vi.resetModules(); const { ownText } = await import("@/ui/keptText"); const { pageHolds } = await import("@/ui/signedOut"); ownText(ONE);
    const field = (o: { text?: boolean; main?: boolean; holder?: boolean } = {}) => ({ value: "", defaultValue: "before", isConnected: true, matches: () => o.text ?? true,
      closest: (q: string) => (q === "main" ? o.main ?? true : o.holder ?? false) ? {} : null });
    for (const o of [{ text: false }, { main: false }, { holder: true }]) { const f = field(o); f.value = "x"; doc.fire("input", { target: f }); expect(pageHolds(ONE)).toBe(false); }
    expect(store.size).toBe(0);
    const f = field(); doc.fire("input", { target: f }); expect(pageHolds(ONE)).toBe(false); expect([...store.keys()]).toEqual([`cyberos:signed-in:${ONE}`]);   // typing makes the mark
    f.value = "typed"; expect(pageHolds(ONE)).toBe(true); expect(pageHolds(TWO)).toBe(false);
    f.value = "before"; expect(pageHolds(ONE)).toBe(false); f.value = "typed"; f.isConnected = false; expect(pageHolds(ONE)).toBe(false);
  });
  it("text from before a sign-out is not shown after a new sign-in; text written after the sign-in is", async () => {
    const texts = own();
    const a = await tab(ONE); const { keptText, unsavedKey } = await import("@/ui/keptText"); const before = unsavedKey(ONE, "d1"), after = unsavedKey(ONE, "d2");
    keptText.set(before, "first"); expect(keptText.get(before)).toBe("first");
    a.m.tellSignedOut(ONE);
    keptText.set(after, "late"); expect(texts.has(after)).toBe(false);   // a page that is still open after the sign-out keeps nothing
    const sleeping = new Map(texts);   // a tab that heard nothing still has the text in its store
    vi.resetModules(); const next = await import("@/ui/signedOut"); next.hearSignOuts(ONE, () => undefined, () => false); next.ensureMark(ONE);   // the next sign-in, and a text in another tab
    expect(keptText.any(ONE)).toBe(false); expect(texts.size).toBe(0);
    const now = (await import("@/ui/keptText")).keptText; now.set(after, "second"); expect(now.get(after)).toBe("second");
    for (const [k, v] of sleeping) texts.set(k, v);
    expect(now.get(before)).toBeNull(); expect(now.get(after)).toBe("second"); expect(keys()).toHaveLength(2);   // the mark of the person, and the one of the tab that keeps text
  });
});
