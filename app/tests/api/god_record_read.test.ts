// T-GOD02-06 deciding evidence, the readers (plan §6 row GOD-02 badge part and row GOD-03 readers part; spec SPEC v0.18 §26
// REQ-GOD-06, REQ-GOD-08; ADR-016 point 6; migration 0149): GET /api/v1/god/record answers the whole record to the organization owner
// and every current GOD holder, a person or an agent by its credential, and 403 `[god:not_god_holder]` to anyone else; GET
// /api/v1/god/projects/:projectId/entries answers a project's members the entries whose subject is in that project and no other,
// and 404 to a non-member; GET /api/v1/god/record/export exports the record with its manifest for the same readers only; every
// export's manifest records the record's head, the complete archive's also the check. An act's project is read when it is proposed,
// so it stays after the act deletes its subject. The right to an export is checked before its anchor is read: a refused caller
// causes no listing of the backup store (security review S2); the archive reads the newest backup once within 60 s, the GOD
// record export afresh each time (review round 1, L1). The three-argument archive function is no role's: only the four-argument
// one, which sets the anchor, is the service role's (L4). Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock, whole } from "./_harness";
import { GOD_RISK_TEXT } from "@/domain/god";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
/** The backup store the export routes read their anchor from: none (no Blob token) unless a test sets one, which counts its reads. */
const blob = vi.hoisted(() => ({ store: null as null | { listed: string[]; reads: string[];
  list(prefix: string): AsyncIterable<{ path: string }>; read(path: string): Promise<Uint8Array | null> } }));
vi.mock("@/db/mirrorStores", async (orig) => ({ ...(await orig<typeof import("@/db/mirrorStores")>()),
  mirrorConfigured: () => blob.store !== null, vercelBlobExportStore: () => blob.store }));
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as proposeRoute } from "@/app/api/v1/god/acts/route";
import { POST as approvalRoute } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { GET as subjectRoute } from "@/app/api/v1/god/subjects/[kind]/[id]/route";
import { GET as recordRoute } from "@/app/api/v1/god/record/route";
import { GET as exportRoute } from "@/app/api/v1/god/record/export/route";
import { GET as entriesRoute } from "@/app/api/v1/god/projects/[projectId]/entries/route";
import { POST as exportsRoute } from "@/app/api/v1/exports/route";
import { resetNewestBackupCache, type GodEntry } from "@/ops/godRecord";

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const get = (url: string, headers: Record<string, string> = {}) => new Request(`http://test.local${url}`, { headers });
const bearer = (c: string) => ({ authorization: `Bearer ${c}` });
const canonicalSha = async (v: unknown) => (await state.db!.query<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(v)])).rows[0].s;

const record = (headers: Record<string, string> = {}) => res(recordRoute(get("/api/v1/god/record", headers)));
const entries = (projectId: string, headers: Record<string, string> = {}) =>
  res(entriesRoute(get(`/api/v1/god/projects/${projectId}/entries`, headers), ctx({ projectId })));
const exportRecord = (headers: Record<string, string> = {}) => exportRoute(get("/api/v1/god/record/export", headers));

/** S applies the probe act on a project: one act entry whose subject is that project. */
async function actOn(projectId: string): Promise<number> {
  as(U.stephen);
  const digest = (await res(subjectRoute(get(`/api/v1/god/subjects/projects/${projectId}`), ctx({ kind: "projects", id: projectId })))).body.subject_sha256 as string;
  const p = await res(proposeRoute(post("/api/v1/god/acts", { operation: "probe", ruleCodes: ["C-26"], args: {}, subjectKind: "projects", subjectId: projectId,
    subjectSha256: digest, requestId: randomUUID() })));
  expect(p.status).toBe(201);
  const a = await res(approvalRoute(post(`/api/v1/god/acts/${p.body.act_id}/approval`, { statementSha256: p.body.statement_sha256, requestId: randomUUID() }), ctx({ actId: p.body.act_id })));
  expect(a).toMatchObject({ status: 200, body: { state: "applied" } });
  return a.body.entry_seq as number;
}

let second: string; let agent: { id: string; credential: string }; let plain: { id: string; credential: string };
let firstSeq: number; let secondSeq: number;

