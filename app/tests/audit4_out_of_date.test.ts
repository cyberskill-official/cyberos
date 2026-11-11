// REC-AUDIT-004 F-048 (C-33 bug path; spec section 5 Eligibility label "Out of date (superseded scope)", AC-36, AC-14): a draft
// or ready revision whose predecessor is no longer the package's current approved revision cannot be approved (gate1_approve
// refuses it), so it is labelled out of date in revision_view and package_view and is no longer listed on resume as waiting
// for a Gate 1 decision or a review.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

type Rev = { revision_id: string; content_sha256: string };
type RevFlags = { id: string; status: string; out_of_date: boolean };
type Views = { revision: RevFlags; revisions: RevFlags[]; package_id: string; projects: Array<{ waiting: Array<{ kind: string; href: string }> }> };
let db: Db; let project: string; let pkg: string; let r1: Rev; let r2: Rev; let r3: Rev;
const rpc = async <T = Views>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (plan: string) => JSON.stringify({ spec_set: { t: "s" }, policy_version: "CONST-SDD-001 v0.6", adr_refs: [],
  criteria: [{ id: "AC-09", text: "t", check: "c" }], plan: { text: plan }, tasks: [{ id: "T-1", criteria: ["AC-09"] }] });
const ready = async (r: Rev, by: string = U.stephen) => {   // authored by the approver, reviewed by demo (C-11)
  await rpc("declare_contribution", [r.revision_id, by, "authored", null, by, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, by, randomUUID()]);
  await rpc("record_review", [r.revision_id, r.content_sha256, "all of it", "[]", 0, U.demo, randomUUID()]);
};
const waitingFor = async (rev: Rev, actor: string = U.stephen) => {
  const v = await rpc("resume_view", [actor]);
  const items = v.projects.flatMap((p) => p.waiting);
  return items.filter((w) => w.href.endsWith(`/revisions/${rev.revision_id}`)).map((w) => w.kind).sort();
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Competing", U.stephen, randomUUID()])).package_id;
  r1 = await rpc<Rev>("create_revision", [pkg, null, content("v1"), U.stephen, randomUUID()]);
  await ready(r1);
  await rpc("gate1_approve", [r1.revision_id, r1.content_sha256, U.stephen, randomUUID(), null]);
  r2 = await rpc<Rev>("create_revision", [pkg, r1.revision_id, content("v2"), U.stephen, randomUUID()]);
  r3 = await rpc<Rev>("create_revision", [pkg, r1.revision_id, content("v3"), U.stephen, randomUUID()]);
  await ready(r2); await ready(r3);
});

describe("F-048 a revision whose predecessor was superseded is out of date", () => {
  it("before either is approved both are decidable and neither is out of date", async () => {
    expect(await waitingFor(r3)).toEqual(["decide", "review_recorded"]);
    expect((await rpc("revision_view", [r3.revision_id, U.stephen])).revision.out_of_date).toBe(false);
  });

  it("after r2 is approved, r3 is labelled out of date and no longer waits for a decision", async () => {
    await rpc("gate1_approve", [r2.revision_id, r2.content_sha256, U.stephen, randomUUID(), null]);
    await expect(rpc("gate1_approve", [r3.revision_id, r3.content_sha256, U.stephen, randomUUID(), null])).rejects.toThrow();
    expect(await waitingFor(r3)).toEqual([]);
    expect((await rpc("revision_view", [r3.revision_id, U.stephen])).revision).toMatchObject({ status: "ready", out_of_date: true });
    expect((await rpc("revision_view", [r2.revision_id, U.stephen])).revision).toMatchObject({ status: "approved", out_of_date: false });
    const p = await rpc("package_view", [pkg, U.stephen]);
    const flags = Object.fromEntries(p.revisions.map((r) => [r.id, r.out_of_date]));
    expect(flags).toEqual({ [r1.revision_id]: false, [r2.revision_id]: false, [r3.revision_id]: true });
  });

  it("a new revision on the current approved one is not out of date and waits as before", async () => {
    const r4 = await rpc<Rev>("create_revision", [pkg, r2.revision_id, content("v4"), U.stephen, randomUUID()]);
    await ready(r4);
    expect(await waitingFor(r4)).toEqual(["decide", "review_recorded"]);
    expect((await rpc("revision_view", [r4.revision_id, U.stephen])).revision.out_of_date).toBe(false);
  });
});

