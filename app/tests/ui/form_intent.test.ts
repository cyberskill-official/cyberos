// T-STATE02-08 deciding evidence, plan row 93 (spec REQ-UI-03 (7), AC-93; revision v0.37, R8): a form keeps one request id for
// its act until the server records its answer (a success, or a refusal that it stores, as `settled` says; a chain ends at its
// last step), or until the conflict of an id used again. A changed resend after a lost answer uses the same id, also when it names
// another target. The server refuses it when it recorded the first request, and the screen says so and asks for a reload. When
// the server recorded nothing, the changed request is recorded once.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { composeOutcome, gate2Refusal, intentIds, intentSender } from "@/ui/outcomes";
import { ID_USED_AGAIN, idUsedAgain, refusalSentence } from "@/ui/refusal";
import { areaVersion } from "@/ui/announce";
import { createRequire } from "node:module";
import { Fragment, createElement, type ReactElement, type ReactNode } from "react";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const text = (n: ReactNode) => renderToStaticMarkup(createElement(Fragment, null, n));

const SRC = join(__dirname, "..", "..", "src");
/** The forms of the task: each action whose body holds a value that the person typed or picked (R8). */
const FORMS = [
  "app/admin/AdminActions.tsx",
  "app/projects/[projectId]/packages/[packageId]/RevisionForm.tsx",
  "app/runners/RunnerList.tsx",
  "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx",
  "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx",
  "app/projects/[projectId]/capabilities/CapabilityActions.tsx",
  "app/projects/[projectId]/packages/[packageId]/HandoffPanel.tsx",
  "ui/IndependentReviewForm.tsx",
  "app/projects/[projectId]/packages/[packageId]/PackageActions.tsx",
  "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx",
  "app/projects/[projectId]/coverage/CoverageActions.tsx",
  "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/CriterionTable.tsx",
  "app/projects/[projectId]/drafts/[draftId]/DraftActions.tsx",
  "app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx",
  "app/projects/[projectId]/ProjectActions.tsx",
  "app/god/CorrectionForm.tsx",
  "app/projects/[projectId]/AdapterSettings.tsx",
  "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ProofActions.tsx",
  "app/devices/DeviceActions.tsx",
];

/** Each request object of a module (`{ url: ... }`) as "line: text", with its text up to the close of the object. */
function requests(src: string): Array<{ line: number; text: string }> {
  const found: Array<{ line: number; text: string }> = [];
  for (const m of src.matchAll(/\{\s*url\s*:/g)) {
    let depth = 0; let quote: string | null = null; let i = m.index!;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { depth--; if (depth === 0) break; }
    }
    found.push({ line: src.slice(0, m.index).split("\n").length, text: src.slice(m.index, i + 1) });
  }
  return found;
}
/** Whether the request object gives `key` at its own level (not inside its body). */
function hasKey(text: string): boolean {
  let depth = 0; let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (depth === 1 && /^[\s,{]key:/.test(text.slice(i - 1, i + 4))) return true;
  }
  return false;
}

describe("each form names its act with a key (AC-93)", () => {
  it("every request of the listed forms has a key", () => {
    const missing = FORMS.flatMap((rel) => requests(readFileSync(join(SRC, rel), "utf8")).filter((r) => !hasKey(r.text)).map((r) => `${rel}:${r.line}`));
    expect(missing).toEqual([]);
    // each form sends at least one request, so a file that moves is found
    for (const rel of FORMS) expect(requests(readFileSync(join(SRC, rel), "utf8")).length, rel).toBeGreaterThan(0);
  });
  it("the check finds a request without a key, and does not take a key of the body for one (fixtures)", () => {
    expect(requests(`run({ url: "/a", body: { key: k } })`).map((r) => hasKey(r.text))).toEqual([false]);
    expect(requests(`run({ url: "/a", key: "act", body: {} })`).map((r) => hasKey(r.text))).toEqual([true]);
    expect(requests(`run({ url: \`/a/\${x}\`, body: { a: { key: 1 } } }, "ok")`).map((r) => hasKey(r.text))).toEqual([false]);
  });
});

