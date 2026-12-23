// REC-AUDIT-004 concurrency and invariant findings (C-33 bug path; the approved text is unchanged). PGlite runs one connection, so
// two transactions cannot interleave here (PRG-025): each test asserts the lock or index that orders the race, and the invariant
// it protects where a single connection can show it. The races themselves need the staging (remote) mode.
//   F-099  one current membership per (project, user): a partial unique index, and add_member locks the project.
//   F-088  remove_member takes the project lock appoint_approver takes, before its approver check.
//   F-089  the gates lock the project (then the package) before their authority checks; record_review and declare_contribution
//          lock the package, so reassignment, removal, reviews and declarations are ordered with a gate's checks.
//   F-090  apply_proposal locks the proposal row before it checks the status, so a second apply waits and reads 'applied'.
//   F-091  create_inference_request locks the conversation before it inserts a job, so the one-in-flight trigger of a second
//          request runs after the first commits and sees its job.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
/** The body of a public function (its one definition). */
const src = async (fn: string) =>
  (await db.query<{ s: string }>(`select p.prosrc as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows[0].s;
/** Asserts that `first` occurs in the function body, and before `then`. */
const ordered = async (fn: string, first: RegExp, then: RegExp) => {
  const s = await src(fn);
  const a = s.search(first); const b = s.search(then);
  expect(a, `${fn}: ${first} present`).toBeGreaterThanOrEqual(0);
  expect(b, `${fn}: ${then} present`).toBeGreaterThanOrEqual(0);
  expect(a, `${fn}: ${first} before ${then}`).toBeLessThan(b);
};
const PROJECT_LOCK = /perform 1 from projects where id = p_project for update/;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
});

describe("F-099 one current membership per user and project", () => {
  it("a second current membership row is refused by a partial unique index", async () => {
    const ix = await db.query(`select 1 from pg_indexes where schemaname = 'public' and tablename = 'memberships' and indexdef ilike 'create unique index%where (effective_to is null)%'`);
    expect(ix.rows.length).toBe(1);
    await expect(db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [project, U.demo])).rejects.toThrow(/duplicate key|unique/);
  });
  it("add_member locks the project before it checks membership (serializes with appoint_approver and remove_member)", async () => {
    // the membership row itself, not is_current_member: that is false for a member whose account is not current (0237)
    await ordered("add_member", PROJECT_LOCK, /from memberships where project_id = p_project and user_id = p_user and effective_to is null/);
    expect((await rpc("add_member", [project, U.demo, U.stephen, randomUUID()])).status).toBe("unchanged");
  });
});

describe("F-088 remove_member serializes with appoint_approver", () => {
  it("remove_member locks the project before it checks whether the user is the current approver", async () => {
    await ordered("remove_member", PROJECT_LOCK, /from approver_assignments where project_id = p_project and user_id = p_user/);
    await ordered("appoint_approver", PROJECT_LOCK, /is_current_member\(p_project, p_user\)/);
  });
  it("the current approver still cannot be removed; a member still can", async () => {
    await expect(rpc("remove_member", [project, U.stephen, U.stephen, randomUUID()])).rejects.toThrow(/current approver cannot be removed/);
    await db.query(`with u as (insert into users (id, email, admitted_at) values (gen_random_uuid(), 'extra.member@example.test', now()) returning id) insert into memberships (project_id, user_id, created_by) select $1, id, $2 from u`, [project, U.stephen]);   // a fourth current member: the removal below does not lower the case (REQ-TEAM-08)
    expect((await rpc("remove_member", [project, U.pending, U.stephen, randomUUID()])).status).toBe("removed");
  });
});

describe("F-089 gate checks are ordered with reassignment, removal, reviews and declarations", () => {
  it("gate1_approve and gate2_accept lock the project, then the package, before the approver check", async () => {
    for (const [fn, pkgLock] of [["gate1_approve", /from packages where id = v_package for update/], ["gate2_accept", /from packages where id = s\.package_id for update/]] as const) {
      await ordered(fn, /from projects where id = (v_project|s\.project_id) for no key update/, pkgLock);
      await ordered(fn, pkgLock, /if not is_current_approver/);
    }
  });
  it("record_review and declare_contribution lock the package before they read the status they check and insert", async () => {
    for (const fn of ["record_review", "declare_contribution"]) {
      await ordered(fn, /from packages where id = v_package for share/, /select status into v_status from package_revisions where id = p_revision/);
      await ordered(fn, /select status into v_status from package_revisions where id = p_revision/, /insert into (reviews|contributions)/);
    }
  });
});

describe("F-090 apply_proposal locks the proposal before checking its status", () => {
  it("the status is read with a row lock on the proposal", async () => {
    await ordered("apply_proposal", /where p\.id = p_proposal for update of p/, /if v_status <> 'proposed'/);
  });
  it("a second apply of an applied proposal is refused as already applied, with no conflict row", async () => {
    const d = await rpc("create_draft", [project, "F-090", U.demo, randomUUID()]);
    const c = await rpc("start_conversation", [project, d.draft_id, "intent", U.demo, randomUUID()]);
    const pr = await rpc("propose", [c.conversation_id, 0, JSON.stringify({ title: "x" }), "manual", U.demo, randomUUID()]);
    expect((await rpc("apply_proposal", [pr.proposal_id, null, U.demo, randomUUID()])).proposal_status).toBe("applied");
    await expect(rpc("apply_proposal", [pr.proposal_id, null, U.demo, randomUUID()])).rejects.toThrow(/already applied/);
    const k = await db.query<{ kind: string }>(`select kind from draft_versions where draft_id = $1 and kind = 'conflict'`, [d.draft_id]);
    expect(k.rows).toEqual([]);
  });
});

describe("F-091 one AI request in flight per conversation, under concurrency", () => {
  it("create_inference_request locks the conversation row before inserting the job the one-in-flight trigger checks", async () => {
    await ordered("create_inference_request", /from conversations where id = p_conversation for no key update/, /insert into inference_jobs/);
    const t = await db.query(`select 1 from pg_trigger where tgname = 'inference_jobs_one_in_flight' and not tgisinternal`);
    expect(t.rows.length).toBe(1);
  });
});
