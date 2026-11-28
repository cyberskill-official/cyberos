// REC-AUDIT-005 db-discovery-ai-1#0 (REQ-J02-04 "the user must reconcile"; spec section 13 "Save conflict: reconciliation
// required"): a save conflict is kept as a conflict version and the resume queue lists "Save conflict to reconcile", linking to the
// draft page; but the page read only the current version, so opened from the queue, another tab or a later visit it showed no
// conflict and no "yours" text. The page now reads the viewer's conflict still to reconcile, by resume_view's rule, and opens on it.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
// the draft screen's own controls (T-UX01-05: start a discovery, make a package) open the record they create, so they hold a router
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DraftPage from "@/app/projects/[projectId]/drafts/[draftId]/page";
import { GET as draftGet } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
let draft: string;
const page = async () => renderToStaticMarkup(await DraftPage({ params: Promise.resolve({ projectId: state.project, draftId: draft }) }));
const queued = async (actor: string) => ((await q("resume_view", [actor])).projects as Array<{ waiting: Array<{ kind: string; href: string }> }>)
  .flatMap((p) => p.waiting).filter((i) => i.kind === "conflict" && i.href.endsWith(draft));

beforeAll(async () => {
  await boot();
  draft = (await q("create_draft", [state.project, "Two editors", U.demo, rid()])).draft_id;
  await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "theirs-v1" }), U.stephen, rid()]);
  expect((await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "mine-on-v0" }), U.demo, rid()])).status).toBe("conflict");
});

describe("a queued save conflict opens on the draft page (db-discovery-ai-1#0)", () => {
  it("a fresh load shows the conflict state with both versions to the author whose save conflicted", async () => {
    expect(await queued(U.demo)).toHaveLength(1);
    as(U.demo);
    const html = await page();
    expect(html).toContain("Someone saved a newer version while you were editing");
    expect(html).toMatch(/<h3>Current version<\/h3><p><a [^>]*href="\/help#term-version">Version<\/a> 1\.<\/p>/); expect(html).toContain("<h3>Your text</h3><p>Written on version 0.</p>");
    expect(html).toContain("theirs-v1"); expect(html).toContain("mine-on-v0");
    expect(html).toMatch(/<button>Re-apply mine on top of current<\/button>/);
    const r = await res(draftGet(req("GET"), ctx({ projectId: state.project, draftId: draft })));
    expect(r.body.conflict).toMatchObject({ status: "conflict", current: { version: 1, content: { intent: "theirs-v1" } }, yours: { base_version: 0, content: { intent: "mine-on-v0" } } });
  });
  it("another member sees no conflict of someone else's", async () => {
    as(U.stephen);
    expect(await page()).not.toContain("Someone saved a newer version");
  });
  it("a later accepted save by the author reconciles it: the queue item and the page's conflict go together", async () => {
    await q("save_draft", [state.project, draft, 1, JSON.stringify({ intent: "reconciled" }), U.demo, rid()]);
    expect(await queued(U.demo)).toHaveLength(0);
    as(U.demo);
    expect(await page()).not.toContain("Someone saved a newer version");
  });
});
