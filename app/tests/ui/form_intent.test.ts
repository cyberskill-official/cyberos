// T-STATE02-08 deciding evidence, plan row 93 (spec REQ-UI-03 (7), AC-93; revision v0.37, R8): a form keeps one request id for
// its act until the screen receives the server's answer (a success or a refusal; no answer or a server error keeps it; a chain
// ends at its last step), or until the conflict of an id used again. A changed resend after a lost answer uses the same id, also when it names
// another target. The server refuses it when it recorded the first request, and the screen says so and asks for a reload. When
// the server recorded nothing, the changed request is recorded once.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { composeOutcome, gate2Refusal, inferenceSettled, intentIds, intentSender, readAnswer } from "@/ui/outcomes";
import { keepsLoaded } from "@/app/projects/[projectId]/discovery/[conversationId]/Discovery";
import { asCancelled, cancelRequest, pollJob } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";
import { ID_USED_AGAIN, RESULT_UNKNOWN, RESULT_UNKNOWN_RELOAD, idUsedAgain, refusal, refusalSentence, resultUnknown } from "@/ui/refusal";
import { defaultVersion } from "@/ui/announce";
import { createRequire } from "node:module";
import { Fragment, createElement, type ReactElement, type ReactNode } from "react";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const text = (n: ReactNode) => renderToStaticMarkup(createElement(Fragment, null, n));

const SRC = join(__dirname, "..", "..", "src");
/** Each screen module: the .ts and .tsx files under src/app (the routes of src/app/api excepted) and src/ui (review of ee682482c,
 *  L-1). The check reads them all, so a new form with no key fails. */
function modules(dir = SRC, rel = ""): string[] {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) return r === "app/api" ? [] : modules(dir, r);
    return /\.tsx?$/.test(e.name) && (r.startsWith("app/") || r.startsWith("ui/")) ? [r] : [];
  });
}
/** The requests with no key, and why each has none: the count for each module. Each one is not a form of the task (R8). A new
 *  request with no key changes the count, so the check fails until it has a key or a reason here. */
const NO_KEY: Record<string, { n: number; why: string }> = {
  "app/connect/ConnectActions.tsx": { n: 3, why: "the approvals of a device and of a remote MCP client: approveOnce and approvalSettled own their ids; revoke one credential: an empty body" },
  "app/devices/DeviceActions.tsx": { n: 1, why: "remove one device or attestation: an empty body" },
  "app/god/acts/[actId]/StatementActions.tsx": { n: 2, why: "approve or cancel one act: a fixed body" },
  "app/inbox/RequestList.tsx": { n: 3, why: "grant, decline or withdraw one request: an empty body" },
  "app/keys/KeyActions.tsx": { n: 1, why: "remove one key: a fixed body, stateful" },
  "app/projects/[projectId]/ArchiveExport.tsx": { n: 1, why: "an export: a fixed body" },
  "app/projects/[projectId]/ProfileSettings.tsx": { n: 1, why: "a toggle: stateful" },
  "app/projects/[projectId]/drafts/[draftId]/DraftEditor.tsx": { n: 1, why: "a draft save: the draft version guards it (save_draft_write)" },
  "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/ProjectionsPanel.tsx": { n: 1, why: "a projection: the adapter of a row" },
  "ui/DirectionTokens.tsx": { n: 2, why: "revoke one token or cancel one act: an empty body" },
  "ui/EvidenceLink.tsx": { n: 1, why: "a read of one object: no record" },
  "ui/NoticeSetting.tsx": { n: 1, why: "a toggle: stateful" },
  "ui/OwnSettings.tsx": { n: 2, why: "remove one key: a fixed body, stateful; turn notices off: an empty body, stateful" },
  "ui/SignOut.tsx": { n: 1, why: "the sign-out: an empty body" },
  "ui/outcomes.ts": { n: 1, why: "the type IntentCall, not a request" },
};

