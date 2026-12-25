// REC-AUDIT-005 ui-client-1 #6: while the conversation was being read, and after that read failed, the discovery screen drew the
// empty state ("No open question. Queue one below.", "Nothing answered or retracted yet.") for a conversation that may have both,
// and offered no way to read it again. The screen now says it is loading; a failed first read says the conversation is not loaded
// and offers "Load again" through the action hook; the empty texts are shown only for a loaded conversation.
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { Discovery } from "@/app/projects/[projectId]/discovery/[conversationId]/Discovery";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "Discovery.tsx"), "utf8");

describe("the discovery screen shows loading and a failed load as such, never as empty (ui-client-1 #6)", () => {
  it("before the conversation is read: loading, no empty-state text", () => {
    const html = renderToStaticMarkup(createElement(Discovery, { conversationId: "c1", draftId: "d1", draftVersion: 1, aiState: { available: true } }));
    expect(html).toContain("Loading the conversation…");
    expect(html).not.toContain("No open question");
    expect(html).not.toContain("Nothing answered or retracted yet");
  });
  it("a failed first read is a state with Load again through the action hook; only the first read sets it", () => {
    expect(src).toMatch(/state === "failed" \? <p>The conversation is not loaded\. <button disabled=\{busy\} onClick=\{\(\) => void loadAgain\(\)\}>Load again<\/button><\/p>/);
    expect(src).toMatch(/async function loadAgain\(\) \{\s*s\.begin\(\);\s*const r = await refresh\(\);\s*if \(r\?\.ok\) s\.say\([^)]*\); else s\.fail\(/);
    expect(src.match(/refused\("Could not load the conversation", r, ENDED_RELOAD\)/g)).toHaveLength(2);   // no promise that typed text stays
    expect(src.match(/"failed"\)/g)?.length).toBe(1);   // the mount effect's setState only; done() keeps what is shown
    expect(src).toMatch(/\{loaded && <DiscoveryHistory history=\{loaded\.history\} \/>\}/);
  });
});
