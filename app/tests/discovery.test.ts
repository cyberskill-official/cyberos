// T-GUI02-01 deciding evidence: AC-04 — one question at a time; answers and assumptions preserved;
// applying a suggestion changes only a draft (and a stale suggestion conflicts like any stale save).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { open, seed, U, withRollback, type Db } from "./db";

let db: Db; let project: string; let draft: string; let conv: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const ask = (text: string, actor = U.stephen) => rpc("ask_question", [conv, text, "manual", actor, randomUUID()]);
const current = (actor = U.stephen) => rpc("current_question", [conv, actor]);
const answer = (q: string, text: string, actor = U.stephen) => rpc("answer_question", [q, text, actor, randomUUID()]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc("create_draft", [project, "Discovery", U.stephen, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "" }), U.stephen, randomUUID()]);
  conv = (await rpc("start_conversation", [project, draft, "Rebuild CyberOS", U.stephen, randomUUID()])).conversation_id;
});

describe("one question at a time", () => {
  it("presents exactly the lowest open question even when several are queued", async () => {
    const q1 = (await ask("Who are the pilot users?")).question_id; await ask("What is out of scope?");
    const c = await current();
    expect(c.question.question_id).toBe(q1); expect(c.remaining_open).toBe(2);
  });
  it("refuses answering a later question before the current one", async () => {
    const q2 = (await db.query<{ id: string }>(`select id from questions where conversation_id = $1 and seq = 2`, [conv])).rows[0].id;
    await expect(answer(q2, "too early")).rejects.toThrow(/not the current question/);
  });
  it("answering the current question advances to the next; the answer is preserved", async () => {
    const c = await current(); await answer(c.question.question_id, "Stephen and Demo", U.demo);
    const n = await current(); expect(n.question.seq).toBe(2); expect(n.remaining_open).toBe(1);
    const a = await db.query<{ text: string; created_by: string }>(`select text, created_by from answers where question_id = $1`, [c.question.question_id]);
    expect(a.rows).toEqual([{ text: "Stephen and Demo", created_by: U.demo }]);
  });
  it("a non-member cannot ask, read or answer", async () => {
    await expect(ask("x", U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(current(U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("visible assumptions", () => {
  it("assumptions are listed with the current question until retracted; confirmed ones stay", async () => {
    const a1 = (await rpc("record_assumption", [conv, "English-only specifications", "manual", U.stephen, randomUUID()])).assumption_id;
    const a2 = (await rpc("record_assumption", [conv, "Cloud inference allowed", "manual", U.stephen, randomUUID()])).assumption_id;
    await rpc("set_assumption_status", [a1, "confirmed", U.stephen, randomUUID()]);
    await rpc("set_assumption_status", [a2, "retracted", U.stephen, randomUUID()]);
    const c = await current();
    expect(c.assumptions).toEqual([{ id: a1, text: "English-only specifications", status: "confirmed", source: "manual" }]);
    const kept = await db.query<{ n: number }>(`select count(*)::int as n from assumptions where id = $1`, [a2]); expect(kept.rows[0].n).toBe(1); // history intact
  });
});

describe("proposals change only drafts", () => {
  it("applying a proposal on the current version saves a new draft version; approval tables untouched", async () => {
    const p = (await rpc("propose", [conv, 1, JSON.stringify({ intent: "Rebuild CyberOS with SDD first" }), "manual", U.stephen, randomUUID()])).proposal_id;
    const r = await rpc("apply_proposal", [p, null, U.demo, randomUUID()]);
    expect(r).toMatchObject({ proposal_status: "applied", status: "saved", version: 2 });
    const v = await db.query<{ created_by: string }>(`select created_by from draft_versions where draft_id = $1 and version = 2`, [draft]);
    expect(v.rows[0].created_by).toBe(U.demo);   // the human who applied it is the author, not "AI"
  });
  it("an edited proposal applies the edited content", async () => {
    const p = (await rpc("propose", [conv, 2, JSON.stringify({ intent: "draft text" }), "manual", U.stephen, randomUUID()])).proposal_id;
    const r = await rpc("apply_proposal", [p, JSON.stringify({ intent: "edited by hand" }), U.stephen, randomUUID()]);
    expect(r.version).toBe(3);
    const v = await db.query<{ content: any }>(`select content from draft_versions where draft_id = $1 and version = 3`, [draft]);
    expect(v.rows[0].content.intent).toBe("edited by hand");
  });
  it("a stale proposal conflicts like any stale save: both kept, draft version unchanged, proposal marked conflicted", async () => {
    const p = (await rpc("propose", [conv, 1, JSON.stringify({ intent: "built on v1" }), "manual", U.stephen, randomUUID()])).proposal_id;
    const r = await rpc("apply_proposal", [p, null, U.stephen, randomUUID()]);
    expect(r).toMatchObject({ proposal_status: "conflicted", status: "conflict" });
    expect(r.current.version).toBe(3);
    const s = await db.query<{ status: string }>(`select status from proposals where id = $1`, [p]); expect(s.rows[0].status).toBe("conflicted");
    await expect(rpc("apply_proposal", [p, null, U.stephen, randomUUID()])).rejects.toThrow(/already conflicted/);
  });
});

describe("members file discovery records as manual (DEC-094, migration 0035)", () => {
  it.each([
    ["propose", () => [conv, 3, JSON.stringify({ intent: "labelled as AI" }), "ai", U.stephen, randomUUID()], "proposals"],
    ["ask_question", () => [conv, "Labelled as AI?", "ai", U.stephen, randomUUID()], "questions"],
    ["record_assumption", () => [conv, "Labelled as AI", "ai", U.stephen, randomUUID()], "assumptions"],
  ] as const)("%s refuses source ai and stores nothing", async (fn, args, table) => {
    const n = async () => (await db.query<{ n: number }>(`select count(*)::int as n from ${table} where conversation_id = $1`, [conv])).rows[0].n;
    const before = await n();
    await expect(rpc(fn, args())).rejects.toThrow(/ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )source must be manual/);
    expect(await n()).toBe(before);
    const ai = await db.query<{ n: number }>(`select count(*)::int as n from ${table} where conversation_id = $1 and source = 'ai'`, [conv]);
    expect(ai.rows[0].n).toBe(0);
  });
});

describe("discovery history (T-PILOT01-02; AC-48)", () => {
  it("after a question is answered and an assumption retracted, both stay in the conversation, with answer and retraction time, in order", async () => {
    const c2 = (await rpc("start_conversation", [project, draft, "History", U.stephen, randomUUID()])).conversation_id;
    const askIn = (text: string) => rpc("ask_question", [c2, text, "manual", U.stephen, randomUUID()]);
    const assume = async (text: string) => (await rpc("record_assumption", [c2, text, "manual", U.stephen, randomUUID()])).assumption_id;
    const q1 = (await askIn("Which browsers?")).question_id; await askIn("Which locales?");
    const a1 = await assume("Desktop only"); const a2 = await assume("No offline mode");
    // history is ordered by event time; PGlite's clock can give two consecutive calls the same millisecond, so let it move
    const tick = () => new Promise((r) => setTimeout(r, 5));
    await rpc("set_assumption_status", [a1, "retracted", U.stephen, randomUUID()]); await tick();
    await answer(q1, "Chrome and Firefox", U.demo); await tick();
    await rpc("set_assumption_status", [a2, "retracted", U.stephen, randomUUID()]);
    const c = await rpc("current_question", [c2, U.stephen]);
    expect(c.question.text).toBe("Which locales?");
    expect(c.history.map((h: { kind: string }) => h.kind)).toEqual(["retracted", "answered", "retracted"]);
    expect(c.history[0]).toMatchObject({ kind: "retracted", id: a1, text: "Desktop only" });
    expect(c.history[1]).toMatchObject({ kind: "answered", question_id: q1, seq: 1, question: "Which browsers?", answer: "Chrome and Firefox" });
    expect(c.history[2]).toMatchObject({ kind: "retracted", id: a2, text: "No offline mode" });
    const at = c.history.map((h: { at: string }) => Date.parse(h.at));
    expect(at.every((t: number) => Number.isFinite(t))).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
  });
});

describe("0085 backfill of retracted_at (pr315 nit)", () => {
  it("takes the first retraction since the last confirmation, as set_assumption_status keeps it", async () => {
    const sql = readFileSync(new URL("../supabase/migrations/0085_discovery_history.sql", import.meta.url), "utf8");
    const backfill = sql.match(/^update assumptions a set retracted_at[\s\S]*?;$/m)![0];
    await withRollback(db, async () => {   // a row as it was before 0085 has no time, and 0265 refuses it in a new write
      await db.exec(`alter table assumptions drop constraint assumptions_retracted`);
      const a = (await rpc("record_assumption", [conv, "Backfilled", "manual", U.stephen, randomUUID()])).assumption_id;
      await db.query(`update assumptions set status = 'retracted', retracted_at = null where id = $1`, [a]);
      const log = (status: string, at: string) => db.query(`insert into request_log (request_id, operation, actor_id, response, created_at) values ($1, 'set_assumption_status', $2, $3, $4)`,
        [randomUUID(), U.stephen, JSON.stringify({ status, assumption_id: a }), at]);
      await log("retracted", "2026-01-01T00:00:00Z"); await log("confirmed", "2026-02-01T00:00:00Z");
      await log("retracted", "2026-03-01T00:00:00Z"); await log("retracted", "2026-04-01T00:00:00Z");
      await db.query(backfill);
      const r = await db.query<{ t: string }>(`select retracted_at::text as t from assumptions where id = $1`, [a]);
      expect(Date.parse(r.rows[0].t)).toBe(Date.parse("2026-03-01T00:00:00Z"));
    });
  });
});

// T-STATE01-04 deciding evidence: AC-58 (REQ-J02-07; DEC-252; REC-AUDIT-005 db-discovery-ai-1#6). A conflicted proposal had no exit:
// it sat in the resume view for good. Since 0106 any current member discards a proposed or conflicted one; who and when are stored
// on the proposal, its content stays, no draft changes; an applied or already discarded one, and a non-member, are refused.
describe("discarding a proposal (AC-58, migration 0106)", () => {
  let d: string; let c: string;
  const prop = async (base: number) => (await rpc("propose", [c, base, JSON.stringify({ intent: `on v${base}` }), "manual", U.stephen, randomUUID()])).proposal_id as string;
  const row = async (id: string) => (await db.query<{ status: string; content: unknown; discarded_by: string | null; discarded_at: Date | null }>(
    `select status, content, discarded_by, discarded_at from proposals where id = $1`, [id])).rows[0];
  const draftNow = async () => (await db.query<{ v: number; n: number }>(
    `select d.current_version as v, (select count(*)::int from draft_versions x where x.draft_id = d.id) as n from drafts d where d.id = $1`, [d])).rows[0];
  const discard = (id: string, actor = U.demo, r = randomUUID()) => rpc("discard_proposal", [id, actor, r]);
  beforeAll(async () => {
    d = (await rpc("create_draft", [project, "Discard", U.stephen, randomUUID()])).draft_id;
    await rpc("save_draft", [project, d, 0, JSON.stringify({ intent: "v1" }), U.stephen, randomUUID()]);
    c = (await rpc("start_conversation", [project, d, "Discard", U.stephen, randomUUID()])).conversation_id;
  });

  it("a member discards a proposed and a conflicted proposal: who and when stored, content kept, no draft changed; a retry replays", async () => {
    const proposed = await prop(1);
    const conflicted = await prop(0); await rpc("apply_proposal", [conflicted, null, U.stephen, randomUUID()]);
    expect((await row(conflicted)).status).toBe("conflicted");
    const before = await draftNow(); const t0 = Date.now() - 1000;
    for (const id of [proposed, conflicted]) {
      const r = randomUUID(); const out = await discard(id, U.demo, r);
      expect(out).toEqual({ status: "discarded", proposal_id: id });
      const x = await row(id);
      expect(x).toMatchObject({ status: "discarded", discarded_by: U.demo, content: { intent: id === proposed ? "on v1" : "on v0" } });
      expect(new Date(x.discarded_at!).getTime()).toBeGreaterThan(t0);
      expect(await discard(id, U.demo, r)).toEqual(out);   // replay by request id
    }
    expect(await draftNow()).toEqual(before);
  });
  it("an applied or already discarded proposal is refused with its state named; a non-member gets not-found; nothing changes", async () => {
    const applied = await prop(1); await rpc("apply_proposal", [applied, null, U.stephen, randomUUID()]);
    await expect(discard(applied)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[sdd:proposal_decided\] This is refused because the proposal is already applied or discarded\. Ask for a new proposal\. Detail: proposal already applied$/);
    expect(await row(applied)).toMatchObject({ status: "applied", discarded_by: null, discarded_at: null });
    const twice = await prop(2); await discard(twice, U.stephen);
    await expect(discard(twice)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[sdd:proposal_decided\] .* Detail: proposal already discarded$/);
    expect((await row(twice)).discarded_by).toBe(U.stephen);
    const open = await prop(2);
    await expect(discard(open, U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(discard(randomUUID(), U.demo)).rejects.toThrow(/ERR_NOT_FOUND/);
    expect(await row(open)).toMatchObject({ status: "proposed", discarded_by: null, discarded_at: null });
  });
  it("a discarded proposal cannot be applied", async () => {
    const p = await prop(2); await discard(p);
    await expect(rpc("apply_proposal", [p, null, U.stephen, randomUUID()])).rejects.toThrow(/already discarded/);
  });
});
