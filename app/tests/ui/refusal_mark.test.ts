// PR #350 review N-7 and N-8: a refusal's detail carries a mark the accessibility check finds it by (not its wording); a screen's
// own message (note) clears the page's region, as an action that begins does.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { readFileSync } from "node:fs";
import { refusal, REFUSAL_ATTR } from "@/ui/refusal";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

describe("refusal marks and the page region", () => {
  it("a refusal's folded detail carries the refusal mark; a refusal with no answer has no detail", () => {
    const h = renderToStaticMarkup(createElement("div", null, refusal({ ok: false, status: 409, data: { error: "CONFLICT", message: "x" } }, "Not saved: ")));
    expect(h).toMatch(new RegExp(`<details ${REFUSAL_ATTR}=""><summary>Details</summary><code>CONFLICT \\(409\\): x</code></details>`));
    expect(renderToStaticMarkup(createElement("div", null, refusal({ ok: false, status: 0, data: null })))).not.toContain("<details");
  });
  it("the accessibility check finds a refusal by the mark; note() clears the page region first", () => {
    const a11y = readFileSync(new URL("../../e2e/a11y.ts", import.meta.url), "utf8");
    expect(a11y).toContain(`d.hasAttribute("${REFUSAL_ATTR}")`);
    const announce = readFileSync(new URL("../../src/ui/announce.tsx", import.meta.url), "utf8");
    expect(announce).toMatch(/const note = useCallback\(\(message: ReactNode, tone: Tone = "alert"\) => \{ st\.arming\.take\("note"\); page\?\.clear\(\); show\(message, tone\); \}, \[st, show, page\]\);/);
  });
});
