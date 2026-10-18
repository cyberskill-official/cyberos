// T-PILOT01-02 (AC-48; REQ-J02-06): the discovery screen shows every answered question with its answer and every retracted
// assumption with its retraction time, in the order current_question returns them (tests/discovery.test.ts checks that order).
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { DiscoveryHistory } from "@/app/projects/[projectId]/discovery/[conversationId]/Discovery";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

describe("discovery history on screen (AC-48)", () => {
  it("lists answered questions with answers and retracted assumptions with retraction time, in order", () => {
    const html = renderToStaticMarkup(createElement(DiscoveryHistory, { history: [
      { kind: "retracted", id: "a1", text: "Desktop only", source: "manual", at: "2026-10-18T10:00:00Z" },
      { kind: "answered", question_id: "q1", seq: 1, question: "Which browsers?", answer: "Chrome and Firefox", source: "manual", at: "2026-10-18T10:05:00Z" },
    ] }));
    const order = ["Desktop only", "2026-10-18T10:00:00Z", "Which browsers?", "Chrome and Firefox"].map((s) => html.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(html).toMatch(/<time[^>]*dateTime="2026-10-18T10:00:00Z"/i);
    expect(html).toMatch(/[Rr]etracted/);
  });
  it("says so when nothing is answered or retracted yet", () => {
    expect(renderToStaticMarkup(createElement(DiscoveryHistory, { history: [] }))).toMatch(/Nothing answered or retracted yet/);
  });
});
