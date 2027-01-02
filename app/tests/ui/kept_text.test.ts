// unsaved-text (REQ-J02-04; spec section 13): unsaved text is kept per person. The draft editor runs here with a stand-in for
// session storage. The suite has no DOM. A small hook runner stands in for React, as in independent_review_attach.test.ts: useState
// keeps one slot per call, and the effects run after each render. The browser run of the same rules is e2e/kept_text.smoke.spec.ts.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement, ReactNode } from "react";

type Effect = { deps: unknown[] | undefined };
const h = { slots: [] as unknown[], effects: [] as Effect[], due: [] as Array<() => void>, stops: [] as Array<() => void>, i: 0, e: 0 };
const effect = (fn: () => unknown, deps?: unknown[]) => {
  const k = h.e++; const prev = h.effects[k];
  if (prev && deps && prev.deps && deps.every((d, j) => Object.is(d, prev.deps![j]))) return;
  h.due.push(() => { h.effects[k] = { deps }; const stop = fn(); if (typeof stop === "function") h.stops.push(stop as () => void); });
};
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = h.i++;
    if (!(k in h.slots)) h.slots[k] = typeof init === "function" ? (init as () => unknown)() : init;
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useRef: (init: unknown) => { const k = h.i++; if (!(k in h.slots)) h.slots[k] = { current: init }; return h.slots[k]; },
  useEffect: effect, useLayoutEffect: effect,
  useCallback: (f: unknown) => f, useMemo: (f: () => unknown) => f(),
  useContext: () => ({ holds: false, setHolds: () => undefined, saved: false, setSaved: () => undefined }),
}));
vi.mock("@/ui/announce", () => ({
  useActionStatus: () => ({ begin: () => undefined, say: () => undefined, fail: () => undefined, region: null }), useIntentSend: () => send,
}));
const send = vi.fn(async (..._: unknown[]): Promise<unknown> => null);
const { SignOut, TEXT_HELD, TEXT_UNKNOWN } = await import("@/ui/SignOut");
const { keptText, unsavedKey } = await import("@/ui/keptText");
const { ACCOUNT_CHANGED, AccountChangedNote, openForOther } = await import("@/ui/accountChanged");
const { ASK_MS, hearSignOuts } = await import("@/ui/signedOut");
const { DraftEditor } = await import("@/app/projects/[projectId]/drafts/[draftId]/DraftEditor");

