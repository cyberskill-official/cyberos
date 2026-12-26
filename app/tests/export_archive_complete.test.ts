// T-ENT01-07 deciding evidence, plan section 6 row ENT-01 (C-06, REQ-EXP-02 to REQ-EXP-05, REQ-KEY-03, AC-23, AC-ENT-01; DEC-612): the
// complete project archive holds the complete records of its project, the content of its files and its people, and nothing else.
// Security-sensitive, so the first part is about what must never be in it: another project, a secret, an AI key. That part puts a
// marked row in each table of the schema and reads the archive for the marks, so a new table fails here until someone decides on it.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { as, ctx, req, res, state, serverMock, whole } from "./api/_harness";
import { entitleModules, openLocal, seed, U, withRollback } from "./db";
import { rid, teamFixtures } from "./team-fixtures";
vi.mock("@/db/server", () => serverMock());
import * as Exports from "@/app/api/v1/exports/route";
import { POST as accessPost } from "@/app/api/v1/objects/[sha]/access/route";
import { POST as importPost } from "@/app/api/v1/admin/recovery-imports/route";
import { saveArchive, type ArchivePage } from "@/ui/archive";
import { notRestored } from "@/app/admin/AdminActions";
import { unzip, zip } from "@/ui/zip";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb results of the export and import functions; the tests read their documented fields
type Json = Record<string, any>;
const t = teamFixtures(() => state.db!);
const q = t.q;
const sha = (b: string | Uint8Array) => createHash("sha256").update(b).digest("hex");
const canonical = async (v: unknown) => (await t.one<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [JSON.stringify(v)])).d;
const post = (who: string, projectId: string, requestId = rid()) => { as(who); return res(Exports.POST(req("POST", { kind: "project-archive", scope: { projectId }, requestId }))); };
const page = (who: string | null, exportId: string, from: string | number = 0) => { as(who); return res(Exports.GET(new Request(`http://test.local/api/v1/exports?exportId=${exportId}&from=${from}`))); };
const access = (who: string, s: string, projectId: string) => { as(who); return res(accessPost(req("POST", { projectId }), ctx({ sha: s }))); };

let A: string, M: string, S2: string, project: string, other: string, B: string, pkg: string, report: string, first: Json, own: string[], firstRequest: ReturnType<typeof rid>;
const BYTES = new TextEncoder().encode("the report of the reviewer"), BOUND = sha(BYTES), GONE = "c".repeat(64), UNUSED = "d".repeat(64), OF_OTHER = "e".repeat(64);
const bind = async (s: string, p: string, by: string) => {
  await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, $2, 'text/plain', $3, $4)`, [s, BYTES.length, `p/${s}`, by]);
  await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [s, p, by]);
};
beforeAll(async () => {
  state.db = await openLocal(); ({ project: state.project } = await seed(state.db));
  A = await t.person("Ann Lee"); M = await t.person("Max Member"); B = await t.person("Bea Other"); S2 = await t.person("Nobody Here");
  const logged = async () => (await q<{ id: string }>(`select request_id as id from request_log`)).map((r) => r.id);
  const before = new Set(await logged());
  ({ project, pkg } = await t.project(A));
  const rev = await t.revision(pkg, A);
  report = (await t.one<{ r: string }>(`select report_sha256 as r from independent_reviews where id = $1`, [await t.independentReview(project, rev, A)])).r;
  await t.approve(rev, A);
  const sub = await t.submit(pkg, rev, A); await t.assess(sub, A);
  await t.independentReview(project, sub, A, "Reviewer Bot 3.0", "delivery"); await t.accept(sub, A);
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, M, U.stephen]);
  await bind(BOUND, project, A); await bind(GONE, project, A); state.blobs.set(`evidence/p/${BOUND}`, BYTES);
  await q(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by) values ($1, $2, 10, 'text/plain', 'x', 'staged', $3, $4)`, [project, UNUSED, rid(), A]);
  await t.generated(project, rev, A);
  own = (await logged()).filter((id) => !before.has(id));   // each request of the project: nothing else ran in this time
  ({ project: other } = await t.project(B)); await bind(OF_OTHER, other, B); state.blobs.set(`evidence/p/${OF_OTHER}`, BYTES);
  firstRequest = rid(); first = (await whole(post(A, project, firstRequest))).body;
}, 180_000);
beforeEach(() => as(A));

type Column = { t: string; c: string; type: string; udt: string };
const columns = () => q<Column>(`select c.table_name as t, c.column_name as c, c.data_type as type, c.udt_name as udt from information_schema.columns c
  join information_schema.tables b on b.table_schema = c.table_schema and b.table_name = c.table_name and b.table_type = 'BASE TABLE'
  where c.table_schema = 'public' and c.is_generated = 'NEVER' order by c.table_name, c.ordinal_position`);
const KEY = randomUUID(), KEY_OWNER = randomUUID();
/** A value for a column that names its owner (`mark`), its table and its column where the type can hold a text. */
function valueOf(x: Column, mark: string): unknown {
  const m = `${mark}-${x.t}-${x.c}.`;
  if (x.type === "ARRAY") return x.udt === "_text" ? [m] : [];
  if (["text", "character varying"].includes(x.type)) return m;
  if (["jsonb", "json"].includes(x.type)) return JSON.stringify({ mark: m });
  if (x.type === "uuid") return randomUUID();
  if (x.type === "boolean") return true;
  if (/^timestamp|^date/.test(x.type)) return "2026-01-02T03:04:05Z";
  if (["integer", "bigint", "smallint"].includes(x.type)) return 7;
  if (["numeric", "double precision", "real"].includes(x.type)) return "0.050000";
  throw new Error(`the test has no value for ${x.t}.${x.c} of type ${x.type}: add one`);
}

