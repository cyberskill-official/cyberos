// REC-AUDIT-004 F-042 (C-33 bug path): the Gate 1 chain is immutable in the database whatever the role (C-14, C-32, ADR-001
// append-only decision history, architecture section 2). Decisions, reviews, contributions and draft versions refuse every
// update and delete; a package revision refuses delete and any change except its status moving forward (draft to ready to
// approved, approved to superseded) with ready_at and ready_by set once. Probed as the migration owner and as service_role,
// which holds UPDATE and DELETE on every table (0011).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

type Rev = { revision_id: string; content_sha256: string };
let db: Db; let project: string; let pkg: string; let rev: Rev; let draft: Rev;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (plan: string) => JSON.stringify({ spec_set: { t: "s" }, policy_version: "CONST-SDD-001 v0.6", adr_refs: [],
  criteria: [{ id: "AC-09", text: "t", check: "c" }], plan: { text: plan }, tasks: [{ id: "T-1", criteria: ["AC-09"] }] });

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Immutable", U.stephen, randomUUID()])).package_id;
  rev = await rpc<Rev>("create_revision", [pkg, null, content("v1"), U.stephen, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.stephen, "authored", null, U.stephen, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID()]);
  await rpc("record_review", [rev.revision_id, rev.content_sha256, "all of it", "[]", 0, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
  draft = await rpc<Rev>("create_revision", [pkg, rev.revision_id, content("v2"), U.demo, randomUUID()]);
  const d = await rpc("create_draft", [project, "Draft", U.demo, randomUUID()]);
  await rpc("save_draft", [project, d.draft_id, 0, JSON.stringify({ title: "x" }), U.demo, randomUUID()]);
});

const ATTEMPTS: Array<[string, string]> = [
  ["update a Gate 1 verdict", `update decisions set verdict = 'reject'`],
  ["delete a decision", `delete from decisions`],
  ["update a review's findings", `update reviews set blocking_count = 3`],
  ["delete a review", `delete from reviews`],
  ["rewrite a contribution's human", `update contributions set human_id = '${U.outsider}'`],
  ["delete a contribution", `delete from contributions`],
  ["rewrite a draft version", `update draft_versions set content = '{}'::jsonb`],
  ["delete a draft version", `delete from draft_versions`],
  ["rewrite an approved revision's content", `update package_revisions set content = '{}'::jsonb where status = 'approved'`],
  ["rewrite an approved revision's digest", `update package_revisions set content_sha256 = repeat('0', 64) where status = 'approved'`],
  ["move an approved revision back to draft", `update package_revisions set status = 'draft' where status = 'approved'`],
  ["re-stamp ready_at", `update package_revisions set ready_at = now() where status = 'approved'`],
  ["delete a revision", `delete from package_revisions where status = 'draft'`],
];

describe("F-042 the Gate 1 chain refuses update and delete", () => {
  for (const [what, sql] of ATTEMPTS) {
    it(`${what}: refused as the migration owner and as service_role`, async () => {
      await expect(db.query(sql)).rejects.toThrow(/immutable|only ever moves forward/);
      await expect(asRole(db, "service_role", () => db.query(sql))).rejects.toThrow(/immutable|only ever moves forward/);
    });
  }

  it("the legitimate transitions still work: draft to ready, ready to approved, approved to superseded", async () => {
    await rpc("declare_contribution", [draft.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [draft.revision_id, draft.content_sha256, U.demo, randomUUID()]);
    await rpc("gate1_approve", [draft.revision_id, draft.content_sha256, U.stephen, randomUUID(), null]);
    const s = await db.query<{ id: string; status: string }>(`select id, status from package_revisions where package_id = $1 order by rev`, [pkg]);
    expect(s.rows.map((r) => r.status)).toEqual(["superseded", "approved"]);
  });
});
