// REC-AUDIT-005 db-gates-2#4 (spec section 13 row 1: explicit unavailable state with its reason, no silent fallback): the discovery
// banner was computed from the pause flag alone and always said "unavailable", also when the approver had made an enabled profile the
// project's default and "Compose AI request" queued a job. It now mirrors create_inference_request's order: paused, then the default
// profile (inference_request_refusal), and shows no banner when neither refuses. The cap is not predicted (its refusal is shown).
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
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
let conversation: string; let profile: string;
const page = async () => renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
const BANNER = "<strong>AI assistance unavailable</strong>";

beforeAll(async () => {
  await boot(); as(U.demo);
  const draft = (await q("create_draft", [state.project, "Available", U.demo, rid()])).draft_id;
  await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, rid()]);
  profile = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
  conversation = (await q("start_conversation", [state.project, draft, "available", U.demo, rid()])).conversation_id;
});

describe("the discovery banner follows the project's default profile (db-gates-2#4)", () => {
  it("no default profile: unavailable, with the profile reason", async () => {
    expect(await page()).toContain(`${BANNER} — no enabled profile is eligible for this project.`);
  });
  it("an enabled default profile: no unavailable banner, as a request would be queued", async () => {
    await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by, is_default) values ($1, $2, $3, true)`, [state.project, profile, U.stephen]);
    expect(await page()).not.toContain(BANNER);
    // the database agrees: the request the screen sends (no profile named) is queued
    expect((await q("create_inference_request", [conversation, null, "discovery.propose", "gen-draft-v1", U.demo, rid()])).status).toBe("queued");
  });
  it("the default profile disabled by S: unavailable again, never a silent fallback", async () => {
    await state.db!.query(`update profiles set enabled = false where id = $1`, [profile]);
    expect(await page()).toContain(`${BANNER} — no enabled profile is eligible for this project.`);
  });
  it("a pause comes first, with its reason", async () => {
    await state.db!.query(`insert into project_settings (project_id, ai_paused, paused_reason) values ($1, true, 'budget review')
      on conflict (project_id) do update set ai_paused = true, paused_reason = 'budget review'`, [state.project]);
    expect(await page()).toContain(`${BANNER} — AI assistance is paused by the project&#x27;s approver: budget review.`);
  });
});

// T-KEYS01-05 (REQ-KEY-01, REQ-KEY-06; spec section 13): a request on a cloud profile refused for its key or its requester is shown
// ended with the reason in plain words, and manual work stays available (REQ-J02-05).
describe("a request refused for its key names the reason and keeps manual work (T-KEYS01-05)", () => {
  it("key_unavailable, key_invalid, requester_not_member and holding_revoked each read as a sentence with no code; the status region keeps manual work", async () => {
    const { FollowedJob, refusedText } = await import("@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest");
    const { createElement } = await import("react");
    for (const reason of ["key_unavailable", "key_invalid", "requester_not_member", "holding_revoked"]) {
      const html = renderToStaticMarkup(createElement(FollowedJob, { job: { job_id: "j1", status: "refused", state: "refused", reason, failure: null, attempts: 0, availability: [],
        expires_at: null, proposal_id: null, stale_draft: null, assurance_tier: null, workstation: { paired_devices: 0, last_seen_at: null, connected: false }, manual_work_available: true } }));
      expect(html).toContain(`<strong>AI request ended</strong> — ${refusedText(reason)}. Manual editing stays fully available.`);
      expect(html).not.toContain(reason);
    }
    expect(refusedText("key_unavailable")).toMatch(/no usable AI key/);
    // T-GOD03-11: the words of spec REQ-GOD-01
    expect(refusedText("holding_revoked")).toBe("the rule-override right under which this request was queued was taken back, so nothing was proposed; a current holder can make the request again");
    expect(refusedText("key_invalid")).toMatch(/provider did not accept the key/);
  });
});
