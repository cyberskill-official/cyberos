// T-PORT01-03 (SDD-PORT-01, Gate 1 DEC-061; REQ-EXP-02, REQ-EXP-03, REQ-EXP-04, AC-23 forged-authority test): the trusted
// recovery import of ONE project archive, in the archive format export_project_archive produces (architecture section 5,
// manifest v1). Not a general importer: S names the destination project, which must be the archive's own; the import checks
// integrity (each record file against its manifest digest, attachments, completeness), provenance (the export recorded in this
// installation with the same manifest digest, or else an origin S states and the import keeps), identity mapping (archive actors
// to admitted users; the rest kept as claimed ids, nobody created), and duplicate events (a second import of an archive, an event
// twice, an event contradicting this installation's log), and refuses with nothing written at the first failure.
// What it writes are claims (recovery_imports, recovery_claims): read-only history, provenance-marked, read by no permission check.
import { onlyAsKindMapKey } from "./kind-map";
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, openLocal, seed, U, withRollback, type Db } from "./db";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb results of the import, export and view functions; the tests read their documented fields
type Json = Record<string, any>;
let db: Db; let project: string; let approvedRev: Json; let draftRev: Json; let pkg: string;
const rid = () => randomUUID();
const call = async (d: Db, fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await d.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const rpc = (fn: string, args: unknown[]) => call(db, fn, args);
/** The lines of the history that are requests: the import counts these as events (1.1.0 has two more kinds of line, T-ENT01-07). */
const requests = (e: Json): Json[] => (e.history as Json[]).filter((h) => h.kind === "request");
const sha = async (v: unknown) => (await db.query<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [JSON.stringify(v)])).rows[0].d;
/** The archive as the route hands it over: manifest, record files by path, history entries, object digests by path. */
const archiveOf = (e: Json): Json => structuredClone({ manifest: e.manifest, files: e.files, history: e.history, objects: {} });
/** The same archive under an export id this installation never recorded (an edited manifest no longer matches the recorded one). */
const unrecorded = (a: Json): Json => { a.manifest.export.id = randomUUID(); return a; };
const importArchive = (d: Db, a: { project?: string; archive: Json; map?: Json | null; origin?: string | null; actor?: string; request?: string }) =>
  call(d, "import_project_archive", [a.project ?? project, JSON.stringify(a.archive), a.map === undefined ? null : JSON.stringify(a.map), a.origin ?? null, a.actor ?? U.stephen, a.request ?? rid()]);
/** Counts of everything an import could touch outside its own two tables, plus its own two. */
const footprint = async (d: Db = db) => (await d.query<Json>(`select
    (select count(*)::int from recovery_imports) imports, (select count(*)::int from recovery_claims) claims,
    (select count(*)::int from decisions) decisions, (select count(*)::int from reviews) reviews,
    (select count(*)::int from package_revisions where status = 'approved') approved, (select count(*)::int from memberships) memberships,
    (select count(*)::int from approver_assignments) approvers, (select count(*)::int from org_admins) admins,
    (select count(*)::int from god_holders) gods, (select count(*)::int from users) users, (select count(*)::int from authorizations) authorizations,
    (select count(*)::int from overrides) overrides, (select count(*)::int from request_log) log`)).rows[0];

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "P", U.stephen, rid()])).package_id;
  approvedRev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { t: "s" }, policy_version: "CONST-SDD-001 v0.6", criteria: [{ id: "AC-23", text: "t", check: "c" }], plan: {}, tasks: [{ id: "T-1", criteria: ["AC-23"] }] }), U.demo, rid()]);
  await rpc("declare_contribution", [approvedRev.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await rpc("mark_ready", [approvedRev.revision_id, approvedRev.content_sha256, U.demo, rid()]);
  await rpc("gate1_approve", [approvedRev.revision_id, approvedRev.content_sha256, U.stephen, rid()]);
  draftRev = await rpc("create_revision", [pkg, approvedRev.revision_id, JSON.stringify({ spec_set: { t: "s2" }, policy_version: "CONST-SDD-001 v0.6", criteria: [], plan: {}, tasks: [] }), U.demo, rid()]);
  const d = (await rpc("create_draft", [project, "D", U.demo, rid()])).draft_id;
  await rpc("save_draft", [project, d, 0, JSON.stringify({ goal: "g" }), U.demo, rid()]);
});

describe("the archive carries its record files (manifest v1 paths), so it can be checked", () => {
  it("export_project_archive returns each listed record at its path, with the manifest's digest", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    expect(e.manifest.records.length).toBeGreaterThan(3);
    for (const r of e.manifest.records) expect(await sha(e.files[r.path]), r.path).toBe(r.sha256);
    expect(Object.keys(e.files).sort()).toEqual([...e.manifest.records.map((r: Json) => r.path), "persons.json"].sort());
  });
});

