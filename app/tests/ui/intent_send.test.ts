// REC-AUDIT-006 (second state-machine audit, area D), DEC-248 clause 5: a client action is busy until settled and sends one
// request id per intent.
// UI-1: the discovery forms and the context and AI request section had no busy state and made a new request id for each click, so a
// double click stored two questions, assumptions or selections, or queued two AI jobs; a retry after no answer stored again.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { composeOutcome, inferenceSettled, intentIds, intentSender } from "@/ui/outcomes";

type Sent = { url: string; body: unknown; method?: string };
type Res = { ok: boolean; status: number; data: unknown };
/** A fake api(): it records each request and answers with the next result of `answers` (the last one again when they run out). */
function fake(answers: Res[]) {
  const sent: Sent[] = []; let i = 0;
  const fetcher = async (url: string, body?: unknown, method?: string): Promise<Res> => { sent.push({ url, body, method }); return answers[Math.min(i++, answers.length - 1)]; };
  let n = 0;
  return { sent, send: intentSender(intentIds(() => `id-${++n}`), fetcher) };
}
const OK: Res = { ok: true, status: 201, data: {} }; const NO_ANSWER: Res = { ok: false, status: 0, data: null }; const REFUSED: Res = { ok: false, status: 422, data: {} };
const idOf = (x: Sent) => (x.body as { requestId?: string } | undefined)?.requestId ?? new URL(`http://h${x.url}`).searchParams.get("requestId");
const Q = { url: "/api/v1/conversations/c1/questions", body: { text: "Which users?", source: "manual" } };

describe("one request id per intent (UI-1)", () => {
  it("two sends of one intent before an answer (a double click) carry the same request id, so the server stores it once", async () => {
    const f = fake([OK]);
    await Promise.all([f.send(Q), f.send(Q)]);
    expect(f.sent).toHaveLength(2);
    expect(idOf(f.sent[0])).toBe(idOf(f.sent[1]));
    expect(f.sent[0]).toEqual({ url: Q.url, body: { text: "Which users?", source: "manual", requestId: "id-1" }, method: "POST" });
  });
  it("a retry after no answer reuses the id, so the server replays what it stored", async () => {
    const f = fake([NO_ANSWER, OK]);
    expect((await f.send(Q)).status).toBe(0);
    expect((await f.send(Q)).ok).toBe(true);
    expect(idOf(f.sent[1])).toBe(idOf(f.sent[0]));
  });
  it("no answer puts the intent in doubt: a later refusal keeps the id, and only a success ends it (review of 828bbf16a, H-1)", async () => {
    const f = fake([NO_ANSWER, REFUSED, OK, OK]);
    await f.send(Q); await f.send(Q); await f.send(Q); await f.send(Q);
    expect(idOf(f.sent[1])).toBe(idOf(f.sent[0]));
    expect(idOf(f.sent[2])).toBe(idOf(f.sent[1]));
    expect(idOf(f.sent[3])).not.toBe(idOf(f.sent[2]));
  });
  it("an intent not in doubt ends on a refusal that arrived, so the same text sent again is a new request (review of ee682482c, H-2)", async () => {
    const f = fake([REFUSED, OK]);
    await f.send(Q); await f.send(Q);
    expect(idOf(f.sent[1])).not.toBe(idOf(f.sent[0]));
  });
  it("another body, route or method is another intent", async () => {
    const f = fake([NO_ANSWER]);
    await f.send(Q);
    await f.send({ ...Q, body: { text: "Which data?", source: "manual" } });
    await f.send({ url: "/api/v1/assumptions/a1", body: { status: "confirmed" }, method: "PATCH" });
    await f.send({ url: "/api/v1/assumptions/a1", body: { status: "retracted" }, method: "PATCH" });
    expect(new Set(f.sent.map(idOf)).size).toBe(4);
    expect(f.sent[2].method).toBe("PATCH");
  });
  it("idIn query: the id goes in the query string and the request has no body (the DELETE of a context selection)", async () => {
    const f = fake([NO_ANSWER, OK]);
    const del = { url: "/api/v1/conversations/c1/context/s1", body: {}, method: "DELETE", idIn: "query" as const };
    await f.send(del); await f.send(del);
    expect(f.sent[0]).toEqual({ url: "/api/v1/conversations/c1/context/s1?requestId=id-1", body: undefined, method: "DELETE" });
    expect(f.sent[1].url).toBe(f.sent[0].url);
  });
});

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", ...p), "utf8");
const DISC = ["app", "projects", "[projectId]", "discovery", "[conversationId]"];