const ONE = "11111111-1111-4111-8111-111111111111", TWO = "22222222-2222-4222-8222-222222222222";
const DRAFT = "33333333-3333-4333-8333-333333333333";
let tab: Map<string, string>;   // the session storage of one tab
/** The screen leaves the page. */
const leave = () => { for (const stop of h.stops.splice(0)) stop(); };
beforeEach(() => {
  leave(); tab = new Map();
  const marks = new Map([[ONE, "mark-one"], [TWO, "mark-two"]].map(([p, m]) => [`cyberos:signed-in:${p}`, m]));
  vi.stubGlobal("localStorage", { get length() { return marks.size; }, key: (i: number) => [...marks.keys()][i] ?? null, getItem: (k: string) => marks.get(k) ?? null, setItem: (k: string, v: string) => { marks.set(k, v); }, removeItem: (k: string) => { marks.delete(k); } });
  vi.stubGlobal("sessionStorage", {
    get length() { return tab.size; }, key: (i: number) => [...tab.keys()][i] ?? null, getItem: (k: string) => tab.get(k) ?? null,
    setItem: (k: string, v: string) => { tab.set(k, v); }, removeItem: (k: string) => { tab.delete(k); },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });
/** A new page: the sign-out of the test before is over. */
beforeEach(() => { const none = { addEventListener: () => undefined, removeEventListener: () => undefined }; vi.stubGlobal("window", none); vi.stubGlobal("document", none); hearSignOuts(null, () => undefined, () => false)(); });

function elements(n: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(n)) return n.flatMap(elements);
  if (!n || typeof n !== "object" || !("props" in n)) return [];
  const el = n as ReactElement<Record<string, unknown>>;
  return [el, ...elements(el.props.children as ReactNode)];
}
/** One render of the editor for a person, then its effects. */
function render(person: string): ReactElement {
  h.i = 0; h.e = 0; h.due = [];
  const out = DraftEditor({ person, projectId: "p", draftId: DRAFT, initialVersion: 0, initialContent: {} } as Parameters<typeof DraftEditor>[0]) as ReactElement;
  for (const f of h.due) f();
  return out;
}
/** A new load of the draft page for a person: the page state is new, the tab's session storage is not. */
function open(person: string): ReactElement { leave(); h.slots = []; h.effects = []; render(person); return render(person); }
const button = (t: ReactElement, name: string) => elements(t).find((e) => e.type === "button" && e.props.children === name);
const box = (t: ReactElement) => elements(t).find((e) => e.type === "textarea")!;
const type = (t: ReactElement, value: string) => (box(t).props.onChange as (e: unknown) => void)({ target: { value } });
const everything = () => JSON.stringify([...tab]);

describe("unsaved text is kept per person", () => {
  it("the person gets the text back after a new sign-in", () => {
    type(open(ONE), "first text");
    const back = open(ONE);
    (button(back, "Restore it")!.props.onClick as () => void)();
    expect(box(render(ONE)).props.value).toBe("first text");
  });
  it("the editor offers and keeps only the text of its person", () => {
    type(open(ONE), "first text");
    const other = open(TWO);
    expect(button(other, "Restore it")).toBeUndefined();
    expect(box(other).props.value).toBe("{}");
    expect(everything()).not.toContain("first text");
  });
  it("a key that names no person is removed", () => {
    tab.set(`cyberos:draft:${DRAFT}:unsaved`, "no-person text");
    tab.set("cyberos:draft:another-draft:unsaved", "no-person text");
    expect(button(open(ONE), "Restore it")).toBeUndefined();
    expect(everything()).not.toContain("no-person text");
  });
  it("each draft of the person has its own key, and a key of another program stays", () => {
    type(open(ONE), "first text");
    const [key] = [...tab.keys()];
    tab.set(key.replace(DRAFT, "another-draft"), "mark-one\nsecond text"); tab.set("other", "x");
    open(ONE);
    expect(tab.size).toBe(3);
    open(TWO);
    expect([...tab.keys()]).toEqual(["other"]);
  });
});

describe("a save of a page that shows another account", () => {
  const refused = { ok: false, status: 403, data: { error: "FORBIDDEN", reason: "channel:person_changed", message: "[channel:person_changed] x" } };
  const save = async (t: ReactElement) => { (button(t, "Save")!.props.onClick as () => void)(); await new Promise((r) => setTimeout(r)); };
  beforeEach(() => { send.mockReset(); });
  it("the text stays in the box and the tab keeps no copy; a later save goes on as before", async () => {
    type(open(ONE), '{"a":1}');
    send.mockResolvedValue(refused); await save(render(ONE));
    expect(box(render(ONE)).props.value).toBe('{"a":1}'); expect(tab.size).toBe(0);
    type(render(ONE), '{"a":2}'); expect(tab.size).toBe(0);
    send.mockResolvedValue({ ok: true, status: 200, data: { status: "saved", version: 1 } }); await save(render(ONE));
    type(render(ONE), '{"a":3}'); expect(everything()).toContain("a");
  });
  it("the sentence says what to do, and the page is not read again", async () => {
    const { refusalSentence } = await import("@/ui/refusal"); const { pageStateMoved } = await import("@/ui/outcomes");
    expect(refusalSentence(refused)).toBe("The account that is signed in now is not the one that this page showed. If you typed text here that you want to keep, copy it. Open the page again and read the account before you go on. If you did not start this, close the page.");
    expect(pageStateMoved(refused)).toBe(false);
  });
});

describe("each write of a draft names the person of its page", () => {
  const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", ...p), "utf8");
  it("the sender puts the person in the header, and sends no header without one", async () => {
    const { intentIds, intentSender } = await import("@/ui/outcomes"); const { PERSON_HEADER } = await import("@/domain/channels");
    const fetcher = vi.fn(async (..._: unknown[]) => ({ ok: true, status: 200, data: {} })); const s = intentSender(intentIds(() => "id"), fetcher);
    await s({ url: "/u", body: {}, person: ONE }); await s({ url: "/u", body: {}, idIn: "query", person: ONE }); await s({ url: "/u", body: {} });
    expect(fetcher.mock.calls.map((c) => c[3])).toEqual([{ [PERSON_HEADER]: ONE }, { [PERSON_HEADER]: ONE }, undefined]);
  });
  it("the hook takes the person of the page (every screen: page_person.test.ts)", () => {
    expect(src("ui", "announce.tsx")).toContain("await send(person ? { ...c, person } : c); if (r.ok) textSent(c.body);");
  });
});

describe("the sign-out and unsaved text", () => {
  const go = vi.fn();
  beforeEach(() => { h.slots = []; h.effects = []; send.mockReset(); go.mockReset(); vi.stubGlobal("window", { location: { assign: go } }); });
  const show = () => { h.i = 0; h.e = 0; h.due = []; const t = SignOut({ person: ONE }) as ReactElement; for (const f of h.due) f(); return t; };
  const submit = async () => { (show().props as { onSubmit: (e: unknown) => void }).onSubmit({ preventDefault: () => undefined }); await new Promise((r) => setTimeout(r, ASK_MS + 50)); };
  it("without unsaved text, one press signs out", async () => {
    send.mockResolvedValue({ ok: true, status: 200, data: { signed_out: true } });
    await submit();
    expect(send).toHaveBeenCalledTimes(1); expect(go).toHaveBeenCalledWith("/?signout=done");
  });
  it("with unsaved text, the first press asks and sends nothing; Go back keeps the text", async () => {
    keptText.set(unsavedKey(ONE, DRAFT), "first text");
    await submit();
    expect(send).not.toHaveBeenCalled();
    expect(button(show(), "Sign out")).toBeUndefined();
    (button(show(), "Go back")!.props.onClick as () => void)();
    expect(button(show(), "Sign out")).toBeDefined(); expect(everything()).toContain("first text");
  });
  it("the second press signs out and deletes the text; a refused sign-out keeps it and does not ask again", async () => {
    keptText.set(unsavedKey(ONE, DRAFT), "first text"); tab.set("other", "x");
    await submit();
    send.mockResolvedValue({ ok: false, status: 500, data: { error: "INTERNAL" } });
    await submit();
    expect(everything()).toContain("first text"); expect(go).not.toHaveBeenCalled();
    send.mockResolvedValue({ ok: true, status: 200, data: { signed_out: true } });
    await submit();
    expect(send).toHaveBeenCalledTimes(2); expect([...tab.keys()]).toEqual(["other"]); expect(go).toHaveBeenCalledWith("/?signout=done");
  });
  it("another tab holds text: the first press asks; no tab answers but a mark is there, or no way to ask: the question says so", async () => {
    const text = () => elements(show()).find((e) => e.props.id === "sign-out-text")?.props.children;
    const other = new BroadcastChannel("cyberos:signed-out"); other.onmessage = (e) => { if (e.data.ask === ONE) other.postMessage({ holds: ONE }); };
    await submit(); other.close(); expect(text()).toBe(TEXT_HELD);
    h.slots = []; h.effects = []; localStorage.setItem(`cyberos:holds-text:${ONE}:tab-x`, "1"); await submit(); expect(text()).toBe(TEXT_UNKNOWN);
    h.slots = []; h.effects = []; localStorage.removeItem(`cyberos:holds-text:${ONE}:tab-x`); vi.stubGlobal("BroadcastChannel", undefined); await submit(); expect(text()).toBe(TEXT_UNKNOWN);
    expect(send).not.toHaveBeenCalled();
  });
  it("another account is signed in now: the text of the person of the page goes, and the page loads again with no sign-out", async () => {
    const reload = vi.fn(); vi.stubGlobal("window", { location: { assign: go, reload } }); vi.stubGlobal("document", { documentElement: { style: {} } });
    keptText.set(unsavedKey(ONE, DRAFT), "first text"); tab.set(unsavedKey(TWO, DRAFT), "mark-two\nother text"); await submit();
    send.mockResolvedValue({ ok: false, status: 403, data: { error: "FORBIDDEN", reason: "channel:person_changed" } });
    const words: unknown[] = [], other = new BroadcastChannel("cyberos:signed-out"); other.onmessage = (e) => { words.push(e.data); };
    await submit(); other.close(); expect(words).toEqual([{ out: ONE, changed: true }]);   // the other tabs of this person show the line too
    expect(send).toHaveBeenCalledWith({ url: "/auth/signout", body: {}, person: ONE });
    expect([...tab.keys()]).toEqual([unsavedKey(TWO, DRAFT), "cyberos-account-changed"]); expect(reload).toHaveBeenCalledTimes(1); expect(go).not.toHaveBeenCalled();
  });
  it("each answer that means that the device is signed out writes the value of the last sign-out; a lost answer writes nothing, and the next press writes it", async () => {
    vi.stubGlobal("window", { location: { assign: go, reload: vi.fn() } }); vi.stubGlobal("document", { documentElement: { style: {} } }); const last = () => localStorage.getItem("cyberos:last-sign-out");
    send.mockResolvedValue({ ok: false, status: 0 }); await submit(); expect(last()).toBeNull();
    for (const r of [{ ok: true, status: 200, data: { signed_out: true } }, { ok: true, status: 200, data: { signed_out: true, had_session: false } }, { ok: false, status: 503, data: { signed_out: false, device_cleared: true } },
      { ok: false, status: 403, data: { error: "FORBIDDEN", reason: "channel:person_changed" } }]) { h.slots = []; h.effects = []; localStorage.removeItem("cyberos:last-sign-out"); send.mockResolvedValue(r); await submit(); expect(last(), JSON.stringify(r)).not.toBeNull(); }
  });
  it("text that only the box holds counts: a refused save of another account; a save ends it", async () => {
    const { pageHolds } = await import("@/ui/signedOut"); vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined }); vi.stubGlobal("document", window); hearSignOuts(ONE, () => undefined, () => false)();
    const save = async () => { (button(render(ONE), "Save")!.props.onClick as () => void)(); await new Promise((r) => setTimeout(r)); };
    type(open(ONE), '{"a":1}'); send.mockResolvedValue({ ok: false, status: 403, data: { error: "FORBIDDEN", reason: "channel:person_changed" } }); await save();
    expect(tab.size).toBe(0); expect(pageHolds(ONE)).toBe(true);
    send.mockResolvedValue({ ok: true, status: 200, data: { status: "saved", version: 1 } }); await save(); expect(pageHolds(ONE)).toBe(false);
  });
  it("text equal to the saved content is not unsaved text", () => {
    const t = open(ONE); type(t, "x"); expect(tab.size).toBe(1); type(render(ONE), "{}"); expect(tab.size).toBe(0);
  });
});

