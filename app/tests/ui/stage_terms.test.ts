// e2ebase-review-lows item 5: StageLine linked only the first glossary term of a stage statement. Each term links at its first
// use in the statement (REQ-DAY-08); a longer term is found before a shorter one inside it.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { linkTerms } from "@/ui/StageLine";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = (t: string) => renderToStaticMarkup(createElement("p", null, linkTerms(t)));
const links = (h: string) => [...h.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);

describe("glossary terms in a stage statement", () => {
  it("each term links once, in the order of the statement", () => {
    expect(links(html("The Evidence reviewer assesses it, then Delivery acceptance (Gate 2) follows; the Evidence reviewer acts again."))).toEqual(["Evidence reviewer", "Delivery acceptance (Gate 2)"]);
  });
  it("a shorter term inside a longer one is not linked on its own; text with no term is unchanged", () => {
    expect(links(html("Delivery acceptance (Gate 2) waits."))).toEqual(["Delivery acceptance (Gate 2)"]);
    expect(html("Nothing to link here.")).toBe("<p>Nothing to link here.</p>");
  });
});