describe("the discovery screen sends through the shared hook (UI-1)", () => {
  // every action button is disabled while busy: tests/ui/action_busy.test.ts lists both files
  for (const f of ["Discovery.tsx", "ContextAndRequest.tsx"]) it(`${f}: no request id is made per click; each action runs inside guard`, () => {
    const s = src(...DISC, f);
    expect(s).toMatch(/const \{ guard, send, busy, s \} = useAction\(\);/);
    expect(s).not.toMatch(/requestId: rid\(\) \}\)\.catch|\?requestId=\$\{rid\(\)\}/);
    expect(s).not.toMatch(/\.catch\(\(\) => null\)/);   // api() never rejects (L-12)
    expect(s).not.toMatch(/useActionStatus/);
  });
  it("Discovery: every write goes through send, the propose-and-apply chain too (T-STATE02-02 review M-3)", () => {
    const s = src(...DISC, "Discovery.tsx");
    for (const fn of ["submitAnswer", "queueQuestion", "addAssumption", "setAssumption", "discard", "applyProposal", "keepMine"])
      expect(s, fn).toMatch(new RegExp(`const ${fn} = \\([^)]*\\) => guard\\(async \\(\\) => \\{`));
    expect(s.match(/await send\(\{/g)).toHaveLength(6);
    expect(s.match(/await send\(call\)/g)).toHaveLength(2);   // sendApply: the apply, and its one resend (review of 548784a10, M-1)
    expect(s).not.toMatch(/intentRequest|requestId/);
    expect(s.match(/requestId: rid\(\)/g)).toBeNull();
  });
  it("ContextAndRequest: add, remove, request and cancel go through send; remove sends its id in the query", () => {
    const s = src(...DISC, "ContextAndRequest.tsx");
    for (const fn of ["add", "remove", "request", "cancel"]) expect(s, fn).toMatch(new RegExp(`const ${fn} = \\([^)]*\\) => guard\\(async \\(\\) => \\{`));
    expect(s).toMatch(/send\(\{ url: `\/api\/v1\/conversations\/\$\{conversationId\}\/context\/\$\{x\}`, key: `context-remove:\$\{x\}`, stateful: true, body: \{\}, method: "DELETE", idIn: "query" \}\)/);
    expect(s).toMatch(/cancel: \(id\) => send\(\{ url: `\/api\/v1\/inference\/jobs\/\$\{id\}\/cancel`, key: `job-cancel:\$\{id\}`, body: \{\} \}\)/);
  });
});

// Review round 1, H-1: create_inference_request stores a refused request (402 cap, 423 paused, profile or key) under its request id.
// When the intent kept that id, the next click replayed the old refusal after AI resumed or a key was saved, until a reload.
describe("a refusal the server stored under the request id ends the intent (review round 1, H-1)", () => {
  const R = { url: "/api/v1/inference/requests", body: { conversationId: "c1", profileId: null },
    settled: (x: { ok: boolean; status?: number; data?: unknown }) => inferenceSettled(x as Res) };
  const captured = (status: number, reason: string): Res => ({ ok: false, status,
    data: { status: "refused", reason, request: {}, request_sha256: "a".repeat(64), allowance: { cap_usd: 1 } } });
  it("a captured 423 (AI paused) ends the intent: the next click, after AI resumes, sends a new request id", async () => {
    const f = fake([captured(423, "paused"), { ok: true, status: 202, data: {} }]);
    expect((await f.send(R)).status).toBe(423);
    expect((await f.send(R)).ok).toBe(true);
    expect(idOf(f.sent[1])).not.toBe(idOf(f.sent[0]));
  });
  it("a captured 402 (cap) ends the intent too", async () => {
    const f = fake([captured(402, "cap"), captured(402, "cap")]);
    await f.send(R); await f.send(R);
    expect(idOf(f.sent[1])).not.toBe(idOf(f.sent[0]));
  });
  it("no answer, or a refusal with no captured request (nothing stored), keeps the id for the retry", async () => {
    const f = fake([NO_ANSWER, { ok: false, status: 423, data: { error: "LOCKED", message: "in maintenance" } }, { ok: true, status: 202, data: {} }]);
    await f.send(R); await f.send(R); await f.send(R);
    expect(idOf(f.sent[1])).toBe(idOf(f.sent[0])); expect(idOf(f.sent[2])).toBe(idOf(f.sent[0]));
    expect(f.sent[0].body).toEqual({ conversationId: "c1", profileId: null, requestId: "id-1" });   // settled is not sent
  });
  it("the AI request section passes that test to send", () => {
    const code = src("app", "projects", "[projectId]", "discovery", "[conversationId]", "ContextAndRequest.tsx");
    expect(code).toMatch(/url: `\/api\/v1\/inference\/requests`, key: "inference-request", body: \{ conversationId, profileId: null \},\s*settled: \(x\) => inferenceSettled\(x as Resp\) \}/);
  });
  // R2-L3: the one test, directly
  it("inferenceSettled: a success or a captured refusal is settled; no answer, a 409 or an uncaptured refusal is not", () => {
    expect(inferenceSettled({ ok: true, status: 202, data: {} })).toBe(true);
    expect(inferenceSettled(captured(402, "cap"))).toBe(true);
    expect(inferenceSettled(captured(423, "paused"))).toBe(true);
    expect(inferenceSettled(null)).toBe(false);
    expect(inferenceSettled({ ok: false, status: 409, data: { error: "CONFLICT", message: "waiting" } })).toBe(false);
    expect(inferenceSettled({ ok: false, status: 423, data: { error: "LOCKED", message: "in maintenance" } })).toBe(false);
    expect(inferenceSettled({ ok: false, status: 500, data: captured(423, "paused").data })).toBe(false);   // a 500 is never captured
    expect(composeOutcome(captured(423, "paused")).kind).toBe("result");   // the same rule composeOutcome shows
  });
});

