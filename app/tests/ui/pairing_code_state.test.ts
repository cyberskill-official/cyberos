// REC-AUDIT-006 UI-6 and L-10 (second state-machine audit, area D): the workstation screen showed the pairing state of render time.
// An issued code stayed on the screen as usable after it expired, and a pairing done on the CLI showed only after a manual reload,
// so the steps told the person to pair again. Now the code is hidden at its deadline by the client clock (it is never read again),
// a page read that finds no open code after the issue says the code is used, and the page is read again when the person comes
// back to it. A failed read of the open codes is said on the screen, as the other reads of the page are (L-10).
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { codeBase, codeDeadline, codeShown, PairingCode, refreshOnReturn } from "@/app/devices/DeviceActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const src = (f: string) => readFileSync(join(__dirname, "..", "..", "src", "app", "devices", f), "utf8");

describe("what the pairing code part shows (UI-6)", () => {
  const at = codeDeadline(1_000, 600);
  it("the deadline counts from the click, so it is never later than the server's expiry", () => {
    expect(at).toBe(601_000);
  });
  it("the page of another person is a new part: its key is the person, so a code on the screen goes, and each write of the page names the person", () => {
    const p = src("page.tsx"); expect(p).toMatch(/<Shell frame=\{\{ \.\.\.frame, here: "\/devices" \}\}>[\s\S]*<PairingCode [\s\S]*<DeviceControls /);
    expect(readFileSync(join(__dirname, "..", "..", "src", "ui", "Shell.tsx"), "utf8")).toContain('<PagePerson key={frame?.person ?? ""} id={frame?.person ?? ""}>'); expect(src("DeviceActions.tsx")).not.toMatch(/\bapi\(|fetch\(/);   // each write goes through useIntentSend
  });
  it("the code until its deadline; expired from the deadline on", () => {
    const x = { code: "ABCD", deadline: at, serverOpen: true, confirmed: true };
    expect(codeShown({ ...x, now: at - 1 })).toBe("code");
    expect(codeShown({ ...x, now: at })).toBe("expired");
  });
  it("used: a page read after the issue found the code open, and a later read finds none open", () => {
    const x = { code: "ABCD", deadline: at, now: 2_000 };
    expect(codeShown({ ...x, serverOpen: false, confirmed: true })).toBe("used");
    // before any read after the issue, the page's earlier "no open code" says nothing about this code
    expect(codeShown({ ...x, serverOpen: false, confirmed: false })).toBe("code");
    // a failed read of the open codes says nothing either
    expect(codeShown({ ...x, serverOpen: null, confirmed: true })).toBe("code");
  });
  it("used: the count of paired devices grew after the issue, also while an older open code keeps the open-code fact true (L-c)", () => {
    const x = { code: "ABCD", deadline: at, now: 2_000, serverOpen: true, confirmed: true };
    expect(codeShown({ ...x, pairedGrew: true })).toBe("used");
    expect(codeShown({ ...x, pairedGrew: false })).toBe("code");
    expect(codeShown({ ...x, now: at, pairedGrew: true })).toBe("expired");   // past the deadline, expired wins
  });
  it("the part keeps the count at the issue, compares it with the page's count, and reads the clock again on return (L-c)", () => {
    const s = src("DeviceActions.tsx");
    expect(s).toMatch(/const pairedGrew = code !== null && typeof code\.base === "number" && paired !== null && paired > code\.base;/);
    // review M-1: a replay keeps the first send's time until the intent settles, so the shown deadline is never late
    expect(s).toMatch(/const sentAt = Date\.now\(\); firstSent\.current \?\?= sentAt;/);
    expect(s).toMatch(/const from = firstSent\.current \?\? sentAt; firstSent\.current = null;/);
    expect(s).toMatch(/\} else \{\s*(\/\/[^\n]*\n\s*)*if \(!noAnswer\(r\)\) firstSent\.current = null;/);   // round 2, L-1; review of a64cd8a33, M-1
    expect(s).toMatch(/codeDeadline\(from, Number\(r\.data\.expires_in_seconds\) \|\| 600\), issuedRead: readId, base: undefined \}\)/);
    expect(s).toMatch(/if \(code && code\.base === undefined\) \{ const base = codeBase\(code, \{ readId, paired \}\); if \(base !== undefined\) setCode\(\{ \.\.\.code, base \}\); \}/);
    expect(s).toMatch(/useEffect\(\(\) => refreshOnReturn\(\{ doc: document, win: window, refresh: \(\) => setNow\(Date\.now\(\)\), minGapMs: 0 \}\), \[\]\);/);
  });
  // R2-L4: the page on the screen at the click can be old (another tab paired a device since). Its count is not the base, so a new
  // code does not show "used" at once; the first page read after the issue gives the base.
  it("the base count comes from the first page read after the issue, not from the page on the screen at the click", () => {
    const c = { issuedRead: "read-1", base: undefined };
    expect(codeBase(c, { readId: "read-1", paired: 1 })).toBeUndefined();   // the old page: no base yet, so never "used"
    expect(codeBase(c, { readId: "read-2", paired: 2 })).toBe(2);           // the first read after the issue
    expect(codeBase({ ...c, base: 2 }, { readId: "read-3", paired: 3 })).toBe(2);   // the base does not move after that
    expect(codeBase(c, { readId: "read-2", paired: null })).toBeNull();     // a failed read: no base, so the count says nothing
    expect(codeBase({ issuedRead: null, base: undefined }, { readId: null, paired: 1 })).toBeUndefined();   // no read ids at all
  });
  it("the page gives a new read id for each read", () => {
    const s = src("page.tsx");
    expect(s).toMatch(/const readId = randomUUID\(\);/);
    expect(s).toMatch(/paired=\{error \? null : active\.length\} readId=\{readId\} \/>/);
  });
  it("nothing before a code is issued", () => {
    expect(codeShown({ code: null, deadline: 0, now: 0, serverOpen: false, confirmed: false })).toBe("none");
    expect(renderToStaticMarkup(createElement(PairingCode, { open: false }))).toBe('<div><button>Get a pairing code</button><div class="action-status"><div role="status" aria-atomic="true" tabindex="-1"></div><div role="alert" aria-atomic="true" tabindex="-1"></div></div></div>');
  });
  // the review of ea4d103c1, L-1 (migration 0193): a replay of the same request answers issued_before with no code
  it("an answer issued_before shows no code and tells the person to get a new code; the type in connector.ts has both states", () => {
    const s = src("DeviceActions.tsx");
    // the intent ends on this answer too, so the next send is a new intent with its own first send (T-STATE02-02 merge)
    expect(s).toMatch(/if \(r\.ok && r\.data\.status === "issued_before"\) \{ firstSent\.current = null; s\.say\("This request got its code before\. A code shows only once\. Get a new code\."\); \}\s+else if \(r\.ok\) \{/);
    const c = readFileSync(join(__dirname, "..", "..", "src", "domain", "connector.ts"), "utf8");
    expect(c).toMatch(/export type PairingCodeIssue = \{ status: "issued"; code: string; expires_in_seconds: number \} \| \{ status: "issued_before" \};/);
  });
  it("the code is read once: one request to issue it, none to read it again", () => {
    const s = src("DeviceActions.tsx");
    expect(s.match(/\/api\/v1\/devices\/pairing-codes/g)).toHaveLength(1);
    expect(s).toMatch(/setTimeout\(\(\) => \{ setNow\(Date\.now\(\)\); router\.refresh\(\); \}, Math\.max\(0, code\.deadline - Date\.now\(\)\)\)/);
  });
});

describe("the page is read again when the person comes back (UI-6)", () => {
  const fakes = () => {
    const l: Record<string, Array<() => void>> = { visibilitychange: [], focus: [] };
    const target = { addEventListener: (t: string, f: () => void) => { l[t].push(f); }, removeEventListener: (t: string, f: () => void) => { l[t] = l[t].filter((g) => g !== f); } };
    const doc = { visibilityState: "visible", ...target };
    return { doc, win: target, fire: (t: "visibilitychange" | "focus") => l[t].forEach((f) => f()), count: () => l.visibilitychange.length + l.focus.length };
  };
  it("a return (visible again or focus) reads the page once; a second return within the gap does not; nothing while hidden", () => {
    const f = fakes(); let t = 0; const refresh = vi.fn();
    const stop = refreshOnReturn({ doc: f.doc, win: f.win, refresh, now: () => t, minGapMs: 5000 });
    f.fire("focus"); expect(refresh).toHaveBeenCalledTimes(1);
    t = 1000; f.fire("visibilitychange"); expect(refresh).toHaveBeenCalledTimes(1);   // the same return: focus and visible together
    t = 7000; f.doc.visibilityState = "hidden"; f.fire("visibilitychange"); expect(refresh).toHaveBeenCalledTimes(1);
    f.doc.visibilityState = "visible"; f.fire("visibilitychange"); expect(refresh).toHaveBeenCalledTimes(2);
    stop(); expect(f.count()).toBe(0);
    t = 20000; f.fire("focus"); expect(refresh).toHaveBeenCalledTimes(2);
  });
  it("the workstation page renders it, and gives the pairing code part the open-code fact (null when the read failed: L-10)", () => {
    const s = src("page.tsx");
    expect(s).toMatch(/<RefreshOnReturn \/>/);
    expect(s).toMatch(/<PairingCode primary=\{next === 1\} open=\{codeError \? null : openCode\} paired=\{error \? null : active\.length\} readId=\{readId\} \/>/);
    expect(s).toMatch(/codeError && <p>The page cannot read now whether a pairing code is still open\./);
  });
});