// REC-AUDIT-005 db-gates-1#3, db-delivery-2#2 (0109): "out of date" is the guard's own predicate. With no approved revision, nothing
// is superseded: a revision built on a draft was labelled out of date and left the approver's queue, yet gate1_approve accepted it.
// gate1_approve now calls revision_out_of_date, so the label and the refusal are one derivation (DEC-248 (2)).
describe("with no approved revision, a revision built on a draft is not out of date (db-gates-1#3)", () => {
  it("it is not labelled, it waits for a decision, and Gate 1 approves it", async () => {
    const p = (await rpc("create_package", [project, "Nothing approved yet", U.stephen, randomUUID()])).package_id;
    const d1 = await rpc<Rev>("create_revision", [p, null, content("draft one"), U.stephen, randomUUID()]);
    const d2 = await rpc<Rev>("create_revision", [p, d1.revision_id, content("draft two on one"), U.stephen, randomUUID()]);
    await ready(d2);
    expect((await rpc("revision_view", [d2.revision_id, U.stephen])).revision.out_of_date).toBe(false);
    expect((await rpc("package_view", [p, U.stephen])).revisions.map((r) => r.out_of_date)).toEqual([false, false]);
    expect(await waitingFor(d2)).toEqual(["decide", "review_recorded"]);
    expect((await rpc<{ status: string }>("gate1_approve", [d2.revision_id, d2.content_sha256, U.stephen, randomUUID(), null])).status).toBe("approved");
    // now one is approved, the draft it was built on does not build on it: out of date, and refused by the same function
    expect((await rpc("revision_view", [d1.revision_id, U.stephen])).revision).toMatchObject({ status: "draft", out_of_date: true });
  });
});

// REC-AUDIT-005 db-delivery-2#11 (0109): the reviewer's "review needed" and a member's "readiness blockers" left out-of-date revisions
// in, as the approver's items already did not: a revision that can never pass Gate 1 is not work (spec section 13).
describe("a reviewer's and a member's items leave out-of-date revisions out (db-delivery-2#11)", () => {
  it("after a sibling is approved, the other is no longer listed for a review or for its readiness blockers", async () => {
    const p = (await rpc("create_package", [project, "Siblings", U.stephen, randomUUID()])).package_id;
    const a = await rpc<Rev>("create_revision", [p, null, content("base"), U.stephen, randomUUID()]);
    await ready(a);
    await rpc("gate1_approve", [a.revision_id, a.content_sha256, U.stephen, randomUUID(), null]);
    const contributed = async (r: Rev) => {   // the approver contributed and nobody reviewed: a review is needed (C-11)
      await rpc("declare_contribution", [r.revision_id, U.stephen, "authored", null, U.stephen, randomUUID()]);
      await rpc("mark_ready", [r.revision_id, r.content_sha256, U.stephen, randomUUID()]);
    };
    const b = await rpc<Rev>("create_revision", [p, a.revision_id, content("b"), U.stephen, randomUUID()]);
    const c = await rpc<Rev>("create_revision", [p, a.revision_id, content("c"), U.stephen, randomUUID()]);
    await contributed(b); await contributed(c);
    const d = await rpc<Rev>("create_revision", [p, a.revision_id, content("d"), U.demo, randomUUID()]);   // a draft of demo's with a blocker (no contribution)
    expect(await waitingFor(c, U.demo)).toEqual(["review_needed"]);
    expect(await waitingFor(d, U.demo)).toEqual(["blockers"]);
    await rpc("record_review", [b.revision_id, b.content_sha256, "all of it", "[]", 0, U.demo, randomUUID()]);
    await rpc("gate1_approve", [b.revision_id, b.content_sha256, U.stephen, randomUUID(), null]);
    expect((await rpc("revision_view", [c.revision_id, U.demo])).revision.out_of_date).toBe(true);
    expect(await waitingFor(c, U.demo)).toEqual([]);
    expect((await rpc("revision_view", [d.revision_id, U.demo])).revision.out_of_date).toBe(true);
    expect(await waitingFor(d, U.demo)).toEqual([]);
  });
});