describe("each table of the schema: in the archive, or left out on purpose (C-06, REQ-EXP-03, REQ-EXP-05)", () => {
  /** The columns of the tables with a project that the archive leaves out. Each has its reason in the manifest's `excluded` list. */
  // a table with a project_id that the manifest names as left out (T-NOTE01-01)
  const TABLES_LEFT_OUT = ["improvement_notes"];
  const LEFT_OUT = ["request_log.response", "request_log.args_sha256", "inference_jobs.key_id", "inference_jobs.key_owner"];
  /** The tables without a project_id whose rows the archive holds: the project, and the answers to its approval requests. */
  const THROUGH_ANOTHER = ["projects", "request_grants"];
  let cols: Column[], text: string, content: Json;
  const MARKS = ["AAA", "BBB", "XXX"] as const;   // of the project, of another project, of a table that has no project
  beforeAll(async () => {
    cols = await columns();
    await withRollback(state.db!, async () => {
      // no trigger and no foreign key acts, and no check refuses a mark: the rows are not real, only their place is
      await q(`set local session_replication_role = 'replica'`);
      for (const k of await q<{ t: string; n: string }>(`select conrelid::regclass::text as t, conname as n from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace and conrelid <> 0`))
        await q(`alter table ${k.t} drop constraint "${k.n}"`);
      for (const name of new Set(cols.map((c) => c.t))) await q(`alter table ${name} disable trigger user`);   // some triggers act also for a replica
      const P: Record<string, string> = { AAA: randomUUID(), BBB: randomUUID() }, asked: Record<string, string> = { AAA: randomUUID(), BBB: randomUUID() };
      for (const name of new Set(cols.map((c) => c.t))) {
        const of = cols.filter((c) => c.t === name), scoped = of.some((c) => c.c === "project_id") || THROUGH_ANOTHER.includes(name) || name === "god_record";
        for (const mark of MARKS) {
          if (scoped === (mark === "XXX")) continue;
          const fixed: Record<string, unknown> = { "object_uploads.status": "bound", "inference_jobs.key_id": KEY, "inference_jobs.key_owner": KEY_OWNER, "projects.id": P[mark], "approval_requests.id": asked[mark],
            "request_grants.request_id": asked[mark], "god_record.cites_seq": null, "god_record.act_id": null, "god_record.entry_kind": "carried", "god_record.subject_project": P[mark], "god_record.seq": mark === "AAA" ? 900001 : 900002,
            "god_record.carried": JSON.stringify({ table: "overrides", row: { project_id: P[mark], mark: `${mark}-god_record-carried.` } }) };
          const values = of.map((c) => (c.c === "project_id" ? P[mark] : `${name}.${c.c}` in fixed ? fixed[`${name}.${c.c}`] : valueOf(c, mark)));
          await q(`insert into ${name} (${of.map((c) => `"${c.c}"`).join(", ")}) overriding system value values (${of.map((_, i) => `$${i + 1}`).join(", ")}) on conflict do nothing`, values);
        }
      }
      content = (await t.one<{ r: Json }>(`select project_archive_content($1, $2, '{}') as r`, [P.AAA, randomUUID()])).r;
      text = JSON.stringify(content);
    });
  }, 120_000);

  it("each table that reaches a project through another record is in the archive, or the manifest names it as left out", async () => {
    // the GOD record is in the history (the next test looks for its row). The foreign keys are followed from each table with a project, so a new table of a child record fails here
    const keys = await q<{ t: string; to: string }>(`select conrelid::regclass::text as t, confrelid::regclass::text as to from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace`);
    const reached = new Set(cols.filter((c) => c.c === "project_id").map((c) => c.t)), scoped = [...reached];
    for (let n = 0; n !== reached.size;) { n = reached.size; for (const k of keys) if (reached.has(k.to)) reached.add(k.t); }
    for (const c of cols) if (/_project$|^decision_id$/.test(c.c)) reached.add(c.t);
    const out = (await t.one<{ r: Json[] }>(`select project_archive_excluded(0, true) as r`)).r.flatMap((x) => (x.what as string).split(", "));
    const written = new Set([...(content.records as Json[]).map((r) => (r.path as string).split("/")[1])]);
    expect([...reached].filter((x) => x !== "god_record" && !scoped.includes(x) && !written.has(x) && !out.includes(x)).sort()).toEqual([]);
    for (const x of ["god_acts", "journal", "runner_spend", "runner_spend_refused", "runner_allowances", "allowance_reservations", "export_files", "trace.json"]) expect(out, x).toContain(x);
  });
  it("a table with a project_id that is neither written nor excluded fails here: each text of each of its columns is in the archive", () => {
    const scoped = new Set(cols.filter((c) => c.c === "project_id" && !TABLES_LEFT_OUT.includes(c.t)).map((c) => c.t));
    expect(scoped.size).toBeGreaterThan(50);
    const lost = cols.filter((c) => (scoped.has(c.t) || THROUGH_ANOTHER.includes(c.t)) && (c.type === "text" || c.type === "jsonb") && c.c !== "project_id")
      .map((c) => `${c.t}.${c.c}`).filter((n) => !LEFT_OUT.includes(n) && n !== "object_uploads.status" && !text.includes(`AAA-${n.replace(".", "-")}.`));
    expect(lost).toEqual([]);
    expect(text).toContain("AAA-god_record-carried.");
  });
  it("no row of another project is in it, and no row of a table that has no project: accounts, AI keys, settings, credentials, the entitlement", () => {
    expect([...text.matchAll(/BBB-[a-z0-9_]+-\w+/g)].map((m) => m[0])).toEqual([]);
    expect([...text.matchAll(/XXX-[a-z0-9_]+-\w+/g)].map((m) => m[0])).toEqual([]);
    // the check is not blind: the table of the AI keys got its marked row like each other table
    expect(cols.some((c) => c.t === "provider_keys" && c.c === "ciphertext")).toBe(true);
  });
  it("the columns that are left out are not in it: the stored answers, and which AI key of a member a request used", () => {
    expect(LEFT_OUT.filter((n) => text.includes(`AAA-${n.replace(".", "-")}.`))).toEqual([]);
    for (const name of TABLES_LEFT_OUT) expect(text, name).not.toContain(`AAA-${name}-`);
    for (const v of [KEY, KEY_OWNER, "key_id", "key_owner"]) expect(text, v).not.toContain(v);
  });
  it("each table of the archive is a record type that the import knows", async () => {
    const known = (await t.one<{ r: string[] }>(`select project_archive_new_types() as r`)).r;
    const types = new Set((content.records as Json[]).map((r) => r.type as string));
    expect([...types].filter((x) => !known.includes(x)).sort()).toEqual(["decision", "draft_version", "independent_review", "package_revision", "review"]);
    expect(known.filter((x) => !types.has(x))).toEqual([]);
  });
});