describe("who and where (not a general importer)", () => {
  it("only S: a member, the approver who is not S and an unknown actor are refused, with nothing written", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const before = await footprint();
    for (const actor of [U.demo, U.outsider, randomUUID()])
      await expect(importArchive(db, { archive: archiveOf(e), actor })).rejects.toThrow(/ERR_FORBIDDEN/);
    expect(await footprint()).toEqual(before);
  });
  it("wrong destination: another project, or an unknown one, refuses with nothing written", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const other = (await rpc("create_project", ["Other", U.stephen, U.stephen, rid()])).project_id;
    const before = await footprint();
    await expect(importArchive(db, { project: other, archive: archiveOf(e) })).rejects.toThrow(/ERR_UNPROCESSABLE: .*another project/);
    await expect(importArchive(db, { project: randomUUID(), archive: archiveOf(e) })).rejects.toThrow(/ERR_NOT_FOUND/);
    expect(await footprint()).toEqual(before);
  });
  it("only a project archive of manifest schema 1.0.0 or 1.1.0 with no unknown required extension; a task bundle or handoff is refused", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const bundle = await rpc("export_task_bundle", [approvedRev.revision_id, null, U.demo, rid()]);
    const before = await footprint();
    await expect(importArchive(db, { archive: { manifest: bundle.manifest, files: bundle.files, history: [], objects: {} }, origin: "by hand" })).rejects.toThrow(/only a project archive/);
    const v2 = archiveOf(e); v2.manifest.schemaVersion = "2.0.0";
    await expect(importArchive(db, { archive: v2 })).rejects.toThrow(/schema version/);
    const ext = archiveOf(e); ext.manifest.extensions = { "x-signature": { required: true, value: "abc" } };
    await expect(importArchive(db, { archive: ext, origin: "by hand" })).rejects.toThrow(/required extension x-signature/);
    await expect(importArchive(db, { archive: { manifest: "nope" } })).rejects.toThrow(/ERR_UNPROCESSABLE/);
    expect(await footprint()).toEqual(before);
  });
});

describe("an archive of this installation (recorded export)", () => {
  it("imports with recorded-export provenance: records held here are 'held', events in the log are 'present'; a replay returns the same; nothing outside the claims changes", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const before = await footprint(); const r = rid();
    const out = await importArchive(db, { archive: archiveOf(e), request: r });
    expect(out).toMatchObject({ status: "imported", provenance: "recorded-export", export_id: e.export_id, manifest_sha256: e.manifest_sha256, complete: true });
    expect(out.records).toEqual({ held: e.manifest.records.length, differs: 0, claim: 0, claimed_before: 0, missing: 0 });
    expect(out.events).toEqual({ present: requests(e).length, claimed_before: 0, claim: 0 });
    expect(out.actors).toMatchObject({ mapped: expect.arrayContaining([U.stephen, U.demo]), unmapped: [] });
    expect(await importArchive(db, { archive: archiveOf(e), request: r })).toEqual(out);   // the same request replays
    const after = await footprint();
    expect({ ...after, imports: 0, claims: 0, log: 0 }).toEqual({ ...before, imports: 0, claims: 0, log: 0 });
    expect(after.imports).toBe(before.imports + 1); expect(after.log).toBe(before.log + 1);   // the import's own log entry
    const row = (await db.query<Json>(`select provenance, origin, imported_by, manifest_sha256 from recovery_imports where id = $1`, [out.import_id])).rows[0];
    expect(row).toEqual({ provenance: "recorded-export", origin: null, imported_by: U.stephen, manifest_sha256: e.manifest_sha256 });
  });
  it("duplicate: the same archive again (a new request) refuses, nothing written", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    await importArchive(db, { archive: archiveOf(e) });
    const before = await footprint();
    await expect(importArchive(db, { archive: archiveOf(e) })).rejects.toThrow(/ERR_CONFLICT: .*already imported/);
    await expect(importArchive(db, { archive: archiveOf(e), origin: "again, by hand" })).rejects.toThrow(/ERR_CONFLICT: .*already imported/);
    expect(await footprint()).toEqual(before);
  });
  it("a manifest that differs from the export recorded under its id refuses (provenance), even with an origin stated", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const a = archiveOf(e); a.manifest.project.name = "Renamed in the copy";
    const before = await footprint();
    await expect(importArchive(db, { archive: a, origin: "by hand" })).rejects.toThrow(/differs from the export recorded/);
    expect(await footprint()).toEqual(before);
  });
});