describe("the line after the account changed", () => {
  it("the next page shows it one time and takes the mark away; Close removes it and the focus goes to the page", async () => {
    const focus = vi.fn(), removeAttribute = vi.fn(), left: Array<() => void> = []; const page = { tabIndex: 0, focus, removeAttribute, addEventListener: (_: string, f: () => void) => { left.push(f); } }, reload = vi.fn(), root = { style: { visibility: "" } };
    vi.stubGlobal("window", { location: { reload } }); vi.stubGlobal("document", { documentElement: root, getElementById: (id: string) => id === "main" ? page : null });
    const show = () => { h.i = 0; h.e = 0; h.due = []; const t = AccountChangedNote() as ReactElement; for (const f of h.due) f(); return t; };
    const words = (t: ReactElement) => elements(t).filter((e) => e.type === "span").map((e) => e.props.children);
    h.slots = []; h.effects = []; show(); expect(words(show())).toEqual([]);   // no mark, no line
    openForOther(); expect([[...tab], root.style.visibility, reload.mock.calls.length]).toEqual([[["cyberos-account-changed", "1"]], "hidden", 1]);   // the mark names nobody
    h.slots = []; h.effects = []; show(); expect(tab.size).toBe(1); expect(words(show())).toEqual([]);   // the page that leaves does not take the mark
    root.style.visibility = ""; h.slots = []; h.effects = []; show(); expect(tab.size).toBe(0); expect(words(show())).toEqual([ACCOUNT_CHANGED]);
    (button(show(), "Close")!.props.onClick as () => void)(); expect(words(show())).toEqual([]); expect(focus).toHaveBeenCalledTimes(1); expect(page.tabIndex).toBe(-1);
    left.forEach((f) => f()); expect(removeAttribute).toHaveBeenCalledWith("tabindex");   // the page can take the focus only for this time
    h.slots = []; h.effects = []; show(); expect(words(show())).toEqual([]);
    // with a check, a page that came from such a load does not load again at once; without it, it does
    const now = vi.spyOn(performance, "now").mockReturnValue(900); vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); reload.mockClear();
    const still = vi.fn<() => boolean | Promise<boolean>>(() => true); openForOther(still); openForOther(still);
    await vi.advanceTimersByTimeAsync(9_099); expect(still).not.toHaveBeenCalled(); expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); expect(still).toHaveBeenCalledTimes(1); expect(reload).toHaveBeenCalledTimes(1);   // still another person, when the 10 seconds are over
    // the account of the page is signed in again, or nobody knows: the page stays, and leaves no mark; a later change loads
    tab.clear(); for (const same of [() => false, async () => false, async () => { throw new Error("no answer"); }]) { openForOther(same); await vi.advanceTimersByTimeAsync(9_100); }
    expect(reload).toHaveBeenCalledTimes(1); expect(tab.size).toBe(0);
    openForOther(async () => true); await vi.advanceTimersByTimeAsync(9_100); expect(reload).toHaveBeenCalledTimes(2); vi.useRealTimers();
    openForOther(); expect(reload).toHaveBeenCalledTimes(3); now.mockReturnValue(50_000); openForOther(() => false); expect(reload).toHaveBeenCalledTimes(4); now.mockRestore();
  });
  it("it stands in the frame, so each signed-in page has it", () => {
    expect(readFileSync(join(__dirname, "..", "..", "src", "ui", "Shell.tsx"), "utf8")).toContain("</header><AccountChangedNote /></>");
  });
  it("the main part of a page has an id for it, and no tabindex in the markup: Safari would give it the focus of each click", () => {
    const root = join(__dirname, "..", "..", "src"); const mains = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx"))
      .flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/<main\b[^>]*>/g)].map((m) => m[0]));
    expect(mains.length).toBeGreaterThan(4); expect(mains.filter((m) => /tabindex/i.test(m))).toEqual([]); expect(mains.filter((m) => m === '<main id="main">')).toHaveLength(5);
  });
});