describe("the archive of a real project (AC-23, AC-ENT-01)", () => {
  it("manifest 1.1.0: each record file has the digest of the manifest, and each part that is left out has its reason", async () => {
    const m = first.manifest;
    expect(m).toMatchObject({ schemaVersion: "1.1.0", kind: "project-archive", history: "history.ndjson", project: { id: project } });
    const types = new Set(m.records.map((r: Json) => r.type));
    for (const x of ["packages", "contributions", "deliveries", "submissions", "evidence_items", "assessments", "memberships", "approver_assignments", "object_bindings", "projects", "independent_review"]) expect([...types], x).toContain(x);
    for (const r of m.records) {
      expect(r.path).toMatch(/^records\/[a-z_]+\/[0-9a-f_-]+\.json$/);
      expect((await t.one<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [first.texts.get(r.path)])).d, r.path).toBe(r.sha256);
    }
    expect(Object.keys(first.files).sort()).toEqual([...m.records.map((r: Json) => r.path), "persons.json"].sort());
    for (const x of m.excluded) expect(x).toMatchObject({ what: expect.any(String), reason: expect.stringMatching(/\.$/) });
    expect(m.excluded.map((x: Json) => x.what)).toEqual(expect.arrayContaining(["object_uploads", "inference_jobs", "request_log", "AI keys and other secrets", "improvement_notes"]));
    expect(m.excluded.find((x: Json) => x.what === "object_uploads").count).toBe(1);
    expect(JSON.stringify(first.files)).not.toContain(UNUSED);
    expect(m.records.find((r: Json) => r.type === "package_revision").row).toMatchObject({ status: "approved", project_id: project });   // the file has the content only
  });
  it("the content of a file is present; only a file whose bytes are gone is missing, and the archive says so", async () => {
    const at = (s: string) => first.manifest.attachments.find((a: Json) => a.sha256 === s);
    expect(at(BOUND)).toMatchObject({ present: true, path: `objects/${BOUND}` });
    expect([at(GONE).present, at(report).present]).toEqual([false, false]);
    expect(first.manifest.completeness).toMatchObject({ complete: false, missing: expect.arrayContaining([GONE, report]) });
    expect(first.manifest.completeness.missing).not.toContain(BOUND);
    expect(at(OF_OTHER)).toBeUndefined();
  });
  it("a store that does not answer refuses the export: nothing says that a file is gone when nobody looked, and nothing is stored", async () => {
    const n = (await q(`select 1 from exports`)).length;
    vi.spyOn(console, "error").mockImplementation(() => undefined); state.storageDown = true;
    try { expect(await post(A, project)).toMatchObject({ status: 503, body: { reason: "core:storage_unavailable" } }); } finally { state.storageDown = false; vi.restoreAllMocks(); }
    expect(await q(`select 1 from exports`)).toHaveLength(n);
  });
  it("persons.json names each person that a record names, one time, and nobody else; an account of an AI has no email", async () => {
    const persons = first.files["persons.json"] as Json[];
    const at = (id: string) => persons.filter((p) => p.id === id);
    const mail = async (id: string) => (await t.one<{ e: string }>(`select email as e from users where id = $1`, [id])).e;
    expect(at(A)).toEqual([{ id: A, name: "Ann Lee", kind: "person", email: await mail(A) }]);
    expect(at(M)).toEqual([{ id: M, name: "Max Member", kind: "person", email: await mail(M) }]);
    // a person with no display name has an empty name: nothing is written in its place
    expect(at(U.stephen)).toEqual([{ id: U.stephen, name: "", kind: "person", email: await mail(U.stephen) }]);
    expect([at(S2), at(B), at(U.outsider)]).toEqual([[], [], []]);
    expect(first.manifest.persons).toEqual({ path: "persons.json", sha256: await canonical(persons), count: persons.length });
    // the records hold the id only
    const rest = JSON.stringify([first.manifest, Object.entries(first.files).filter(([p]) => p !== "persons.json"), first.history]);
    for (const p of persons.filter((x) => x.email)) expect(rest, p.name).not.toContain(p.email);
    await withRollback(state.db!, async () => {
      const bot = randomUUID();
      await q(`insert into users (id, email, display_name, kind) values ($1, 'placeholder.bot@example.test', 'Bot account', 'service')`, [bot]);
      await q(`set local session_replication_role = 'replica'`);
      await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, bot, U.stephen]);
      await q(`set local session_replication_role = 'origin'`);
      const c = (await t.one<{ r: Json }>(`select project_archive_content($1, $2, '{}') as r`, [project, A])).r;
      expect(c.persons.filter((p: Json) => p.id === bot)).toEqual([{ id: bot, name: "Bot account", kind: "service" }]);
      expect(JSON.stringify(c)).not.toContain("placeholder.bot");
    });
  });
  it("an id that a person typed names nobody: a stranger's id in a title or in the content puts no person in the archive", async () => {
    await withRollback(state.db!, async () => {
      const draft = (await t.rpc("create_draft", [project, `ask ${S2} about it`, A, rid()])).draft_id;
      await q(`set local session_replication_role = 'replica'`);
      await q(`insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, created_by, request_id) values ($1, $2, 'accepted', 1, 0, $3, $4, $5, $6)`, [draft, project, JSON.stringify({ created_by: S2, text: S2 }), "0".repeat(64), A, rid()]);
      await q(`set local session_replication_role = 'origin'`);
      const c = (await t.one<{ r: Json }>(`select project_archive_content($1, $2, '{}') as r`, [project, A])).r;
      expect(JSON.stringify(c.files)).toContain(S2); expect(c.persons.map((p: Json) => p.id)).not.toContain(S2);
    });
  });
  it("an earlier archive is a record with its SHA-256 and without its manifest, so an archive does not grow with each export", async () => {
    await withRollback(state.db!, async () => {
      const f = (await t.rpc("export_project_archive", [project, A, rid()])).files as Json, row = f[`records/exports/${first.export_id}.json`];
      expect(row).toMatchObject({ kind: "project-archive", manifest_sha256: first.manifest_sha256 }); expect(row).not.toHaveProperty("manifest");
    });
  });
  it("the history has each request of the project, also one whose answer names only a record, no request of another project, and each read of a file, in the order of time", async () => {
    const kinds = new Set(first.history.map((h: Json) => h.kind));
    expect(kinds.has("request")).toBe(true);
    const lines = first.history.filter((h: Json) => h.kind === "request").map((h: Json) => h.request_id);
    expect(own.length).toBeGreaterThan(12); expect(own.filter((id) => !lines.includes(id))).toEqual([]);
    const operations = new Set(first.history.map((h: Json) => h.operation));
    for (const x of ["declare_contribution", "record_independent_review", "create_generation_contract"]) expect([...operations], x).toContain(x);
    const others = (await q<{ id: string }>(`select request_id as id from request_log where project_id = any($1)`, [[other, state.project]])).map((r) => r.id);
    expect(others.length).toBeGreaterThan(0); expect(lines.filter((id: string) => others.includes(id))).toEqual([]);
    const logged = (await q<{ id: string }>(`select request_id as id from request_log where project_id = $1 and request_id <> $2`, [project, firstRequest])).map((r) => r.id);
    expect(logged.length).toBeGreaterThan(5); expect(lines).toEqual(expect.arrayContaining(logged));
    const times = first.history.map((h: Json) => Date.parse(h.at)); expect(times).toEqual([...times].sort((x, y) => x - y));
    await access(A, BOUND, project);
    const again = (await whole(post(A, project))).body;
    expect(again.history.filter((h: Json) => h.kind === "object_access")).toEqual([expect.objectContaining({ sha256: BOUND, actor_id: A, allowed: true })]);
  });
  it("a refused and a repeated request to mark a revision ready are in the history; the rows that only repeat the state of a runner are not, the manifest names them, and the index leaves them out", async () => {
    await withRollback(state.db!, async () => {
      const { package_id: fresh } = await t.rpc("create_package", [project, "Not ready", A, rid()]);
      const draft = await t.one<{ id: string; d: string }>(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, created_by) values ($1, $2, 1, '{}', canonical_sha256('{}'), $3) returning id, content_sha256 as d`, [fresh, project, A]);
      const done = await t.one<{ id: string; d: string }>(`select id, content_sha256 as d from package_revisions where package_id = $1 and status = 'approved'`, [pkg]);
      const asked: string[] = [], beats = [rid(), rid(), rid()], claimed = rid();
      for (const [r, status] of [[draft, "blocked"], [done, "unchanged"]] as const) {
        const id = rid(); asked.push(id);
        expect(await t.rpc("mark_ready", [r.id, r.d, A, id])).toMatchObject({ status, revision_id: r.id });
      }
      const log = (id: string, operation: string, status: string) => q(`insert into request_log (request_id, operation, actor_id, response) values ($1, $2, $3, $4)`, [id, operation, B, JSON.stringify({ status, seen: [pkg] })]);
      await log(beats[0], "heartbeat_runner", "renewed"); await log(beats[1], "claim_work_item", "none"); await log(beats[2], "report_runner_spend", "recorded");
      await log(claimed, "claim_work_item", "claimed");   // it names its work item
      const ids = (await t.one<{ r: Json }>(`select project_archive_content($1, $2, '{}') as r`, [project, A])).r.history.map((h: Json) => h.request_id);
      expect(ids).toEqual(expect.arrayContaining([...asked, claimed])); for (const id of beats) expect(ids).not.toContain(id);
      expect(first.manifest.excluded.map((x: Json) => x.part)).toContain("the heartbeats, the claims with no work and the spending reports of the runners");
      // the index has exactly the rows that the search opens, so its condition is the condition of the search
      await q(`set local enable_seqscan = off`); await q(`set local enable_bitmapscan = off`);
      const plan = (await q<Record<string, string>>(`explain select l.request_id from request_log l where l.project_id is null and l.operation not in ('heartbeat_runner', 'report_runner_spend') and (l.operation <> 'claim_work_item' or l.response ->> 'status' is distinct from 'none')`)).map((r) => Object.values(r)[0]).join("\n");
      expect(plan).toContain("request_log_no_project"); expect(plan).not.toContain("Filter");
    });
  });
  it("a request that only the request id of a record names is in the history", async () => {
    await withRollback(state.db!, async () => {
      await q(`set local session_replication_role = 'replica'`); await q(`alter table request_log disable trigger user`);
      await q(`update request_log set project_id = null, response = '{}' where request_id = $1`, [firstRequest]);
      const ids = (await q<{ id: string }>(`select project_archive_requests($1) as id`, [project])).map((r) => r.id);
      expect(ids).toContain(firstRequest);
    });
  });
  it("an account that only the identity map of an import names is in persons.json", async () => {
    await withRollback(state.db!, async () => {
      const row = (await columns()).filter((c) => c.t === "recovery_imports");
      await q(`set local session_replication_role = 'replica'`); await q(`alter table recovery_imports disable trigger user`);
      for (const c of await q<{ n: string }>(`select conname as n from pg_constraint where conrelid = 'recovery_imports'::regclass and contype = 'c'`)) await q(`alter table recovery_imports drop constraint "${c.n}"`);
      const value = (c: Column) => c.c === "project_id" ? project : c.c === "identity_map" ? JSON.stringify({ [randomUUID()]: S2 }) : valueOf(c, "map");
      await q(`insert into recovery_imports (${row.map((c) => c.c).join()}) values (${row.map((_, i) => `$${i + 1}`).join()})`, row.map(value));
      const persons = (await t.one<{ r: Json }>(`select project_archive_content($1, $2, '{}') as r`, [project, A])).r.persons as Json[];
      expect(persons.map((p) => p.id)).toContain(S2);
    });
  });
  it("a request that the log gives to another project stays out, also when its answer names a record of this project", async () => {
    await withRollback(state.db!, async () => {
      const id = rid(); await q(`insert into request_log (request_id, operation, actor_id, response, project_id) values ($1, 'other_operation', $2, $3, $4)`, [id, B, JSON.stringify({ seen: [pkg] }), other]);
      const c = (await t.one<{ r: Json }>(`select project_archive_content($1, $2, '{}') as r`, [project, A])).r;
      expect(c.history.map((h: Json) => h.request_id)).not.toContain(id);
    });
  });
  it("the same request again gets the first answer, also when the records changed after it", async () => {
    await q(`update users set display_name = 'Ann New' where id = $1`, [A]);
    const again = (await whole(post(A, project, firstRequest))).body;
    expect([again.export_id, again.manifest, again.files, again.history]).toEqual([first.export_id, first.manifest, first.files, first.history]);
    expect((await whole(post(A, project))).body.files["persons.json"].find((p: Json) => p.id === A).name).toBe("Ann New");
    await q(`update users set display_name = 'Ann Lee' where id = $1`, [A]);
  });
  it("an export of 1.0.0 that is stored here is still answered, in pages too", async () => {
    await withRollback(state.db!, async () => {
      const r = first.manifest.records.find((x: Json) => x.type === "decision"), id = randomUUID();
      const m = { schemaVersion: "1.0.0", kind: "project-archive", project: { id: project, name: "Team" }, records: [r], attachments: [], history: "history.ndjson" };
      await q(`insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by) values ($1, $2, 'project-archive', '{}', $3, $4, $5, $6)`, [id, project, JSON.stringify(m), "0".repeat(64), rid(), A]);
      const made = await t.rpc("export_archive_response", [id, A]);
      expect(made.files).toEqual({ [r.path]: first.files[r.path] }); expect(made.history[0]).not.toHaveProperty("kind");
      expect((await page(A, id)).body.parts.map((p: Json) => p.path)).toEqual(["manifest.json", r.path, "history.ndjson"]);
    });
  });
});

describe("the pages (the 4.5 MB limit of one answer)", () => {
  it("a record that is larger than one answer comes in parts; no page is over the limit, and the parts give the exact text", async () => {
    await withRollback(state.db!, async () => {
      const big = "ü\"\\\n".repeat(1_500_000);
      const d = (await t.rpc("create_draft", [project, "big", A, rid()])).draft_id;
      await q(`set local session_replication_role = 'replica'`);
      await q(`insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, created_by, request_id) values ($1, $2, 'accepted', 1, 0, $3, $4, $5, $6)`, [d, project, JSON.stringify({ big }), "0".repeat(64), A, rid()]);
      await q(`set local session_replication_role = 'origin'`);
      const made = await t.rpc("export_project_archive", [project, A, rid()]);
      let from: number | null = 0, pages = 0; const texts: Record<string, string> = {};
      while (from !== null) {
        const r = await page(A, made.export_id, from); expect(r.status).toBe(200);
        expect(Buffer.byteLength(JSON.stringify(r.body))).toBeLessThan(4_500_000);
        for (const p of r.body.parts) texts[p.path] = (texts[p.path] ?? "") + p.text;
        expect(r.body.next === null || r.body.next > from).toBe(true); from = r.body.next; pages += 1;
      }
      expect(pages).toBeGreaterThan(2);
      const path = made.manifest.records.find((r: Json) => r.type === "draft_version").path;
      expect((JSON.parse(texts[path]) as Json).big === big).toBe(true);
    });
  }, 120_000);
  it("the right is checked for each page: a member, another person, nobody; a page that does not exist and a wrong number are refused", async () => {
    for (const [who, status] of [[M, 403], [B, 403], [U.outsider, 403], [null, 401], [A, 200]] as const) expect((await page(who, first.export_id)).status, String(who)).toBe(status);
    expect((await page(A, first.export_id, 9999)).status).toBe(404);
    expect((await page(A, randomUUID())).status).toBe(404);
    for (const from of ["-1", "x", "1.5", ""]) expect((await page(A, first.export_id, from)).status, from).toBe(422);
  });
  it("a stored file that no longer matches its fingerprint is refused, on the page that holds it", async () => {
    await withRollback(state.db!, async () => {
      const path = first.manifest.records[0].path; await q(`alter table export_files disable trigger user`);
      await q(`update export_files set files = jsonb_set(files, array[$2::text], '{"changed": true}') where export_id = $1`, [first.export_id, path]);
      expect(await page(A, first.export_id)).toMatchObject({ status: 409, body: { message: expect.stringContaining("no longer matches its manifest") } });
    });
  });
  it("no role of a signed-in person runs the functions of the archive, and the application runs only the ones that check the person", async () => {
    for (const fn of ["project_archive_rows(uuid)", "project_archive_content(uuid, uuid, text[])", "project_archive_requests(uuid)", "export_archive_reader(uuid, uuid)"]) expect((await t.one<{ ok: boolean }>(`select has_function_privilege('service_role', $1, 'EXECUTE') as ok`, [`public.${fn}`])).ok, fn).toBe(false);
    for (const [who, n] of [[A, 4], [M, 0], [B, 0], [U.stephen, 0]] as const) expect(await t.rpc("archive_object_paths", [project, who]), who).toHaveLength(n);
    for (const fn of ["project_archive_rows(uuid)", "project_archive_content(uuid, uuid, text[])", "archive_object_paths(uuid, uuid)", "export_archive_page(uuid, uuid, integer, text)", "final_export_needs_session(uuid, uuid, text)", "record_archive_saved(uuid, uuid, uuid, text)", "export_project_archive(uuid, uuid, uuid, jsonb, text[], boolean, text)"])
      for (const role of ["anon", "authenticated"]) expect((await t.one<{ ok: boolean }>(`select has_function_privilege($1, $2, 'EXECUTE') as ok`, [role, `public.${fn}`])).ok, `${role} ${fn}`).toBe(false);
  });
});

describe("the files of an archive after the end of the entitlement (REQ-ENT-05, DEC-593)", () => {
  it("the owner gets each file that their own archive names, and no other file; each read is logged; nobody else passes", async () => {
    await withRollback(state.db!, async () => {
      expect((await access(U.stephen, BOUND, project)).status).toBe(404);   // entitled: no member, no file
      await entitleModules(state.db!, ["evolve"]);
      expect((await access(U.stephen, BOUND, project)).status).toBe(404);   // no archive of the owner names it yet
      const made = (await whole(post(U.stephen, project))).body;
      expect(made.manifest.attachments.find((a: Json) => a.sha256 === BOUND).present).toBe(true);
      expect((await access(U.stephen, BOUND, project)).body.url).toContain(BOUND);
      expect((await page(U.stephen, made.export_id)).status).toBe(200);
      await q(`savepoint refused`); expect((await page(A, first.export_id)).body.reason).toBe("entitlement:entitlement_missing"); await q(`rollback to savepoint refused`);
      expect((await access(U.stephen, OF_OTHER, other)).status).toBe(404);  // no archive of that project
      expect((await access(U.stephen, OF_OTHER, project)).status).toBe(404); expect((await access(U.stephen, BOUND, other)).status).toBe(404);
      expect((await access(U.stephen, GONE, project)).status).toBe(404);    // not present in the archive
      for (const who of [A, M, B, U.outsider]) {
        await q(`savepoint refused`);   // a refusal ends the transaction of this test, so each one is taken back
        expect((await access(who, BOUND, project)).body.reason, who).toBe("entitlement:entitlement_missing");
        await q(`rollback to savepoint refused`);
      }
      const log = await q<{ allowed: boolean; reason: string }>(`select allowed, reason from object_access_log where actor_id = $1 and project_id = $2 and sha256 = $3 order by allowed`, [U.stephen, project, BOUND]);
      expect(log.filter((l) => l.allowed)).toEqual([{ allowed: true, reason: "the organization owner, for an export after the end of the entitlement" }]);
      expect(log.filter((l) => !l.allowed)).toHaveLength(2);
      // an owner who is a member of a project has no more than that after the end
      await q(`set local session_replication_role = 'replica'`);
      await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [other, U.stephen, B]);
      await q(`set local session_replication_role = 'origin'`);
      expect((await access(U.stephen, OF_OTHER, other)).status).toBe(404);
    });
  });
  it("an ended binding ends the access; only the person whose own export has the report of an independent review still reads it", async () => {
    await withRollback(state.db!, async () => {
      await q(`set local session_replication_role = 'replica'`);
      await q(`update object_bindings set tombstoned_at = now() where sha256 = $1`, [report]);
      await q(`set local session_replication_role = 'origin'`);
      const at = `evidence/${(await t.one<{ p: string }>(`select storage_path as p from objects where sha256 = $1`, [report])).p}`; state.blobs.set(at, BYTES);
      expect((await access(A, report, project)).status).toBe(404); expect((await access(M, report, project)).status).toBe(404);
      const made = (await whole(post(A, project))).body; state.blobs.delete(at);
      expect(made.manifest.attachments.find((a: Json) => a.sha256 === report).present).toBe(true);
      expect((await access(A, report, project)).status).toBe(200); expect((await access(M, report, project)).status).toBe(404);
      expect((await access(A, OF_OTHER, project)).status).toBe(404); expect((await access(B, report, other)).status).toBe(404);
    });
  });
});

describe("the export of a GOD act (REQ-GOD-11, C-32)", () => {
  /** An applying act of `holder` on the project, as approve_god_act makes it, and the answer of its operation. */
  const runAct = async (holder: string) => {
    const act = randomUUID();
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, applying_txid, approved_by, args, request_id)
      values ($1, $2, 'owner:fixture', 'export_project_archive', '{C-06-membership,sdd:not_approver}', 'projects', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, '{"p_god_anchor": null}', $5)`, [act, holder, project, "0".repeat(64), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`); await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
    const r = (await t.one<{ r: Json }>(`select god_run_operation(a) as r from god_acts a where a.id = $1`, [act])).r;
    await q(`select set_config('cyberos.god_act', '', true)`);
    await q(`set local session_replication_role = 'replica'`); await q(`alter table god_acts disable trigger user`);
    await q(`update god_acts set state = 'applied', decided_at = now(), used_at = null where id = $1`, [act]);
    await q(`set local session_replication_role = 'origin'`); return r;
  };
  it("the answer has the id and the digest only; the holder reads the pages, nobody else does, and no file is called present when nobody asked the store", async () => {
    await withRollback(state.db!, async () => {
      const r = await runAct(U.stephen);
      expect(Object.keys(r).sort()).toEqual(["export_id", "manifest_sha256", "status"]);
      const one = await page(U.stephen, r.export_id); expect(one.status).toBe(200);
      const m = JSON.parse(one.body.parts[0].text) as Json;
      expect(m.attachments.length).toBeGreaterThan(2); expect(m.attachments.filter((a: Json) => a.present)).toEqual([]);
      expect(m.completeness).toMatchObject({ complete: false, missing: expect.arrayContaining([BOUND, GONE]) });
      expect(m.excluded.map((x: Json) => x.what)).toContain("the content of the attached files");
      for (const [who, id] of [[U.stephen, first.export_id], [M, r.export_id]]) {   // the export of another person, and another person
        await q(`savepoint refused`); expect((await page(who, id)).status).toBe(403); await q(`rollback to savepoint refused`);
      }
    });
  });
  it("a holder whose GOD ended reads the pages no more", async () => {
    await withRollback(state.db!, async () => {
      const r = await runAct(U.stephen);
      await q(`set local session_replication_role = 'replica'`); await q(`update god_acts set holder = $1 where run_request_id = (select request_id from exports where id = $2)`, [M, r.export_id]);
      await q(`set local session_replication_role = 'origin'`);
      expect((await page(M, r.export_id)).status).toBe(403);   // the act names M, and M holds no GOD
    });
  });
});

describe("the browser writes one zip (REQ-HND-04)", () => {
  const saved: Blob[] = [];
  /** The routes and the store behind the browser's fetch. `bytes`: what the store gives for a file. */
  const browser = (bytes: () => Response) => {
    saved.length = 0;
    vi.stubGlobal("document", { createElement: () => ({ click: () => undefined }) });
    vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { saved.push(b as Blob); return "blob:x"; }); vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("https://storage.test/")) return bytes();
      const m = /^\/api\/v1\/objects\/(\w+)\/access$/.exec(url), r = new Request(`http://test.local${url}`, { method: init?.method, headers: init?.headers, body: init?.body as string | undefined });
      return m ? accessPost(r, ctx({ sha: m[1] })) : Exports.GET(r);
    });
    vi.stubGlobal("fetch", f); return f;
  };
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const made = async () => (await post(A, project)).body as ArchivePage;
  it("the zip has each record as the database wrote it and the bytes of each file, and the import reads it: held, with a loss report", async () => {
    const p = await made(); browser(() => new Response(BYTES));
    const r = await saveArchive(p, project);
    expect(r).toMatchObject({ ok: true, id: p.export_id });
    const z = new Uint8Array(await saved[0].arrayBuffer()), files = unzip(z), manifest = JSON.parse(new TextDecoder().decode(files.get("manifest.json"))) as Json;
    expect(sha(files.get(`objects/${BOUND}`)!)).toBe(BOUND);
    expect([...files.keys()].sort()).toEqual(["history.ndjson", "manifest.json", "persons.json", `objects/${BOUND}`, ...manifest.records.map((x: Json) => x.path)].sort());
    expect(new TextDecoder().decode(files.get("manifest.json")).split("\n")[1]).toContain("team_size_verdicts");
    as(U.stephen); const footprint = () => q(`select (select count(*) from memberships) m, (select count(*) from decisions) d, (select count(*) from users) u, (select count(*) from approver_assignments) a, (select count(*) from submissions) s`);
    const before = await footprint();
    const i = await res(importPost(req("POST", { projectId: project, archive: Buffer.from(z).toString("base64"), requestId: rid() })));
    expect(i).toMatchObject({ status: 201, body: { provenance: "recorded-export", records: { held: manifest.records.length, differs: 0, claim: 0 }, attachments: { held: 1 } } });
    expect(i.body.not_restored).toEqual(expect.arrayContaining([{ type: "persons", count: manifest.persons.count }, { type: "attachment", count: manifest.completeness.missing.length }]));
    expect(notRestored(i.body.not_restored)).toMatch(/^ Not restored: .*persons \(\d+\)/); expect(notRestored(undefined)).toBe("");
    expect(await footprint()).toEqual(before);
  });
  it("no file is saved when a part does not arrive or is not the file: the message says what", async () => {
    for (const [answer, words, reads] of [[() => new Response("x", { status: 500 }), /did not arrive/, 3], [() => new Response("other bytes"), /does not match/, 1]] as const) {
      const p = await made(); const f = browser(answer);
      const r = await saveArchive(p, project);
      expect(r).toMatchObject({ ok: false, lost: expect.stringMatching(words) }); expect(saved).toEqual([]);
      expect(f.mock.calls.filter(([u]) => u.startsWith("https://storage.test/"))).toHaveLength(reads);   // no answer: two more tries
    }
  });
  it("a refused file or page is a refusal, and no file is saved", async () => {
    const p = await made(); browser(() => new Response(BYTES)); as(U.outsider);
    expect(await saveArchive(p, project)).toMatchObject({ ok: false, refused: { status: 404 } });
    expect(await saveArchive({ ...p, next: 1 }, project)).toMatchObject({ ok: false, refused: { status: 403 } });
    expect(saved).toEqual([]);
  });
  it("a page whose body did not arrive in full is read again, and then it is no answer: no file is saved and nothing fails in silence", async () => {
    const p = await made(); browser(() => new Response(BYTES)); const cut = vi.fn(async () => new Response("{\"parts\": [", { status: 200 })); vi.stubGlobal("fetch", cut);
    expect(await saveArchive({ ...p, next: 1 }, project)).toMatchObject({ ok: false, refused: { ok: false, data: null } });
    expect(cut).toHaveBeenCalledTimes(3); expect(saved).toEqual([]);
  });
  it("a zip that its format cannot count is an error, never a damaged file", () => {
    expect(() => zip(Array.from({ length: 65_536 }, (_, i) => ({ path: `f${i}`, data: "" })))).toThrow(/too many files/);
  });
});

