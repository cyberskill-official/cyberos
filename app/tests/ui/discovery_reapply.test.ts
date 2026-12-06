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
import { intentRequest } from "@/ui/outcomes";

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
    expect(src).toMatch(/proposeIntent\.current = intentRequest\(proposeIntent\.current, JSON\.stringify\(\[base, content\]\), rid\);/);
    expect(src).toMatch(/requestId: proposeIntent\.current\.id/);
    expect(src).toMatch(/applyIntent\.current = intentRequest\(applyIntent\.current, JSON\.stringify\(\[id, c\.body\]\), rid\);/);
    expect(src).toMatch(/requestId: applyIntent\.current\.id/);
    expect(src).toMatch(/if \(a\?\.ok \|\| a\?\.status === 409\) \{ proposeIntent\.current = null; applyIntent\.current = null; \}/);
    expect(src).toMatch(/if \(a && a\.status !== 0\) setAiLoaded\(null\);/);
  });
  it("the same calls sent again after a lost answer: one proposal, applied once, no conflict version", async () => {
    as(U.demo);
    const content = { intent: "mine" }; let n = 0; const fresh = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    const send = async (pi: { key: string; id: string } | null, ai: { key: string; id: string } | null) => {
      const p = intentRequest(pi, JSON.stringify([1, content]), fresh);
      const proposed = await res(proposeRoute(req("POST", { baseVersion: 1, content, source: "manual", requestId: p.id }), ctx({ conversationId: conversation })));
      const a = intentRequest(ai, JSON.stringify([proposed.body.proposal_id, {}]), fresh);
      return { p, a, proposalId: proposed.body.proposal_id as string, applied: await res(applyRoute(req("POST", { requestId: a.id }), ctx({ proposalId: proposed.body.proposal_id }))) };
    };
    const first = await send(null, null);                     // applied on the server; the answer is lost
    expect(first.applied.status).toBe(200);
    const retry = await send(first.p, first.a);                // same intent: same ids
    expect(retry.p.id).toBe(first.p.id); expect(retry.a.id).toBe(first.a.id);
    expect(retry.proposalId).toBe(first.proposalId);
    expect(retry.applied.status).toBe(200); expect(retry.applied.body.version).toBe(first.applied.body.version);
    const kinds = (await state.db!.query<{ kind: string }>(`select kind from draft_versions where draft_id = $1 order by created_at`, [draft])).rows.map((r) => r.kind);
    expect(kinds).toEqual(["accepted", "accepted"]);
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals where conversation_id = $1`, [conversation])).rows[0].n).toBe(1);
  });
});
