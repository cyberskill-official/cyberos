// T-GOD02-10 (spec REQ-GOD-09; AC-105; revision v0.44): the GOD page lists each proposed act whose holding changed for the
// organization owner, each with its statement and its cancel control. With no such act the page shows no list.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
let data: Record<string, unknown> = {};
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }), usePathname: () => "/god" }));
vi.mock("@/ui/load", () => ({ loadView: async () => ({ actorId: "s", data }), frameData: async () => undefined, screenOff: async () => null }));
const { default: GodRecordPage } = await import("@/app/god/page");
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

const page = async (more: object) => { data = { head: { seq: 0, entry_sha256: null }, entries: [], can_correct: true, ...more }; return renderToStaticMarkup(await GodRecordPage() as ReactElement); };
const act = (id: string, holder: string | null) => ({ act_id: id, operation: "grant_god", subject_kind: "users", holder, created_at: "2026-12-25T00:00:00Z" });

describe("the acts whose holding changed, on the GOD page", () => {
  it("each act names its holder and has a link to its statement and a cancel button; the list comes before the entries", async () => {
    const html = await page({ changed_acts: [act("a1", "Holder Person"), act("a2", null)] });
    expect(html).toContain("Acts to cancel");
    expect([...html.matchAll(/data-waiting-act="(\w+)"/g)].map((m) => m[1])).toEqual(["a1", "a2"]);
    expect(html.match(/>Cancel this act<\/button>/g)).toHaveLength(2);
    for (const id of ["a1", "a2"]) expect(html).toContain(`href="/god/acts/${id}"`);
    expect(html).toContain("proposed by <bdi>Holder Person</bdi>"); expect(html).toContain("a person with no account");
    expect(html.indexOf("Acts to cancel")).toBeLessThan(html.indexOf("The override record has no entries yet."));
  });
  it("no act: no panel and no control; the answer of a server of the earlier release has no list, and the page still opens", async () => {
    for (const more of [{ changed_acts: [] }, {}]) {
      const html = await page(more);
      expect(html).toContain("Override record"); expect(html).not.toContain("Acts to cancel"); expect(html).not.toContain("Cancel this act");
    }
  });
});