describe("the import of 1.1.0 and of 1.0.0 (REQ-EXP-04, REQ-EXP-03)", () => {
  /** The archive with a new export id, as a copy that this installation did not record. */
  const copy = (): Json => { const m = structuredClone(first.manifest); m.export.id = randomUUID(); return { manifest: m, files: structuredClone(first.files), history: structuredClone(first.history), objects: { [`objects/${BOUND}`]: BOUND } }; };
  const run = (a: Json, origin: string | null = "by hand") => t.rpc("import_project_archive", [project, JSON.stringify(a), null, origin, U.stephen, rid()]);
  const change = async (a: Json, type: string, edit: (body: Json, r: Json) => void) => {
    const r = a.manifest.records.find((x: Json) => x.type === type), body = a.files[r.path]; delete a.files[r.path];
    edit(body, r); r.path = `records/${type}/${r.id}.json`; r.sha256 = await canonical(body); a.files[r.path] = body; return r;
  };
  it("1.1.0: a record of a new type is held, differs, or is a claim, and the loss report names the types that are not restored", async () => {
    await withRollback(state.db!, async () => {
      const a = copy();
      const differs = await change(a, "packages", (b) => { b.title = "another title"; });
      const claim = await change(a, "deliveries", (b, r) => { b.id = r.id = randomUUID(); });
      const out = await run(a);
      expect(out.records).toMatchObject({ differs: 1, claim: 1 });
      const status = async (id: string) => (await t.one<{ s: string }>(`select status as s from recovery_claims where import_id = $1 and record_id = $2`, [out.import_id, id])).s;
      expect([await status(differs.id), await status(claim.id)]).toEqual(["differs", "claim"]);
      expect(out.not_restored).toEqual(expect.arrayContaining([{ type: "packages", count: 1 }, { type: "deliveries", count: 1 }, { type: "persons", count: a.manifest.persons.count }]));
      expect(await q(`select 1 from deliveries where id = $1`, [claim.id])).toEqual([]);
    });
  });
  it("1.1.0: a changed person list, a record type that nobody knows, a changed file, wrong bytes and an unknown history line are refused", async () => {
    const wrong: Array<[(a: Json) => void, RegExp]> = [
      [(a) => { a.files["persons.json"][0].name = "Someone"; }, /list of persons/], [(a) => { delete a.files["persons.json"]; }, /list of persons/],
      [(a) => { a.manifest.records.push({ type: "provider_keys", id: randomUUID(), path: "records/provider_keys/x.json", sha256: "0".repeat(64) }); }, /a manifest record is not/],
      [(a) => { a.files[a.manifest.records.find((r: Json) => r.type === "packages").path].title = "x"; }, /does not match its manifest digest/],
      [(a) => { a.objects[`objects/${BOUND}`] = "0".repeat(64); }, /does not match the digest of its bytes/],
      [(a) => { a.history[0].kind = "other"; }, /no known kind/]];
    for (const [edit, words] of wrong) {
      const a = copy(); edit(a); const n = (await q(`select 1 from recovery_imports`)).length;
      await expect(run(a), String(words)).rejects.toThrow(words);
      expect(await q(`select 1 from recovery_imports`)).toHaveLength(n);
    }
  });
  it("1.0.0 is imported as before: the five types, no persons, no loss report; a new type in it is refused", async () => {
    const old = () => {
      const a = copy(), five = ["package_revision", "decision", "review", "independent_review", "draft_version"];
      a.manifest = { ...a.manifest, schemaVersion: "1.0.0", records: a.manifest.records.filter((r: Json) => five.includes(r.type)).map(({ row: _row, ...r }: Json) => r) }; delete a.manifest.persons; delete a.manifest.excluded;
      a.files = Object.fromEntries(a.manifest.records.map((r: Json) => [r.path, a.files[r.path]]));
      a.history = a.history.filter((h: Json) => h.kind === "request").map(({ kind: _kind, ...h }: Json) => h); return a;
    };
    await withRollback(state.db!, async () => {
      const a = old(), out = await run(a);
      expect(out).toMatchObject({ status: "imported", records: { held: a.manifest.records.length, differs: 0, claim: 0 } }); expect(out).not.toHaveProperty("not_restored");
    });
    const mixed = old(), r = first.manifest.records.find((x: Json) => x.type === "packages"); mixed.manifest.records.push(r); mixed.files[r.path] = first.files[r.path];
    await expect(run(mixed)).rejects.toThrow(/a manifest record is not/);
    const next = copy(); next.manifest.schemaVersion = "1.2.0"; await expect(run(next)).rejects.toThrow(/schema version 1\.2\.0 is not supported here/);
  });
  it("the exact text gives the digest: a number that JavaScript shortens is not a changed file", async () => {
    await withRollback(state.db!, async () => {
      const a = copy(), r = a.manifest.records.find((x: Json) => x.type === "packages"), body = JSON.stringify(a.files[r.path]).replace(/}$/, ', "cost": 0.050000}');
      r.sha256 = (await t.one<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [body])).d;
      const texts = { "manifest.json": JSON.stringify(a.manifest), ...Object.fromEntries(Object.entries(a.files).map(([p, v]) => [p, JSON.stringify(v)])), [r.path]: body };
      expect((await run({ texts, history: a.history, objects: a.objects })).records.differs).toBe(1);
    });
  });
});