// R2-L2: mark_ready records a 422 (blocked) under its request id. A refusal that the server stores ends the intent, also in doubt
// (storedRefusal; review of a64cd8a33, H-1), so a click after the fix sends a new id.
describe("Mark ready: a blocked answer ends the intent (R2-L2)", () => {
  const R = { url: "/api/v1/revisions/r1/ready", body: { subjectSha256: "s" } };
  const BLOCKED: Res = { ok: false, status: 422, data: { status: "blocked", blockers: ["no contribution"] } };
  it("a 422 then a new id; no answer keeps the id", async () => {
    const f = fake([BLOCKED, NO_ANSWER, { ok: true, status: 200, data: {} }]);
    await f.send(R); await f.send(R); await f.send(R);
    expect(idOf(f.sent[1])).not.toBe(idOf(f.sent[0]));
    expect(idOf(f.sent[2])).toBe(idOf(f.sent[1]));
  });
  it("in doubt, the stored 422 ends the intent; a 422 that is not stored (an error) keeps the id (H-1)", async () => {
    const f = fake([NO_ANSWER, BLOCKED, OK, NO_ANSWER, REFUSED, OK]);
    for (let i = 0; i < 6; i++) await f.send(R);
    expect(f.sent.map(idOf)).toEqual(["id-1", "id-1", "id-2", "id-3", "id-3", "id-3"]);
  });
  it("RevisionActions sends it with the default rule of the hook", () => {
    const code = src("app", "projects", "[projectId]", "packages", "[packageId]", "revisions", "[revisionId]", "RevisionActions.tsx");
    expect(code).toMatch(/url: `\/api\/v1\/revisions\/\$\{rev\.id\}\/ready`, key: "ready", body: \{ subjectSha256: subject \} \}/);
    expect(code).not.toMatch(/settled:/);
  });
});

describe("the rule of intentIds.settle: late answers and a new intent on one key (review of a64cd8a33, L-3 and L-4)", () => {
  it("a late answer for an earlier id does not end the intent of a later id", async () => {
    const sent: string[] = []; const wait: Array<(r: Res) => void> = []; let n = 0;
    const send = intentSender(intentIds(() => `id-${++n}`), (_u: string, b?: unknown) => {
      sent.push((b as { requestId: string }).requestId); return new Promise<Res>((done) => wait.push(done));
    });
    const a = send(Q); const b = send(Q);
    wait[1]({ ok: false, status: 401, data: { error: "UNAUTHENTICATED" } }); await b;   // B's answer ends the intent
    const d = send(Q);
    wait[0](OK); await a;                    // the late answer of A, for id-1
    wait[2](NO_ANSWER); await d;             // D is lost: its intent stays
    const e = send(Q); wait[3](OK); await e;
    expect(sent).toEqual(["id-1", "id-1", "id-2", "id-2"]);
  });
  it("an ended intent leaves no doubt: a new intent on the same key ends on a plain 422", async () => {
    const f = fake([NO_ANSWER, OK, REFUSED, OK]);
    for (let i = 0; i < 4; i++) await f.send(Q);
    expect(f.sent.map(idOf)).toEqual(["id-1", "id-1", "id-2", "id-3"]);
  });
});
