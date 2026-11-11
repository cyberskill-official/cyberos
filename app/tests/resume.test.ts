// T-GUI01-05 deciding evidence: AC-36 (spec v0.3 REQ-J01-04; Gate 1 DEC-061). After sign-in the resume view lists exactly
// the REQ-J01-04 items for that user, each linking to its record; items from projects where the user is not a current member
// never appear, including via direct requests; using the view changes nothing.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

let db: Db; let project: string; let other: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (over: Record<string, unknown> = {}) => JSON.stringify({
  spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3",
  criteria: [{ id: "AC-36", text: "resume", check: "resume test" }], plan: { text: "p" }, tasks: [{ id: "T-GUI01-05" }], adr_refs: ["ADR-001"], ...over });
const view = (actor: string) => rpc("resume_view", [actor]);
const proj = (v: any, id: string) => v.projects.find((p: any) => p.project_id === id);
const kinds = (v: any, id: string) => (proj(v, id)?.waiting ?? []).map((w: any) => w.kind).sort();

let pkg: string; let readyRev: { revision_id: string; content_sha256: string }; let draftRev: string;
let conv: string; let draft: string;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  // A second project where only the outsider is a member (Stephen is S but not a member there).
  other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other project', '${U.stephen}') returning id`)).rows[0].id;
  await db.exec(`insert into memberships (project_id, user_id, created_by) values ('${other}', '${U.outsider}', '${U.stephen}');
                 insert into approver_assignments (project_id, user_id, created_by) values ('${other}', '${U.outsider}', '${U.stephen}');`);

  // Approver (Stephen) contributed to a ready revision → Stephen: decide; Demo: review needed.
  pkg = (await rpc("create_package", [project, "Second wave", U.stephen, randomUUID()])).package_id;
  readyRev = await rpc("create_revision", [pkg, null, content(), U.stephen, randomUUID()]);
  await rpc("declare_contribution", [readyRev.revision_id, U.stephen, "authored", "agent", U.stephen, randomUUID()]);
  await rpc("mark_ready", [readyRev.revision_id, readyRev.content_sha256, U.stephen, randomUUID()]);

  // Demo: a draft revision with blockers (no criteria check, no contribution).
  const pkg2 = (await rpc("create_package", [project, "Blocked package", U.demo, randomUUID()])).package_id;
  draftRev = (await rpc("create_revision", [pkg2, null, content({ criteria: [{ id: "AC-01", text: "x" }] }), U.demo, randomUUID()])).revision_id;

  // Demo: a conversation with an open question and an unapplied proposal; a save conflict on a draft.
  draft = (await rpc("create_draft", [project, "Resume draft", U.demo, randomUUID()])).draft_id;
  conv = (await rpc("start_conversation", [project, draft, "intent", U.demo, randomUUID()])).conversation_id;
  await rpc("ask_question", [conv, "Which users first?", "manual", U.demo, randomUUID()]);
  await rpc("propose", [conv, 0, JSON.stringify({ text: "proposal" }), "manual", U.demo, randomUUID()]);
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ text: "v1 by Stephen" }), U.stephen, randomUUID()]);
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ text: "stale save by Demo" }), U.demo, randomUUID()]);  // conflict

  // Stephen pauses the blocked package (approver item).
  await rpc("set_authorization", [pkg2, "paused", "waiting for input", U.stephen, randomUUID()]);
});

