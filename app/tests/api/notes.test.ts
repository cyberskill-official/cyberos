// T-NOTE01-01 deciding evidence, the API part (plan section 6 row NOTE-01; spec REQ-NOTE-01 to REQ-NOTE-04, AC-NOTE-01, REQ-UI-03 (7);
// DEC-248). A person or an agent account writes a note; the current members of its project read it, and S reads a note written outside a
// project. The preview is exactly the text that a send gives. A secret or a line of project content is flagged, and no input sets a
// flag aside. Only a person sends. The installation makes no request while a note is written, previewed and sent. A note changes no
// record of a project. Security-sensitive (access rules, text that leaves): reviewed at high effort.
import { describe, it, expect, afterAll, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import http from "node:http";
import https from "node:https";
import { createRequire } from "node:module";
import net from "node:net";
import type { ReactElement } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { boot, as, ctx, res, rpcCalls, state, serverMock } from "./_harness";
import { asRole, U } from "../db";
import { teamFixtures } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { EVIDENCE_BUCKET } from "@/domain/readpaths";
import { runWithChannel } from "@/db/channel";
import { channelRefusal, type Channel } from "@/domain/channels";
import { GOD_NOT_A_RULE_CODES } from "@/domain/god";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
import hidingCases from "../support/note_hiding_cases.json";
import cases from "../support/note_line_cases.json";
import unseenCases from "../support/note_unseen_cases.json";
import { SERVICE_CODES } from "@/domain/errors";
import { COMPARED_FILE_MAX, HIDDEN_LINE, previewNotes, sendNotes } from "@/domain/notes";
import { comparedLines, flaggedWords, hidingCharacters, NOTE_LIMITS, NOTE_STATES, noteOfLine, previewText, sentText, SENT_TEXT_MAX, unseenCharacters, withoutUnseen, type NotePreview } from "@/domain/noteText";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import NotesPage from "@/app/notes/page";
import { GET as list, POST as write } from "@/app/api/v1/notes/route";
import { GET as one, PUT as edit } from "@/app/api/v1/notes/[noteId]/route";
import { GET as preview } from "@/app/api/v1/notes/preview/route";
import { POST as send } from "@/app/api/v1/notes/send/route";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const sha = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");
const f = teamFixtures(() => state.db!);
const at = "http://test.local/api/v1/notes";
type Who = string | { credential: string };
/** Runs a route as a person (by id) or as an agent account (by its credential). */
async function by<T>(who: Who, call: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  as(typeof who === "string" ? who : null);
  try { return await call({ "content-type": "application/json", ...(typeof who === "string" ? {} : { authorization: `Bearer ${who.credential}` }) }); } finally { as(U.stephen); }
}
const FIELDS = { module: "sdd", moduleVersion: "2026.12.1", place: "the /admin screen", problem: "The button has no label.", proposal: "Give the button a label.", evidence: "Seen on a phone." };
const writeAs = (who: Who, o: Record<string, unknown> = {}) => by(who, (headers) => res(write(new Request(at, { method: "POST", headers, body: JSON.stringify({ projectId: project, ...FIELDS, requestId: randomUUID(), ...o }) }))));
const editAs = (who: Who, id: string, expectedSha256: string, o: Record<string, unknown> = {}) => by(who, (headers) =>
  res(edit(new Request(`${at}/${id}`, { method: "PUT", headers, body: JSON.stringify({ expectedSha256, ...FIELDS, requestId: randomUUID(), ...o }) }), ctx({ noteId: id }))));
const listAs = (who: Who, p?: string, before?: string) => by(who, (headers) => res(list(new Request(`${at}?${new URLSearchParams({ ...(p ? { projectId: p } : {}), ...(before ? { before } : {}) })}`, { headers }))));
const oneAs = (who: Who, id: string) => by(who, (headers) => res(one(new Request(`${at}/${id}`, { headers }), ctx({ noteId: id }))));
const previewAs = (who: Who, ...ids: string[]) => by(who, (headers) => res(preview(new Request(`${at}/preview?notes=${ids.join(",")}`, { headers }))));
const sendAs = (who: Who, ids: string[], textSha256: string, requestId: string = randomUUID()) => by(who, (headers) =>
  res(send(new Request(`${at}/send`, { method: "POST", headers, body: JSON.stringify({ notes: ids, textSha256, requestId }) }))));
/** Writes a note and gives its id and its digest. */
const note = async (who: Who, o: Record<string, unknown> = {}) => { const r = await writeAs(who, o); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body.note as { id: string; content_sha256: string }; };
const codes = (p: NotePreview) => p.flags.map((x) => `${x.line}:${x.code}`);
/** A synthetic key of the form of one rule, made here, so this file holds no key. */
const SECRET = ["AK", "IA", "Q7M2X5RT3VNPK6WZ"].join("");

let writer: string; let member: string; let outsider: string; let project: string; let agent: { id: string; credential: string };
/** The paired credential of the writer. */
let paired: { credential: string };
async function conversation(p: string, text: string) {
  const who = (await q<{ u: string }>(`select user_id as u from memberships where project_id = $1 and effective_to is null order by effective_from limit 1`, [p]))[0].u;
  const d = (await q<{ id: string }>(`insert into drafts (project_id, title, created_by) values ($1, 'Draft', $2) returning id`, [p, who]))[0].id;
  const c = (await f.rpc("start_conversation", [p, d, "Synthetic intent", who, randomUUID()])).conversation_id;
  await q(`insert into assumptions (conversation_id, project_id, text, created_by) values ($1, $2, $3, $4)`, [c, p, text, writer]);
}
async function attach(p: string, bytes: Uint8Array<ArrayBuffer>, o: { stored?: boolean; size?: number } = {}) {
  const s = sha(bytes); const path = `${p}/${s}`;
  await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, $2, 'text/plain', $3, $4)`, [s, o.size ?? bytes.length, path, writer]);
  await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [s, p, writer]);
  if (o.stored !== false) state.blobs.set(`${EVIDENCE_BUCKET}/${path}`, bytes);
  return { sha: s, key: `${EVIDENCE_BUCKET}/${path}`, bytes };
}
const utf8 = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;

const ORIGIN = "https://code.example.test/origin/modules";
afterAll(() => { delete process.env.MODULE_ORIGIN; });
beforeAll(async () => {
  process.env.MODULE_ORIGIN = ORIGIN;
  await boot();
  writer = await f.person("Note writer"); member = await f.person("Note member"); outsider = await f.person("Note outsider");
  ({ project } = await f.project(writer, [member]));
  const credential = newCredential();
  const r = await f.rpc("register_service_identity", ["Note agent", U.stephen, false, "agent", new Date(Date.now() + 864e5).toISOString(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, r.identity_id, U.stephen]);
  agent = { id: r.identity_id, credential };
  const code = newPairingCode(); const verifier = "v".repeat(43); const key = newPairedCredential();
  await f.rpc("approve_pairing", [secretDigest(code), "cyberos cli", "notes laptop", "cli", createHash("sha256").update(verifier).digest("base64url"), "http://127.0.0.1:5000/callback", writer, randomUUID()]);
  await f.rpc("redeem_pairing_code", [secretDigest(code), verifier, "cyberos cli", "http://127.0.0.1:5000/callback", secretDigest(key)]);
  paired = { credential: key };
}, 120_000);

describe("the declaration equals the database (DEC-248 clause 1)", () => {
  it("note_state gives the states of NOTE_STATES", async () => {
    const def = (await q<{ d: string }>(`select pg_get_functiondef('note_state(improvement_notes)'::regprocedure) as d`))[0].d;
    expect([...def.matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1])).toEqual([...NOTE_STATES]);
  });
  it("note_lines and comparedLines give the same lines", async () => {
    const spaces = ["\t", "\v", "\f", "\r", "\u00a0", "\u1680", "\u2000", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\u200b", "\u0085"];
    const texts = [...spaces.map((s) => `${s}one two${s}${s}three four five${s}`), "short", "exactly twenty chars", "nineteen characters", "", "\n\n",
      "| a cell that is long enough | short | another \\| cell that is long |\nnot | a table row because no bar starts it", "  | an indented row with a long cell |",
      "a line\r\nwith a carriage return at its end\r\n", "\u{1F600}".repeat(19), "\u{1F600}".repeat(20), "Ti\u1ebfng Vi\u1ec7t c\u00f3 d\u1ea5u trong m\u1ed9t d\u00f2ng",
      ...["> ", ">", "- ", "* ", "+ ", "# ", "###### ", "1. ", "12) ", "> - ", ">> 3. ", "  -\t", "| - ", "####### ", "1234. ", "-", "--- ", "#"].map((m) => `${m}the synthetic text after the mark | - a second cell with some text`)];
    for (const t of texts) expect([t, (await q<{ l: string }>(`select l from note_lines($1) l`, [t])).map((x) => x.l).sort()]).toEqual([t, comparedLines(t).sort()]);
    // the list of cases that the kit's test_notes.py also reads, so the two previews have one rule (T-NOTE01-02)
    expect(cases.length).toBeGreaterThan(50);
    for (const c of cases) expect([c.name, comparedLines(c.text), (await q<{ l: string }>(`select l from note_lines($1) l`, [c.text])).map((x) => x.l).sort()]).toEqual([c.name, c.lines, [...c.lines].sort()]);
  });
  it("the application and note_lines remove the same characters that draw nothing: each one of the shared list, and no other", async () => {
    const listed = new Set(unseenCases.ranges.flatMap(([from, to]) => { const a = parseInt(from, 16); return Array.from({ length: parseInt(to, 16) - a + 1 }, (_, i) => a + i); }));
    // each character but the halves of a two-part character: the application, by itself and in the text
    const all = Array.from({ length: 0x10ffff }, (_, i) => i + 1).filter((i) => i < 0xd800 || i > 0xdfff);
    expect(all.filter((i) => withoutUnseen(`a${String.fromCodePoint(i)}b`) === "ab")).toEqual([...listed]);
    // the database: a line for each character, with its number, and an end that is "ab" only when the character is removed
    const db = await q<{ i: number }>(`select substr(l, 1, 7)::int as i from (select i / 20000 as part, string_agg(lpad(i::text, 7, '0') || ' the synthetic text a' || chr(i) || 'b', E'\n') as v
      from generate_series(1, 1114111) i where i not between 55296 and 57343 group by 1) t cross join lateral note_lines(t.v) l where l ~ '^[0-9]{7} the synthetic text ab$' order by 1`);
    expect(db.map((x) => x.i)).toEqual([...listed]);
    expect([...listed].filter((i) => hidingCharacters(String.fromCodePoint(i)).length > 0)).toEqual([]);   // no character is in both lists
    for (const c of unseenCases.cases) {
      expect([c.name, withoutUnseen(c.text), unseenCharacters(c.text).map((x) => [x.character, x.count])]).toEqual([c.name, c.without, c.counts]);
      const pad = "the synthetic text "; const line = `${pad}${c.text}${pad}`.replaceAll("\n", " ");
      expect([c.name, (await q<{ l: string }>(`select l from note_lines($1) l`, [line])).map((x) => x.l)]).toEqual([c.name, comparedLines(line.replace(c.text.replaceAll("\n", " "), c.without.replaceAll("\n", " ")))]);
    }
  }, 120_000);
});

describe("who writes and who reads (REQ-NOTE-01)", () => {
  it("a member and an agent account write a note in their project; each current member reads it", async () => {
    const a = await writeAs(writer); const b = await writeAs(agent);
    expect([a.status, a.body.status, a.body.note.state, a.body.note.written_by]).toEqual([200, "written", "written", writer]);
    expect([b.status, b.body.note.written_by, b.body.note.written_by_name]).toEqual([200, agent.id, "Note agent"]);
    for (const who of [writer, member, agent]) {
      expect((await oneAs(who, b.body.note.id)).body.id).toBe(b.body.note.id);
      expect((await listAs(who)).body.notes.map((n: { id: string }) => n.id)).toEqual(expect.arrayContaining([a.body.note.id, b.body.note.id]));
    }
  });
  it("a person who is not a member gets 404 for the project and for its note, and S does too when he is not a member", async () => {
    const n = await note(writer);
    for (const who of [outsider, U.stephen]) {
      expect((await writeAs(who)).status).toBe(404); expect((await oneAs(who, n.id)).status).toBe(404); expect((await previewAs(who, n.id)).status).toBe(404);
      expect((await editAs(who, n.id, n.content_sha256, { problem: "Changed." })).status).toBe(404); expect((await sendAs(who, [n.id], "0".repeat(64))).status).toBe(404);
      expect((await listAs(who, project)).body.notes).toEqual([]);
    }
  });
  // the four note tools are for a current agent account too (app/src/app/api/v1/tools; T-CH01-05), so their routes hold its limits
  it("the routes of the four note tools refuse what ADR-019 refuses an agent account (points 1 and 4)", async () => {
    const identity = async (purpose: "agent" | "job", p?: string) => {
      const credential = newCredential();
      const id = (await f.rpc("register_service_identity", [`Note limits ${randomUUID().slice(0, 8)}`, U.stephen, false, purpose, new Date(Date.now() + 864e5).toISOString(), credentialDigest(credential), U.stephen, randomUUID(), "session"])).identity_id as string;
      if (p) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, id, U.stephen]);
      return { id, credential };
    };
    /** The status and the code of write, edit, preview and the list, in this order. The fifth value: the list holds the note. */
    const four = async (who: Who, n: { id: string; content_sha256: string }) => {
      const w = await writeAs(who); const e = await editAs(who, n.id, n.content_sha256, { problem: "Changed by the agent." }); const p = await previewAs(who, n.id); const l = await listAs(who);
      return [...[w, e, p, l].map((r) => (r.status === 200 ? 200 : `${r.status} ${r.body.reason ?? r.body.code}`)), (l.body.notes ?? []).some((x: { id: string }) => x.id === n.id)];
    };
    // point 1: a member of no project works in no project
    const n = await note(writer); const stranger = await identity("agent");
    const s = await four(stranger, n); expect(s.slice(0, 3).map((x) => String(x).slice(0, 3))).toEqual(["404", "404", "404"]); expect(s.slice(3)).toEqual([200, false]);
    // an identity for jobs is no member, also outside a project, and reads no note
    const job = await identity("job"); const j = await four(job, n); expect(j.slice(0, 3).map((x) => String(x).slice(0, 3))).toEqual(["404", "404", "404"]); expect(j[4]).toBe(false);
    expect((await writeAs(job, { projectId: null })).status).toBe(403);
    // point 4: while its runner is stopped, an agent account writes nothing, and it still reads
    const a = await identity("agent", project); expect(await four(a, n)).toEqual([200, 200, 200, 200, true]);
    const [{ id: profile }] = await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`notes-${randomUUID()}`]);
    await q(`update org_policy set cap_usd = 100000 where id = 1`);
    const runner = (await f.rpc("set_runner", [a.id, "Notes runner", profile, 10, 100, true, U.stephen, randomUUID(), "session"])).runner.id;
    await f.rpc("set_runner_stop", [runner, U.stephen, randomUUID()]);
    const m = await note(writer); expect(await four(a, m)).toEqual(["403 agent:runner_stopped", "403 agent:runner_stopped", 200, 200, true]);
    // point 1: a retired account, and one whose credential ended, use no route
    await q(`update service_identities set retired_at = now(), retired_by = $2 where user_id = $1`, [a.id, U.stephen]);
    const ended = await identity("agent", project); await q(`update service_credentials set ended_at = now() where identity = $1`, [ended.id]);
    for (const who of [a, ended]) expect((await four(who, m)).slice(0, 4).map((x) => String(x).slice(0, 3)), who.id).toEqual(["401", "401", "401", "401"]);
  });
  it("a membership that ended ends the reading", async () => {
    const left = await f.person("Left member"); await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, left, U.stephen]);
    const n = await note(left);
    await q(`update memberships set effective_to = now(), ended_by = $3 where project_id = $1 and user_id = $2`, [project, left, U.stephen]);
    expect((await oneAs(left, n.id)).status).toBe(404); expect((await oneAs(member, n.id)).status).toBe(200);
  });
  it("a note with no project: any admitted person writes it, and only S reads it", async () => {
    const n = await note(outsider, { projectId: null });
    expect((await oneAs(U.stephen, n.id)).status).toBe(200);
    for (const who of [outsider, writer, agent]) expect((await oneAs(who, n.id)).status).toBe(404);
    expect((await writeAs(U.pending, { projectId: null })).status).toBe(403);
  });
  it("a field of the wrong shape is refused 422, and nothing is stored", async () => {
    const before = await q(`select count(*) from improvement_notes`);
    for (const o of [{ module: "other" }, { moduleVersion: "" }, { moduleVersion: "a b" }, { place: "two\nlines" }, { place: "x".repeat(501) }, { problem: "  " }, { proposal: "x".repeat(8001) }, { evidence: 5 }])
      expect([o, (await writeAs(writer, o)).status]).toEqual([o, 422]);
    expect(await q(`select count(*) from improvement_notes`)).toEqual(before);
  });
  it("a character that the database cannot store is refused with the field and the code, not with an error of the server (REQ-UI-02)", async () => {
    for (const bad of ["a\0b", "a\ud800b", "\udc00"]) for (const k of ["place", "problem", "proposal", "evidence", "moduleVersion"]) {
      const a = await writeAs(writer, { [k]: bad }); expect([a.status, a.body.reason]).toEqual([422, "core:input_shape"]); expect(a.body.message).toContain(k); }
    const n = await note(writer); const e = await editAs(writer, n.id, n.content_sha256, { problem: "a\0b" }); expect([e.status, e.body.reason]).toEqual([422, "core:input_shape"]);
    for (const o of [{ module: "other" }, { evidence: 5 }]) expect((await writeAs(writer, o)).body.reason).toBe("core:input_shape");
    expect((await previewAs(writer)).body.reason).toBe("core:input_shape");
    expect((await writeAs(writer, { problem: "Two parts \u{1F600} are one character." })).status).toBe(200);
  });
  it("the answers of a write and of an edit have no text, so the request log keeps none (REQ-NOTE-02)", async () => {
    const n = await writeAs(writer, { evidence: `key ${SECRET}` }); const e = await editAs(writer, n.body.note.id, n.body.note.content_sha256, { evidence: `other ${SECRET}` });
    const last = await editAs(writer, n.body.note.id, e.body.note.content_sha256, { evidence: `other ${SECRET}` });
    expect([n.body.status, e.body.status, last.body.status]).toEqual(["written", "edited", "unchanged"]);
    for (const x of [n, e, last]) for (const k of ["place", "problem", "proposal", "evidence"]) expect(Object.keys(x.body.note)).not.toContain(k);
    expect((await q<{ n: number }>(`select count(*)::int as n from request_log l where l::text like '%' || $1 || '%'`, [SECRET]))[0].n).toBe(0);
  });
  it("the list has the 200 newest notes, and says when the actor reads others", async () => {
    const { project: p1 } = await f.project(writer, []); const first = await note(writer, { projectId: p1 });
    const copy = (n: number) => q(`insert into improvement_notes (project_id, module, module_version, place, problem, proposal, evidence, written_by) select $1, 'sdd', '1', 'p', 'p', 'p', 'p', $2 from generate_series(1, $3::int)`, [p1, writer, n]);
    await copy(199); const a = (await listAs(writer, p1)).body; expect([a.notes.length, a.more]).toEqual([200, false]);
    await copy(1); const b = (await listAs(writer, p1)).body; expect([b.notes.length, b.more]).toEqual([200, true]);
    expect(b.notes.length + 1).toBe((await q(`select 1 from improvement_notes where project_id = $1`, [p1])).length); expect((await oneAs(writer, first.id)).status).toBe(200);
    // each older note can be reached: the answer after the last note of this one, one time each and in one order, also for one time of writing
    await copy(205); const seen: string[] = []; let before: string | undefined; let more = true;
    while (more) { const r = (await listAs(writer, p1, before)).body; seen.push(...r.notes.map((n: { id: string }) => n.id)); before = seen.at(-1); more = r.more; }
    expect([seen.length, new Set(seen).size, seen.at(-1)]).toEqual([406, 406, first.id]);
    expect((await listAs(writer, p1, first.id)).body).toMatchObject({ notes: [], more: false });
    for (const b of [randomUUID(), (await note(U.stephen, { projectId: null })).id]) expect((await listAs(writer, p1, b)).status).toBe(404);   // no such note, and a note that he does not read
    expect((await listAs(writer, p1, "x")).status).toBeGreaterThanOrEqual(400);
  });
  it("the list gives the release version of the build, and may_send only to a person in the signed-in session", async () => {
    expect((await listAs(writer)).body).toMatchObject({ release_version: null, send_stopped: null, may_send: true });
    try { process.env.CYBEROS_RELEASE = "2026.12.4"; expect((await listAs(agent)).body.release_version).toBe("2026.12.4"); } finally { delete process.env.CYBEROS_RELEASE; }
    for (const who of [paired, agent]) expect((await listAs(who)).body).toMatchObject({ may_send: false, may_write: true });
  });
  it("no client role and not the service role reads or writes the two tables", async () => {
    for (const role of ["anon", "authenticated", "service_role"] as const) for (const t of ["improvement_notes", "object_line_digests"])
      await expect(asRole(state.db!, role, () => q(`select 1 from ${t}`))).rejects.toThrow(/permission denied/);
  });
});

describe("an edit (REQ-NOTE-02: the person edits until nothing is flagged)", () => {
  it("changes the text, says who changed it, and refuses an edit of an older text with 412", async () => {
    const n = await note(agent);
    const r = await editAs(member, n.id, n.content_sha256, { problem: "The button has no name." });
    expect([r.status, r.body.status, r.body.note.edited_by, r.body.note.written_by]).toEqual([200, "edited", member, agent.id]);
    const late = await editAs(writer, n.id, n.content_sha256, { problem: "Mine." }); expect([late.status, late.body.reason]).toEqual([412, "core:note_changed"]);
    expect((await editAs(writer, n.id, r.body.note.content_sha256, { problem: "The button has no name." })).body.status).toBe("unchanged");
  });
  it("a repeated request gets the first answer, also after a later change", async () => {
    const n = await note(writer); const requestId = randomUUID();
    const a = await editAs(writer, n.id, n.content_sha256, { problem: "First.", requestId });
    await editAs(member, n.id, a.body.note.content_sha256, { problem: "Second." });
    expect(await editAs(writer, n.id, n.content_sha256, { problem: "First.", requestId })).toEqual(a);
  });
});

describe("the preview (REQ-NOTE-02, REQ-NOTE-04)", () => {
  it("is exactly the text of the note, with no name and no time of the writer, and its project's name is not in it", async () => {
    const n = await note(writer); const p = await previewAs(writer, n.id);
    expect(p.status).toBe(200); expect(p.body.flags).toEqual([]);
    expect(p.body.text).toBe(["Module-improvement note: sdd 2026.12.1: the /admin screen", "", "Module: sdd 2026.12.1", "Place: the /admin screen", "", "Problem:", FIELDS.problem, "",
      "Proposal:", FIELDS.proposal, "", "Evidence:", FIELDS.evidence, ""].join("\n"));
    expect(p.body.text_sha256).toBe(sha(p.body.text));
  });
  it("flags a secret, hides its line, and the send is refused core:note_flagged; no input sets the flag aside", async () => {
    const n = await note(writer, { evidence: `Before.\nkey ${SECRET}\nAfter.` }); const p = await previewAs(writer, n.id);
    const line = p.body.text.split("\n").indexOf(HIDDEN_LINE) + 1;
    expect(codes(p.body)).toEqual([`${line}:secret:aws-access-token`]); expect(line).toBeGreaterThan(1);
    expect(JSON.stringify(p.body)).not.toContain(SECRET); expect(p.body.text).toContain("Before.\n"); expect(p.body.text).toContain("\nAfter.");
    const s = await by(writer, (headers) => res(send(new Request(`${at}/send`, { method: "POST", headers, body: JSON.stringify({ notes: [n.id], textSha256: p.body.text_sha256, requestId: randomUUID(), force: true, ignoreFlags: true }) }))));
    expect([s.status, s.body.reason]).toEqual([409, "core:note_flagged"]); expect(JSON.stringify(s.body)).not.toContain(SECRET);
    expect((await oneAs(writer, n.id)).body.state).toBe("written");
  });
  it("flags a line that a record of the project holds, in any table and inside JSON, also with other white space", async () => {
    await conversation(project, "Head of the text\nThe synthetic customer wants a blue export button\n| cell with a long synthetic text | x |");
    const n = await note(writer, { problem: "I saw this:\nThe synthetic   customer wants a blue\texport button\nand this:\ncell with a long synthetic text\nand no more" });
    const p = await previewAs(writer, n.id); const lines = p.body.text.split("\n");
    expect(p.body.flags.map((x: { line: number; code: string }) => [x.code, lines[x.line - 1]])).toEqual([
      ["project-content", "The synthetic   customer wants a blue\texport button"], ["project-content", "cell with a long synthetic text"]]);
    expect((await sendAs(writer, [n.id], p.body.text_sha256)).body.reason).toBe("core:note_flagged");
    // a text deep inside a JSON value, and the project's own name
    const { project: p1 } = await f.project(writer, []); await q(`update projects set name = 'A synthetic project with a long name' where id = $1`, [p1]);
    const d = (await q<{ id: string }>(`insert into drafts (project_id, created_by) values ($1, $2) returning id`, [p1, writer]))[0].id;
    await q(`insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by) values ($1, $2, 'accepted', 1, 0, $3, $4, $5, $6)`,
      [d, p1, JSON.stringify({ a: [{ b: { text: "one\nA synthetic line deep in a draft\ntwo" } }] }), "0".repeat(64), randomUUID(), writer]);
    const deep = await note(writer, { projectId: p1, problem: "A synthetic line deep in a draft", evidence: "A synthetic project with a long name" });
    expect((await previewAs(writer, deep.id)).body.flags.map((x: { code: string }) => x.code)).toEqual(["project-content", "project-content"]);
    const j = await note(writer, { place: "A synthetic intent of the long kind" });
    await conversation(project, "A synthetic intent of the long kind");
    const pj = await previewAs(writer, j.id);
    expect(pj.body.flags.length).toBeGreaterThan(0); expect(pj.body.text.split("\n")[pj.body.flags[0].line - 1]).toContain("A synthetic intent of the long kind");   // the place goes out after a label
  });
  it("each table is compared, or is named here with the reason to leave it out", async () => {
    const why = {
      "a file or its use; the rule reads the files themselves": ["objects", "object_bindings", "object_line_digests", "object_uploads", "object_access_log", "object_mirror_log", "export_files"],
      "fewer readers than the members of the project": ["bootstrap_loads", "bootstrap_provenance", "recovery_claims", "recovery_imports", "request_log"],
      "the record of GOD acts, which the owner and the holders read": ["god_acts", "god_direction_tokens", "god_holders", "god_record"],
      "part of an approval request, which has fewer readers": ["request_grants", "allowance_reservations", "runner_allowances", "runner_spend", "runner_spend_refused"],
      "the notes themselves": ["improvement_notes"],
      "a record of the installation, of a person or of a device, and of no project": ["device_attestations", "devices", "entitlement_fetch_switches", "entitlement_files", "entitlement_signers", "installation",
        "installation_decisions", "installation_settings", "journal", "maintenance_windows", "mcp_clients", "mirror_parity_runs", "module_core_writers", "module_events", "module_record_kinds", "module_switches", "notice_observations", "org_admins",
        "org_policy", "paired_credentials", "pairing_authorizations", "pairing_codes", "pairing_failures", "person_notice_settings", "profile_enablements", "profiles", "provider_key_events", "provider_keys", "export_runs", "runners",
        "sent_notices", "separation_settings", "service_credentials", "service_identities", "service_identity_answerable_changes", "shell_handovers", "update_check_state", "update_check_switches", "users"],
    };
    const kinds = await q<{ kind: string; project_column: string; made_at: string; read_by: string }>(`select * from note_records()`);
    const tables = (await q<{ t: string }>(`select relname as t from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`)).map((x) => x.t).sort();
    expect([...kinds.map((k) => k.kind), ...Object.values(why).flat()].sort()).toEqual(tables);
    // a kind that every member reads has a policy that says so, except the kinds that a member reads through a function only
    const policies = await q<{ t: string }>(`select distinct tablename as t from pg_policies where schemaname = 'public' and cmd in ('SELECT', 'ALL') and qual like '%is_%member%'`);
    expect(kinds.filter((k) => k.read_by === "true" && !policies.some((p) => p.t === k.kind)).map((k) => k.kind)).toEqual(["independent_reviews"]);
  });
  describe("the access rules come first: a flag never tells a person about a project that he cannot read (REQ-ACC-04; review H-2)", () => {
    let nth = 0;
    /** A new line of text in a new project of these members. */
    const secretLine = async (...members: string[]) => {
      const line = `The synthetic secret plan number ${++nth} of a customer`; const { project: p } = await f.project(await f.person(`Approver ${nth}`), members); await conversation(p, line); return { p, line }; };
    const flags = (p: { body: NotePreview }) => p.body.flags.map((x) => x.code);
    it("the writer's own preview and the first reader's preview flag a line of the writer's other project, and name no project", async () => {
      const { p, line } = await secretLine(writer); const n = await note(writer, { problem: line });
      for (const who of [writer, member]) { const r = await previewAs(who, n.id); expect(flags(r)).toEqual(["project-content"]); expect(JSON.stringify(r.body)).not.toContain(p); }
      const mine = await note(member, { problem: line }); expect(flags(await previewAs(member, mine.id))).toEqual([]);   // no person of this note reads that project
      expect(flags(await previewAs(writer, mine.id))).toEqual(["project-content"]);                                       // the person who asks reads it
    });
    it("case A: after another person edits the note, his preview says nothing about the writer's other projects", async () => {
      const { p, line } = await secretLine(writer); await attach(p, new Uint8Array([0, 1, 2, 3, ++nth]) as Uint8Array<ArrayBuffer>);
      const n = await note(writer); expect((await previewAs(member, n.id)).body.files_left_out).toBe(1);
      const e = await editAs(member, n.id, n.content_sha256, { problem: line }); const r = await previewAs(member, n.id);
      expect([flags(r), r.body.files_left_out]).toEqual([[], 0]); expect((await sendAs(member, [n.id], r.body.text_sha256)).status).toBe(200);
      // the writer edits it back: the text can still hold a line of the other person
      const m = await note(writer); const x = await editAs(member, m.id, m.content_sha256, { problem: line }); await editAs(writer, m.id, x.body.note.content_sha256, { problem: `${line}\nmore` });
      expect(flags(await previewAs(member, m.id))).toEqual([]); expect(flags(await previewAs(writer, m.id))).toEqual(["project-content"]); expect(e.status).toBe(200);
    });
    it("a batch gives no person more: a note of another person is not compared with the projects of the writer", async () => {
      const { line } = await secretLine(writer); const w = await note(writer); const mine = await note(member, { problem: line });
      const r = await previewAs(member, w.id, mine.id); expect([r.status, flags(r)]).toEqual([200, []]);
      const s = await note(writer, { problem: line }); const both = (await previewAs(member, s.id, mine.id)).body as NotePreview;
      expect(both.flags.length).toBe(1); expect(both.flags[0].line).toBeLessThan(both.text.split("\n").indexOf("---"));   // the line of the writer's note only
    });
    it("case B: for a membership that ended, only what was made before the end counts, records and files", async () => {
      const { p, line } = await secretLine(writer); await attach(p, utf8(`An old synthetic file number ${++nth}`)); const apart = () => q(`select pg_sleep(0.05)`);   // the clock of PGlite counts milliseconds
      await apart(); await q(`update memberships set effective_to = now(), ended_by = $3 where project_id = $1 and user_id = $2 and effective_to is null`, [p, writer, U.stephen]); await apart();
      const later = `A later synthetic plan number ${++nth} of the customer`; await conversation(p, later); await attach(p, utf8(`A later synthetic file number ${++nth}`));
      const lines = [line, `An old synthetic file number ${nth - 2}`, later, `A later synthetic file number ${nth}`];
      const n = await note(writer, { problem: lines.join("\n") }); const r = (await previewAs(writer, n.id)).body as NotePreview;
      expect(r.flags.map((x) => r.text.split("\n")[x.line - 1])).toEqual(lines.slice(0, 2));
    });
    it("case B, a kind with no time: a row of it counts for a current member, and not for a membership that ended", async () => {
      const { project: p, pkg } = await f.project(await f.person("Approver of a delivery"), [writer]); const label = `A synthetic agent label number ${++nth} of a delivery`;
      const approver = (await q<{ u: string }>(`select user_id as u from approver_assignments where project_id = $1 and effective_to is null`, [p]))[0].u;
      const rev = await f.revision(pkg, writer); expect((await f.rpc("gate1_approve", [rev.id, rev.sha, approver, randomUUID(), null])).status).toBe("approved");
      const sub = await f.submit(pkg, rev, writer);
      await q(`insert into submission_declarations (submission_id, project_id, human_id, role, agent_label) values ($1, $2, $3, 'operator', $4)`, [sub.id, p, writer, label]);
      const n = await note(writer, { problem: label }); expect(flags(await previewAs(writer, n.id))).toEqual(["project-content"]);
      await q(`select pg_sleep(0.05)`); await q(`update memberships set effective_to = now(), ended_by = $3 where project_id = $1 and user_id = $2 and effective_to is null`, [p, writer, U.stephen]);
      expect(flags(await previewAs(writer, n.id))).toEqual([]);
    });
    it("case C: an approval request counts only for its parties, and a work item only for its readers", async () => {
      const { project: p1 } = await f.project(writer, [member]); const reason = `A synthetic reason number ${++nth} of a request`;
      await f.rpc("raise_request", ["spending", p1, JSON.stringify({ amount_usd: 4 }), reason, "Then it goes on.", "Then it stops.", writer, randomUUID()]);
      const n = await note(member, { projectId: p1, problem: reason });
      expect(flags(await previewAs(member, n.id))).toEqual([]); expect(flags(await previewAs(writer, n.id))).toEqual(["project-content"]);
    });
    it("the owner: for a note with no project, he sees the writer's lines before he edits it, and none after", async () => {
      const { line } = await secretLine(writer); const n = await note(writer, { projectId: null, problem: line });
      expect(flags(await previewAs(U.stephen, n.id))).toEqual(["project-content"]);
      await editAs(U.stephen, n.id, n.content_sha256, { problem: `${line}\nmore` }); expect(flags(await previewAs(U.stephen, n.id))).toEqual([]);
    });
    it("a file of a project that the person who asks cannot read does not stop his preview", async () => {
      const { p } = await secretLine(writer); await attach(p, utf8(`A synthetic file number ${++nth}`)); const n = await note(member); state.storageDown = true;
      try { expect((await previewAs(member, n.id)).status).toBe(200); } finally { state.storageDown = false; }
    });
  });
  it("a file that its project removed is not compared: nobody can open it there", async () => {
    const reader = await f.person("Reader of a removed file"); const { project: p1 } = await f.project(reader, []); const file = await attach(p1, utf8("A synthetic line of the removed file"));
    const n = await note(reader, { projectId: p1, problem: "A synthetic line of the removed file" }); expect((await previewAs(reader, n.id)).body.flags).toHaveLength(1);
    await q(`update object_bindings set tombstoned_at = now() where sha256 = $1`, [file.sha]); expect((await previewAs(reader, n.id)).body.flags).toEqual([]);
  });
  it("flags a line that was pasted with the mark of a list, a quote or a heading (AC-NOTE-01)", async () => {
    const { project: p1 } = await f.project(writer, []); await conversation(p1, "A synthetic pasted line of the draft\n- A synthetic listed line of the draft");
    const marks = ["", "> ", "- ", "* ", "1. ", "## ", "> - "]; const lines = [...marks.map((m) => `${m}A synthetic pasted line of the draft`), "A synthetic listed line of the draft"];
    const n = await note(writer, { projectId: p1, problem: lines.join("\n") }); const r = (await previewAs(writer, n.id)).body as NotePreview;
    expect(r.flags.map((x) => r.text.split("\n")[x.line - 1])).toEqual(lines);
  });
  it("each line of the text belongs to its note", () => {
    const n = (place: string, problem: string) => ({ module: "sdd", module_version: "1", place, problem, proposal: "p", evidence: "e\n\n---\n\ne" });
    for (const notes of [[n("a", "x")], [n("a", "x\ny"), n("b", "z"), n("c", "z")]]) {
      const lines = previewText(sentText(notes)).replace(/\n$/, "").split("\n"); const of = noteOfLine(notes); expect(of.length).toBe(lines.length);
      notes.forEach((x, k) => expect(lines.filter((_, i) => of[i] === k)).toContain(`Place: ${x.place}`)); expect(of[0]).toBe(notes.length === 1 ? 0 : null);
      for (const w of ["x", "y", "z"]) lines.forEach((l, i) => { if (l === w) expect(notes[of[i]!].problem.split("\n")).toContain(w); });
    }
  });
  it("flags a line of an attachment; it reads each file one time, and says how many it left out", async () => {
    const reader = await f.person("Reader of files"); const { project: p1 } = await f.project(reader, []);
    const file = await attach(p1, utf8("# Report\nThe attachment holds this synthetic sentence\n"));
    await attach(p1, new Uint8Array([0, 1, 2, 3]) as Uint8Array<ArrayBuffer>);            // binary
    await attach(p1, new Uint8Array([0x41, 0xc3]) as Uint8Array<ArrayBuffer>);            // not UTF-8 text
    await attach(p1, utf8("too large"), { stored: false, size: COMPARED_FILE_MAX + 1 });  // not read at all
    const n = await note(reader, { projectId: p1, evidence: "The attachment holds this synthetic sentence" });
    const p = await previewAs(reader, n.id);
    expect(p.body.flags.map((x: { code: string }) => x.code)).toEqual(["project-content"]); expect(p.body.files_left_out).toBe(3);
    state.blobs.delete(file.key); rpcCalls.length = 0;
    expect((await previewAs(reader, n.id)).body).toEqual(p.body); expect(rpcCalls.map((c) => c.fn)).not.toContain("record_object_lines");
  });
  it("reads a UTF-16 file, and counts a file that is not text (review M-2)", async () => {
    const reader = await f.person("Reader of files"); const { project: p1 } = await f.project(reader, []); const utf16 = (s: string, big: boolean) => { const b = Buffer.from(`\ufeff${s}`, "utf16le"); return new Uint8Array(big ? b.swap16() : b) as Uint8Array<ArrayBuffer>; };
    await attach(p1, utf16("one\r\nA synthetic line of the little file\r\n", false)); await attach(p1, utf16("A synthetic line of the big file", true)); await attach(p1, utf8("A synthetic line\0of a broken file"));
    const n = await note(reader, { projectId: p1, problem: "A synthetic line of the little file\nA synthetic line of the big file" }); const r = (await previewAs(reader, n.id)).body as NotePreview;
    expect([r.flags.map((x) => x.code), r.files_left_out]).toEqual([["project-content", "project-content"], 1]);
  });
  it("the longest text of a send, and one character more (REQ-UI-02)", async () => {
    const { project: p1 } = await f.project(writer, []); const long = "x ".repeat(NOTE_LIMITS.text / 2 - 1) + "xx"; const base = { projectId: p1, problem: long, proposal: long, evidence: long };
    const a = await note(writer, base); const b0 = await note(writer, { ...base, proposal: "p", evidence: "e" });
    const two = (await previewAs(writer, a.id, b0.id)).body; expect(two.reason).toBe("core:input_shape");   // about 32,000 characters
    const said = (evidence: string) => previewText(sentText([{ ...FIELDS, module_version: FIELDS.moduleVersion, ...base }, { ...FIELDS, module_version: FIELDS.moduleVersion, ...base, problem: "p", proposal: "p", evidence }])).length;
    const fit = SENT_TEXT_MAX - said("");
    const ok = await note(writer, { ...base, problem: "p", proposal: "p", evidence: "y".repeat(fit) }); const p = await previewAs(writer, a.id, ok.id);
    expect([p.status, p.body.text.length]).toEqual([200, SENT_TEXT_MAX]); expect((await sendAs(writer, [a.id, ok.id], p.body.text_sha256)).body.status).toBe("sent");
    const over = await note(writer, { ...base, problem: "p", proposal: "p", evidence: "y".repeat(fit + 1) });
    for (const x of [await previewAs(writer, a.id, over.id), await sendAs(writer, [a.id, over.id], "0".repeat(64))]) { expect([x.status, x.body.reason]).toEqual([422, "core:input_shape"]); expect(x.body.message).toContain("send fewer notes"); }
  });
  it("a comparison that the database stops because of its time limit is refused with a code (503)", async () => {
    const n = await note(writer); const db = serverMock().transitionClient() as unknown as SupabaseClient; const real = db.rpc.bind(db);
    const stop = { ...db, rpc: async (fn: string, args: Record<string, unknown>) => fn === "note_content_lines" ? { data: null, error: { message: "canceling statement due to statement timeout", code: "57014" } } : real(fn, args) } as unknown as SupabaseClient;
    await expect(previewNotes(stop, { noteIds: [n.id], actorId: writer })).rejects.toMatchObject({ code: "UNAVAILABLE", status: 503, reason: "core:note_check_too_slow" });
  });
  it("the rule stays fast on a large project: 500 draft versions with about 14 megabytes of different text", async () => {
    const { project: p1 } = await f.project(writer, []);
    const text = Array.from({ length: 40 }, (_, i) => `Line ${i} of a synthetic draft text with some words in it.`).join("\n");
    const d = (await q<{ id: string }>(`insert into drafts (project_id, created_by) values ($1, $2) returning id`, [p1, writer]))[0].id;
    await q(`insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      select $1, $2, 'accepted', g, g - 1, replace($3, 'Line ', 'Line ' || g || '.')::jsonb, repeat('0', 64), gen_random_uuid(), $4 from generate_series(1, 500) g`,
      [d, p1, JSON.stringify({ sections: Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, title: `Section ${i}`, text })) }), writer]);
    const n = await note(writer, { projectId: p1, problem: Array.from({ length: 200 }, (_, i) => `Sentence ${i} that no record holds`).join("\n"), evidence: "Line 499.7 of a synthetic draft text with some words in it." });
    const t0 = performance.now(); const p = await previewAs(writer, n.id); const ms = performance.now() - t0;
    expect(p.body.flags.map((x: { code: string }) => x.code)).toEqual(["project-content"]);
    expect(ms, "milliseconds of one preview").toBeLessThan(30_000);   // a guard against a slow form of the query, with room for a busy machine
  }, 90_000);
  it("when the storage does not answer, the preview and the send are refused (503); a lost or changed file is counted, and is read after a repair (review M-1)", async () => {
    const reader = await f.person("Reader of files"); const { project: p1 } = await f.project(reader, []); const n = await note(reader, { projectId: p1, problem: "Synthetic file of the storage test" });
    const file = await attach(p1, utf8("Synthetic file of the storage test")); const good = await attach(p1, utf8("Another synthetic file of the storage test"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined); const left = async () => { const r = await previewAs(reader, n.id); return [r.status, r.body.flags?.length, r.body.files_left_out]; };
    try {
      state.storageDown = true;
      for (const r of [await previewAs(reader, n.id), await sendAs(reader, [n.id], "0".repeat(64))]) expect([r.status, r.body.reason]).toEqual([503, "core:storage_unavailable"]);
      state.storageDown = false; state.blobs.set(file.key, utf8("Other bytes")); expect(await left()).toEqual([200, 0, 1]);
      state.blobs.delete(file.key); expect(await left()).toEqual([200, 0, 1]);
      expect(await q(`select 1 from object_line_digests where sha256 = $1`, [file.sha])).toEqual([]); expect(await q(`select 1 from object_line_digests where sha256 = $1`, [good.sha])).toHaveLength(1);
    } finally { state.storageDown = false; log.mockRestore(); }
    state.blobs.set(file.key, file.bytes); expect(await left()).toEqual([200, 1, 0]);
  });
});

describe("the send (REQ-NOTE-02, AC-NOTE-01)", () => {
  it("only the signed-in session sends: a paired credential and an agent account write and preview, and are refused, also with a used request id", async () => {
    // the send is an approval route, so the reader refuses the credential before the route runs (REQ-CH-06; revision v0.43, DEC-574)
    const refused = [403, "channel:approval_needs_session", channelRefusal("approval_needs_session")];
    for (const who of [agent, paired]) {
      const n = await note(who); const p = await previewAs(who, n.id); expect(p.status).toBe(200); const id = randomUUID();
      const r = await sendAs(who, [n.id], p.body.text_sha256, id); expect([r.status, r.body.reason, r.body.message]).toEqual(refused);
      expect((await oneAs(who, n.id)).body).toMatchObject({ state: "written", sent_by: null, sent_channel: null });
      // the same request in the session of the person then sends, and the credential does not get that answer
      const s = await sendAs(writer, [n.id], p.body.text_sha256, id); expect([s.status, s.body.status]).toEqual([200, "sent"]);
      const again = await sendAs(who, [n.id], p.body.text_sha256, id); expect([again.status, again.body.reason, again.body.text]).toEqual([403, refused[1], undefined]);
      expect((await oneAs(writer, n.id)).body).toMatchObject({ state: "sent", sent_by: writer, sent_by_name: "Note writer", sent_channel: "session" });
    }
  });
  it("send_notes refuses each channel but session, a repeated request too, and an identity on the session channel", async () => {
    const n = await note(writer); const id = randomUUID(); const args = (actor: string, r: string) => [[n.id], [n.content_sha256], actor, r];
    for (const c of ["paired", "agent", "other", null]) await expect(f.rpc("send_notes", [...args(writer, id), c]), String(c)).rejects.toThrow(/ERR_FORBIDDEN: \[core:note_send_needs_session\]/);
    await expect(f.rpc("send_notes", [...args(agent.id, randomUUID()), "session"])).rejects.toThrow(/core:note_sender_not_person/);
    expect((await oneAs(writer, n.id)).body.state).toBe("written");
    expect((await f.rpc("send_notes", [...args(writer, id), "session"])).status).toBe("sent");
    await expect(f.rpc("send_notes", [...args(writer, id), "paired"])).rejects.toThrow(/core:note_send_needs_session/);
    await expect(q(`update improvement_notes set sent_channel = 'paired' where id = $1`, [n.id])).rejects.toThrow(/sent_channel/);
  });
  it("sendNotes refuses each channel but session itself, also for a request that already sent, whose stored answer holds the text", async () => {
    const n = await note(writer); const p = await previewAs(writer, n.id); const sentId = randomUUID();
    const db = serverMock().transitionClient() as unknown as SupabaseClient;
    const run = (channel: Channel, requestId: string) => runWithChannel(channel, () => sendNotes(db, { noteIds: [n.id], textSha256: p.body.text_sha256, actorId: writer, requestId }));
    expect((await run("session", sentId)).status).toBe("sent");
    for (const channel of ["paired", "agent"] as const) for (const id of [randomUUID(), sentId])
      await expect(run(channel, id), `${channel} ${id === sentId ? "repeated" : "new"}`).rejects.toThrow(/\[core:note_send_needs_session\]/);
    expect((await run("session", sentId)).text).toBe(p.body.text);
  });
  it("no GOD act sends a note: no operation runs send_notes, and a GOD change does not mark a note as sent or change the mark (DEC-578)", async () => {
    const holder = await f.person("Note holder"); await f.rpc("grant_god", [holder, U.stephen, randomUUID()]);
    const propose = async (op: string, codes: string[], id: string, args: Record<string, unknown>) => f.rpc("propose_god_act", [op, JSON.stringify(codes), "improvement_notes", id,
      (await q<{ s: string }>(`select god_subject_sha256('improvement_notes', $1) as s`, [id]))[0].s, JSON.stringify(args), null, null, holder, randomUUID()]);
    const change = async (id: string, fields: Record<string, unknown>) => {
      const a = await propose("god_change", ["C-26"], id, { p_fields: fields }); return f.rpc("approve_god_act", [a.act_id, a.statement_sha256, holder, randomUUID()]); };
    const refused = `ERR_FORBIDDEN: [core:note_send_needs_session] ${GOD_NOT_A_RULE_CODES["core:note_send_needs_session"]}`;
    const mark = async (id: string) => (await q(`select sent_at::text, sent_by, sent_channel from improvement_notes where id = $1`, [id]))[0];
    const n = await note(writer); const now = new Date().toISOString();
    await expect(propose("send_notes", ["C-26"], n.id, {})).rejects.toThrow(/ERR_UNPROCESSABLE/);
    await expect(propose("god_change", ["C-26", "core:note_send_needs_session"], n.id, { p_fields: { place: "x" } })).rejects.toThrow(/ERR_UNPROCESSABLE/);
    await expect(change(n.id, { sent_at: now, sent_by: writer, sent_channel: "session" })).rejects.toThrow(refused);
    await expect(change(n.id, { sent_at: now, sent_by: holder, sent_channel: "session", problem: "Other." })).rejects.toThrow(refused);
    expect(await mark(n.id)).toEqual({ sent_at: null, sent_by: null, sent_channel: null });
    // the other columns stay open to a GOD change
    expect((await change(n.id, { place: "the /notes screen" })).status).toBe("applied");
    const p = await previewAs(writer, n.id); expect((await sendAs(writer, [n.id], p.body.text_sha256)).body.status).toBe("sent"); const sent = await mark(n.id);
    await expect(change(n.id, { sent_by: holder })).rejects.toThrow(refused);
    await expect(change(n.id, { sent_at: now })).rejects.toThrow(refused);
    expect(await mark(n.id)).toEqual(sent);
    expect((await change(n.id, { place: "the /home screen" })).status).toBe("applied"); expect(await mark(n.id)).toEqual(sent);
    // an act can remove the mark: a GOD act changes and deletes data (REQ-GOD-05)
    expect((await change(n.id, { sent_at: null, sent_by: null, sent_channel: null })).status).toBe("applied"); expect((await oneAs(writer, n.id)).body.state).toBe("written");
  });
  it("gives exactly the previewed text and the prefilled issue, and marks the note; it is never changed after that", async () => {
    const n = await note(agent, { problem: "A quote's (mark) & 100% #1\nand T\u00edn hi\u1ec7u." }); const p = await previewAs(member, n.id); const r = await sendAs(member, [n.id], p.body.text_sha256);
    expect([r.status, r.body.status, r.body.text]).toEqual([200, "sent", p.body.text]);
    const u = new URL(r.body.issue_url);
    expect(`${u.origin}${u.pathname}`).toBe(`${ORIGIN}/issues/new`);
    expect(`${u.searchParams.get("title")}\n\n${u.searchParams.get("body")}`).toBe(p.body.text);
    const now = (await oneAs(member, n.id)).body; expect([now.state, now.sent_by]).toEqual(["sent", member]);
    const e = await editAs(member, n.id, n.content_sha256, { problem: "Other." }); expect([e.status, e.body.reason]).toEqual([409, "core:note_sent"]);
  });
  it("a repeated request gets the first answer, also when a flag came later; a new request says unchanged and keeps the first sender", async () => {
    const n = await note(writer, { problem: "The repeated send has this synthetic line" }); const p = await previewAs(writer, n.id); const id = randomUUID();
    const a = await sendAs(writer, [n.id], p.body.text_sha256, id);
    const again = await sendAs(member, [n.id], p.body.text_sha256); expect([again.body.status, again.body.text]).toEqual(["unchanged", a.body.text]);
    expect(again.body.notes[0].sent_by_name).toBe("Note writer");
    await conversation(project, "The repeated send has this synthetic line");
    expect(await sendAs(writer, [n.id], p.body.text_sha256, id)).toEqual(a);
    expect((await sendAs(writer, [n.id], p.body.text_sha256)).body.reason).toBe("core:note_flagged");
  });
  it("the first copy can end while the second copy checks: the second copy gets the first answer, not a refusal", async () => {
    const n = await note(writer, { problem: "The two copies have this synthetic line" }); const p = await previewAs(writer, n.id); const id = randomUUID();
    const db = serverMock().transitionClient() as unknown as SupabaseClient; const real = db.rpc.bind(db); let first: unknown = null;
    const slow = { ...db, rpc: async (fn: string, args: Record<string, unknown>) => {
      const r = await real(fn, args);
      if (fn === "note_content_lines" && !first) { first = await sendNotes(db, a); await conversation(project, "The two copies have this synthetic line"); return real(fn, args); }
      return r; } } as unknown as SupabaseClient;
    const a = { noteIds: [n.id], textSha256: p.body.text_sha256, actorId: writer, requestId: id };
    expect(await sendNotes(slow, a)).toEqual(first);
  });
  it("a text that changed after the preview is refused 412, by the route and by the database", async () => {
    const n = await note(writer); const p = await previewAs(writer, n.id);
    const e = await editAs(member, n.id, n.content_sha256, { problem: "Changed after the preview." });
    const late = await sendAs(writer, [n.id], p.body.text_sha256); expect([late.status, late.body.reason]).toEqual([412, "core:note_changed"]);
    await expect(f.rpc("send_notes", [[n.id], [n.content_sha256], writer, randomUUID()])).rejects.toThrow(/ERR_STALE/);
    expect(e.body.note.state).toBe("written"); expect((await oneAs(writer, n.id)).body.state).toBe("written");
  });
  it("a batch is one text in the order given, of one module and one version", async () => {
    const a = await note(writer, { place: "first place" }); const b = await note(agent, { place: "second place" }); const c = await note(writer, { moduleVersion: "2026.12.2" });
    const p = await previewAs(writer, b.id, a.id);
    expect(p.body.text).toBe(previewText(sentText([{ ...FIELDS, module_version: FIELDS.moduleVersion, place: "second place" }, { ...FIELDS, module_version: FIELDS.moduleVersion, place: "first place" }])));
    expect(p.body.text).toContain("(2 notes)");
    const s = await sendAs(writer, [b.id, a.id], p.body.text_sha256); expect([s.status, s.body.text, s.body.notes.length]).toEqual([200, p.body.text, 2]);
    for (const r of [await previewAs(writer, a.id, c.id), await previewAs(writer, a.id, a.id)]) expect([r.status, r.body.reason]).toEqual([422, "core:input_shape"]);
    await expect(f.rpc("send_notes", [[a.id, c.id], [a.content_sha256, c.content_sha256], writer, randomUUID()])).rejects.toThrow(/core:input_shape/);
  });
  it("a text that is too long for an address gives the export file only", async () => {
    const n = await note(writer, { evidence: "long evidence ".repeat(500) }); const p = await previewAs(writer, n.id); const s = await sendAs(writer, [n.id], p.body.text_sha256);
    expect([s.status, s.body.issue_url, s.body.no_issue, s.body.text]).toEqual([200, null, "too_long", p.body.text]); expect(s.body.file_name).toBe("improvement-note-sdd-2026.12.1.txt");
  });
  it("a character that can hide text is refused at the write and the edit; in a stored note the preview shows and flags it, and an edit is the way out", async () => {
    // the application and the database have one list: each character, but not the halves of a two-part character
    const own = Array.from({ length: 0x10ffff }, (_, i) => i + 1).filter((i) => (i < 0xd800 || i > 0xdfff) && hidingCharacters(String.fromCodePoint(i)).length > 0);
    expect((await q<{ i: number }>(`select i from generate_series(1, 1114111) i where i not between 55296 and 57343 and note_hides(chr(i)) order by i`)).map((x) => x.i)).toEqual(own);
    expect(own).toEqual(expect.arrayContaining([0x08, 0x1b, 0x7f, 0x9b, 0x2028, 0x2029, 0x202e, 0x2066, 0xe0041, 0xe007f])); for (const c of [0x09, 0x0a, 0x0d, 0x20, 0xa0, 0x61c, 0x200b, 0x200e, 0x2027, 0x202f, 0xe0080]) expect([c, own.includes(c)]).toEqual([c, c === 0x0d]);
    // the list of cases of the kit: its preview and this one refuse the same characters
    expect(hidingCases.length).toBeGreaterThan(20);
    for (const c of hidingCases) {
      expect([c.name, hidingCharacters(c.text.replace(/\r\n?/g, "\n"))]).toEqual([c.name, c.characters]);
      if (!c.text.includes("\0")) expect([c.name, (await q<{ h: boolean }>(`select note_hides(note_field($1)) as h`, [c.text]))[0].h]).toEqual([c.name, c.characters.length > 0]);
    }
    const hide = "A short one \u001b[8mthat a terminal conceals\u001b[28m and more"; const n = await note(writer);
    for (const v of [hide, "first\nsecond \u202e reversed", "back\b\bspace"]) {
      const w = await writeAs(writer, { problem: v }); expect([w.status, w.body.reason]).toEqual([422, "core:input_shape"]); expect(w.body.message).toMatch(/problem has a character that can hide text \(line [12]: U\+(001B|202E|0008)\)/);
      expect((await editAs(writer, n.id, n.content_sha256, { evidence: v })).status).toBe(422);
      await expect(f.rpc("write_note", [project, "sdd", "1", "p", v, "p", "p", writer, randomUUID()])).rejects.toThrow(/core:input_shape.*can hide text/);
    }
    // the database itself refuses it in each of the four texts
    for (const at of [3, 4, 5, 6]) { const a: unknown[] = [project, "sdd", "1", "p", "p", "p", "p", writer, randomUUID()]; a[at] = "one \u202e two";
      await expect(f.rpc("write_note", a), String(at)).rejects.toThrow(/core:input_shape.*line separator \(U\+2028\).*can hide text/); }
    expect((await writeAs(writer, { problem: "a tab\tand\r\ntwo lines \u{1F468}\u200d\u{1F469}" })).status).toBe(200);
    await q(`update improvement_notes set problem = $2 where id = $1`, [n.id, hide]);   // as a row from before the rule
    expect((await oneAs(writer, n.id)).body.problem).toBe(hide);
    const p = await previewAs(writer, n.id); const line = p.body.text.split("\n").findIndex((l: string) => l.includes("conceals")) + 1;
    expect(codes(p.body)).toEqual([`${line}:hiding-character`]); expect(p.body.text).toContain("A short one [U+001B][8mthat a terminal conceals[U+001B][28m and more"); expect(hidingCharacters(p.body.text.replaceAll("\n", ""))).toEqual([]);
    expect((await sendAs(writer, [n.id], p.body.text_sha256)).body.reason).toBe("core:note_flagged");
    const e = await editAs(writer, n.id, (await oneAs(writer, n.id)).body.content_sha256); expect([e.status, codes((await previewAs(writer, n.id)).body)]).toEqual([200, []]);
    // the place is in the title of the preview, which shows such a character by its name too
    await q(`update improvement_notes set place = $2 where id = $1`, [n.id, "the \u202e screen"]);
    expect((await previewAs(writer, n.id)).body.title).toContain("the [U+202E] screen");
  });
  it("a character that draws nothing, inside a key or a project line, hides nothing from the rules; elsewhere it is counted and sent", async () => {
    const key = ["AK", "IA", "Q7M2X5RT3VNPK6WZ"].join(""); const split = `${key.slice(0, 9)}\u200b${key.slice(9)}`;
    const k = await note(writer, { evidence: `The key ${split} is in the log.` }); const p = await previewAs(writer, k.id);
    expect(codes(p.body).filter((c) => c.endsWith("secret:aws-access-token"))).toHaveLength(1); expect(p.body.text).toContain(HIDDEN_LINE); expect(p.body.text).not.toContain("Q7M2X");
    expect((await sendAs(writer, [k.id], p.body.text_sha256)).body.reason).toBe("core:note_flagged");
    // the character is in the note, in the record or in the stored file
    const a = `A line of a record ${randomUUID()}`; const b = `A line of a record ${randomUUID()}`; const inside = (l: string) => `${l.slice(0, 6)}\u00ad\ufeff${l.slice(6)}`;
    await conversation(project, a); await conversation(project, inside(b));
    for (const problem of [inside(a), b]) expect([problem, codes((await previewAs(writer, (await note(writer, { problem })).id)).body).map((c) => c.split(":")[1])]).toEqual([problem, ["project-content"]]);
    // ordinary text keeps them: the send gives the bytes that the person wrote
    const said = "A family \u{1F468}\u200d\u{1F469}\u200d\u{1F467} and \u2764\ufe0f"; const n = await note(writer, { problem: said }); const o = await previewAs(writer, n.id);
    expect([o.body.flags, o.body.unseen]).toEqual([[], [{ character: "U+200D", count: 2 }, { character: "U+FE0F", count: 1 }]]);
    const s = await sendAs(writer, [n.id], o.body.text_sha256); expect([s.status, s.body.text.includes(said)]).toEqual([200, true]);
  });
  it("a sent note that gets a flag later: the refusal says that a new note is the way out, not an edit", async () => {
    const line = `A line that a record holds later ${randomUUID()}`; const n = await note(writer, { problem: line }); const p = await previewAs(writer, n.id); const id = randomUUID();
    expect((await sendAs(writer, [n.id], p.body.text_sha256, id)).status).toBe(200); await conversation(project, line);
    const again = await previewAs(writer, n.id); expect(again.body.flags.length).toBeGreaterThan(0);
    const r = await sendAs(writer, [n.id], p.body.text_sha256); expect([r.status, r.body.reason]).toEqual([409, "core:note_flagged"]);
    expect(r.body.message).toContain(flaggedWords(["sent"])); expect(r.body.message).toContain("write a new note"); expect(r.body.message).not.toContain("Edit the note");
    expect((await sendAs(writer, [n.id], p.body.text_sha256, id)).body.text).toBe(p.body.text);   // the first request, repeated, gives the text
    const open = await note(writer, { problem: line }); const o = await previewAs(writer, open.id);
    expect((await sendAs(writer, [open.id], o.body.text_sha256)).body.message).toContain(flaggedWords(["written"]));
    const both = await previewAs(writer, open.id, n.id); expect((await sendAs(writer, [open.id, n.id], both.body.text_sha256)).body.message).toContain("make the preview again without that note");
  });
  it("with no origin set, a send gives the export file only; a malformed origin refuses before a note is marked", async () => {
    const n = await note(writer); const p = await previewAs(writer, n.id); const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      process.env.MODULE_ORIGIN = "http://code.example.test/x"; const r = await sendAs(writer, [n.id], p.body.text_sha256);
      expect([r.status, r.body.reason]).toEqual([503, "core:note_origin_malformed"]); expect(r.body.message).toContain("MODULE_ORIGIN");
      expect((await listAs(writer)).body.send_stopped).toContain("MODULE_ORIGIN");   // the reason shows before a send
      expect((await oneAs(writer, n.id)).body.state).toBe("written");
      delete process.env.MODULE_ORIGIN; const s = await sendAs(writer, [n.id], p.body.text_sha256); expect([s.status, s.body.issue_url, s.body.no_issue]).toEqual([200, null, "no_origin"]);
      expect(s.body.note_address).toBeNull();
      // T-NOTE01-03 (DEC-589): the address of the installation comes with the export file, also in the answer of a repeated send
      process.env.MODULE_NOTE_ADDRESS = "notes@example.com"; const again = await sendAs(writer, [n.id], p.body.text_sha256);
      expect([again.status, again.body.status, again.body.no_issue, again.body.note_address]).toEqual([200, "unchanged", "no_origin", "notes@example.com"]);
      process.env.MODULE_ORIGIN = ORIGIN; const both = await sendAs(writer, [n.id], p.body.text_sha256); expect(both.body.issue_url).toContain("/issues/new?"); expect(both.body.note_address).toBe("notes@example.com");
      // an address that is not correct stops the send before a note is marked, and no answer shows the value
      process.env.MODULE_NOTE_ADDRESS = "notes at example.com"; const m = await note(writer, { place: "A second place" }); const mp = await previewAs(writer, m.id);
      const bad = await sendAs(writer, [m.id], mp.body.text_sha256); expect([bad.status, bad.body.reason]).toEqual([503, "core:note_address_malformed"]);
      expect(bad.body.message).toContain("MODULE_NOTE_ADDRESS"); expect(JSON.stringify(bad.body)).not.toContain("example.com");
      const seen = (await listAs(writer)).body; expect(seen.send_stopped).toContain("MODULE_NOTE_ADDRESS"); expect(JSON.stringify(seen)).not.toContain("notes at"); expect(seen.send_stopped).toBe(SERVICE_CODES["core:note_address_malformed"]);
      expect(seen.notes.find((x: { id: string }) => x.id === m.id).state).toBe("written");
    } finally { process.env.MODULE_ORIGIN = ORIGIN; delete process.env.MODULE_NOTE_ADDRESS; log.mockRestore(); }
  });
  it("the installation makes no request while a note is written, previewed and sent (AC-NOTE-01)", async () => {
    const seen: string[] = []; const no = (what: string) => ((...a: unknown[]) => { seen.push(`${what} ${String(a[0])}`); throw new Error("no network in this test"); }) as never;
    const spies = [vi.spyOn(globalThis, "fetch").mockImplementation(no("fetch")), vi.spyOn(http, "request").mockImplementation(no("http")), vi.spyOn(https, "request").mockImplementation(no("https")),
      vi.spyOn(net.Socket.prototype, "connect").mockImplementation(no("connect"))];
    try {
      const n = await note(writer); const p = await previewAs(writer, n.id); const s = await sendAs(writer, [n.id], p.body.text_sha256); expect(s.body.status).toBe("sent");
      expect(seen).toEqual([]);
      expect(() => http.request("http://example.test")).toThrow(); expect(seen.length).toBe(1);   // the double records a request
    } finally { spies.forEach((x) => x.mockRestore()); }
  });
  it("a note changes no other record: no project state and no gate (REQ-NOTE-03)", async () => {
    const tables = (await q<{ t: string }>(`select relname as t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname not in ('improvement_notes', 'object_line_digests', 'request_log') order by 1`)).map((x) => x.t);
    const all = async () => { const o: Record<string, unknown> = {}; for (const t of tables) o[t] = (await q<{ d: string }>(`select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as d from ${t} x`))[0].d; return o; };
    const before = await all(); const n = await note(writer); const e = await editAs(writer, n.id, n.content_sha256, { problem: "Another text." });
    const p = await previewAs(writer, n.id); await sendAs(writer, [n.id], p.body.text_sha256); expect(e.status).toBe(200);
    expect(await all()).toEqual(before);
  });
});

describe("the Notes page reads the address and the installation", () => {
  const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
  const page = async (before?: string) => { as(writer); try { return renderToStaticMarkup(await NotesPage({ searchParams: Promise.resolve({ before }) })); } finally { as(U.stephen); } };
  it("`before` gives the older notes only; a wrong MODULE_ORIGIN shows its reason; the form has the version of the release", async () => {
    const older = await note(writer, { place: "the older place" }); const newer = await note(writer, { place: "the newer place" });
    await q(`update improvement_notes set written_at = now() + interval '1 day' where id = $1`, [older.id]); await q(`update improvement_notes set written_at = now() + interval '2 days' where id = $1`, [newer.id]);
    const first = await page(); expect(first).toContain("the newer place"); expect(first).toContain("the older place"); expect(first).not.toContain("data-note-send-stopped"); expect(first).toContain('value="unknown"');
    const next = await page(newer.id); expect(next).toContain("the older place"); expect(next).not.toContain("the newer place"); expect(next).toContain("Show the newest notes");
    try {
      process.env.MODULE_ORIGIN = "https://code.example.test/"; vi.stubEnv("CYBEROS_RELEASE", "2026.12.9");
      const h = await page(); expect(h).toMatch(/<p data-note-send-stopped="true">[^<]*MODULE_ORIGIN/); expect(h).toContain('value="2026.12.9"');
    } finally { process.env.MODULE_ORIGIN = ORIGIN; vi.unstubAllEnvs(); }
  });
});
