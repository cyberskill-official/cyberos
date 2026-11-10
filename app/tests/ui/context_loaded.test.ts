// REC-AUDIT-005 H4 (AC-05, REQ-J02-03, REQ-AI-06: the selected context shown is what is sent). The discovery page loads the
// conversation's live selections from the server, with the filter create_inference_request composes with. Before, the list
// started empty on every visit while the selections stayed active: they were sent with the next request and could not be removed.
// The real page is rendered as server markup against the PGlite-backed harness, as tests/ui/denial_status.test.ts does.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
let kept: string; let byAnother: string; let removed: string; let conversation: string;

beforeAll(async () => {
  await boot();
  // a draft is selectable once it has content (select_context reads its accepted version)
  const draft = async (title: string) => {
    const id = (await q("create_draft", [state.project, title, U.demo, rid()])).draft_id;
    await q("save_draft", [state.project, id, 0, JSON.stringify({ intent: title }), U.demo, rid()]);
    return id;
  };
  kept = await draft("Kept"); byAnother = await draft("Selected by another member"); removed = await draft("Removed");
  conversation = (await q("start_conversation", [state.project, kept, "context", U.demo, rid()])).conversation_id;
  await q("select_context", [conversation, "draft", kept, U.demo, rid()]);
  await q("select_context", [conversation, "draft", byAnother, U.stephen, rid()]);
  const gone = await q("select_context", [conversation, "draft", removed, U.demo, rid()]);
  await q("deselect_context", [gone.selection_id, U.demo, rid()]);
});

describe("the discovery page shows the context a request will send (REC-AUDIT-005 H4)", () => {
  it("lists every live selection of the conversation on load, whoever made it, each with its Remove button; a removed one is not listed", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
    for (const id of [kept, byAnother]) {
      expect(html).toContain(`<code>draft:${id}</code>`);
      expect(html).toContain(`aria-label="Remove draft:${id}"`);
    }
    expect(html).not.toContain(`<code>draft:${removed}</code>`);
    expect(html.indexOf(`draft:${kept}`)).toBeLessThan(html.indexOf(`draft:${byAnother}`));   // oldest first, as the request composes them
  });
  it("the list is exactly what create_inference_request composes", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
    const sent = await q("create_inference_request", [conversation, null, "discovery.propose", "gen-draft-v1", U.demo, rid()]);
    const ctx = (sent.request as unknown as { selected_context: Array<{ ref_type: string; ref_id: string }> }).selected_context;
    expect(ctx.map((c) => `${c.ref_type}:${c.ref_id}`)).toEqual([`draft:${kept}`, `draft:${byAnother}`]);
    expect([...html.matchAll(/<code>(draft:[0-9a-f-]+)<\/code>/g)].map((m) => m[1])).toEqual(ctx.map((c) => `${c.ref_type}:${c.ref_id}`));
  });
});
