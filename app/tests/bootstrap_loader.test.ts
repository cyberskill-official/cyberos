// T-READY01-02 deciding evidence, loader part (AC-19 test part; REQ-SRC-07 (4)(5); DEC-208; sdd/plan/ops/bootstrap-loader.md).
// bootstrap_load(bundle, actor, request id), migration 0098, loads a seed bundle (`sdd-seed/1`) once, as S, through the service role:
// original actors and times kept, a provenance row for every row it writes, drafts never approved, a verdict without its evidence
// refused (nothing written), the same bundle again a safe retry, another bundle after a load refused. Isolated synthetic records only.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, withRollback, type Db } from "./db";
import { PRIVILEGE_CATALOG, NO_CLIENT_ACCESS } from "./privilege-catalog";

let db: Db;
type Json = Record<string, unknown>;
const load = async (bundle: unknown, actor: string = U.stephen, req: string = randomUUID()) =>
  (await db.query<{ r: Json }>(`select bootstrap_load($1::jsonb, $2, $3) as r`, [JSON.stringify(bundle), actor, req])).rows[0].r;
const count = async (sql: string, p: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, p)).rows[0].n;
const APPROVER = "approver.synthetic@example.test", REVIEWER = "reviewer.synthetic@example.test";
const crit = [{ id: "AC-1", text: "SYNTHETIC: the screen renders.", check: "smoke" }, { id: "AC-2", text: "SYNTHETIC: the record persists.", check: "vitest" }];
const content = (title: string) => ({ spec_set: { title, text: "SYNTHETIC seed specification." }, policy_version: "CONST-SDD-001 v0.8",
  adr_refs: [], criteria: crit, plan: { text: "SYNTHETIC plan." }, tasks: [{ id: "T-1", title: "SYNTHETIC task", criteria: ["AC-1", "AC-2"] }],
  open_inputs: [], attachments: [], approved_subject: { commit: "a".repeat(40), files: { "sdd/specs/x.md": "b".repeat(64) } } });
const H = (c: string) => c.repeat(64);

/** A valid synthetic seed: one project, two packages; SYN-01 has an approved rev 1 superseded by an approved rev 2 and a Gate 2;
 *  SYN-02 has one revision without a Gate 1 (a draft). */
const bundle = () => ({
  schema: "sdd-seed/1", source_commit: "c".repeat(40),
  project: { name: "SYNTHETIC seed project", created_at: "2026-10-01T03:00:00Z", created_by: APPROVER, approver: APPROVER, members: [APPROVER, REVIEWER] },
  packages: [
    { key: "SYN-01", title: "SYNTHETIC package one", created_at: "2026-10-01T03:05:00Z", created_by: APPROVER, revisions: [
      { rev: 1, content: content("SYNTHETIC v1"), created_at: "2026-10-02T01:00:00Z", created_by: APPROVER,
        contributions: [{ human: APPROVER, kind: "directed", agent_label: "coding agent", source: "PRG-901" }],
        reviews: [{ reviewer: REVIEWER, examined: "SYNTHETIC: the package files", blocking: 0, at: "2026-10-02T05:00:00Z", source: "DEC-901" }],
        gate1: { verdict: "approve", actor: APPROVER, at: "2026-10-02T06:00:00Z", rationale: "SYNTHETIC: criteria testable", source: "DEC-902" } },
      { rev: 2, content: content("SYNTHETIC v2"), created_at: "2026-10-05T01:00:00Z", created_by: APPROVER,
        contributions: [{ human: APPROVER, kind: "directed", agent_label: null, source: "PRG-910" }],
        reviews: [{ reviewer: REVIEWER, examined: "SYNTHETIC: the v2 diff", blocking: 0, at: "2026-10-05T04:00:00Z", source: "DEC-910" }],
        gate1: { verdict: "approve", actor: APPROVER, at: "2026-10-05T06:00:00Z", rationale: null, source: "DEC-911" } }],
      gate2: [{ revision: 2, verdict: "accept", actor: APPROVER, at: "2026-10-20T08:00:00Z", rationale: "SYNTHETIC: evidence matches", source: "DEC-920",
        delivery: { title: "SYNTHETIC delivery", commit: "d".repeat(40), manifest_sha256: H("e"), submitter: APPROVER, submitted_at: "2026-10-19T08:00:00Z" },
        evidence: crit.map((c) => ({ criterion_id: c.id, result: "pass", summary: `SYNTHETIC: ${c.id} passed`, check_ref: "vitest", report_sha256: H("f") })),
        generated_scope: { applies: false, condition: "not_applicable", coverage_version: H("a"), changed_units: ["app/src"] },
        review: { reviewer: REVIEWER, at: "2026-10-20T02:00:00Z", source: "DEC-919" } }] },
    { key: "SYN-02", title: "SYNTHETIC package two (draft only)", created_at: "2026-10-03T03:00:00Z", created_by: APPROVER, revisions: [
      { rev: 1, content: content("SYNTHETIC draft"), created_at: "2026-10-03T04:00:00Z", created_by: APPROVER, contributions: [], reviews: [], gate1: null }],
      gate2: [] }],
  tasks: [{ id: "T-1", package: "SYN-01", status: "reported complete", note: "SYNTHETIC completion", at: "2026-10-18T01:00:00Z", by: APPROVER, source: "PRG-930" }],
});