/** Each request object of a module (`{ url: ... }`) as "line: text", with its text up to the close of the object. */
function requests(src: string): Array<{ line: number; text: string }> {
  const found: Array<{ line: number; text: string }> = [];
  // `{ url: ... }`, and the shorthand `{ url, ... }` or `{ url }` (review of 828bbf16a, L-1)
  for (const m of src.matchAll(/\{\s*url\s*[:,}]/g)) {
    if (/^\s*(\*|\/\/|\/\*)/.test(src.slice(src.lastIndexOf("\n", m.index) + 1, m.index))) continue;   // a comment line, not a request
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
  it("every request of each screen module has a key, or is a request of NO_KEY with its reason", () => {
    const all = modules();
    const unkeyed = Object.fromEntries(all.map((rel) => [rel, requests(readFileSync(join(SRC, rel), "utf8")).filter((r) => !hasKey(r.text)).length]).filter(([, n]) => n));
    expect(unkeyed).toEqual(Object.fromEntries(Object.entries(NO_KEY).map(([rel, x]) => [rel, x.n])));
    // the scan reads the forms of the task, SubmitForm included (L-1): each has a request with a key
    for (const rel of ["app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx", "app/admin/AdminActions.tsx", "ui/IndependentReviewForm.tsx"]) {
      expect(all, rel).toContain(rel);
      expect(requests(readFileSync(join(SRC, rel), "utf8")).filter((r) => hasKey(r.text)).length, rel).toBeGreaterThan(0);
    }
  });
  it("the check finds a request without a key, and does not take a key of the body for one (fixtures)", () => {
    expect(requests(`run({ url: "/a", body: { key: k } })`).map((r) => hasKey(r.text))).toEqual([false]);
    expect(requests(`run({ url: "/a", key: "act", body: {} })`).map((r) => hasKey(r.text))).toEqual([true]);
    expect(requests(`run({ url: \`/a/\${x}\`, body: { a: { key: 1 } } }, "ok")`).map((r) => hasKey(r.text))).toEqual([false]);
    expect(requests(`send({ url, body: { reason } })`).map((r) => hasKey(r.text))).toEqual([false]);   // the shorthand url
    expect(requests(`send({ url, key: "act", body: {} })`).map((r) => hasKey(r.text))).toEqual([true]);
    expect(requests(` *  goes through the hook with the { url, body } form`)).toEqual([]);   // a comment line is not a request
  });
});

/** The answer to a request id used again with other inputs, as the route layer gives it (migration 0230; errors.ts). */
const CONFLICT = { ok: false, status: 409, data: { error: "CONFLICT", reason: "core:invariant", conflict: "request_id_reused", message: "[core:invariant] x" } };

/** The stored refusal of a decision that another person already made (gate2_accept, gate1_approve): a 409 with no conflict field. */
const DECIDED = { ok: false, status: 409, data: { verdict: "accepted", decided_at: "t", message: "Already decided" } };

/** A server that records the first request under each id with its inputs, as migration 0230 does: the same inputs get the first
 *  answer; other inputs get the conflict. `lose` drops the answer of the next request on the way back; `drop` drops the next
 *  request on the way to the server, which then records nothing. `refuse` makes the server store a refusal (already_decided, as
 *  gate1_approve and gate2_accept do) under the next new id in place of a record. */
function server() {
  const stored = new Map<string, { inputs: string; answer: { ok: boolean; status: number; data: unknown } }>();
  const made: string[] = []; const state = { lose: false, drop: false, refuse: false };
  const conflict = CONFLICT;
  const fetcher = async (url: string, body?: unknown) => {
    if (state.drop) { state.drop = false; return { ok: false, status: 0, data: null }; }
    const { requestId, ...rest } = body as { requestId: string };
    const inputs = JSON.stringify([url, rest]);
    let r = stored.get(requestId);
    if (r && r.inputs !== inputs) return conflict;
    if (!r && state.refuse) { state.refuse = false; r = { inputs, answer: DECIDED }; stored.set(requestId, r); }
    if (!r) { made.push(inputs); r = { inputs, answer: { ok: true, status: 201, data: { n: made.length } } }; stored.set(requestId, r); }
    if (state.lose) { state.lose = false; return { ok: false, status: 0, data: null }; }
    return r.answer;
  };
  return { fetcher, made, state };
}

