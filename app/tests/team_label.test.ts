// T-TEAM01-03 deciding evidence, plan §6 rows TEAM-04 (storage at Gate 1) and 80 (the column) (spec REQ-TEAM-06, AC-TEAM-04, AC-80;
// ADR-013 point 6; migration 0124): every Gate 1 verdict stores its label in the verdict's insert (never null): the case, the people
// counted, the setting, the independent review (one person), assessed_by empty at Gate 1, reviewed_by the reviewers counted (two
// people, when a review was recorded); the column's check refuses any other shape; bootstrap_load leaves it null.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, U, withRollback, type Db } from "./db";
import { TEAM_LABEL_FIELDS } from "@/domain/team";
import { teamFixtures } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });

describe("the label stored at Gate 1, per case (AC-TEAM-04)", () => {
  it("one person: the independent review; two people: the reviewer; full separation: the counted people, nothing else", async () => {
    const [A, B, C] = [await t.person(), await t.person(), await t.person()];
    const solo = await t.project(A);
    const r1 = await t.revision(solo.pkg, A);
    const ir = await t.independentReview(solo.project, r1, A);
    const pair = await t.project(A, [B]);
    const r2 = await t.revision(pair.pkg, A);
    await t.review(r2, B);
    const three = await t.project(A, [B, C]);
    const r3 = await t.revision(three.pkg, A);
    await t.review(r3, C);
    const labels = [await t.label((await t.approve(r1, A)).decision_id), await t.label((await t.approve(r2, A)).decision_id), await t.label((await t.approve(r3, A)).decision_id)];
    expect(labels).toEqual([
      { case: "one", counted: [A], full_separation_required: false, independent_review_id: ir, assessed_by: [], reviewed_by: [] },
      { case: "two", counted: t.sorted([A, B]), full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [B] },
      { case: "full", counted: t.sorted([A, B, C]), full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [] }]);
    for (const l of labels) expect(Object.keys(l!)).toEqual(expect.arrayContaining([...TEAM_LABEL_FIELDS]));
  });
  it("a gate never writes null: every Gate 1 verdict recorded through gate1_approve carries a label", async () => {
    const [A, B, C] = [await t.person(), await t.person(), await t.person()];
    const { pkg } = await t.project(A, [B, C]);
    await t.approve(await t.revision(pkg, B), A);
    expect((await t.one<{ n: number }>(`select count(*)::int as n from decisions where gate = 1 and team_label is null`)).n).toBe(0);
  });
});

describe("the column's check (AC-80)", () => {
  const good = { case: "one", counted: [U.stephen], full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [] };
  const bad: Array<[string, unknown]> = [
    ["not an object", ["one"]], ["a missing key", (({ reviewed_by: _r, ...rest }) => rest)(good)], ["an extra key", { ...good, note: "x" }],
    ["an unknown case", { ...good, case: "three" }], ["counted not an array", { ...good, counted: U.stephen }], ["counted holding a non-id", { ...good, counted: ["someone"] }],
    ["counted holding a number", { ...good, counted: [1] }], ["the setting as text", { ...good, full_separation_required: "false" }],
    ["a review id that is not an id", { ...good, independent_review_id: "review" }], ["assessed_by not an array", { ...good, assessed_by: null }],
    ["reviewed_by holding a non-id", { ...good, reviewed_by: ["Ann"] }]];
  it("is added NOT VALID and is `team_label is null or (shape)`", async () => {
    const c = await t.one<{ v: boolean; d: string }>(`select convalidated as v, pg_get_constraintdef(oid) as d from pg_constraint where conname = 'decisions_team_label_shape'`);
    expect(c.v).toBe(false);
    expect(c.d).toMatch(/^CHECK \(\(\(team_label IS NULL\) OR /);
  });
  it("refuses every other shape on a direct insert; accepts the declared shape and null (each in a rolled-back transaction)", async () => {
    const A = await t.person();
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    const insert = (label: unknown) => db.query(`insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, team_label)
      values ($1, $2, $3, 1, 'approve', $4, $5, $6, $7::jsonb)`, [project, pkg, rev.id, rev.sha, A, randomUUID(), label === null ? null : JSON.stringify(label)]);
    for (const [what, label] of bad)
      await withRollback(db, async () => { await expect(insert(label), what).rejects.toThrow(/decisions_team_label_shape/); });
    for (const label of [good, null, { ...good, case: "two", counted: [A, U.stephen], independent_review_id: randomUUID(), reviewed_by: [U.stephen], assessed_by: [A] }])
      await withRollback(db, async () => { await expect(insert(label)).resolves.toBeDefined(); });
  });
});

describe("bootstrap_load leaves the label null (ADR-013 point 6)", () => {
  it("its inserts into decisions name their columns, team_label not among them, and the column has no default", async () => {
    const snapshot = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
    const body = snapshot.slice(snapshot.indexOf("FUNCTION public.bootstrap_load("), snapshot.indexOf("$function$;", snapshot.indexOf("FUNCTION public.bootstrap_load(")));
    const inserts = [...body.matchAll(/insert into decisions\s*(\([^)]*\))?/g)];
    expect(inserts.length).toBeGreaterThanOrEqual(2);   // its Gate 1 and Gate 2 verdicts
    for (const m of inserts) {
      expect(m[1], m[0]).toBeDefined();
      expect(m[1]).not.toMatch(/team_label/);
    }
    expect(await t.one(`select column_default as d from information_schema.columns where table_name = 'decisions' and column_name = 'team_label'`)).toEqual({ d: null });
  });
});
