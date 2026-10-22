// Accessibility pass (T-QUAL01-06; REQ-UI-01, AC-45, DEC-146), the parts that run without a browser: where focus goes after an
// action (focusTarget, the rule app/src/ui/announce.tsx applies), the shared live regions as rendered markup, and a source sweep
// that every input, select and textarea of the GUI carries a programmatic label, which a seeded unlabelled control fails. The
// browser checks (the axe scan of every smoke screenshot state, focus after each refreshing action) are e2e/a11y.ts with its
// self-test e2e/a11y.selftest.spec.ts.
import { describe, it, expect } from "vitest";
import { createElement, type ReactElement } from "react";
import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { focusTarget, useActionStatus, type Focusable } from "@/ui/announce";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

// an element as focusTarget reads it
const el = (o: Partial<Focusable> & { name: string; inert?: boolean }) => ({ isConnected: true, ...o, closest: (s: string) => (o.inert && s.includes("[inert]") ? {} : null) });

describe("focusTarget: after an action, the triggering control, or the message when the control is gone (DEC-146)", () => {
  const message = el({ name: "message" });
  it("returns the triggering control while it is on the screen and usable", () => {
    expect(focusTarget(el({ name: "button" }), message)?.name).toBe("button");
  });
  it("returns the message when the control left the screen, is disabled, hidden, inert or not rendered", () => {
    expect(focusTarget(el({ name: "button", isConnected: false }), message)?.name).toBe("message");
    expect(focusTarget(el({ name: "button", disabled: true }), message)?.name).toBe("message");
    expect(focusTarget(el({ name: "button", hidden: true }), message)?.name).toBe("message");
    expect(focusTarget(el({ name: "button", inert: true }), message)?.name).toBe("message");
    expect(focusTarget(el({ name: "button", checkVisibility: () => false }), message)?.name).toBe("message");
  });
  it("returns the message when no control was focused (the action started from the page body)", () => {
    expect(focusTarget(null, message)?.name).toBe("message");
  });
  it("returns nothing, leaving focus alone, when there is neither a usable control nor a message on the screen", () => {
    expect(focusTarget(el({ name: "button", isConnected: false }), null)).toBeNull();
    expect(focusTarget(el({ name: "button", isConnected: false }), el({ name: "message", isConnected: false }))).toBeNull();
  });
});

describe("useActionStatus: the live regions are on the page before any message", () => {
  function Probe() { return useActionStatus().region; }
  const html = renderToStaticMarkup(createElement(Probe));
  it("renders an empty status region and an empty alert region, both focusable by script for the focus fallback", () => {
    expect(html).toMatch(/<div role="status" aria-atomic="true" tabindex="-1"><\/div>/);
    expect(html).toMatch(/<div role="alert" aria-atomic="true" tabindex="-1"><\/div>/);
  });
});

// ---------- source sweep: every input, select and textarea has a programmatic label ----------
type Finding = { file: string; line: number; tag: string };
/** The opening tag starting at `i` (JSX: `>` inside {…} or quotes does not end it). */
function openingTag(src: string, i: number): string {
  let depth = 0, quote = "";
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (quote) { if (c === quote) quote = ""; continue; }
    if (c === "{") depth++; else if (c === "}") depth--;
    else if (depth === 0 && (c === '"' || c === "'")) quote = c;
    else if (depth === 0 && c === ">") return src.slice(i, j + 1);
  }
  return src.slice(i);
}
/** Controls in a TSX source without a programmatic label: no aria-label or aria-labelledby, not inside a <label>, and no id that a
 *  htmlFor of the same file names. A placeholder or title is not a label (REQ-UI-01). */
function unlabelledControls(src: string, file = "snippet.tsx"): Finding[] {
  const out: Finding[] = [];
  for (const m of src.matchAll(/<(input|select|textarea)\b/g)) {
    const i = m.index ?? 0, tag = openingTag(src, i);
    if (/\baria-label(ledby)?=/.test(tag) || /\btype="hidden"/.test(tag)) continue;
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    if (id && src.includes(`htmlFor="${id}"`)) continue;
    const before = src.slice(0, i);
    if (before.lastIndexOf("<label") > before.lastIndexOf("</label>")) continue;
    out.push({ file, line: before.split("\n").length, tag: tag.replace(/\s+/g, " ").slice(0, 120) });
  }
  return out;
}

const SRC = join(__dirname, "..", "..", "src");
const tsx = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? tsx(p) : p.endsWith(".tsx") ? [p] : []; });

describe("every input, select and textarea of the GUI has a programmatic label (REQ-UI-01)", () => {
  it("the sweep finds a seeded unlabelled input, select and textarea, and passes labelled ones", () => {
    const seeded = `<p><input value={x} onChange={(e) => set(e.target.value)} placeholder="no label" /></p>
      <select value={k}><option>a</option></select> <textarea title="not a label" />`;
    expect(unlabelledControls(seeded).map((f) => f.tag.slice(0, 9))).toEqual(["<input va", "<select v", "<textarea"]);
    const labelled = `<label>Title <input value={t} onChange={(e) => setT(e.target.value > "" ? e.target.value : "")} /></label>
      <input aria-label="Intent" /> <select aria-labelledby="h1" /> <label htmlFor="n">Note</label><textarea id="n" /> <input type="hidden" />`;
    expect(unlabelledControls(labelled)).toEqual([]);
  });
  it("finds no unlabelled control in app/src", () => {
    const files = tsx(SRC);
    expect(files.length).toBeGreaterThan(20);
    const found = files.flatMap((f) => unlabelledControls(readFileSync(f, "utf8"), relative(SRC, f)));
    expect(found).toEqual([]);
  });
});