beforeAll(async () => {
  db = await open(); await seed(db);
  await db.exec(`update users set email = '${APPROVER}' where id = '${U.stephen}'; update users set email = '${REVIEWER}' where id = '${U.demo}';
    insert into org_admins (user_id, created_by) select '${U.stephen}', '${U.stephen}' where not exists (select 1 from org_admins where user_id = '${U.stephen}');`);
}, 120_000);
afterAll(async () => { await db?.close?.(); });

describe("AC-19 the loader with isolated records (bootstrap_load, 0098)", () => {
  it("refuses a non-S actor and a bundle of another schema, writing nothing", async () => {
    await expect(load(bundle(), U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(load({ ...bundle(), schema: "sdd-seed/0" })).rejects.toThrow(/ERR_UNPROCESSABLE: .*sdd-seed\/1/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("refuses an actor who is not an admitted user, naming the email, and writes nothing", async () => {
    const b = bundle(); b.packages[0].revisions[0].gate1!.actor = "nobody@example.test";
    await expect(load(b)).rejects.toThrow(/nobody@example\.test/);
    expect(await count("bootstrap_loads")).toBe(0); expect(await count("projects where name like 'SYNTHETIC seed%'")).toBe(0);
  });

  it("refuses a Gate 1 approval the approver contributed to without another member's review (no unevidenced verdict)", async () => {
    const b = bundle(); b.packages[0].revisions[0].reviews = [];
    await expect(load(b)).rejects.toThrow(/ERR_UNPROCESSABLE: .*DEC-902/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("refuses a Gate 2 acceptance without evidence for every criterion, a manifest digest or a review", async () => {
    for (const cut of ["evidence", "manifest", "review"] as const) {
      const b = bundle(); const g = b.packages[0].gate2[0] as Json;
      if (cut === "evidence") (g.evidence as unknown[]).pop();
      if (cut === "manifest") (g.delivery as Json).manifest_sha256 = "not-a-digest";
      if (cut === "review") delete g.review;
      await expect(load(b), cut).rejects.toThrow(/ERR_UNPROCESSABLE: .*DEC-920/);
    }
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("loads once: original actors and times kept, drafts stay drafts, the later approval supersedes, provenance for every row", async () => {
    const r = await load(bundle());
    expect(r).toMatchObject({ status: "loaded" });
    const pid = (await db.query<{ id: string }>(`select id from projects where name = 'SYNTHETIC seed project'`)).rows[0].id;
    const revs = (await db.query<{ key: string; rev: number; status: string; created_at: Date }>(
      `select p.title as key, r.rev, r.status, r.created_at from package_revisions r join packages p on p.id = r.package_id where r.project_id = $1 order by p.title, r.rev`, [pid])).rows;
    expect(revs.map((x) => `${x.key.split(" ")[2]}#${x.rev}:${x.status}`)).toEqual(["one#1:superseded", "one#2:approved", "two#1:draft"]);
    const cur = (await db.query<{ n: number }>(`select count(*)::int as n from packages where project_id = $1 and current_approved_revision is not null`, [pid])).rows[0].n;
    expect(cur).toBe(1);   // the draft-only package has no approved revision
    const g1 = (await db.query<{ actor_id: string; decided_at: Date; rationale: string | null }>(
      `select actor_id, decided_at, rationale from decisions where project_id = $1 and gate = 1 order by decided_at`, [pid])).rows;
    expect(g1.map((d) => [d.actor_id, new Date(d.decided_at).toISOString()])).toEqual([[U.stephen, "2026-10-02T06:00:00.000Z"], [U.stephen, "2026-10-05T06:00:00.000Z"]]);
    const g2 = (await db.query<{ verdict: string; decided_at: Date; generated_scope: Json }>(`select verdict, decided_at, generated_scope from decisions where project_id = $1 and gate = 2`, [pid])).rows;
    expect(g2).toHaveLength(1); expect(new Date(g2[0].decided_at).toISOString()).toBe("2026-10-20T08:00:00.000Z");
    expect(await count("evidence_items e join submissions s on s.id = e.submission_id where s.project_id = $1", [pid])).toBe(2);
    expect(await count("assessments where project_id = $1 and verdict = 'satisfied' and assessor_id = $2", [pid, U.demo])).toBe(2);
    // every row the load wrote has its provenance, with the source, the original actor and time, and the loader
    const missing = await count(`(select 'decisions' t, id from decisions where project_id = $1 union all select 'package_revisions', id from package_revisions where project_id = $1
      union all select 'packages', id from packages where project_id = $1 union all select 'reviews', id from reviews where project_id = $1
      union all select 'contributions', id from contributions where project_id = $1 union all select 'progress_reports', id from progress_reports where project_id = $1) x
      where not exists (select 1 from bootstrap_provenance p where p.row_table = x.t and p.row_id = x.id)`, [pid]);
    expect(missing).toBe(0);
    const p = (await db.query<Json>(`select source_ref, original_actor, original_at, loaded_by from bootstrap_provenance where source_ref = 'DEC-911'`)).rows[0];
    expect(p).toMatchObject({ source_ref: "DEC-911", original_actor: U.stephen, loaded_by: U.stephen });
    expect(new Date(p.original_at as string).toISOString()).toBe("2026-10-05T06:00:00.000Z");
  });

  it("the same bundle again is a safe retry; another bundle after a load is refused", async () => {
    const before = await count("decisions");
    expect(await load(bundle())).toMatchObject({ status: "already-loaded" });
    expect(await count("decisions")).toBe(before);
    const other = bundle(); other.project.name = "SYNTHETIC another seed";
    await expect(load(other)).rejects.toThrow(/ERR_CONFLICT: .*already loaded/);
    expect(await count("bootstrap_loads")).toBe(1);
  });

  it("S reads the load on the administration page; anyone else is refused", async () => {
    const v = (await db.query<{ r: Json }>(`select bootstrap_load_view($1) as r`, [U.stephen])).rows[0].r;
    expect(v).toMatchObject({ loaded: true, project: "SYNTHETIC seed project", loaded_by: APPROVER });
    expect((v.rows as Record<string, number>).decisions).toBe(3);
    await expect(db.query(`select bootstrap_load_view($1)`, [U.demo])).rejects.toThrow(/ERR_FORBIDDEN/);
  });

  it("provenance and loads are history: update and delete are refused", async () => {
    await withRollback(db, async () => {
      await expect(db.query(`update bootstrap_provenance set source_ref = 'X'`)).rejects.toThrow(/immutable/);
    });
    await withRollback(db, async () => { await expect(db.query(`delete from bootstrap_loads`)).rejects.toThrow(/immutable/); });
  });

  it("no client role reaches the loader or its tables; members read provenance only through the read function", async () => {
    for (const role of ["anon", "authenticated"] as const)
      await withRollback(db, async () => {
        await expect(asRole(db, role, () => db.query(`select bootstrap_load('{}'::jsonb, '${U.stephen}', '${randomUUID()}')`))).rejects.toThrow(/permission denied/);
      });
    for (const o of ["public.bootstrap_loads", "public.bootstrap_provenance", "public.bootstrap_load(jsonb, uuid, uuid)", "public.bootstrap_provenance_of(uuid, text, uuid, uuid)", "public.bootstrap_load_view(uuid)"])
      expect(NO_CLIENT_ACCESS.some((e) => e.object === o), o).toBe(true);
    expect(PRIVILEGE_CATALOG).toBeDefined();
    const pid = (await db.query<{ id: string }>(`select id from projects where name = 'SYNTHETIC seed project'`)).rows[0].id;
    const rid = (await db.query<{ id: string }>(`select id from decisions where project_id = $1 and gate = 2`, [pid])).rows[0].id;
    const seen = (await db.query<{ r: Json }>(`select bootstrap_provenance_of($1, 'decisions', $2, $3) as r`, [pid, rid, U.demo])).rows[0].r;
    expect(seen).toMatchObject({ source_ref: "DEC-920" });
    const outsider = (await db.query<{ r: Json | null }>(`select bootstrap_provenance_of($1, 'decisions', $2, $3) as r`, [pid, rid, U.outsider])).rows[0].r;
    expect(outsider).toBeNull();
  });
});
