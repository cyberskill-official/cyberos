// T-DAY01-04 (plan §6 rows DAY-03 and 77, the frame's part; REQ-DAY-04): the frame shows the count beside My work and the tab's
// title begins with it, zero included; an item added while the page is open appears within one refresh interval (fake clock) and
// only while the page is visible; a failed read shows "not known", never zero; a person not yet admitted sees 0 and nothing is asked;
// the count is My work's own *your turn* group.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createElement, type ReactElement } from "react";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { Frame } from "@/ui/Shell";
import { SIGN_IN_HREF, TURN_INTERVAL_MS, TURN_OFF, TURN_SIGNED_OUT, countText, readTurn, startTurnRefresh, TurnCountView, type TurnRead } from "@/ui/TurnCount";
import { MODULES, moduleOffMessage } from "@/domain/modules";
import { entitlementMessage } from "@/domain/entitlement";
import { groupQueue, titleFor, turnCount, type QueueView } from "@/ui/steps";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const withFetch = (f: () => Promise<Response>) => { vi.stubGlobal("fetch", f); return readTurn(); };
const fakeDoc = () => {
  const ls = new Set<() => void>();
  return { visibilityState: "visible" as DocumentVisibilityState, fire: () => ls.forEach((f) => f()),
    addEventListener: (_: string, f: () => void) => { ls.add(f); }, removeEventListener: (_: string, f: () => void) => { ls.delete(f); } };
};

describe("the frame's number and the title (AC-DAY-03)", () => {
  it("the number beside My work; zero shown as 0; a failed read as not known; a person not admitted 0", () => {
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], count: 3 }))).toMatch(/>My work<\/a><span class="app-turn-count" data-turn-count="3"[^>]*>3<\/span>/);
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], count: 0 }))).toContain('data-turn-count="0"');
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], count: null }))).toContain(">not known</span>");
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], count: 5, admitted: false }))).toContain('data-turn-count="0"');
    expect(titleFor(3)).toBe("(3) CyberOS — SDD"); expect(titleFor(0)).toBe("(0) CyberOS — SDD"); expect(titleFor(null)).toBe("(not known) CyberOS — SDD");   // review L-1
    expect(countText(null)).toBe("not known");
  });
  it("the count is the length of My work's your-turn group, from groupQueue itself", () => {
    const item = (kind: string, at: string) => ({ kind, label: kind, at, subject: "s" });
    const v: QueueView = { admission: [item("admission", "2026-11-01T00:00:00Z")], projects: [{ project_id: "p", name: "P",
      waiting: [item("decide", "2026-11-02T00:00:00Z"), item("finding", "2026-11-03T00:00:00Z")], in_progress: [item("deliver", "2026-11-02T00:00:00Z")] }] };
    expect(turnCount(v)).toBe(groupQueue(v, () => "")["your turn"].length);
    expect(turnCount(v)).toBe(2);
  });
  it("a paused package and a revision with an open blocking finding count as items of the approver's turn (revision v0.35, DEC-541)", () => {
    const item = (kind: string) => ({ kind, label: kind, at: "2026-11-02T00:00:00Z", subject: "s" });
    const v: QueueView = { admission: [], projects: [{ project_id: "p", name: "P", waiting: [item("blocked"), item("paused"), item("finding")] }] };
    expect(turnCount(v)).toBe(2);
    expect(groupQueue(v, () => "")["your turn"].map((x) => x.kind)).toEqual(["paused", "blocked"]);
  });
});

