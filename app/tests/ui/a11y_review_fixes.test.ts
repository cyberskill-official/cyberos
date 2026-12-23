// Review fixes of the accessibility pass (PR #350 agent review; T-QUAL01-06, REQ-UI-01, AC-45, DEC-146), the parts that run without
// a browser: a result whose component leaves the page is announced in the page's own region (M-1), focus moves only when it was
// lost (M-2), a status message is never inserted together with its live region and is announced once (L-2, L-3), a message of the
// screen's own (a failed load) neither consumes nor cancels an action's focus return (L-4), and the trigger is the control the
// event came from, not only the focused element (L-5). The browser side is e2e/a11y.ts with its self-test and the J-01 and J-05
// smoke paths that remove the acting component.
import { describe, it, expect, vi } from "vitest";
import { createElement, type ReactElement } from "react";
import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createArming, focusLost, triggerOf } from "@/ui/announce";
import { Shell } from "@/ui/Shell";
import { StaleDecision } from "@/ui/StaleDecision";
import { ExportSummary } from "@/ui/ExportSummary";
import { ConflictState } from "@/app/projects/[projectId]/drafts/[draftId]/ConflictState";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

// elements as the pure functions read them
const body = { isConnected: true, name: "body" };
const node = (name: string, o: Record<string, unknown> = {}) => ({ name, isConnected: true, closest: () => null, ...o });

describe("M-1: the page keeps a live region that outlives the components acting in it", () => {
  it("the Shell renders a page-level status region and alert region before the page content", () => {
    const html = renderToStaticMarkup(createElement(Shell, { trail: [{ href: "/x", label: "x" }], children: createElement("p", null, "content") }));
    expect(html).toMatch(/<div class="action-status" data-page-status="">.*role="status".*role="alert".*<\/div><p>content<\/p>/);
  });
});

describe("M-2: focus moves after an action only when it was lost", () => {
  const trigger = node("button");
  it("lost: nothing focused, the body, a removed or disabled element, or still the trigger", () => {
    expect(focusLost(null, trigger, body)).toBe(true);
    expect(focusLost(body, trigger, body)).toBe(true);
    expect(focusLost(node("gone", { isConnected: false }), trigger, body)).toBe(true);
    expect(focusLost(node("input", { disabled: true }), trigger, body)).toBe(true);
    expect(focusLost(trigger, trigger, body)).toBe(true);
  });
  it("not lost: the person moved to another control during a slow action; focus stays there", () => {
    expect(focusLost(node("another field"), trigger, body)).toBe(false);
  });
});

describe("L-4: a message of the screen's own does not consume an action's focus return", () => {
  it("only the action's own result takes the arming; a note in between leaves it armed", () => {
    const a = createArming(); const t = node("button");
    a.begin(t);
    expect(a.take("note")).toEqual({ due: false, trigger: null });
    expect(a.take("result")).toEqual({ due: true, trigger: t });
    expect(a.take("result")).toEqual({ due: false, trigger: null });   // taken once
  });
});

describe("L-5: the trigger is the control the event came from", () => {
  const button = node("button");
  const inner = { closest: (s: string) => (s.includes("button") ? button : null) };   // a span inside the button
  it("a click whose target sits inside a button: that button, though the browser did not focus it (Safari, Firefox on macOS)", () => {
    expect(triggerOf({ type: "click", target: inner }, body, body)).toBe(button);
  });
  it("a React event: its currentTarget; a form submission: its submitter", () => {
    expect(triggerOf({ type: "click", nativeEvent: {}, currentTarget: button, target: inner }, body, body)).toBe(button);
    const submit = node("submit button");
    expect(triggerOf({ type: "submit", submitter: submit, target: node("form") }, body, body)).toBe(submit);
  });
  it("no event: the focused element, never the body", () => {
    expect(triggerOf(undefined, button, body)).toBe(button);
    expect(triggerOf(undefined, body, body)).toBeNull();
  });
});

describe("L-3: one live region per message — the blocks shown beside a shared result carry no live role", () => {
  const conflict = { status: "conflict", current: { version: 3, content: { a: 1 } }, yours: { base_version: 2, content: { a: 2 } }, conflict_id: "c" } as never;
  const manifest = { kind: "task-bundle", attachments: [], completeness: { complete: true, missing: [], externalOnly: [] } };
  for (const [name, el] of [
    ["StaleDecision", createElement(StaleDecision, { message: "m", cited: "a".repeat(64), current: null, onReload: () => undefined })],
    ["ConflictState", createElement(ConflictState, { conflict, onRetryOnCurrent: () => undefined, onKeepMine: () => undefined })],
    ["ExportSummary", createElement(ExportSummary, { manifest, exportId: "e1" })],
  ] as const) it(`${name} has no role="status" or role="alert"`, () => {
    expect(renderToStaticMarkup(el)).not.toMatch(/role="(status|alert)"|aria-live/);
  });
});

// ---------- L-2: a live region inserted together with its message is not reliably announced ----------
/** The innermost `{` still open at `i`, or -1. */
function openBrace(src: string, i: number): number {
  let depth = 0;
  for (let j = i - 1; j >= 0; j--) { if (src[j] === "}") depth++; else if (src[j] === "{") { if (depth === 0) return j; depth--; } }
  return -1;
}
const stripBalanced = (s: string) => { let p = s, q = ""; while (p !== q) { q = p; p = p.replace(/\{[^{}]*\}/g, ""); } return p; };
/** Literal live regions rendered under a condition in their own JSX expression (`x && <div role="alert">…`, `x ? <p role="status">`). */
function conditionalRegions(src: string, file = "snippet.tsx"): Array<{ file: string; line: number }> {
  const out: Array<{ file: string; line: number }> = [];
  for (const m of src.matchAll(/role="(status|alert)"|aria-live="(polite|assertive)"/g)) {
    const at = m.index ?? 0, tag = src.lastIndexOf("<", at), b = openBrace(src, tag);
    if (b < 0) continue;
    const between = stripBalanced(src.slice(b + 1, tag)).replace(/\?\./g, "");
    if (/\breturn\b/.test(between)) continue;   // the brace of a function body, not of a JSX expression
    if (/&&|\|\||\?|\s:\s/.test(between)) out.push({ file, line: src.slice(0, at).split("\n").length });
  }
  return out;
}
const SRC = join(__dirname, "..", "..", "src");
const tsx = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? tsx(p) : p.endsWith(".tsx") ? [p] : []; });

describe("L-2: no action screen inserts a live region together with its message", () => {
  it("the sweep finds seeded conditional regions and passes regions that are always rendered", () => {
    expect(conditionalRegions(`<>{msg && <span role="alert"> {msg}</span>}</>`)).toHaveLength(1);
    expect(conditionalRegions(`<>{ok ? <p role="status">done</p> : null}</>`)).toHaveLength(1);
    expect(conditionalRegions(`<>{msg && <><br /><span role="status">{msg}</span></>}</>`)).toHaveLength(1);
    expect(conditionalRegions(`<div role="status">{msg && <p>{msg}</p>}</div>`)).toEqual([]);
    expect(conditionalRegions(`<>{rows.map((r) => <td title={r?.t}><small role="status">{r.m}</small></td>)}</>`)).toEqual([]);
  });
  it("finds none in app/src (the page-level banner of the server layout is a page state, not an action result)", () => {
    const found = tsx(SRC).filter((f) => !f.endsWith("announce.tsx")).flatMap((f) => conditionalRegions(readFileSync(f, "utf8"), relative(SRC, f)));
    expect(found).toEqual([]);
  });
});