/** The answer to a request id used again with other inputs, as the route layer gives it (migration 0230; errors.ts). */
const CONFLICT = { ok: false, status: 409, data: { error: "CONFLICT", reason: "core:invariant", conflict: "request_id_reused", message: "[core:invariant] x" } };

/** A server that records the first request under each id with its inputs, as migration 0230 does: the same inputs get the first
 *  answer; other inputs get the conflict. `lose` drops the answer of the next request on the way back; `drop` drops the next
 *  request on the way to the server, which then records nothing. */
function server() {
  const stored = new Map<string, { inputs: string; answer: { ok: boolean; status: number; data: unknown } }>();
  const made: string[] = []; const state = { lose: false, drop: false };
  const conflict = CONFLICT;
  const fetcher = async (url: string, body?: unknown) => {
    if (state.drop) { state.drop = false; return { ok: false, status: 0, data: null }; }
    const { requestId, ...rest } = body as { requestId: string };
    const inputs = JSON.stringify([url, rest]);
    let r = stored.get(requestId);
    if (r && r.inputs !== inputs) return conflict;
    if (!r) { made.push(inputs); r = { inputs, answer: { ok: true, status: 201, data: { n: made.length } } }; stored.set(requestId, r); }
    if (state.lose) { state.lose = false; return { ok: false, status: 0, data: null }; }
    return r.answer;
  };
  return { fetcher, made, state };
}