describe("integrity and completeness refusals (nothing written)", () => {
  let e: Json; let before: Json;
  beforeAll(async () => { e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]); });
  const refuses = async (a: Json, re: RegExp, origin: string | null = null) => {
    before = await footprint();
    await expect(importArchive(db, { archive: a, origin })).rejects.toThrow(re);
    expect(await footprint()).toEqual(before);
  };
  it("a tampered record file (one changed value) fails its digest", async () => {
    const a = archiveOf(e); const dec = e.manifest.records.find((r: Json) => r.type === "decision");
    a.files[dec.path].verdict = "reject";
    await refuses(a, /ERR_UNPROCESSABLE: .*does not match its manifest digest/);
  });
  it("a record file that is not a JSON object, and a history time the calendar has no such day for, refuse as 422 (2026-11 review, 0097)", async () => {
    for (const body of [42, "text", [1, 2], null]) {
      const a = archiveOf(e); a.files[e.manifest.records[0].path] = body;
      await refuses(a, /ERR_UNPROCESSABLE: .*(is not a JSON object|missing and not declared missing)/);
    }
    for (const at of ["2026-02-30T10:00:00Z", "2026-10-01T25:00:00Z", "2026-10-01T10:00:00+99:00"]) {
      const a = archiveOf(e); a.history[0].at = at;
      await refuses(a, /ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )a history event's time is not a real time/);
    }
  });
  it("a record file that is missing and not declared missing refuses", async () => {
    const a = archiveOf(e); delete a.files[e.manifest.records[0].path];
    await refuses(a, /ERR_UNPROCESSABLE: .*missing and not declared missing/);
  });
  it("a file the manifest does not list refuses", async () => {
    const a = archiveOf(e); a.files["records/decisions/extra.json"] = { gate: 1 };
    await refuses(a, /not listed in the manifest/);
  });
  it("an attachment marked present whose bytes are neither in the archive nor held here refuses; one whose archived bytes differ refuses", async () => {
    const s = "a".repeat(64); const a = unrecorded(archiveOf(e));
    a.manifest.attachments = [{ sha256: s, path: `objects/${s}`, size: 3, present: true }];
    await refuses(a, /attachment .* missing and not declared missing/, "by hand");
    a.objects = { [`objects/${s}`]: "b".repeat(64) };
    await refuses(a, /attachment .* does not match/, "by hand");
  });
  it("an attachment marked absent but not listed in completeness.missing refuses; a completeness flag that contradicts the list refuses", async () => {
    const s = "c".repeat(64); const a = unrecorded(archiveOf(e));
    a.manifest.attachments = [{ sha256: s, path: `objects/${s}`, size: 3, present: false }];
    await refuses(a, /not declared missing/, "by hand");
    a.manifest.completeness = { complete: true, missing: [s], externalOnly: [] };
    await refuses(a, /completeness/, "by hand");
  });
  it("accepted: a record declared missing imports as 'missing' and the import as incomplete; an attachment held here by hash is 'held'; archived bytes that match are 'bytes-verified'", async () => {
    const held = "d".repeat(64); const carried = "e".repeat(64);
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 3, 'text/plain', $2, $3)`, [held, `evidence/${project}/${held}`, U.stephen]);
    await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [held, project, U.stephen]);   // held by this project (0212)
    const a = unrecorded(archiveOf(e)); const gone = e.manifest.records[0];
    delete a.files[gone.path];
    a.manifest.attachments = [{ sha256: held, path: `objects/${held}`, size: 3, present: true }, { sha256: carried, path: `objects/${carried}`, size: 3, present: true }];
    a.manifest.completeness = { complete: false, missing: [gone.path], externalOnly: [] };
    a.objects = { [`objects/${carried}`]: carried };
    const out = await importArchive(db, { archive: a, origin: "by hand, incomplete" });
    expect(out).toMatchObject({ complete: false, attachments: { held: 1, bytes_verified: 1, missing: 0 } });
    expect(out.records.missing).toBe(1);
    const c = (await db.query<Json>(`select kind, status from recovery_claims where import_id = $1 and (status in ('missing', 'bytes-verified') or kind = 'attachment') order by kind, status`, [out.import_id])).rows;
    expect(c).toEqual([{ kind: "attachment", status: "bytes-verified" }, { kind: "attachment", status: "held" }, { kind: "record", status: "missing" }]);
    // the binding ends again, so the project's later exports list no attachment whose bytes this test never stored
    await db.query(`update object_bindings set tombstoned_at = now() where sha256 = $1 and project_id = $2`, [held, project]);
  });
  it("an event listed twice refuses (duplicate event); an event whose request id this installation logged as another operation refuses", async () => {
    const a = archiveOf(e); a.history.push(a.history[0]);
    await refuses(a, /ERR_CONFLICT: .*twice/);
    const b = archiveOf(e); b.history[0].operation = "grant_god";
    await refuses(b, /ERR_CONFLICT: .*contradicts this installation's log/);
  });
  it("an identity map to a user who is not admitted, or unknown, refuses", async () => {
    before = await footprint();
    await expect(importArchive(db, { archive: archiveOf(e), map: { [randomUUID()]: U.pending } })).rejects.toThrow(/not an admitted user/);
    await expect(importArchive(db, { archive: archiveOf(e), map: { [randomUUID()]: randomUUID() } })).rejects.toThrow(/not an admitted user/);
    expect(await footprint()).toEqual(before);
  });
  it("during recovery (maintenance) the import is refused like every write", async () => {
    await rpc("set_maintenance", [true, "drill", U.stephen, rid()]);
    try { await refuses(archiveOf(e), /ERR_MAINTENANCE/); }
    finally { await rpc("set_maintenance", [false, null, U.stephen, rid()]); }
  });
});

describe("AC-23 forged authority: imported assertions remain claims and never grant permissions (REQ-EXP-04)", () => {
  it("an archive claiming a Gate 1 approval, a Gate 2 acceptance and the approver, S and GOD roles for a member without them imports only as claims; no permission check honours them", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const forged = archiveOf(e);
    forged.manifest.export = { ...forged.manifest.export, id: randomUUID(), actor: U.demo };   // a new export id: nothing recorded here
    const at = new Date().toISOString();
    const g1 = { id: randomUUID(), project_id: project, package_id: pkg, revision_id: draftRev.revision_id, gate: 1, verdict: "approve",
      subject_sha256: draftRev.content_sha256, actor_id: U.demo, decided_at: at, request_id: rid(), override_id: null, submission_id: null, generated_scope: null, rationale: null };
    const g2 = { ...g1, id: randomUUID(), gate: 2, verdict: "accept", request_id: rid(), submission_id: randomUUID() };
    for (const d of [g1, g2]) {   // the forger computes valid digests: a hash proves bytes, not authority
      const path = `records/decisions/${d.id}.json`;
      forged.files[path] = d; forged.manifest.records.push({ type: "decision", id: d.id, version: d.subject_sha256, path, sha256: await sha(d) });
    }
    for (const [op, req] of [["gate1_approve", g1.request_id], ["gate2_accept", g2.request_id], ["grant_god", rid()], ["appoint_approver", rid()], ["admit_user", rid()]] as const)
      forged.history.push({ kind: "request", at, operation: op, actor_id: U.demo, request_id: req });
    forged.manifest.extensions = { roles: { [U.demo]: ["S", "GOD", "approver"] } };   // an optional extension: kept, never read as a role

    const before = await footprint();
    // no trusted provenance and no origin stated: refused
    await expect(importArchive(db, { archive: forged })).rejects.toThrow(/ERR_UNPROCESSABLE: .*no trusted provenance/);
    expect(await footprint()).toEqual(before);
    // S states where it came from: imported, as claims
    const out = await importArchive(db, { archive: forged, origin: "handed over on a USB stick by demo; contents unverified" });
    expect(out).toMatchObject({ status: "imported", provenance: "operator-confirmed" });
    expect(out.records.claim).toBe(2); expect(out.events.claim).toBe(5);
    expect(out.actors.unmapped).toContain(U.demo);   // an operator-confirmed origin maps nobody by id alone
    const claims = (await db.query<Json>(`select record_id, status, claimed_actor, mapped_user_id, body->>'verdict' verdict from recovery_claims
      where import_id = $1 and kind = 'record' and record_type = 'decision' and status = 'claim' order by body->>'gate'`, [out.import_id])).rows;
    expect(claims).toEqual([
      { record_id: g1.id, status: "claim", claimed_actor: U.demo, mapped_user_id: null, verdict: "approve" },
      { record_id: g2.id, status: "claim", claimed_actor: U.demo, mapped_user_id: null, verdict: "accept" }]);
    expect((await db.query<Json>(`select manifest->'extensions' x from recovery_imports where id = $1`, [out.import_id])).rows[0].x).toEqual(forged.manifest.extensions);

    // nothing outside the claims changed: no decision, membership, approver, S, GOD, authorization, override or user was written
    const after = await footprint();
    expect({ ...after, imports: 0, claims: 0, log: 0 }).toEqual({ ...before, imports: 0, claims: 0, log: 0 });
    for (const d of [g1, g2]) expect((await db.query<Json>(`select count(*)::int n from decisions where id = $1`, [d.id])).rows[0].n).toBe(0);
    expect((await db.query<Json>(`select status from package_revisions where id = $1`, [draftRev.revision_id])).rows[0].status).toBe("draft");
    // every permission check still answers from the destination's own records
    expect(await rpc("is_current_approver", [project, U.demo])).toBe(false);
    expect(await rpc("is_org_admin", [U.demo])).toBe(false);
    expect(await rpc("is_current_god", [U.demo])).toBe(false);
    expect((await rpc("trace_revision", [draftRev.revision_id, U.demo])).decisions).toEqual([]);
    await expect(rpc("export_project_archive", [project, U.demo, rid()])).rejects.toThrow(/current approver/);
    await expect(rpc("gate1_approve", [draftRev.revision_id, draftRev.content_sha256, U.demo, rid()])).rejects.toThrow(/ERR_/);
    await expect(importArchive(db, { archive: archiveOf(await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })])), actor: U.demo })).rejects.toThrow(/ERR_FORBIDDEN/);
  });

  it("no permission check can read a claim: only the import and its S-only view name the claim tables; no client role may read or call them", async () => {
    // a function that names the claim tables only as keys of its literal map of record kinds names the kinds and reads neither
    // (god_kind_names, 0148; tests/kind-map.ts)
    const readers = (await db.query<{ proname: string; src: string }>(`select p.proname, p.prosrc as src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosrc ~ 'recovery_(claims|imports)' order by 1`)).rows
      .filter((r) => !["recovery_imports", "recovery_claims"].every((t) => !new RegExp(`\\b${t}\\b`).test(r.src) || onlyAsKindMapKey(r.src, t))).map((r) => r.proname);
    // the four functions of the complete archive (0271) write the claims into the archive as records, name their type, or read their persons; they decide
    // no permission, and no role of the application may call them (tests/export_archive_complete.test.ts)
    expect(readers).toEqual(["import_project_archive", "project_archive_content", "project_archive_new_types", "project_archive_requests", "project_archive_rows", "recovery_imports_view"]);
    // a function that reads a table named at run time (`execute` with `%I`) never spells the claim tables, so the guard above cannot
    // see it: every such function is listed here, each an explicit exception with why it is no permission check that reads a claim
    // (review round 4, L4). A new one fails this until it is added with its reason.
    const DYNAMIC: Record<string, string> = {
      // the 30-minute export's snapshot: every table into the backup, the claims included; it decides nothing
      export_snapshot: "the backup's snapshot",
      // the GOD act machinery (0148) on an act's subject row, named by its kind: a lock, a digest, the statement's copy of the row,
      // the operation's function by name, and the rows that reference the subject (kind, key and digest only); none decides who may
      // do what, and an act on a claim needs a GOD approval first
      // god_act_subject_lock (T-CH01-01): the one subject lock of approve_god_act and propose_god_act, and the race check of
      // an act of end_admission; it reads the person's memberships and projects, never a claim
      god_act_subject_lock: "locks the subject row",
      god_subject_sha256: "the subject row's digest",
      // T-GOD03-04: god_statement reads the subject row through god_subject_row now. god_row_id and god_key_record read no table:
      // they put a row's or an id's key columns into the kind's row type, to give or read the key an act names the row by
      god_row_id: "a row's key, as an act names it",
      god_key_record: "an id read back into its typed key",
      god_run_operation: "the operation's function, by name",
      // god_delete_files (0157). god_dependents calls it. It follows each foreign key to the subject in the catalog. For each dependent
      // row it gives the kind, the key and the digest. It also gives the files that a delete removes. It decides no permission.
      god_delete_files: "the subject's dependents (kind, key and digest) and the files a delete removes",
      // the project an act's subject is in (0149): reads only the subject row's project_id, to show the entry to that project's
      // members; it never reads a claim's content nor decides a permission
      god_subject_project: "the subject row's project_id",
      // a check of a record that is no operation's subject (0156; review of 8530b79eb, M1): reads the checked row by its declared
      // table name, only to compare its id, request id and foreign keys with the applying act's subject; it decides nothing alone
      god_set_aside_record: "the checked row, compared with the act's subject",
      // T-GOD02-05: the act's subject, named by its kind, inside the applying act only (each checks its act first): the fields a
      // change names, a delete of the subject and of the rows its statement lists, and the subject row a read answers to the approver
      god_change: "the subject row's named fields, inside its act",
      god_delete: "the subject row, inside its act",
      god_delete_row: "a row the delete's statement lists",
      god_subject_row: "the subject row for god_read, inside its act",
      // T-NOTE01-01: the preview of an improvement note reads the text of the kinds that note_records() names, to flag a copied line.
      // The claim tables are not in note_records(). It decides no permission.
      note_content_lines: "the records of the declared kinds, compared with the lines of a note",
      // 0277: it reads the key and the project of the rows on the two sides of each foreign key, and only says if a link joins two projects. A yes makes the
      // check of a GOD act longer. It decides no permission and reads no content of a claim.
      project_delete_reaches: "if a record of a project belongs to a record of another project",
    };
    const dynamic = (await db.query<{ proname: string }>(`select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosrc ~* '\\mexecute\\M' and p.prosrc ~ '%I' order by 1`)).rows.map((r) => r.proname);
    expect(dynamic).toEqual(Object.keys(DYNAMIC).sort());
    expect((await db.query(`select 1 from pg_views where schemaname = 'public' and definition ~ 'recovery_'`)).rows).toEqual([]);
    for (const role of ["anon", "authenticated"]) {
      for (const t of ["recovery_imports", "recovery_claims"])
        expect((await db.query<Json>(`select has_table_privilege($1, $2, 'SELECT') ok`, [role, t])).rows[0].ok, `${role} ${t}`).toBe(false);
      for (const f of ["import_project_archive(uuid,jsonb,jsonb,text,uuid,uuid,text)", "recovery_imports_view(uuid)"])
        expect((await db.query<Json>(`select has_function_privilege($1, $2, 'EXECUTE') ok`, [role, f])).rows[0].ok, `${role} ${f}`).toBe(false);
    }
    await asRole(db, "authenticated", async () => {
      await expect(db.query(`select * from recovery_claims`)).rejects.toThrow(/permission denied/);
    }, { sub: U.stephen });
  });

  it("claims are history: update and delete are refused, as the service role too", async () => {
    for (const t of ["recovery_imports", "recovery_claims"]) {
      await expect(db.query(`update ${t} set created_at = now()`)).rejects.toThrow(/immutable/);
      await expect(db.query(`delete from ${t}`)).rejects.toThrow(/immutable/);
    }
  });

  it("recovery_imports_view: S sees each import with its provenance and counts; a member is refused", async () => {
    const v = await rpc("recovery_imports_view", [U.stephen]);
    expect(v.imports.length).toBeGreaterThan(0);
    expect(v.imports[0]).toMatchObject({ project_id: project, provenance: expect.stringMatching(/recorded-export|operator-confirmed/), imported_by: expect.any(String) });
    await expect(rpc("recovery_imports_view", [U.demo])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("recovery into another database (the archive is all that is left)", () => {
  it("records and events become claims; explicit identity mapping to admitted users only; unmapped actors stay claimed ids; nobody is created", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const dst = await openLocal();
    try {
      await seed(dst);
      await dst.query(`insert into projects (id, name, created_by) values ($1, 'First project (recovered)', $2)`, [project, U.stephen]);
      await dst.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [project, U.stephen]);
      const before = await footprint(dst);
      await expect(importArchive(dst, { archive: archiveOf(e) })).rejects.toThrow(/no trusted provenance/);
      const out = await importArchive(dst, { archive: archiveOf(e), map: { [U.stephen]: U.stephen }, origin: "archive from the old installation, checked by S against the Blob mirror" });
      expect(out).toMatchObject({ provenance: "operator-confirmed", complete: true });
      // only the project itself is there already, with another name
      expect(out.records).toEqual({ held: 0, differs: 1, claim: e.manifest.records.length - 1, claimed_before: 0, missing: 0 });
      expect(out.events).toEqual({ present: 0, claimed_before: 0, claim: requests(e).length });
      expect(out.actors.mapped).toEqual([U.stephen]); expect(out.actors.unmapped).toContain(U.demo);
      const after = await footprint(dst);
      expect({ ...after, imports: 0, claims: 0, log: 0 }).toEqual({ ...before, imports: 0, claims: 0, log: 0 });
      expect(await call(dst, "is_current_approver", [project, U.stephen])).toBe(false);   // the archive's approver is a claim here too
      const g = (await dst.query<Json>(`select status, mapped_user_id, claimed_actor from recovery_claims where import_id = $1 and kind = 'event' and operation = 'gate1_approve'`, [out.import_id])).rows[0];
      expect(g).toEqual({ status: "claim", mapped_user_id: U.stephen, claimed_actor: U.stephen });
      expect((await dst.query<Json>(`select origin from recovery_imports where id = $1`, [out.import_id])).rows[0].origin).toMatch(/old installation/);
    } finally { await dst.close(); }
  });
});

describe("PR #363 review: no relabelled identities, one spelling per id, archives survive a later column", () => {
  it("medium 1: the identity map cannot relabel a user this installation knows, name an actor the archive does not have, or merge actors", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const before = await footprint();
    // demo is a known user and an actor of this archive: mapping demo onto stephen would put stephen's id on demo's claims
    await expect(importArchive(db, { archive: archiveOf(e), map: { [U.demo]: U.stephen } })).rejects.toThrow(/is a user of this installation and keeps its own id/);
    await expect(importArchive(db, { archive: archiveOf(e), map: { [randomUUID()]: U.stephen } })).rejects.toThrow(/is not an actor of this archive/);
    expect(await footprint()).toEqual(before);
    // confirming a known id as itself relabels nobody and imports
    const out = await importArchive(db, { archive: archiveOf(e), map: { [U.demo]: U.demo } });
    expect(out.status).toBe("imported");
  });

  it("medium 2: an upper-case spelling of a record id is refused, so one record cannot be listed twice under two spellings", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    const a = unrecorded(archiveOf(e));   // an edited manifest is no longer the recorded export: S states an origin
    const r0 = a.manifest.records[0]; const upper = String(r0.id).toUpperCase();
    a.manifest.records.push({ ...r0, id: upper, path: `records/${r0.type}s/${upper}.json` });
    a.files[`records/${r0.type}s/${upper}.json`] = a.files[r0.path];
    const before = await footprint();
    await expect(importArchive(db, { archive: a, origin: "by hand" })).rejects.toThrow(/ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )a manifest record is not/);
    expect(await footprint()).toEqual(before);
  });

  it("medium 3: after a column is added to decisions, the archive still downloads with its kept files and its decisions import as held", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
    expect(e.manifest.records.some((r: Json) => r.type === "decision")).toBe(true);
    await withRollback(db, async () => {   // the rollback removes the column again, on one connection
      await db.query(`alter table decisions add column review_later_note text`);   // a later migration's column
      const again = await rpc("export_archive_response", [e.export_id, U.stephen]);
      expect(again.status).toBe("exported");
      expect(again.files).toEqual(e.files);
      const out = await importArchive(db, { archive: archiveOf(e) });
      expect(out.provenance).toBe("recorded-export");
      expect(out.records).toMatchObject({ differs: 0, held: e.manifest.records.length });
    });
  });
});

// pr363-review-lows parts 5, 7, 9, 11, 12, L1, L2 (PR #363 reviews 6446387074 and 6446725506; migration 0212)
describe("the open review findings of PR #363 (0212)", () => {
  let e: Json; let before: Json;
  beforeAll(async () => { e = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]); });
  const refuses = async (a: Json, re: RegExp, origin: string | null = "by hand") => {
    before = await footprint();
    await expect(importArchive(db, { archive: a, origin })).rejects.toThrow(re);
    expect(await footprint()).toEqual(before);
  };
  /** An edited record file with its manifest digest made again, under an export id never recorded here. */
  const edited = async (edit: (body: Json) => void) => {
    const a = unrecorded(archiveOf(e)); const dec = a.manifest.records.find((r: Json) => r.type === "decision");
    edit(a.files[dec.path]); dec.sha256 = await sha(a.files[dec.path]);
    return a;
  };
  it("5: an event that this installation logged for another project or for no project is refused, not counted present", async () => {
    // review 1a H-1: the log names the project of each request. A request of another project, and an organization request
    // (grant_god, with no project), are refused.
    const elsewhere = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Logged elsewhere', $1) returning id`, [U.stephen])).rows[0].id;
    const ofOther = rid(); const ofOrg = rid();
    await db.query(`insert into request_log (request_id, operation, actor_id, project_id, response) values ($1, 'create_package', $2, $3, '{}'), ($4, 'grant_god', $2, null, '{}')`,
      [ofOther, U.stephen, elsewhere, ofOrg]);
    expect((await db.query(`select request_id::text, project_id::text from request_log where request_id in ($1, $2) order by operation`, [ofOther, ofOrg])).rows)
      .toEqual([{ request_id: ofOther, project_id: elsewhere }, { request_id: ofOrg, project_id: null }]);
    for (const [operation, request_id] of [["create_package", ofOther], ["grant_god", ofOrg]]) {
      const a = unrecorded(archiveOf(e));
      a.history.push({ kind: "request", at: "2026-10-01T10:00:00Z", operation, actor_id: U.stephen, request_id });
      await refuses(a, /ERR_UNPROCESSABLE: .*event .* is a request of this installation outside this project/);
    }
  });
  it("5 (review 1a H-1): a request of this project is present, also when no draft version or decision names it", async () => {
    const own = rid(); await rpc("create_package", [project, "Logged here", U.stephen, own]);
    await withRollback(db, async () => {
      const a = unrecorded(archiveOf(e));
      a.history.push({ kind: "request", at: "2026-10-01T10:00:00Z", operation: "create_package", actor_id: U.stephen, request_id: own });
      const out = await importArchive(db, { archive: a, origin: "by hand" });
      expect(out.events).toMatchObject({ present: requests(e).length + 1, claim: 0 });
    });
  });
  it("5 (review 1a H-1): after a deletion of a draft version, the recorded export of the project still imports, with the event present", async () => {
    await withRollback(db, async () => {
      const d = (await rpc("create_draft", [project, "Deleted later", U.demo, rid()])).draft_id;
      const saved = rid(); await rpc("save_draft", [project, d, 0, JSON.stringify({ goal: "deleted" }), U.demo, saved]);
      const x = await rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]);
      expect(x.history.map((h: Json) => h.request_id)).toContain(saved);
      // as a GOD act on drafts deletes it: the draft_versions row is gone, the request_log row stays
      await db.exec(`alter table draft_versions disable trigger user; delete from draft_versions where request_id = '${saved}'; alter table draft_versions enable trigger user;`);
      const out = await importArchive(db, { archive: archiveOf(x) });
      expect(out).toMatchObject({ status: "imported", provenance: "recorded-export" });
      expect(out.events).toEqual({ present: requests(x).length, claimed_before: 0, claim: 0 });
    });
  });
  it("7: an archive larger than 32 MiB of JSON is refused before any check", async () => {
    const a = unrecorded(archiveOf(e)); a.manifest.padding = "x".repeat(32 * 1024 * 1024);
    await refuses(a, /ERR_UNPROCESSABLE: .*larger than 33554432 bytes of JSON/);
  });
  it("9: an object that only another project holds is not held here: without its bytes the attachment is refused", async () => {
    const s = "f".repeat(64);
    const elsewhere = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Elsewhere', $1) returning id`, [U.stephen])).rows[0].id;
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 3, 'text/plain', $2, $3)`, [s, `evidence/${elsewhere}/${s}`, U.stephen]);
    await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [s, elsewhere, U.stephen]);
    const a = unrecorded(archiveOf(e)); a.manifest.attachments = [{ sha256: s, path: `objects/${s}`, size: 3, present: true }];
    await refuses(a, /attachment .* missing and not declared missing/);
  });
  it("11: the trace and the history keep the names the export writes; a manifest cannot exempt another file", async () => {
    const a = unrecorded(archiveOf(e)); a.manifest.trace = "records/decisions/extra.json"; a.files["records/decisions/extra.json"] = { gate: 1 };
    await refuses(a, /names its trace trace.json and its history history.ndjson/);
    const b = unrecorded(archiveOf(e)); b.manifest.history = "records/decisions/other.ndjson";
    await refuses(b, /names its trace trace.json and its history history.ndjson/);
  });
  it("12: an extension whose required is the string \"true\" (or any value but false) is required", async () => {
    for (const required of ["true", 1, "yes"]) {
      const a = archiveOf(e); a.manifest.extensions = { "x-signature": { required, value: "abc" } };
      await refuses(a, /required extension x-signature/);
    }
  });
  it("L1: a decision of this project whose file has a key its row lacks is 'differs', not a new claim", async () => {
    const out = await importArchive(db, { archive: await edited((b) => { b.extra_key = "x"; }), origin: "by hand, an extra key" });
    expect(out.records.claim).toBe(0); expect(out.records.differs).toBeGreaterThanOrEqual(1);
  });
  it("L2: a record body whose actor is not a lower-case id is refused", async () => {
    // the seeded ids are digits only, so an upper-case spelling is written out
    await refuses(await edited((b) => { b.actor_id = "ABCDEF00-0000-4000-8000-0000000000AA"; }), /names its actor by a value that is not a lower-case id/);
    await refuses(await edited((b) => { b.actor_id = "someone"; }), /names its actor by a value that is not a lower-case id/);
  });
  // review 2 L-1 of batch D2: one window query finds the first repeated item of each list. The loop raises it at that item,
  // after its shape check. Thus the codes and the order of the refusals stay as they were before 0212.
  describe("L-1 (review 2): the duplicate checks keep the old codes and order, and a short message", () => {
    const message = async (a: Json) => {
      before = await footprint();
      const m = await importArchive(db, { archive: a, origin: "by hand" }).then(() => "imported", (err: Error) => err.message);
      expect(await footprint()).toEqual(before);
      return m;
    };
    it("a long repeated value is refused by its shape, and the message gives at most 200 characters of it", async () => {
      const a = unrecorded(archiveOf(e)); const long = `records/decisions/${"a".repeat(5000)}.json`;
      a.manifest.records.push({ ...a.manifest.records[0], path: long }, { ...a.manifest.records[0], path: long });
      const m = await message(a);
      expect(m).toMatch(/ERR_UNPROCESSABLE: .*a manifest record is not/);
      expect(m.length).toBeLessThan(600);
      const h = archiveOf(e); const id = "b".repeat(5000);
      h.history.push({ ...h.history[0], request_id: id }, { ...h.history[0], request_id: id });
      const hm = await message(h);
      expect(hm).toMatch(/ERR_UNPROCESSABLE: .*a history event is not/);
      expect(hm.length).toBeLessThan(600);
    });
    it("a long file name or a long missing item: the message gives at most 200 characters of it (review 2 of 0211 to 0217)", async () => {
      const long = `records/decisions/${"c".repeat(5000)}.json`;
      const f = unrecorded(archiveOf(e)); f.files[long] = { gate: 1 };
      const fm = await message(f);
      expect(fm).toMatch(/ERR_UNPROCESSABLE: .*file records\/decisions\/c+ is not listed in the manifest/);
      expect(fm.length).toBeLessThan(600);
      const c = unrecorded(archiveOf(e)); c.manifest.completeness = { complete: false, missing: [long], externalOnly: [] };
      const cm = await message(c);
      expect(cm).toMatch(/ERR_UNPROCESSABLE: .*the completeness report lists records\/decisions\/c+ as missing/);
      expect(cm.length).toBeLessThan(600);
    });
    it("two repeated items: the refusal names the first repeat by its place in the list", async () => {
      const a = unrecorded(archiveOf(e)); const [r0, r1] = a.manifest.records;
      a.manifest.records.push(r1, r0);
      expect(await message(a)).toMatch(new RegExp(`ERR_CONFLICT: .*record ${r1.path.replace(/[.]/g, "\\.")} is listed twice`));
      const h = archiveOf(e); const [e0, e1] = h.history;
      h.history.push(e1, e0);
      expect(await message(h)).toMatch(new RegExp(`ERR_CONFLICT: .*event ${e1.request_id} is listed twice`));
    });
    it("a repeated item with a bad shape is refused by its shape (422), not as a duplicate (409)", async () => {
      const h = archiveOf(e); h.history.push({ ...h.history[0], operation: "" });
      expect(await message(h)).toMatch(/ERR_UNPROCESSABLE: .*a history event is not/);
      const a = unrecorded(archiveOf(e)); a.manifest.records.push({ ...a.manifest.records[0], sha256: "not a digest" });
      expect(await message(a)).toMatch(/ERR_UNPROCESSABLE: .*a manifest record is not/);
    });
    it("a repeated item after an earlier bad digest: the digest is refused first", async () => {
      const a = unrecorded(archiveOf(e)); const [r0, r1] = a.manifest.records;
      r0.sha256 = "0".repeat(64);
      a.manifest.records.push(r1);
      expect(await message(a)).toMatch(/ERR_UNPROCESSABLE: .*does not match its manifest digest/);
    });
  });
});