describe("the refresh every 60 seconds while visible (plan row DAY-03, fake clock)", () => {
  it("an item added while the page is open appears within one interval, without a reload; nothing is asked while hidden", async () => {
    vi.useFakeTimers();
    const doc = fakeDoc(); let server = 1; const read = vi.fn(async () => server); const seen: TurnRead[] = [];
    const stop = startTurnRefresh({ doc, read, set: (n) => { seen.push(n); } });
    server = 2;
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS);
    expect(seen).toEqual([2]);
    doc.visibilityState = "hidden";
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS * 3);
    expect(read).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible"; server = 4; doc.fire(); await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([2, 4]);
    stop(); await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS * 2);
    expect(read).toHaveBeenCalledTimes(2);
  });
  // REC-AUDIT-006 L-5: the interval and a return to the page can send two reads at once; an older answer that arrives late is
  // not shown over a newer one
  it("two reads at once: the answer of the older read, arriving last, does not replace the newer answer", async () => {
    vi.useFakeTimers();
    const doc = fakeDoc(); const seen: TurnRead[] = [];
    const answers: Array<(n: TurnRead) => void> = [];
    const read = vi.fn(() => new Promise<TurnRead>((res) => { answers.push(res); }));
    const stop = startTurnRefresh({ doc, read, set: (n) => { seen.push(n); } });
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS);   // read 1 is sent, no answer yet
    doc.fire(); await vi.advanceTimersByTimeAsync(0);      // read 2 is sent
    expect(read).toHaveBeenCalledTimes(2);
    answers[1](5); await vi.advanceTimersByTimeAsync(0);   // the newer answer first
    answers[0](3); await vi.advanceTimersByTimeAsync(0);   // the older answer last: dropped
    expect(seen).toEqual([5]);
    stop(); vi.useRealTimers();
  });
  it("a failed read gives null (not known), never zero; the route's answer is checked", async () => {
    expect(await withFetch(async () => { throw new Error("offline"); })).toBeNull();
    expect(await withFetch(async () => new Response("{}", { status: 500 }))).toBeNull();
    expect(await withFetch(async () => Response.json({ count: "3" }))).toBeNull();
    expect(await withFetch(async () => Response.json({ count: 3 }))).toBe(3);
  });
  // T-MOD01-08 audit, L-5: the count's module switched off while the page is open
  it("a module_off answer is read from its code; the refresh hands it on and the part hides the count", async () => {
    const sdd = MODULES.find((m) => m.id === "sdd")!;
    const off = () => Response.json({ error: "UNPROCESSABLE", reason: "module:module_off", module: "sdd", state: "off", message: moduleOffMessage(sdd) }, { status: 422 });
    expect(await withFetch(async () => off())).toBe(TURN_OFF);
    // a module that is not entitled is off too (REQ-ENT-04; T-ENT01-03)
    expect(await withFetch(async () => Response.json({ error: "UNPROCESSABLE", reason: "entitlement:entitlement_missing", module: "sdd", state: "off", entitlement: "ended", message: entitlementMessage(sdd, "ended") }, { status: 422 }))).toBe(TURN_OFF);
    expect(await withFetch(async () => Response.json({ error: "UNPROCESSABLE", message: "[module:core:off] x" }, { status: 422 }))).toBeNull();
    expect(await withFetch(async () => Response.json({ error: "INTERNAL" }, { status: 500 }))).toBeNull();
    expect(renderToStaticMarkup(createElement(TurnCountView, { n: TURN_OFF }))).toBe("");
    const src = readFileSync(new URL("../../src/ui/TurnCount.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/if \(n === TURN_OFF\) return null;/);
    expect(src).toMatch(/document\.title = n === TURN_OFF \|\| n === TURN_SIGNED_OUT \? TITLE : titleFor\(n\);/);
  });
  // N2 review L-4: after an off answer a new server render shows a number; the next failed read then shows "not known", since the
  // guard reads what the screen shows, not the last answer
  it("off, then a new render shows a number: a failed read after it is handed on, not dropped", async () => {
    vi.useFakeTimers();
    try {
      const doc = fakeDoc(); const answers: TurnRead[] = [TURN_OFF, null]; const read = vi.fn(async () => answers.shift()!);
      let screen: TurnRead = 2; const seen: TurnRead[] = [];
      const stop = startTurnRefresh({ doc, read, set: (n) => { seen.push(n); screen = n; }, shown: () => screen });
      await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS);
      expect(seen).toEqual([TURN_OFF]);
      screen = 4;   // the new server render
      await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS);
      expect(seen).toEqual([TURN_OFF, null]);
      stop();
    } finally { vi.useRealTimers(); }
  });
  // review round 10, M1 (REQ-DAY-04): SDD switched on again while the page is open shows the count again without a reload
  it("polling continues after TURN_OFF, and a later number shows the count again", async () => {
    vi.useFakeTimers();
    const doc = fakeDoc(); const answers: TurnRead[] = [3, TURN_OFF, TURN_OFF, 5]; const read = vi.fn(async () => answers.shift()!); const seen: TurnRead[] = [];
    const stop = startTurnRefresh({ doc, read, set: (n) => { seen.push(n); } });
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS * 4);
    expect(seen).toEqual([3, TURN_OFF, TURN_OFF, 5]);
    expect(read).toHaveBeenCalledTimes(4);
    const shown = seen.map((n) => renderToStaticMarkup(createElement(TurnCountView, { n })));
    expect(shown[1]).toBe(""); expect(shown[2]).toBe("");
    expect(shown[3]).toMatch(/<span class="app-turn-count" data-turn-count="5"[^>]*>5<\/span>/);
    stop();
  });
  // review round 11, L-c (mod01-off-unread): off, then a failed read, keeps the count hidden; a later number shows it again
  it("after TURN_OFF a failed read does not show not known; the next number shows the count", async () => {
    vi.useFakeTimers();
    const doc = fakeDoc(); const answers: TurnRead[] = [3, null, TURN_OFF, null, null, 5, null]; const read = vi.fn(async () => answers.shift()!); const seen: TurnRead[] = [];
    const stop = startTurnRefresh({ doc, read, set: (n) => { seen.push(n); } });
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS * 7);
    expect(read).toHaveBeenCalledTimes(7);
    expect(seen).toEqual([3, null, TURN_OFF, 5, null]);   // a failed read before off still shows not known
    stop();
  });
  // review round 11, L-b (mod01-turncount-token): each server render replaces the shown number, also an equal one
  it("each server render gives the part a new token, and the number of that render replaces the shown one", () => {
    const src = readFileSync(new URL("../../src/ui/TurnCount.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/const render = rendered \?\? String\(initial\);/);
    expect(src).toMatch(/if \(render !== shownRender\) \{ setShownRender\(render\); setN\(initial\); \}/);
    const shell = readFileSync(new URL("../../src/ui/Shell.tsx", import.meta.url), "utf8");
    expect(shell).toMatch(/<TurnCount initial=\{admitted \? count : 0\} poll=\{admitted\} rendered=\{globalThis\.crypto\.randomUUID\(\)\} \/>/);
  });
  it("a person not yet admitted: the frame asks nothing; the part stores nothing in the browser", () => {
    const src = readFileSync(new URL("../../src/ui/TurnCount.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/if \(!poll\) return;/);
    expect(src).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
  });
});

// T-STATE02-03 deciding evidence, plan §6 row 94 (spec REQ-DAY-04, AC-94; revision v0.26.8, R3): a read whose answer is 401 (the
// session ended) has its own signed-out value. The frame shows "Signed out. Sign in again." with a link to the sign-in screen and
// reads the count no more. "not known" stays for another failed read.
describe("the frame on an ended session (AC-94)", () => {
  it("a 401 answer reads as signed out, not as not known", async () => {
    expect(await withFetch(async () => Response.json({ error: "UNAUTHENTICATED", message: "UNAUTHENTICATED" }, { status: 401 }))).toBe(TURN_SIGNED_OUT);
    expect(await withFetch(async () => new Response("", { status: 401 }))).toBe(TURN_SIGNED_OUT);
    expect(await withFetch(async () => Response.json({ error: "FORBIDDEN" }, { status: 403 }))).toBeNull();
  });
  it("the frame shows the signed-out text with a link to the sign-in screen", () => {
    const html = renderToStaticMarkup(createElement(TurnCountView, { n: TURN_SIGNED_OUT }));
    expect(html).toContain("Signed out. ");
    expect(html).toContain(`<a href="${SIGN_IN_HREF}">Sign in again.</a>`);
    expect(html).not.toContain("not known");
    expect(SIGN_IN_HREF).toBe("/?signin=ended");
  });
  it("after a 401 answer the refresh stops: no more reads, on the clock or on a return to the page", async () => {
    vi.useFakeTimers();
    const doc = fakeDoc(); const answers: TurnRead[] = [3, TURN_SIGNED_OUT, 4]; const read = vi.fn(async () => answers.shift()!); const seen: TurnRead[] = [];
    const stop = startTurnRefresh({ doc, read, set: (n) => { seen.push(n); } });
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS * 2);
    expect(seen).toEqual([3, TURN_SIGNED_OUT]);
    await vi.advanceTimersByTimeAsync(TURN_INTERVAL_MS * 3);
    doc.fire(); await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(2);
    expect(seen).toEqual([3, TURN_SIGNED_OUT]);
    stop();
  });
});