describe("AC-36 resume view", () => {
  it("lists the approver's items: Gate 1 decision waiting and paused package; links point at the records", async () => {
    const v = await view(U.stephen);
    expect(kinds(v, project)).toEqual(["decide", "paused"]);
    const decide = proj(v, project).waiting.find((w: any) => w.kind === "decide");
    expect(decide.href).toBe(`/projects/${project}/packages/${pkg}/revisions/${readyRev.revision_id}`);
    expect(proj(v, project).is_approver).toBe(true);
  });

  it("lists the member's items: review needed, open question, conflict, unapplied proposal, readiness blockers", async () => {
    const v = await view(U.demo);
    expect(kinds(v, project)).toEqual(["blockers", "conflict", "proposal", "question", "review_needed"]);
    const q = proj(v, project).waiting.find((w: any) => w.kind === "question");
    expect(q.label).toContain("Which users first?"); expect(q.href).toBe(`/projects/${project}/discovery/${conv}`);
    const b = proj(v, project).waiting.find((w: any) => w.kind === "blockers");
    expect(b.href).toContain(draftRev);
  });

  it("recent actions come from the actor's own logged operations in that project (request_log.project_id)", async () => {
    const v = await view(U.demo);
    const ops = proj(v, project).recent.map((r: any) => r.operation);
    expect(ops.length).toBeGreaterThan(0); expect(ops.length).toBeLessThanOrEqual(5);
    expect(ops).toContain("save_draft");
    const n = await db.query<{ n: number }>(`select count(*)::int n from request_log where operation in ('create_package', 'save_draft', 'create_revision', 'mark_ready', 'propose', 'ask_question') and project_id is null`);
    expect(n.rows[0].n).toBe(0);
  });

  it("after a review is recorded the reviewer's item disappears and the approver sees the review", async () => {
    await rpc("record_review", [readyRev.revision_id, readyRev.content_sha256, "read spec and tasks", JSON.stringify([]), 0, U.demo, randomUUID()]);
    expect(kinds(await view(U.demo), project)).not.toContain("review_needed");
    expect(kinds(await view(U.stephen), project)).toEqual(["decide", "paused", "review_recorded"]);
  });

  it("never shows another project's items: S without membership sees only admission data; the outsider sees only Other project", async () => {
    const s = await view(U.stephen);
    expect(proj(s, other)).toBeUndefined();
    expect(s.admission.map((a: any) => a.label)).toEqual(["Signed in, not yet admitted: pending@example.test"]);
    const o = await view(U.outsider);
    expect(o.projects.map((p: any) => p.project_id)).toEqual([other]);
    expect(o.admission).toEqual([]);
    expect(JSON.stringify(o)).not.toContain(project);
  });

  it("a removed member loses every item of that project at the next call", async () => {
    await db.exec(`update memberships set effective_to = now() where project_id = '${project}' and user_id = '${U.pending}'`);
    expect(proj(await view(U.pending), project)).toBeUndefined();
  });

  it("using the view changes no state", async () => {
    const tables = ["request_log", "draft_versions", "proposals", "questions", "reviews", "decisions", "authorizations", "package_revisions"];
    const count = async () => Promise.all(tables.map(async (t) => (await db.query<{ n: number }>(`select count(*)::int n from ${t}`)).rows[0].n));
    const before = await count(); await view(U.stephen); await view(U.demo); await view(U.outsider);
    expect(await count()).toEqual(before);
    const vol = await db.query<{ v: string }>(`select provolatile v from pg_proc where proname = 'resume_view'`);
    expect(vol.rows[0].v).toBe("s");   // STABLE
  });

  it("direct requests: anon and authenticated cannot execute the view; only the server's service role can", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select resume_view($1)`, [U.demo])).rejects.toThrow(/permission denied/);
      });
    }
  });
});

// AC-58 (REQ-J02-07, REQ-J01-04; migration 0106): a discarded proposal is no longer an item to act on.
describe("a discarded proposal drops out of the resume view (AC-58)", () => {
  it("the member's unapplied-proposal item goes once the proposal is discarded; the proposal is still stored", async () => {
    expect(kinds(await view(U.demo), project)).toContain("proposal");
    const p = (await db.query<{ id: string }>(`select id from proposals where conversation_id = $1 and status = 'proposed'`, [conv])).rows;
    expect(p).toHaveLength(1);
    await rpc("discard_proposal", [p[0].id, U.demo, randomUUID()]);
    expect(kinds(await view(U.demo), project)).not.toContain("proposal");
    expect((await db.query<{ status: string }>(`select status from proposals where id = $1`, [p[0].id])).rows[0].status).toBe("discarded");
  });
});