// PGlite only (staging run 2026-12-09). The probe changes the schema of this file's database. It renames god_operations() and
// adds probe functions. On the staging branch, the change stays after the run. These tests cannot run in one transaction that
// is rolled back. A refused call stops the transaction. The harness uses no savepoint.
const REMOTE = !!process.env.STAGING_DATABASE_URL;

beforeAll(async () => {
  if (REMOTE) return;
  await boot();
  // a probe operation on a project, declared in this file's database only (the declared operations name no project subject)
  await state.db!.exec(`
    alter function god_operations() rename to god_operations_declared;
    create function god_operations() returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
    language sql stable set search_path = public as $f$
      select * from god_operations_declared()
      union all values ('probe', 'god_probe', 'projects', 'p_project', null::text, 'none', 'Probes the dispatcher.', 'Nothing to undo.')
    $f$;
    create function god_probe(p_project uuid, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'project_id', p_project) $f$;`);
  second = (await state.db!.query<{ id: string }>(`insert into projects (name, created_by) values ('Second project', $1) returning id`, [U.stephen])).rows[0].id;
  await state.db!.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [second, U.outsider, U.stephen]);
  firstSeq = await actOn(state.project);
  secondSeq = await actOn(second);
  // an agent holding GOD and one that does not
  const identity = async (name: string, god: boolean) => {
    as(U.stephen);
    const r = await res(register(post("/api/v1/admin/identities", { name, answerableUserId: U.demo, unattended: false, expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
    if (god) expect((await res(grants(post("/api/v1/admin/god/grants", { userId: r.body.identity_id, standingStatement: `Standing statement of ${name}.`, requestId: randomUUID() })))).status).toBe(201);
    return { id: r.body.identity_id as string, credential: r.body.credential as string };
  };
  agent = await identity("Record Reader", true);
  plain = await identity("No Holder", false);
}, 120_000);

describe.skipIf(REMOTE)("who reads the whole GOD record (AC-GOD-03 readers part; REQ-GOD-08)", () => {
  it("the organization owner reads every entry, in order, with the head; each entry carries its project", async () => {
    as(U.stephen);
    const r = await record();
    expect(r.status).toBe(200);
    const all = r.body.entries as GodEntry[];
    const head = Number((await state.db!.query<{ s: string }>(`select max(seq) as s from god_record`)).rows[0].s);
    expect(all.map((e) => e.seq)).toEqual(Array.from({ length: head }, (_, i) => i + 1));
    expect(r.body.head).toMatchObject({ seq: head, entry_sha256: all[head - 1].entry_sha256 });
    expect(all.find((e) => e.seq === firstSeq)).toMatchObject({ entry_kind: "act", operation: "probe", project_id: state.project, subject_kind: "projects",
      subject_id: state.project, holder_id: U.stephen, approver_id: U.stephen, holder: expect.any(String), rule_codes: ["C-26"] });
    expect(all.find((e) => e.seq === secondSeq)).toMatchObject({ project_id: second });
    // the agent's grant names no project
    expect(all.filter((e) => e.entry_kind === "grant").every((e) => e.project_id === null)).toBe(true);
  });
  it("an agent holding GOD reads it by its credential", async () => {
    as(null);
    const r = await record(bearer(agent.credential));
    expect(r.status).toBe(200);
    expect((r.body.entries as GodEntry[]).map((e) => e.seq)).toContain(secondSeq);
  });
  // T-GOD03-06 (REQ-GOD-04, REQ-GOD-06): the entry keeps what the approver read, also when the row that the act deleted is gone
  it("the entry of an act that deletes a row of the audit trail has the warning in its statement, and stays after the row is gone", async () => {
    const [{ id }] = (await state.db!.query<{ id: string }>(`select request_id as id from request_log order by created_at limit 1`)).rows;
    const [{ s }] = (await state.db!.query<{ s: string }>(`select god_subject_sha256('request_log', $1) as s`, [id])).rows;
    const [{ p }] = (await state.db!.query<{ p: { act_id: string; statement_sha256: string } }>(
      `select propose_god_act('god_delete', '["core:record_immutable"]', 'request_log', $1, $2, '{}', null, null, $3, $4) as p`, [id, s, U.stephen, randomUUID()])).rows;
    const [{ a }] = (await state.db!.query<{ a: { state: string; entry_seq: number } }>(`select approve_god_act($1, $2, $3, $4) as a`, [p.act_id, p.statement_sha256, U.stephen, randomUUID()])).rows;
    expect(a.state).toBe("applied");
    expect((await state.db!.query(`select 1 from request_log where request_id = $1`, [id])).rows).toEqual([]);
    as(U.stephen);
    const e = ((await record()).body.entries as GodEntry[]).find((x) => x.seq === Number(a.entry_seq))!;
    expect(e).toMatchObject({ operation: "god_delete", subject_kind: "request_log", subject_id: id, content_gone: true, statement_sha256: p.statement_sha256 });
    expect(e.statement!.split("\n")).toContain(GOD_RISK_TEXT.auditLoss);
  });
  it("refused 403 [god:not_god_holder] with the rule's sentence: a member, an outsider, an agent without GOD, a person not admitted", async () => {
    for (const who of [U.demo, U.outsider, U.pending]) {
      as(who);
      const r = await record();
      expect(r.status, who).toBe(403);
      expect(r.body.reason, who).toBe("god:not_god_holder");
      expect(JSON.stringify(r.body)).toContain("Only the organization owner and a current GOD holder read the whole GOD record.");
      expect(JSON.stringify(r.body)).not.toContain("entry_sha256");
    }
    as(null);
    expect(await record(bearer(plain.credential))).toMatchObject({ status: 403, body: { reason: "god:not_god_holder" } });
  });
  it("signed out: 401, nothing read", async () => {
    as(null);
    expect((await record()).status).toBe(401);
  });
  it("a person granted GOD reads it; once revoked, refused again", async () => {
    as(U.stephen);
    expect((await res(grants(post("/api/v1/admin/god/grants", { userId: U.demo, requestId: randomUUID() })))).status).toBe(201);
    as(U.demo);
    expect((await record()).status).toBe(200);
    expect((await entries(second)).status).toBe(200);   // a holder reads any project's entries
    await state.db!.query(`select revoke_god($1, $2, $3)`, [U.demo, U.stephen, randomUUID()]);
    expect((await record()).status).toBe(403);
    expect((await entries(second)).status).toBe(404);
  });
});

describe.skipIf(REMOTE)("who reads a project's entries (AC-GOD-03: a project member reads the entries whose subject is in their project and no other)", () => {
  it("a member reads only the entries whose subject is in the project", async () => {
    as(U.demo);
    const r = await entries(state.project);
    expect(r).toMatchObject({ status: 200, body: { project_id: state.project } });
    const mine = r.body.entries as GodEntry[];
    expect(mine.map((e) => e.seq)).toContain(firstSeq);
    expect(mine.map((e) => e.seq)).not.toContain(secondSeq);
    expect(mine.every((e) => e.project_id === state.project)).toBe(true);
    as(U.outsider);
    const o = await entries(second);
    expect((o.body.entries as GodEntry[]).map((e) => e.seq)).toEqual([secondSeq]);
  });
  it("a non-member is told nothing: 404, as for an unknown project; a malformed id 422; signed out 401", async () => {
    as(U.outsider);
    const r = await entries(state.project);
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).not.toContain(state.project);
    expect((await entries(randomUUID())).status).toBe(404);
    expect((await entries("not-a-uuid")).status).toBe(422);
    as(null);
    expect((await entries(state.project)).status).toBe(401);
    expect((await entries(state.project, bearer(plain.credential))).status).toBe(404);
  });
  it("an act's project is read when it is proposed and kept on the act", async () => {
    const rows = (await state.db!.query<{ subject_id: string; subject_project: string }>(`select subject_id, subject_project from god_acts where operation = 'probe'`)).rows;
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.subject_project).toBe(r.subject_id);
    // a grant's subject is a user, in no project
    expect((await state.db!.query(`select 1 from god_acts where operation <> 'probe' and subject_project is not null`)).rows).toEqual([]);
  });
});

describe.skipIf(REMOTE)("the GOD record export (REQ-GOD-07, REQ-GOD-08)", () => {
  it("the owner and a holder export every entry as stored with a manifest recording the check; nothing is stored", async () => {
    const before = Number((await state.db!.query<{ n: string }>(`select count(*) as n from exports`)).rows[0].n);
    for (const [who, headers] of [[U.stephen, {}], [null, bearer(agent.credential)]] as const) {
      as(who);
      const raw = await exportRecord(headers);
      expect(raw.status).toBe(200);
      expect(raw.headers.get("content-disposition")).toMatch(/^attachment; filename="god-record-[0-9a-f-]{36}\.json"$/);
      const b = await raw.json();
      // an entry with no project of its subject has no key subject_project, as its digest does not cover it (0246)
      const rows = (await state.db!.query<{ j: Array<Record<string, unknown>> }>(`select jsonb_agg(to_jsonb(g) order by g.seq) as j from god_record g`)).rows[0].j
        .map(({ subject_project, ...r }) => (subject_project === null ? r : { ...r, subject_project }));
      expect(b.files["records/god_record.json"]).toEqual(rows);
      expect(b.manifest).toMatchObject({ kind: "god-record", god_record: { ok: true, anchor_source: "none", anchor: null, first_bad_seq: null,
        head: { seq: rows.length } } });
      expect(b.manifest.records[0]).toMatchObject({ path: "records/god_record.json", entries: rows.length, sha256: await canonicalSha(rows) });
      expect(b.manifest_sha256).toBe(await canonicalSha(b.manifest));
    }
    expect(Number((await state.db!.query<{ n: string }>(`select count(*) as n from exports`)).rows[0].n)).toBe(before);
  });
  it("refused 403 [god:not_god_holder] to anyone else; 401 signed out", async () => {
    for (const who of [U.demo, U.outsider, U.pending]) {
      as(who);
      const r = await res(exportRecord());
      expect(r, who).toMatchObject({ status: 403, body: { reason: "god:not_god_holder" } });
      expect(JSON.stringify(r.body)).toContain("Only the organization owner and a current GOD holder export the GOD record.");
    }
    as(null);
    expect((await res(exportRecord(bearer(plain.credential)))).status).toBe(403);
    expect((await res(exportRecord())).status).toBe(401);
  });
});

describe.skipIf(REMOTE)("every export's manifest records the GOD record (REQ-GOD-07)", () => {
  it("the complete project archive records the check against the anchor (none without the Blob token); its stored manifest's digest is its own", async () => {
    as(U.stephen);
    const r = await whole(res(exportsRoute(post("/api/v1/exports", { kind: "project-archive", scope: { projectId: state.project }, requestId: randomUUID() }))));
    expect(r.status).toBe(201);
    const stored = (await state.db!.query<{ manifest: Record<string, unknown>; manifest_sha256: string }>(`select manifest, manifest_sha256 from exports where id = $1`, [r.body.export_id])).rows[0];
    const head = (await state.db!.query<{ seq: string; entry_sha256: string }>(`select seq, entry_sha256 from god_record_head()`)).rows[0];
    expect(stored.manifest.god_record).toEqual({ ok: true, head: { seq: Number(head.seq), entry_sha256: head.entry_sha256 }, anchor: null, anchor_source: "none",
      backup: null, first_bad_seq: null, reason: null, store_unreadable: "no backup store is configured (BLOB_READ_WRITE_TOKEN)" });
    expect(stored.manifest_sha256).toBe(await canonicalSha(stored.manifest));
    expect(r.body.manifest.god_record).toEqual(stored.manifest.god_record);
  });
  it("the archive is the service role's only with the anchor: the three-argument function is no role's (review round 1, L4)", async () => {
    const can = async (role: string, fn: string) => (await state.db!.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'EXECUTE') as ok`, [role, fn])).rows[0].ok;
    expect(await can("service_role", "public.export_project_archive(uuid, uuid, uuid, jsonb, text[], boolean, text)")).toBe(true);
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect(await can(role, "public.export_project_archive(uuid, uuid, uuid)"), role).toBe(false);
      if (role !== "service_role") expect(await can(role, "public.export_project_archive(uuid, uuid, uuid, jsonb, text[], boolean, text)"), role).toBe(false);
    }
  });
  it("an archive whose anchor is past the record's head reports the break; the anchor is checked as given", async () => {
    const r = await state.db!.query<{ r: { manifest: Record<string, unknown> } }>(`select export_project_archive($1, $2, $3, $4::jsonb) as r`,
      [state.project, U.stephen, randomUUID(), JSON.stringify({ anchor: { seq: 999, entry_sha256: "a".repeat(64) }, source: "backup", backup: "abc/20260101T000000000Z", restore_break: null })]);
    const stored = (await state.db!.query<{ manifest: { god_record: Record<string, unknown> } }>(`select manifest from exports where id = ($1::jsonb ->> 'export_id')::uuid`, [JSON.stringify(r.rows[0].r)])).rows[0];
    expect(stored.manifest.god_record).toMatchObject({ ok: false, reason: "chain", anchor_source: "backup", backup: "abc/20260101T000000000Z", first_bad_seq: expect.any(Number) });
  });
});

describe.skipIf(REMOTE)("the right before the anchor (security review S2)", () => {
  /** A store that records every listing and read, with no backups in it. */
  const countingStore = () => {
    const st = { listed: [] as string[], reads: [] as string[],
      list(prefix: string): AsyncIterable<{ path: string }> {
        st.listed.push(prefix);
        return { [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true as const, value: undefined }) }) };
      },
      async read(path: string) { st.reads.push(path); return null; } };
    return st;
  };
  /** The listings of the backups (exports/), leaving out the check's listing of the receipts (god-restores/). */
  const backupListings = (st: ReturnType<typeof countingStore>) => st.listed.filter((p) => p.startsWith("exports/"));
  const archive = (projectId: string) => res(exportsRoute(post("/api/v1/exports", { kind: "project-archive", scope: { projectId }, requestId: randomUUID() })));
  const withStore = async <T>(fn: (st: ReturnType<typeof countingStore>) => Promise<T>) => {
    const st = countingStore(); blob.store = st; resetNewestBackupCache();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL; process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefghijklmnopqrst.supabase.co";
    try { return await fn(st); }
    finally { blob.store = null; resetNewestBackupCache(); if (url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = url; }
  };
  it("a refused caller of the GOD record export causes no listing or read of the store", async () => {
    await withStore(async (st) => {
      for (const who of [U.demo, U.outsider, U.pending]) {
        as(who);
        expect(await res(exportRecord()), who).toMatchObject({ status: 403, body: { reason: "god:not_god_holder" } });
      }
      as(null);
      expect((await res(exportRecord(bearer(plain.credential)))).status).toBe(403);
      expect([st.listed, st.reads]).toEqual([[], []]);
    });
  });
  it("a refused caller of the complete archive causes no listing or read of the store: a member 403, a non-member and an unknown project 404", async () => {
    await withStore(async (st) => {
      as(U.demo);
      expect(await archive(state.project)).toMatchObject({ status: 403, body: { error: "FORBIDDEN" } });
      as(U.outsider);
      expect((await archive(state.project)).status).toBe(404);
      as(U.stephen);
      expect((await archive(randomUUID())).status).toBe(404);
      expect([st.listed, st.reads]).toEqual([[], []]);
    });
  });
  it("an allowed caller reads the anchor after the check; the GOD record export reads the store afresh each time, the archive keeps the newest backup for 60 s", async () => {
    await withStore(async (st) => {
      as(U.stephen);
      expect((await res(exportRecord())).status).toBe(200);
      expect(backupListings(st)).toHaveLength(1);
      expect((await res(exportRecord())).status).toBe(200);
      expect(backupListings(st)).toHaveLength(2);   // no cache for the GOD record export (review round 1, L1)
      expect((await archive(state.project)).status).toBe(201);
      expect(backupListings(st)).toHaveLength(3);
      expect((await archive(state.project)).status).toBe(201);
      expect(backupListings(st)).toHaveLength(3);   // the archive's cached newest backup
      resetNewestBackupCache();
      expect((await archive(state.project)).status).toBe(201);
      expect(backupListings(st)).toHaveLength(4);
    });
  });
});
