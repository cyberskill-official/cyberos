// REC-AUDIT-005 db-discovery-ai-1#4 and #7 (REQ-J02-04, AC-08; F-090 residual). #4: on the discovery screen "Re-apply mine on top
// of current" only put the text back in the box, while in the draft editor the same button saves; nothing was applied and no
// message said so. #7: Apply is two calls (propose, then apply), each with a new request id, so a retry after a lost answer filed
// a second proposal on the old base and applied it, conflicting with the user's own first apply. The component runs no browser
// here: the source is checked, and the calls the screen makes are replayed against the real routes.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as applyRoute } from "@/app/api/v1/proposals/[proposalId]/apply/route";
import { POST as proposeRoute } from "@/app/api/v1/conversations/[conversationId]/proposals/route";
import { intentIds, intentSender } from "@/ui/outcomes";

const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "Discovery.tsx"), "utf8");
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
let draft: string; let conversation: string;
beforeAll(async () => {
  await boot();
  draft = (await q("create_draft", [state.project, "Apply retried", U.demo, randomUUID()])).draft_id;
  await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  conversation = (await q("start_conversation", [state.project, draft, "retry", U.demo, randomUUID()])).conversation_id;
});

describe("Re-apply mine applies on the current version (#4)", () => {
  it("the conflict panel's re-apply runs the apply with the box's text on the conflict's current version, busy and guarded", () => {
    expect(src).toMatch(/onKeepMine=\{\(\) => void keepMine\(conflict\.current\.version\)\}/);
    expect(src).toMatch(/const keepMine = \(base: number\) => guard\(async \(\) => \{\s*if \(applying\) return;\s*s\.begin\(\);/);
    expect(src).toMatch(/try \{ content = JSON\.parse\(proposal\); \} catch \{ s\.fail\("Proposal must be valid JSON"\); return; \}\s*setVersion\(base\); setApplying\(true\);\s*try \{ await proposeAndApply\(content, base\); \} finally \{ setApplying\(false\); \}/);
    expect(src).toMatch(/async function proposeAndApply\(content: Record<string, unknown>, base = version\)/);
    expect(src).toMatch(/\{ baseVersion: base, content, source: "manual"/);
  });
});

describe("a retried apply replays, it does not propose and apply a second time (#7)", () => {
  it("the screen keeps one request id per call of an intent and drops them once the server decided the apply", () => {
    // both calls go through the hook's intent form (T-STATE02-02 review M-3): the propose intent does not end on its own success,
    // and its version is the count of decided applies; the apply intent ends on each answer that the screen received
    expect(src).toMatch(/const p = await send\(\{ url: `\/api\/v1\/conversations\/\$\{conversationId\}\/proposals`, key: "proposal", body: \{ baseVersion: base, content, source: "manual" \},\s*version: decided\.current, settled: \(\) => false \}\);/);
    expect(src).toMatch(/const c = applyCall\(aiLoaded, content\);/);   // the loaded id, also when the page no longer lists it (review of 548784a10, M-1)
    expect(src).toMatch(/const r = await sendApply\(send, pid, c\.body, inDoubt\.current\.has\(pid\)\);\n\s*const a = r\.a; if \(r\.inDoubt\) inDoubt\.current\.add\(pid\); else inDoubt\.current\.delete\(pid\);/);
    expect(src).toMatch(/const call = \{ url: `\/api\/v1\/proposals\/\$\{proposalId\}\/apply`, key: `proposal-apply:\$\{proposalId\}`, body \};/);
    expect(src).toMatch(/const keep = keepsLoaded\(a\);\n\s*if \(!keep\) \{ setAiLoaded\(null\); decided\.current \+= 1; \}/);   // keepsLoaded: the rule, a tested function (fccd8aed0); a decided apply also ends the propose intent
    expect(src).not.toMatch(/requestId/);
  });
  it("the same calls sent again after a lost answer: one proposal, applied once, no conflict version", async () => {
    as(U.demo);
    const content = { intent: "mine" }; let n = 0; const fresh = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    // the routes as the hook's fetcher; the answers are kept, as a lost answer is still recorded on the server
    const ids: string[] = [];
    const fetcher = async (url: string, body?: unknown) => {
      const b = body as Record<string, unknown>; ids.push(b.requestId as string);
      const r = url.endsWith("/proposals")
        ? await res(proposeRoute(req("POST", b), ctx({ conversationId: conversation })))
        : await res(applyRoute(req("POST", b), ctx({ proposalId: url.split("/")[4] })));
      return { ok: r.status < 300, status: r.status, data: r.body };
    };
    const send = intentSender(intentIds(fresh), fetcher); const decided = 0;
    const attempt = async () => {
      const p = await send({ url: `/api/v1/conversations/${conversation}/proposals`, body: { baseVersion: 1, content, source: "manual" }, version: decided, settled: () => false });
      const proposalId = (p.data as { proposal_id: string }).proposal_id;
      // the first apply's answer is lost: the screen does not see it, so its intent stays open
      const applied = await send({ url: `/api/v1/proposals/${proposalId}/apply`, body: {}, settled: () => ids.length > 2 });
      return { proposalId, applied: { status: applied.status, body: applied.data as { version: number } } };
    };
    const first = await attempt();                            // applied on the server; the answer is lost
    expect(first.applied.status).toBe(200);
    const retry = await attempt();                            // same intent: same ids
    expect(ids.slice(2)).toEqual(ids.slice(0, 2));
    expect(retry.proposalId).toBe(first.proposalId);
    expect(retry.applied.status).toBe(200); expect(retry.applied.body.version).toBe(first.applied.body.version);
    const kinds = (await state.db!.query<{ kind: string }>(`select kind from draft_versions where draft_id = $1 order by created_at`, [draft])).rows.map((r) => r.kind);
    expect(kinds).toEqual(["accepted", "accepted"]);
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals where conversation_id = $1`, [conversation])).rows[0].n).toBe(1);
  });
});