describe("a changed resend after a lost answer (AC-93)", () => {
  it("the same body gets the first answer; the server recorded one request", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    const call = { url: "/api/v1/projects", key: "project-create", body: { name: "A" }, version: defaultVersion({ key: "project-create" }, false, "read-1", 0) };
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
  it("each answer that the screen received ends the intent; no answer or a server error keeps the id (review of ee682482c, H-2)", async () => {
    const ids: string[] = []; let n = 0; let answer: { ok: boolean; status: number; data: unknown } = { ok: false, status: 422, data: { error: "REFUSED" } };
    const send = intentSender(intentIds(() => `id-${++n}`), async (_u: string, b?: unknown) => { ids.push((b as { requestId: string }).requestId); return answer; });
    const call = (q: number) => send({ url: "/api/v1/projects", key: "project-create", body: { q } });
    await call(1); await call(2);
    expect(ids).toEqual(["id-1", "id-2"]);   // a refusal (stored or not): the edited send is a new act
    answer = { ok: false, status: 403, data: { error: "FORBIDDEN" } }; await call(3);
    answer = { ok: false, status: 0, data: null }; await call(4); await call(5);
    answer = { ok: false, status: 503, data: { error: "UNAVAILABLE" } }; await call(6);
    answer = { ok: true, status: 201, data: {} }; await call(7); await call(8);
    expect(ids).toEqual(["id-1", "id-2", "id-3", "id-4", "id-4", "id-4", "id-4", "id-5"]);
  });
  it("an intent in doubt: a 401, 403, 422, 429 or 503 keeps the id; a success with no readable body keeps it; a success with a body ends it (review of 828bbf16a)", async () => {
    let n = 0; const ids: string[] = []; const answers: Array<{ ok: boolean; status: number; data: unknown }> = [];
    const send = intentSender(intentIds(() => `id-${++n}`), async (_u: string, b?: unknown) => { ids.push((b as { requestId: string }).requestId); return answers.shift()!; });
    const call = (q: number) => send({ url: "/api/v1/projects", key: "project-create", body: { q } });
    answers.push({ ok: false, status: 0, data: null }, ...[401, 403, 422, 429, 503].map((status) => ({ ok: false, status, data: { error: "X" } })),
      { ok: true, status: 201, data: null }, { ok: true, status: 201, data: { project_id: "p" } }, { ok: true, status: 201, data: {} });
    for (let q = 1; q <= 9; q++) await call(q);
    expect(ids).toEqual([...Array(8).fill("id-1"), "id-2"]);
  });
  it("a call with its own settled still ends on the conflict of an id used again (review of 828bbf16a, L-2)", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    const propose = (content: string) => send({ url: "/api/v1/conversations/c/proposals", key: "proposal", body: { content }, settled: () => false });
    expect((await propose("v1")).ok).toBe(true);
    expect(idUsedAgain(await propose("v1 edited"))).toBe(true);
    expect((await propose("v1 edited")).ok).toBe(true);   // a new id after the conflict: no second reload words
    expect(n).toBe(2);
  });
  it("the words for a success with no readable body: the result is not known, never \"could not be reached\", and no lead (review of 828bbf16a, H-2)", () => {
    const cut = { ok: true, status: 201, data: null };
    expect(resultUnknown(cut)).toBe(true);
    expect(resultUnknown({ ok: true, status: 201, data: {} })).toBe(false);
    expect(resultUnknown({ ok: false, status: 0, data: null })).toBe(false);
    expect(refusalSentence(cut)).toBe(RESULT_UNKNOWN);
    const shownText = text(refusal(cut, "Not created: ")).replace(/&#x27;/g, "'");
    expect(shownText.startsWith(RESULT_UNKNOWN)).toBe(true);   // the lead "Not created" is not true here, so it is left out
    expect(RESULT_UNKNOWN).toMatch(/press the button again/); expect(RESULT_UNKNOWN).not.toMatch(/reload/i); expect(RESULT_UNKNOWN_RELOAD).not.toMatch(/press/);
    expect(RESULT_UNKNOWN_RELOAD).toMatch(/reload the page/);
  });
  it("a 2xx answer with no readable body, for a form that keeps its id: the words ask only for another press, and that press sends the same id and gets the first answer (T-STATE02-10)", async () => {
    const s = server(); const ids: string[] = []; let n = 0; let cut = true;
    const send = intentSender(intentIds(() => `id-${++n}`), async (url: string, body?: unknown) => {
      ids.push((body as { requestId: string }).requestId); const r = await s.fetcher(url, body);
      if (!cut) return r;
      cut = false; return { ok: true, status: 201, data: null };   // the server recorded the act, and its answer was cut
    });
    const press = () => send({ url: "/api/v1/projects", key: "project-create", body: { name: "A" } });
    const shownWords = text(refusal(await press(), "Not created: ")).replace(/&#x27;/g, "'");
    expect(shownWords).toBe("The server's answer did not arrive in full, so the result is not known; press the button again.");
    expect(await press()).toEqual({ ok: true, status: 201, data: { n: 1 } });
    expect(ids).toEqual(["id-1", "id-1"]); expect(s.made).toHaveLength(1);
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

describe("two forms in one area (review of ee682482c, H-1)", () => {
  it("the success of another form does not end a form's intent: a lost answer, a success of the other form, then the same and an edited resend give one record", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    let successes = 0;   // the count of the area's successes, as useAction keeps it
    // as useAction.send gives the default version
    const area = async (c: { url: string; key: string; body: Record<string, unknown>; stateful?: boolean }) => {
      const r = await send({ ...c, version: defaultVersion(c, c.stateful, "read-1", successes) }); if (r.ok) successes += 1; return r;
    };
    const raise = (text: string) => area({ url: "/api/v1/submissions/s1/findings", key: "finding-raise", body: { text } });
    s.state.lose = true;
    expect((await raise("F")).status).toBe(0);
    expect((await area({ url: "/api/v1/submissions/s1/reviews", key: "review-record", body: { examined: true } })).ok).toBe(true);
    expect(await raise("F")).toEqual({ ok: true, status: 201, data: { n: 1 } });   // the same: the first answer
    s.state.lose = true; expect((await raise("G")).status).toBe(0);              // a new act after that success
    expect((await area({ url: "/api/v1/submissions/s1/reviews", key: "review-record", body: { examined: false } })).ok).toBe(true);
    expect(idUsedAgain(await raise("G edited"))).toBe(true);                     // edited: the conflict, no second record
    expect(s.made.filter((m) => m.includes("findings"))).toHaveLength(2);
  });
  it("a stateful call and a call with no key keep the area's version; a keyed call that is not stateful gets none", () => {
    expect(defaultVersion({ key: "finding-raise" }, false, "read-1", 3)).toBeUndefined();
    expect(defaultVersion({ key: "finding-raise" }, undefined, "read-1", 3)).toBeUndefined();
    expect(defaultVersion({ key: "runner-stop:r1" }, true, "read-1", 3)).toBe("read-1:3");
    expect(defaultVersion({}, false, "read-1", 3)).toBe(":3");
    expect(defaultVersion({}, true, "read-2", 0)).toBe("read-2:0");
  });
  it("useAction gives each call its default version through defaultVersion", () => {
    const code = readFileSync(join(SRC, "ui", "announce.tsx"), "utf8");
    expect(code).toMatch(/sendIntent\(\{ \.\.\.c, version: c\.version \?\? defaultVersion\(c, stateful, readId, changed\.n\) \}\)/);
  });
});

describe("a stored refusal of a gate decision (review of ee682482c, H-2; review of 427f25d7d, L-5)", () => {
  const GATES = [
    { name: "Gate 1 approve", url: "/api/v1/revisions/r1/approve", key: "approve", file: "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx" },
    { name: "Gate 2 accept", url: "/api/v1/submissions/s1/accept", key: "accept", file: "app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx" },
  ];
  for (const g of GATES) {
    it(`${g.name}: already_decided that the screen received ends the intent, so the next press is a new act`, async () => {
      const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
      s.state.refuse = true;
      expect(await send({ url: g.url, key: g.key, body: { rationale: "a" } })).toEqual(DECIDED);
      const again = await send({ url: g.url, key: g.key, body: { rationale: "b" } });
      expect(idUsedAgain(again)).toBe(false);   // never the reload words for an act that nothing stored
      expect(again.ok).toBe(true);
      expect(n).toBe(2);
    });
    it(`${g.name}: the call gives no settled of its own, so the rule of the hook applies`, () => {
      const call = requests(readFileSync(join(SRC, g.file), "utf8")).find((r) => r.text.includes(`key: "${g.key}"`));
      expect(call?.text).toBeDefined();
      expect(call!.text).not.toMatch(/settled:/);
    });
  }
  it("Gate 2 accept: a stored already_decided whose answer was lost, then a changed rationale, gives the reload words", async () => {
    const s = server(); let n = 0; const send = intentSender(intentIds(() => `id-${++n}`), s.fetcher);
    s.state.refuse = true; s.state.lose = true;
    expect((await send({ url: "/api/v1/submissions/s1/accept", key: "accept", body: { rationale: "a" } })).status).toBe(0);
    const changed = await send({ url: "/api/v1/submissions/s1/accept", key: "accept", body: { rationale: "b" } });
    expect(idUsedAgain(changed)).toBe(true);
    const g = gate2Refusal(changed, "a".repeat(64), null);
    expect(text((g as { message: ReactNode }).message)).toContain(ID_USED_AGAIN);
    expect(s.made).toEqual([]);
  });
});

describe("each screen keeps its own 409 words only for its own conflict (review of ee682482c, L-2)", () => {
  it("the draft conflict of the discovery apply and the decided notice of Gate 1 skip the conflict of an id used again", () => {
    const disc = readFileSync(join(SRC, "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx"), "utf8");
    expect(disc).toMatch(/if \(a\?\.status === 409 && !idUsedAgain\(a\)\) \{ setConflict\(/);
    const rev = readFileSync(join(SRC, "app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx"), "utf8");
    expect(rev).toMatch(/if \(r\.status === 409 && !idUsedAgain\(r\)\) \{ setDecided\(/);
  });
});

describe("the stop switch of a runner is a toggle (review of ee682482c, M-1)", () => {
  it("its set and clear calls are stateful", () => {
    const code = readFileSync(join(SRC, "app/runners/RunnerList.tsx"), "utf8");
    for (const key of ["runner-stop:", "runner-stop-clearance:"]) {
      const call = requests(code).find((r) => r.text.includes(`key: \`${key}`));
      expect(call?.text, key).toMatch(/stateful: true/);
    }
  });
});

describe("a success whose body cannot be read, in one place for each screen (review of 828bbf16a, H-2)", () => {
  const CUT = { ok: true, status: 201, data: null };
  const words = (n: ReactNode) => text(n).replace(/&#x27;/g, "'");
  it("intentSender gives it ok false, so each caller's refusal branch runs and no caller reads a null body after ok", async () => {
    let n = 0; const ids: string[] = []; const answers = [CUT, { ok: true, status: 201, data: { id: "x" } }];
    const send = intentSender(intentIds(() => `id-${++n}`), async (_u: string, b?: unknown) => { ids.push((b as { requestId: string }).requestId); return answers.shift()!; });
    expect(await send({ url: "/api/v1/run-manifests/r/proofs", key: "proof:r", body: { verdict: "pass" } })).toEqual({ ok: false, status: 201, data: null });
    expect((await send({ url: "/api/v1/run-manifests/r/proofs", key: "proof:r", body: { verdict: "pass" } })).ok).toBe(true);
    expect(ids).toEqual(["id-1", "id-1"]);   // in doubt: the same id
  });
  it("an own settled does not end an intent on no answer (the AI request would be sent two times)", async () => {
    let n = 0; const ids: string[] = []; const answers = [CUT, { ok: false, status: 0, data: null }, { ok: false, status: 500, data: null }, { ok: true, status: 202, data: { status: "queued", job_id: "j" } }];
    const send = intentSender(intentIds(() => `id-${++n}`), async (_u: string, b?: unknown) => { ids.push((b as { requestId: string }).requestId); return answers.shift()!; });
    for (let i = 0; i < 4; i++) await send({ url: "/api/v1/inference/requests", key: "inference-request", body: {}, settled: (x) => inferenceSettled(x as { ok: boolean; status: number; data: unknown }) });
    expect(ids).toEqual(["id-1", "id-1", "id-1", "id-1"]);
  });
  it("the screens' own classifiers give the unknown-result words: the AI request, Gate 2, the draft save; the discovery apply keeps its loaded proposal", () => {
    const mapped = { ok: false, status: 201, data: null };
    expect(words((composeOutcome(mapped) as { message: ReactNode }).message)).toContain(RESULT_UNKNOWN);
    expect(words((gate2Refusal(mapped, "a".repeat(64), null) as { message: ReactNode }).message)).toContain(RESULT_UNKNOWN);
    expect(words(refusal(mapped, "Not recorded: "))).not.toMatch(/^Not recorded/);
    expect(keepsLoaded(mapped)).toBe(true);
    expect(keepsLoaded({ ok: false, status: 422, data: { error: "X", reason: "sdd:proposal_decided" } })).toBe(false);
  });
  it("a stateful call's unknown result (reloadOnly) gives the reload words in each refusal branch (review of a64cd8a33, L-1)", () => {
    const cut = { ok: false, status: 201, data: null };
    expect(refusalSentence({ ...cut, reloadOnly: true })).toBe(RESULT_UNKNOWN_RELOAD);
    expect(refusalSentence(cut)).toBe(RESULT_UNKNOWN);
    expect(words(refusal({ ...cut, reloadOnly: true }, "Assumption not confirmed: "))).toBe(RESULT_UNKNOWN_RELOAD);
  });
  it("cancel after a cut answer: the read can remove the Cancel button, so the words ask only for a reload (review of a64cd8a33, L-2)", async () => {
    const said: ReactNode[] = [];
    await cancelRequest("j1", { call: async () => ({ ok: true, status: 200, data: { id: "j1", state: "cancelled" } }), setJob: () => undefined,
      say: (m) => said.push(m), fail: (m) => said.push(m), cancel: async () => ({ ok: false, status: 200, data: null }) });
    expect(said).toEqual([RESULT_UNKNOWN_RELOAD]);
  });
  it("a cancel that worked, then a read with a cut body: the screen reads no body, shows the request cancelled and says so (review of 3892c33f5, L-3)", async () => {
    const said: ReactNode[] = []; const jobs: unknown[] = [];
    await cancelRequest("j1", { call: async () => ({ ok: true, status: 200, data: null }), setJob: (f) => jobs.push(f),
      say: (m) => said.push(m), fail: (m) => said.push(m), cancel: async () => ({ ok: true, status: 200, data: { id: "j1", state: "cancelled" } }) });
    expect(said).toEqual(["Request cancelled."]);
    expect(jobs).toEqual([asCancelled]);   // the screen marks the job cancelled from the cancel, not from the cut read
  });
  it("readAnswer: a read whose success body was cut gives ok false; each other answer is as it came; the discovery read uses it (L-3)", () => {
    expect(readAnswer({ ok: true, status: 200, data: null })).toEqual({ ok: false, status: 200, data: null });
    for (const r of [{ ok: true, status: 200, data: { a: 1 } }, { ok: false, status: 0, data: null }, { ok: false, status: 404, data: { error: "X" } }]) expect(readAnswer(r)).toBe(r);
    const d = readFileSync(join(SRC, "app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx"), "utf8");
    expect(d).toMatch(/const r = readAnswer\(await call\(`\/api\/v1\/conversations\/\$\{conversationId\}`\)\);\n\s*if \(r\?\.ok\) setState/);
  });
  it("a poll whose body was cut is no answer: it polls again and reads no body (review of a64cd8a33, M-1)", async () => {
    let set = 0;
    expect(await pollJob("j1", { call: async () => ({ ok: true, status: 200, data: null }), setJob: () => { set += 1; } })).toBe(true);
    expect(set).toBe(0);
  });
  it("one definition of no answer: no screen module compares a status with 0 or 500 itself (review of a64cd8a33, M-1)", () => {
    const own = modules().flatMap((rel) => readFileSync(join(SRC, rel), "utf8").split("\n").map((l, i) => ({ rel, i, l })))
      .filter(({ l }) => !/^\s*(\*|\/\/)/.test(l) && /status\s*(===|!==|>=|>|<=|<)\s*(0|500|499)\b/.test(l))
      .map(({ rel, l }) => `${rel}: ${l.trim().slice(0, 40)}`);
    expect(own).toEqual([
      "ui/outcomes.ts: !r || typeof r.status !== \"number\" || r.",   // noAnswer itself
      "ui/refusal.tsx: if (!r || r.status === 0) return \"The se",     // the sentence for no answer at all
      "ui/refusal.tsx: if (!r || r.status === 0 || resultUnknow",   // no detail when there is no body
    ]);
  });
  it("each read of a screen through api() goes through readAnswer, so a cut success body gives the person words (review of 548784a10, L-4)", () => {
    // A read is api() with the address only. A write has a body and goes through intentSender (the test below). The scan reads the
    // whole file without its comments, so a read on two lines counts too. "=>" permits the two aliases call(url) and d.call(url)
    // of the discovery screen. Limit: the scan does not see a bare read through such an alias.
    const reads = modules().filter((rel) => rel !== "ui/api.ts").flatMap((rel) => {
      const src = readFileSync(join(SRC, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
      return [...src.matchAll(/(readAnswer\(\s*(?:await\s+)?|=>\s*)?(?<![\w.])api\(\s*(?:`[^`]*`|"[^"]*"|'[^']*'|[\w.]+)\s*,?\s*\)/g)]
        .map((m) => `${rel} ${!m[1] ? "BARE" : m[1].startsWith("=>") ? "alias" : "readAnswer"}`);
    });
    expect(reads.filter((x) => x.endsWith("BARE")), "wrap the read: readAnswer(await api(...)), so that a cut body gives the person words").toEqual([]);
    expect(reads.filter((x) => x.endsWith("alias")).map((x) => x.split("/").pop()).sort()).toEqual(["ContextAndRequest.tsx alias", "Discovery.tsx alias"]);
    expect(reads.filter((x) => x.endsWith("readAnswer")).length).toBeGreaterThanOrEqual(5);   // RevisionForm, HandoffPanel, ProjectionsPanel, RevisionActions, ReviewActions
  });
  it("no screen sends a write around intentSender, except the two key saves, which run() checks", () => {
    // api() with a body (a write) or fetch() straight from a screen module would not get the ok-false result of intentSender
    const direct = modules().flatMap((rel) => {
      const src = readFileSync(join(SRC, rel), "utf8");
      return [...src.matchAll(/[^\w.](api|fetch)\(([^()]|\([^()]*\))*?,/g)].filter((m) => !/^\s*(\*|\/\/)/.test(src.slice(src.lastIndexOf("\n", m.index) + 1, m.index)))
        .map((m) => `${rel} ${m[1]}`);
    }).filter((x) => !x.startsWith("ui/api.ts"));
    expect(direct.sort()).toEqual([
      "app/admin/AdminActions.tsx api",   // run(api(...)): the organization key save, a new id for each save by design
      "app/keys/KeyActions.tsx api",      // run(api(...)): the member key save, the same
      "app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx fetch",   // the PUT of the bytes to storage
      "ui/IndependentReviewForm.tsx fetch",   // the same
      "ui/TurnCount.tsx fetch",            // a read
      "ui/announce.tsx api",               // useApi, which the two key saves use: it adds the person of the page
      "ui/archive.ts api",                 // a read: the short link of a file of the archive, in readAnswer
      "ui/archive.ts fetch",               // a read: the bytes of that file, checked against their SHA-256
    ]);
    for (const rel of ["app/admin/AdminActions.tsx", "app/keys/KeyActions.tsx"]) expect(readFileSync(join(SRC, rel), "utf8")).toMatch(/void run\(api\(/);
  });
  it("run() of useAction checks resultUnknown before its success branch, for a promise too", () => {
    const code = readFileSync(join(SRC, "ui/announce.tsx"), "utf8");
    expect(code).toMatch(/if \(resultUnknown\(r\)\) s\.say\(c instanceof Promise \|\| r\.reloadOnly \? RESULT_UNKNOWN_RELOAD : RESULT_UNKNOWN,[^\n]*\n\s*else if \(r\.ok\)/);
  });
});
