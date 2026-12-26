// T-TEAM01-02 deciding evidence, plan §6 rows 81 and TEAM-01 (the record's checks) (spec REQ-TEAM-05, AC-81, AC-TEAM-01; ADR-013
// point 5; migration 0123): record_independent_review is the current approver's only, on a one-person package, on the subject's
// current digest, with every field filled and a report bound to the project with its verified SHA-256, and an identity that does not
// name the approver; a refused call stores nothing; the record is immutable; independent_review_ok names the newest record on the
// exact digest that still passes; revision_view and delivery_view list the records. One-person fixtures are built here (a project
// whose only member is the approver, the package created after); tests/db.ts's seed is untouched. Synthetic data only.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";

let db: Db;
const rid = () => randomUUID();
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const count = async () => (await one<{ n: number }>(`select count(*)::int as n from independent_reviews`)).n;
let n = 0;
async function person(display: string | null = null): Promise<{ id: string; email: string }> {
  const id = randomUUID(); const email = `person${++n}.synthetic@example.test`;
  await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, $3, now())`, [id, email, display]);
  return { id, email };
}
/** A project whose members are `others` and the approver, and one package created after; its revision and a delivery version. */
async function fixture(approver: string, others: string[] = []) {
  const project = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Solo', $1) returning id`, [U.stephen])).id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [project, approver, U.stephen, rid()]);
  for (const o of others) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, o, U.stephen]);
  const pkg = (await one<{ r: { package_id: string } }>(`select create_package($1, 'Solo package', $2, $3) as r`, [project, approver, rid()])).r.package_id;
  const rev = (await one<{ r: { revision_id: string; content_sha256: string } }>(`select create_revision($1, null, $2, $3, $4) as r`,
    [pkg, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [], criteria: [{ id: "AC-1", text: "one", check: "vitest" }] }), approver, rid()])).r;
  const d = (await one<{ id: string }>(`insert into deliveries (project_id, package_id, title, created_by) values ($1, $2, 'D', $3) returning id`, [project, pkg, approver])).id;
  const sub = (await one<{ id: string; sha: string }>(`insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, submitter_id, content_sha256, request_id)
    values ($1, $2, $3, 1, $4, $5, 'commit c', $6, repeat('b', 64), $7) returning id, content_sha256 as sha`, [d, project, pkg, rev.revision_id, rev.content_sha256, approver, rid()]));
  return { project, pkg, rev: { id: rev.revision_id, sha: rev.content_sha256 }, sub, delivery: d };
}
let blob = 0;
/** A report upload in `project`: bound with its object and live binding (the default), staged only, or bound then tombstoned. */
async function upload(project: string, by: string, state: "bound" | "staged" | "tombstoned" = "bound") {
  const sha = (++blob).toString(16).padStart(64, "0");
  if (state !== "staged") {
    await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/x', $2)`, [sha, by]);
    await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, project, by]);
    if (state === "tombstoned") await q(`update object_bindings set tombstoned_at = now() where sha256 = $1`, [sha]);
  }
  return (await one<{ id: string }>(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by, bound_at)
    values ($1, $2, 10, 'text/plain', 'evidence/x', $3, $4, $5, $6) returning id`, [project, sha, state === "staged" ? "staged" : "bound", rid(), by, state === "staged" ? null : new Date()])).id;
}
type Args = { kind?: string; subject: string; sha: string; reviewerKind?: string | null; identity?: string | null; examined?: string | null; upload: string | null; actor: string };
const record = (a: Args) => one<{ r: { status: string; independent_review_id: string; report_sha256: string } }>(
  `select record_independent_review($1, $2, $3, $4, $5, $6, $7, $8, $9) as r`,
  [a.kind ?? "revision", a.subject, a.sha, a.reviewerKind === undefined ? "agent" : a.reviewerKind, a.identity === undefined ? "Reviewer Bot 2.1" : a.identity,
    a.examined === undefined ? "the whole revision" : a.examined, a.upload, a.actor, rid()]).then((x) => x.r);
const ok = async (kind: string, subject: string, sha: string) => (await one<{ id: string | null }>(`select independent_review_ok($1, $2, $3) as id`, [kind, subject, sha])).id;

let A: { id: string; email: string }; let solo: Awaited<ReturnType<typeof fixture>>; let report: string;
beforeAll(async () => {
  db = await open(); await seed(db);
  A = await person("Ann Lee");
  solo = await fixture(A.id);
  report = await upload(solo.project, A.id);
});

describe("who records an independent review (AC-81)", () => {
  it("the fixture is the one-person case", async () => {
    expect((await one<{ c: string }>(`select team_case($1)->>'case' as c`, [solo.pkg])).c).toBe("one");
  });
  it("a non-member, S who is not a member and an unknown subject are not found; nothing is stored", async () => {
    for (const actor of [U.outsider, U.stephen, U.pending])
      await expect(record({ subject: solo.rev.id, sha: solo.rev.sha, upload: report, actor }), actor).rejects.toThrow(/^ERR_NOT_FOUND/);
    await expect(record({ subject: randomUUID(), sha: solo.rev.sha, upload: report, actor: A.id })).rejects.toThrow(/^ERR_NOT_FOUND/);
    await expect(record({ kind: "draft", subject: solo.rev.id, sha: solo.rev.sha, upload: report, actor: A.id })).rejects.toThrow(/^ERR_NOT_FOUND/);
    expect(await count()).toBe(0);
  });
  it("a member and a GOD holder who are not the approver are refused ERR_FORBIDDEN; a GOD holder who is not a member is not found", async () => {
    const [m, g, gOut] = [await person(), await person(), await person()];
    await q(`insert into god_holders (user_id, granted_by) values ($1, $3), ($2, $3)`, [g.id, gOut.id, U.stephen]);
    const pair = await fixture(A.id, [m.id, g.id]);
    const up = await upload(pair.project, A.id);
    for (const actor of [m.id, g.id]) await expect(record({ subject: pair.rev.id, sha: pair.rev.sha, upload: up, actor })).rejects.toThrow(/^ERR_FORBIDDEN/);
    await expect(record({ subject: pair.rev.id, sha: pair.rev.sha, upload: up, actor: gOut.id })).rejects.toThrow(/^ERR_NOT_FOUND/);
    expect(await count()).toBe(0);
  });
  it("the approver of a two-person, a three-person and a full-separation package is refused not_one_person_case", async () => {
    const two = await fixture(A.id, [(await person()).id]);
    const three = await fixture(A.id, [(await person()).id, (await person()).id]);
    for (const f of [two, three]) {
      const up = await upload(f.project, A.id);
      for (const [kind, subject, sha] of [["revision", f.rev.id, f.rev.sha], ["delivery", f.sub.id, f.sub.sha]])
        await expect(record({ kind, subject, sha, upload: up, actor: A.id })).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:not_one_person_case\] /);
    }
    await q(`select set_full_separation(true, $1, $2)`, [U.stephen, rid()]);
    try { await expect(record({ subject: solo.rev.id, sha: solo.rev.sha, upload: report, actor: A.id })).rejects.toThrow(/\[team:not_one_person_case\]/); }
    finally { await q(`select set_full_separation(false, $1, $2)`, [U.stephen, rid()]); }
    expect(await count()).toBe(0);
  });
});

describe("the record's checks (AC-TEAM-01)", () => {
  it("another digest is refused independent_review_subject, for a revision and for a delivery version", async () => {
    await expect(record({ subject: solo.rev.id, sha: "c".repeat(64), upload: report, actor: A.id })).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:independent_review_subject\] /);
    await expect(record({ kind: "delivery", subject: solo.sub.id, sha: solo.rev.sha, upload: report, actor: A.id })).rejects.toThrow(/\[team:independent_review_subject\]/);
    await expect(record({ subject: solo.rev.id, sha: null as unknown as string, upload: report, actor: A.id })).rejects.toThrow(/\[team:independent_review_subject\]/);
    expect(await count()).toBe(0);
  });
  it("each empty field is refused independent_review_incomplete", async () => {
    const base = { subject: solo.rev.id, sha: solo.rev.sha, upload: report, actor: A.id };
    for (const bad of [{ reviewerKind: null }, { reviewerKind: "" }, { reviewerKind: "robot" }, { identity: null }, { identity: "" }, { identity: "   " },
      { examined: null }, { examined: "" }, { examined: " \n " }, { upload: null }])
      await expect(record({ ...base, ...bad }), JSON.stringify(bad)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:independent_review_incomplete\] /);
    expect(await count()).toBe(0);
  });
  it("a report not bound to the project, or not verified, is refused independent_review_incomplete", async () => {
    const other = await fixture((await person()).id);
    for (const up of [await upload(solo.project, A.id, "staged"), await upload(solo.project, A.id, "tombstoned"), await upload(other.project, A.id), randomUUID()])
      await expect(record({ subject: solo.rev.id, sha: solo.rev.sha, upload: up, actor: A.id })).rejects.toThrow(/\[team:independent_review_incomplete\]/);
    expect(await count()).toBe(0);
  });
  // REC-AUDIT-006 round 4 L-a (0155): the write check matches the form's read-back (DEC-248 clause 3). Only the actor's own upload
  // counts. The other person stands for another member or a former member. Their upload is bound with a live binding.
  it("a direct call with another person's bound upload of the project is refused independent_review_incomplete", async () => {
    const other = await person();
    const theirs = await upload(solo.project, other.id);
    await expect(record({ subject: solo.rev.id, sha: solo.rev.sha, upload: theirs, actor: A.id })).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:independent_review_incomplete\] /);
    await expect(record({ kind: "delivery", subject: solo.sub.id, sha: solo.sub.sha, upload: theirs, actor: A.id })).rejects.toThrow(/\[team:independent_review_incomplete\]/);
    expect(await count()).toBe(0);
  });
  // base-merge review M-1 (REQ-GOD-05): another person's upload is part of the refused condition, so a GOD act on the subject that
  // sets team:independent_review_incomplete aside lets it through; an act on another subject or naming another code does not
  it("a GOD act that sets team:independent_review_incomplete aside on the subject covers another person's upload; no other act does", async () => {
    const other = await person();
    const theirs = await upload(solo.project, other.id);
    /** A fixture act applying in this transaction, as tests/god_set_aside_sdd.test.ts makes one. */
    const applying = async (codes: string[], kind: string, id: string) => {
      const act = randomUUID();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, applying_txid, approved_by, request_id)
               values ($1, $2, 'owner:fixture', 'record_independent_review_revision', $3, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
        [act, U.stephen, codes, kind, id, "0".repeat(64), rid()]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
    };
    const incomplete = /^ERR_UNPROCESSABLE: \[team:independent_review_incomplete\] /;
    for (const [codes, id] of [[["team:independent_review_incomplete"], randomUUID()], [["C-26"], solo.rev.id]] as const)
      await withRollback(db, async () => {
        await applying([...codes], "package_revisions", id);
        await expect(record({ subject: solo.rev.id, sha: solo.rev.sha, upload: theirs, actor: A.id })).rejects.toThrow(incomplete);
      });
    await withRollback(db, async () => {
      await applying(["team:independent_review_incomplete"], "package_revisions", solo.rev.id);
      const r = await record({ subject: solo.rev.id, sha: solo.rev.sha, upload: theirs, actor: A.id });
      expect(r).toMatchObject({ status: "recorded" });
      expect(await one(`select report_upload_id, recorded_by from independent_reviews where id = $1`, [r.independent_review_id])).toEqual({ report_upload_id: theirs, recorded_by: A.id });
    });
    expect(await count()).toBe(0);
  });
  it("an identity holding the approver's email or account id, or their display name as whole words, in any case, names the actor", async () => {
    for (const identity of [`reviewed via ${A.email.toUpperCase()}`, `agent of ${A.id.toUpperCase()}`, "ANN LEE's agent", "ann-lee (bot)", "by Ann  Lee"])
      await expect(record({ subject: solo.rev.id, sha: solo.rev.sha, identity, upload: report, actor: A.id }), identity)
        .rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:independent_review_names_actor\] /);
    expect(await count()).toBe(0);
    // the display name only as part of a word, or one of its words alone, is accepted
    for (const identity of ["Annabel Leeds", "Leeann", "Ann Leeway"])
      expect((await record({ subject: solo.rev.id, sha: solo.rev.sha, identity, upload: report, actor: A.id })).status, identity).toBe("recorded");
  });
});

describe("the record, its reading and the views", () => {
  it("is immutable: update, delete and truncate are refused by its triggers", async () => {
    const id = (await one<{ id: string }>(`select id from independent_reviews limit 1`)).id;
    await expect(q(`update independent_reviews set identity = 'x' where id = $1`, [id])).rejects.toThrow();
    await expect(q(`delete from independent_reviews where id = $1`, [id])).rejects.toThrow();
    await expect(q(`truncate independent_reviews`)).rejects.toThrow();
    expect((await one<{ identity: string }>(`select identity from independent_reviews where id = $1`, [id])).identity).not.toBe("x");
  });
  it("of two valid reviews independent_review_ok names the newer; another digest has none; a tombstoned report no longer counts", async () => {
    const f = await fixture((await person("Bo")).id);
    const approver = (await one<{ u: string }>(`select user_id as u from approver_assignments where project_id = $1`, [f.project])).u;
    expect(await ok("delivery", f.sub.id, f.sub.sha)).toBeNull();
    const [u1, u2] = [await upload(f.project, approver), await upload(f.project, approver)];
    const first = await record({ kind: "delivery", subject: f.sub.id, sha: f.sub.sha, upload: u1, actor: approver });
    const second = await record({ kind: "delivery", subject: f.sub.id, sha: f.sub.sha, reviewerKind: "person", identity: "A Reviewer", upload: u2, actor: approver });
    expect(await ok("delivery", f.sub.id, f.sub.sha)).toBe(second.independent_review_id);
    expect(await ok("delivery", f.sub.id, "c".repeat(64))).toBeNull();
    expect(await ok("revision", f.sub.id, f.sub.sha)).toBeNull();
    await q(`update object_bindings set tombstoned_at = now() where sha256 = $1 and project_id = $2`, [second.report_sha256, f.project]);
    expect(await ok("delivery", f.sub.id, f.sub.sha)).toBe(first.independent_review_id);
  });
  it("revision_view and delivery_view give the case and list each record with kind, identity, examined, report SHA-256, recorder and time", async () => {
    const rv = (await one<{ r: { team_case: string; independent_reviews: Array<Record<string, unknown>> } }>(`select revision_view($1, $2) as r`, [solo.rev.id, A.id])).r;
    expect(rv.team_case).toBe("one");
    expect(rv.independent_reviews.map((r) => r.identity)).toEqual(["Annabel Leeds", "Leeann", "Ann Leeway"]);
    expect(Object.keys(rv.independent_reviews[0]).sort()).toEqual(["counts", "examined", "id", "identity", "kind", "recorded_at", "recorded_by", "report_sha256", "subject_sha256"]);
    expect(rv.independent_reviews[0]).toMatchObject({ kind: "agent", examined: "the whole revision", recorded_by: A.email, subject_sha256: solo.rev.sha });
    expect(rv.independent_reviews[0].report_sha256).toMatch(/^[0-9a-f]{64}$/);
    await record({ kind: "delivery", subject: solo.sub.id, sha: solo.sub.sha, reviewerKind: "person", identity: "Outside Reviewer", examined: "version 1", upload: report, actor: A.id });
    const dv = (await one<{ r: { team_case: string; submissions: Array<{ id: string; independent_reviews: Array<Record<string, unknown>> }> } }>(`select delivery_view($1, $2) as r`, [solo.delivery, A.id])).r;
    expect(dv.team_case).toBe("one");
    expect(dv.submissions[0].independent_reviews).toEqual([expect.objectContaining({ kind: "person", identity: "Outside Reviewer", examined: "version 1", recorded_by: A.email, subject_sha256: solo.sub.sha })]);
  });
  it("a replay answers the first answer and stores nothing more", async () => {
    const before = await count(); const r = rid();
    const call = () => one<{ r: unknown }>(`select record_independent_review('revision', $1, $2, 'agent', 'Replay Bot', 'x', $3, $4, $5) as r`, [solo.rev.id, solo.rev.sha, report, A.id, r]);
    const a = await call(); const b = await call();
    expect(b).toEqual(a); expect(await count()).toBe(before + 1);
  });
});
