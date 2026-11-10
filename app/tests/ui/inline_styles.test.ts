// UI round (T-UI01-02, plan §13): no page or component under app/src/app or app/src/ui keeps an inline style; appearance comes
// from the design system's classes and tokens and app/src/app/globals.css. A file that must keep one is listed here with its
// reason (and in the task's completion row); none is today. A seeded inline style fails the sweep.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..", "..", "src");
const ROOTS = [join(SRC, "app"), join(SRC, "ui")];
const ALLOWED: Record<string, string> = {};

const tsx = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? tsx(p) : p.endsWith(".tsx") ? [p] : []; });
/** Each `style=` JSX attribute or `style:` createElement prop, as file:line. */
export const inlineStyles = (name: string, text: string): string[] =>
  text.split("\n").flatMap((l, i) => (/\bstyle\s*=\s*\{|(?:[{,]|\.\.\.\{)\s*["']?style["']?\s*:/.test(l) ? [`${name}:${i + 1}`] : []));

describe("no inline style in app/src/app or app/src/ui (T-UI01-02)", () => {
  it("passes on the tree", () => {
    const files = ROOTS.flatMap(tsx);
    expect(files.length).toBeGreaterThan(40);
    const found = files.flatMap((f) => inlineStyles(relative(SRC, f), readFileSync(f, "utf8"))).filter((h) => !(h.split(":")[0] in ALLOWED));
    expect(found).toEqual([]);
  });
  it("fails on a seeded inline style, in a JSX attribute, a style object or a createElement prop", () => {
    expect(inlineStyles("x.tsx", 'const a = <div style={{ color: "red" }}>a</div>;')).toEqual(["x.tsx:1"]);
    expect(inlineStyles("x.tsx", "const s = {};\nconst a = <span style={s}>a</span>;")).toEqual(["x.tsx:2"]);
    expect(inlineStyles("x.tsx", 'createElement("p", { style: { margin: 0 } }, "a");')).toEqual(["x.tsx:1"]);
    expect(inlineStyles("x.tsx", 'const a = <p {...{style: s}} />;')).toEqual(["x.tsx:1"]);
    expect(inlineStyles("x.tsx", 'const a = <p {...{ "style": s }} />;')).toEqual(["x.tsx:1"]);
    expect(inlineStyles("x.tsx", '<p className="app-warn">styled by a class</p>')).toEqual([]);
  });
});