describe("a changed resend after a lost answer (AC-93)", () => {
  it("the same body gets the first answer; the server recorded one request", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    const call = { url: "/api/v1/projects", key: "project-create", body: { name: "A" }, version: areaVersion(null, 0) };
    s.state.lose = true;
    expect((await send(call)).status).toBe(0);
    expect(await send(call)).toEqual({ ok: true, status: 201, data: { n: 1 } });
    expect(s.made).toHaveLength(1);
  });
  it("a changed body uses the same id, gets the conflict, and the screen gives the reload words; the intent then ends", async () => {
    const s = server(); const ids: string[] = []; let n = 0;
    const send = intentSender(intentIds(() => { ids.push(`id-${++n}`); return `id-${n}`; }), s.fetcher);
    s.state.lose = true;
    expect((await send({ url: "/api/v1/projects", key: "project-create", body: { name: "A" } })).status).toBe(0);
    const changed = await send({ url: "/api/v1/projects", key: "project-create", body: { name: "A edited" } });
    expect(changed.status).toBe(409);
    expect(idUsedAgain(changed)).toBe(true);
    expect(refusalSentence(changed)).toBe(ID_USED_AGAIN);
    // the words of revision v0.38: the first request was answered, the changed one not done; never "saved" (it can be a refusal)
    expect(ID_USED_AGAIN).toMatch(/already answered your first request/); expect(ID_USED_AGAIN).toMatch(/was not done/);
    expect(ID_USED_AGAIN).toMatch(/reload the page/); expect(ID_USED_AGAIN).not.toMatch(/saved/i);
    expect(s.made).toEqual([JSON.stringify(["/api/v1/projects", { name: "A" }])]);
    // the conflict ended the intent: the next send is new, and the server records it
    expect((await send({ url: "/api/v1/projects", key: "project-create", body: { name: "B" } })).ok).toBe(true);
    expect(ids).toEqual(["id-1", "id-2"]);
  });
  it("a changed resend that names another target uses the same id and is refused in the same way", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    s.state.lose = true;
    expect((await send({ url: "/api/v1/projects/p1/approver", key: "approver:p1", body: { userId: "u1" } })).status).toBe(0);
    // the row's key names the act; the person picks another approver for the same row
    expect(idUsedAgain(await send({ url: "/api/v1/projects/p1/approver", key: "approver:p1", body: { userId: "u2" } }))).toBe(true);
    s.state.lose = true;
    expect((await send({ url: "/api/v1/findings/f1/resolutions", key: "finding-resolution", body: { text: "t" } })).status).toBe(0);
    // another finding picked in the same form: another route, the same act
    expect(idUsedAgain(await send({ url: "/api/v1/findings/f2/resolutions", key: "finding-resolution", body: { text: "t" } }))).toBe(true);
    expect(s.made).toHaveLength(2);
  });
  it("a changed request that the server did not record is recorded once", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    s.state.drop = true;   // the first request is lost on the way to the server: it records nothing
    expect((await send({ url: "/api/v1/projects", key: "project-create", body: { name: "A" } })).status).toBe(0);
    s.state.lose = true;   // the changed request is recorded under the same id; its answer is lost
    expect((await send({ url: "/api/v1/projects", key: "project-create", body: { name: "A edited" } })).status).toBe(0);
    expect((await send({ url: "/api/v1/projects", key: "project-create", body: { name: "A edited" } })).ok).toBe(true);
    expect(s.made).toEqual([JSON.stringify(["/api/v1/projects", { name: "A edited" }])]);
  });
  it("a refusal that the server stores ends the intent (settled); one that it does not store keeps the id", async () => {
    const ids: string[] = []; let answer = { ok: false, status: 422, data: { error: "REFUSED" } };
    const send = intentSender(intentIds(() => `id-${ids.length + 1}`), async (_u: string, b?: unknown) => { ids.push((b as { requestId: string }).requestId); return answer; });
    const settled = (r: { ok: boolean; status?: number }) => r.ok || r.status === 422;
    await send({ url: "/api/v1/inference/requests", key: "inference-request", body: { q: 1 }, settled });
    await send({ url: "/api/v1/inference/requests", key: "inference-request", body: { q: 2 }, settled });
    expect(ids).toEqual(["id-1", "id-2"]);   // stored: the edited send is a new act
    answer = { ok: false, status: 403, data: { error: "FORBIDDEN" } };
    await send({ url: "/api/v1/inference/requests", key: "inference-request", body: { q: 3 }, settled });
    await send({ url: "/api/v1/inference/requests", key: "inference-request", body: { q: 4 }, settled });
    expect(ids.slice(2)).toEqual(["id-3", "id-3"]);   // not stored: the edited send keeps the id
  });
  it("a chain keeps its first step's id until its last step is answered (discovery: propose, then apply)", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    let decided = 0;
    const propose = (content: string) => send({ url: "/api/v1/conversations/c/proposals", key: "proposal", body: { content }, version: decided, settled: () => false });
    expect((await propose("v1")).ok).toBe(true);
    expect((await propose("v1")).data).toEqual({ n: 1 });          // the apply was not answered: the propose replays
    expect(idUsedAgain(await propose("v1 edited"))).toBe(true);    // an edited content after the recorded proposal: the conflict
    decided += 1;                                                  // the apply was answered: the chain ends
    expect((await propose("v2")).data).toEqual({ n: 2 });
  });
  it("the conflict is known by its field, never by its words or its code alone", () => {
    expect(idUsedAgain(CONFLICT)).toBe(true);
    // the words of the database without the field: another core:invariant refusal, or an old server
    expect(idUsedAgain({ status: 409, data: { reason: "core:invariant", message: "[core:invariant] x: request id already used for another request" } })).toBe(false);
    expect(idUsedAgain({ status: 422, data: { conflict: "request_id_reused" } })).toBe(false);
    expect(idUsedAgain(null)).toBe(false);
  });
  it("the AI request and the Gate 2 decision give the reload words for this conflict, and keep their own words for their 409 (review point 7)", () => {
    const ai = composeOutcome(CONFLICT);
    expect(ai.kind).toBe("message");
    expect(text((ai as { message: ReactNode }).message)).toContain(ID_USED_AGAIN);
    expect(composeOutcome({ ok: false, status: 409, data: { error: "CONFLICT" } })).toEqual({ kind: "message", message: "An AI request for this conversation is already waiting or running." });
    const g = gate2Refusal(CONFLICT, "a".repeat(64), null);
    expect(g.kind).toBe("message");
    expect(text((g as { message: ReactNode }).message)).toContain(ID_USED_AGAIN);
    expect(gate2Refusal({ ok: false, status: 409, data: { verdict: "accepted", decided_at: "t" } }, "a".repeat(64), null).kind).toBe("decided");
  });
});
