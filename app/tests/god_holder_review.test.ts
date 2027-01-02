// T-GOD03-10 (revision v0.30, R21, Q21 B; DEC-512, DEC-517; spec AC-GOD-07; constitution C-11; baseline v0.11 D-083; migration
// 0206): the holder's review condition takes the project's team case, as S's does. A GOD holder who records S's gate verdict and
// has a part in the subject meets the condition when a person other than the holder reviewed the exact digest. In a one-person
// project the independent review of C-11 also stands in, as it does for S, but only when its identity does not name the holder
// (independent_review_ok already refuses one that names the current approver). In a project of two or more it does not stand in.
// One-person fixtures are built here as tests/independent_reviews.test.ts builds them. Synthetic data only.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db;
const rid = () => randomUUID();
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
let n = 0;
async function person(display: string | null = null): Promise<{ id: string; email: string }> {
  const id = randomUUID(); const email = `holder${++n}.synthetic@example.test`;
  await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, $3, now())`, [id, email, display]);
  return { id, email };
}
/** A project whose approver is S and whose other members are `others`, one package created after; its revision and a delivery version. */
async function fixture(others: string[] = []) {
  const approver = U.stephen;
  const project = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Solo', $1) returning id`, [U.stephen])).id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [project, approver, U.stephen, rid()]);
  for (const o of others) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, o, U.stephen]);
  const pkg = (await one<{ r: { package_id: string } }>(`select create_package($1, 'Solo package', $2, $3) as r`, [project, approver, rid()])).r.package_id;
  const rev = (await one<{ r: { revision_id: string; content_sha256: string } }>(`select create_revision($1, null, $2, $3, $4) as r`,
    [pkg, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [], criteria: [{ id: "AC-1", text: "one", check: "vitest" }] }), approver, rid()])).r;
  const d = (await one<{ id: string }>(`insert into deliveries (project_id, package_id, title, created_by) values ($1, $2, 'D', $3) returning id`, [project, pkg, approver])).id;
  const sub = (await one<{ id: string; sha: string }>(`insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, submitter_id, content_sha256, request_id)
    values ($1, $2, $3, 1, $4, $5, 'commit c', $6, repeat('b', 64), $7) returning id, content_sha256 as sha`, [d, project, pkg, rev.revision_id, rev.content_sha256, approver, rid()]));
  return { project, pkg, rev: { id: rev.revision_id, sha: rev.content_sha256 }, sub };
}
let blob = 0;
/** A report bound to `project`, as an upload of S. */
async function upload(project: string) {
  const sha = (++blob).toString(16).padStart(64, "a");
  await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/x', $2)`, [sha, U.stephen]);
  await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, project, U.stephen]);
  return (await one<{ id: string }>(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by, bound_at)
    values ($1, $2, 10, 'text/plain', 'evidence/x', 'bound', $3, $4, now()) returning id`, [project, sha, rid(), U.stephen])).id;
}
/** S records an independent review of the subject, by an agent named `identity`. */
const independent = async (project: string, kind: "revision" | "delivery", subject: string, sha: string, identity: string) =>
  (await one<{ r: { status: string } }>(`select record_independent_review($1, $2, $3, 'agent', $4, 'the whole subject', $5, $6, $7) as r`,
    [kind, subject, sha, identity, await upload(project), U.stephen, rid()])).r;
/** The holder raised the subject's request: a part in it (0190). */
const raised = (project: string, kind: string, subject: Record<string, string>, by: string) =>
  q(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by)
     values ($1, $2, $3, repeat('c', 64), 'r', 'g', 'd', $4)`, [kind, project, JSON.stringify(subject), by]);
const met = async (kind: string, subject: string, holder: string) =>
  (await one<{ ok: boolean }>(`select holder_review_condition_met($1, $2, $3) as ok`, [kind, subject, holder])).ok;

beforeAll(async () => { db = await open(); await seed(db); }, 120_000);