describe("each signed-in screen names its person", () => {
  const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", ...p), "utf8");
  it("the frame gets the person from the server, on My work too", () => {
    expect(src("ui", "Shell.tsx")).toContain("{person ? <KeptTextOwner person={person} /> : null}");
    expect(src("ui", "load.ts")).toContain("return { person: actorId, account:");
    expect(src("app", "page.tsx")).toContain("const frame = <Frame person={actorId} ");
    expect(src("ui", "Shell.tsx")).toContain('<main className="app-signin"><KeptTextOwner />');
    expect(src("ui", "keptText.tsx")).toContain("useEffect(() => ownText(person), [person]);");
  });
  it("the draft page binds the editor to its person", () => {
    expect(src("app", "projects", "[projectId]", "drafts", "[draftId]", "page.tsx")).toMatch(/<DraftEditor person=\{actorId\} /);
  });
});

describe("what the browser keeps", () => {
  it("only these three files use a store of the browser: the text, the marks of its person, and the fixed mark that the account changed", () => {
    const root = join(__dirname, "..", "..", "src");
    const uses = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => /\b(sessionStorage|localStorage|indexedDB|cookieStore)\b|\bcaches\.(open|match|has|keys|delete)\b|\bserviceWorker\b|document\.cookie|window\.name\b|navigator\.storage/.test(readFileSync(join(root, f), "utf8")));
    expect(uses.sort()).toEqual([join("ui", "accountChanged.tsx"), join("ui", "keptText.tsx"), join("ui", "signedOut.ts")]);
  });
});
