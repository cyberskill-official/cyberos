// p3-cosmetic (gate 2 review 2026-11-02, note 1): the revision screen shows the specification as labelled fields, not raw JSON.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { SpecFields } from "@/ui/SpecFields";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = (spec: unknown) => renderToStaticMarkup(createElement(SpecFields, { spec }));

describe("the specification on the revision screen", () => {
  it("title, text and requirements are labelled fields; other keys are folded JSON", () => {
    const h = html({ title: "Zip export", text: "line a\nline b", requirements: ["R one", "R two"], version: 3 });
    expect(h).toContain("<dt>Title</dt><dd>Zip export</dd>");
    expect(h).toContain("<dt>Text</dt><dd><span>line a</span><span><br/>line b</span></dd>");
    expect(h).toContain("<dt>Requirements</dt><dd><ul><li>R one</li><li>R two</li></ul></dd>");
    expect(h).toMatch(/<dt>Other fields<\/dt><dd><details><summary>As JSON<\/summary><pre>\{\n {2}&quot;version&quot;: 3\n\}<\/pre>/);
    expect(h).not.toContain("&quot;title&quot;");
  });
  it("missing fields say none; no other fields, no folded JSON; a value that is not an object stays JSON", () => {
    const h = html({});
    expect(h.match(/<em>none<\/em>/g)).toHaveLength(3);
    expect(h).not.toContain("Other fields");
    expect(html("plain")).toBe("<pre>&quot;plain&quot;</pre>");
    expect(html(undefined)).toBe("<pre>null</pre>");
  });
});