describe("the holder's review condition takes the team case (revision v0.30, R21; AC-GOD-07, C-11)", () => {
  it("one-person project, Gate 1: an independent review that names the holder does not stand in; one that names neither the holder nor the approver does", async () => {
    const holder = await person("Hana Holder");
    const f = await fixture();
    expect((await one<{ c: string }>(`select team_case($1)->>'case' as c`, [f.pkg])).c).toBe("one");
    expect(await met("revision", f.rev.id, holder.id)).toBe(true);   // no part yet
    await raised(f.project, "gate1", { revision: f.rev.id }, holder.id);
    expect(await met("revision", f.rev.id, holder.id)).toBe(false);
    // by the holder's address, by the holder's name: each stands for S, never for the holder
    for (const identity of [`Review by ${holder.email}`, "Hana Holder's review agent"]) {
      expect((await independent(f.project, "revision", f.rev.id, f.rev.sha, identity)).status).toBe("recorded");
      expect(await one(`select independent_review_ok('revision', $1, $2) is not null as ok`, [f.rev.id, f.rev.sha])).toEqual({ ok: true });
      expect([identity, await met("revision", f.rev.id, holder.id)]).toEqual([identity, false]);
    }
    expect((await independent(f.project, "revision", f.rev.id, f.rev.sha, "Reviewer Bot 2.1")).status).toBe("recorded");
    expect(await met("revision", f.rev.id, holder.id)).toBe(true);
  });
  // the review of 50bfeead3, L-1: each valid review counts, not only the newest
  it("one-person project: an older review that names neither stands in, also when a newer one names the holder", async () => {
    const holder = await person("Olga Holder");
    const f = await fixture();
    await raised(f.project, "gate1", { revision: f.rev.id }, holder.id);
    await independent(f.project, "revision", f.rev.id, f.rev.sha, "Reviewer Bot 2.1");
    await q(`select pg_sleep(0.01)`);
    await independent(f.project, "revision", f.rev.id, f.rev.sha, `Review by ${holder.email}`);
    expect(await met("revision", f.rev.id, holder.id)).toBe(true);
  });
  it("one-person project, Gate 2: the same rule for a delivery version", async () => {
    const holder = await person("Dana Holder");
    const f = await fixture();
    await raised(f.project, "acceptance", { submission: f.sub.id }, holder.id);
    expect(await met("delivery", f.sub.id, holder.id)).toBe(false);
    await independent(f.project, "delivery", f.sub.id, f.sub.sha, `Agent for ${holder.id}`);
    expect(await met("delivery", f.sub.id, holder.id)).toBe(false);
    await independent(f.project, "delivery", f.sub.id, f.sub.sha, "Reviewer Bot 2.1");
    expect(await met("delivery", f.sub.id, holder.id)).toBe(true);
  });
  it("a project of two: no independent review is recorded and none stands in; a review by another person does", async () => {
    const holder = await person("Tess Holder"); const member = await person("Mo Member");
    const f = await fixture([member.id]);
    expect((await one<{ c: string }>(`select team_case($1)->>'case' as c`, [f.pkg])).c).toBe("two");
    await raised(f.project, "gate1", { revision: f.rev.id }, holder.id);
    expect(await met("revision", f.rev.id, holder.id)).toBe(false);
    // the review row as record_review writes one (fixture data)
    await q(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, examined) values ($1, $2, $3, $4, 'the whole revision')`,
      [f.rev.id, f.project, member.id, f.rev.sha]);
    expect(await met("revision", f.rev.id, holder.id)).toBe(true);
  });
  // the review of 0693992d5, M-A (DEC-248): one function holds the conditions of a valid independent review
  it("the conditions of a valid independent review live only in independent_reviews_valid; no role runs it", async () => {
    const def = async (fn: string) => (await one<{ d: string }>(`select pg_get_functiondef($1::regprocedure) as d`, [fn])).d;
    const helper = await def("independent_reviews_valid(text, uuid, text)");
    for (const c of ["object_bindings", "approver_assignments", "tombstoned_at"]) expect([c, helper.includes(c)]).toEqual([c, true]);
    for (const fn of ["independent_review_ok(text, uuid, text)", "holder_review_condition_met(text, uuid, uuid, uuid)"]) {
      const d = await def(fn);
      expect([fn, d.includes("independent_reviews_valid("), /object_bindings|approver_assignments|tombstoned_at/.test(d)]).toEqual([fn, true, false]);
    }
    expect(await q(`select has_function_privilege(r, 'independent_reviews_valid(text, uuid, text)', 'execute') as x from unnest(array['anon', 'authenticated', 'service_role']) r`))
      .toEqual([{ x: false }, { x: false }, { x: false }]);
    expect(await q(`select has_function_privilege('service_role', 'independent_review_ok(text, uuid, text)', 'execute') as x`)).toEqual([{ x: true }]);
  });
});
