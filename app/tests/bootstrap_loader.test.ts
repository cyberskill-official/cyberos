// T-READY01-02 deciding evidence, loader part (AC-19 test part; REQ-SRC-07 (4)(5); DEC-208; sdd/plan/ops/bootstrap-loader.md).
// bootstrap_load(bundle, actor, request id), migration 0098, loads a seed bundle (`sdd-seed/1`) once, as S, through the service role:
// original actors and times kept, a provenance row for every row it writes, drafts never approved, a verdict without its evidence
// refused (nothing written), the same bundle again a safe retry, another bundle after a load refused. Isolated synthetic records only.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asRole, open, seed, U, withRollback, type Db } from "./db";
import { PRIVILEGE_CATALOG, NO_CLIENT_ACCESS } from "../supabase/privilege-catalog";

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
  project: { name: "SYNTHETIC seed project", created_at: "2026-10-01T03:00:00Z", created_by: APPROVER, approver: APPROVER, members: [APPROVER, REVIEWER],
    evidence_reviewer: { email: REVIEWER, at: "2026-10-01T04:00:00Z", by: APPROVER, source: "DEC-905" } },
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
        delivery: { title: "SYNTHETIC delivery", commit: "d".repeat(40), manifest_sha256: H("e"), submitter: APPROVER, submitted_at: "2026-10-19T08:00:00Z",
          declarations: [{ human: APPROVER, role: "contributor", agent_label: "coding agent" }] },
        evidence: crit.map((c) => ({ criterion_id: c.id, result: "pass", summary: `SYNTHETIC: ${c.id} passed`, check_ref: "vitest", report_sha256: H("f") })),
        generated_scope: { applies: false, condition: "not_applicable", coverage_version: H("a"), changed_units: ["app/src"] },
        assessments: crit.map((c) => ({ criterion_id: c.id, verdict: "satisfied", rationale: `SYNTHETIC: ${c.id} evidence checked`, at: "2026-10-20T03:00:00Z", source: "DEC-919" })),
        review: { reviewer: REVIEWER, examined: "SYNTHETIC: the delivery manifest and its evidence", at: "2026-10-20T02:00:00Z", source: "DEC-919" } }] },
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

  it("refuses gate verdicts not by the designated approver, and people who are not members (review H1)", async () => {
    const outsiderEmail = (await db.query<{ email: string }>(`select email from users where id = $1`, [U.outsider])).rows[0].email;
    const cases: Array<[string, (b: ReturnType<typeof bundle>) => void]> = [
      ["gate 1 by an outsider", (b) => { b.packages[0].revisions[0].gate1!.actor = outsiderEmail; }],
      ["gate 2 by the reviewer", (b) => { b.packages[0].gate2[0].actor = REVIEWER; }],
      ["approver not a member", (b) => { b.project.members = [REVIEWER]; }],
      ["review by a non-member", (b) => { b.packages[0].revisions[0].reviews[0].reviewer = outsiderEmail; }],
    ];
    for (const [name, cut] of cases) { const b = bundle(); cut(b); await expect(load(b), name).rejects.toThrow(/ERR_UNPROCESSABLE/); }
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("refuses an approval on content that was not ready or had no contribution, and an acceptance with no criteria (review H2)", async () => {
    const noContrib = bundle(); noContrib.packages[0].revisions[0].contributions = []; noContrib.packages[0].revisions[0].reviews = [];
    await expect(load(noContrib)).rejects.toThrow(/not ready: .*no contribution declared/);
    const noCrit = bundle(); (noCrit.packages[0].revisions[0].content as Json).criteria = [];
    await expect(load(noCrit)).rejects.toThrow(/not ready: .*no criteria/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("compares people, not email spellings; a blocking review stops the approval (review M1, M2)", async () => {
    const spaced = bundle(); spaced.packages[0].revisions[0].reviews[0].reviewer = ` ${APPROVER.toUpperCase()} `;
    await expect(load(spaced)).rejects.toThrow(/no review by another member/);
    const blocking = bundle(); (blocking.packages[0].revisions[0].reviews as Json[]).push({ reviewer: REVIEWER, examined: "SYNTHETIC second look", blocking: 2, at: "2026-10-02T05:30:00Z", source: "DEC-903" });
    await expect(load(blocking)).rejects.toThrow(/blocking finding/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("refuses an acceptance of a superseded revision, unknown or failed evidence, and a reviewer who submitted (review M3, M4, M6)", async () => {
    const stale = bundle(); stale.packages[0].gate2[0].revision = 1;
    await expect(load(stale)).rejects.toThrow(/not the current approved one/);
    const extra = bundle(); (extra.packages[0].gate2[0].evidence as Json[]).push({ criterion_id: "AC-X", result: "pass", summary: "SYNTHETIC", check_ref: "x", report_sha256: H("f") });
    await expect(load(extra)).rejects.toThrow(/lacks its evidence/);
    const failed = bundle(); (failed.packages[0].gate2[0].evidence as Json[])[0].result = "fail";
    await expect(load(failed)).rejects.toThrow(/lacks its evidence/);
    const self = bundle(); self.packages[0].gate2[0].delivery.submitter = REVIEWER;
    await expect(load(self)).rejects.toThrow(/lacks its evidence/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("accepts a historical Gate 2 on a revision later superseded; refuses evidence dated after its verdict and a reviewer who was declared (round 2: N1, N2, N3)", async () => {
    const hist = bundle(); const g = hist.packages[0].gate2[0];
    g.revision = 1; g.at = "2026-10-04T08:00:00Z"; g.delivery.submitted_at = "2026-10-03T08:00:00Z"; g.review.at = "2026-10-04T02:00:00Z"; for (const x of g.assessments) x.at = "2026-10-04T03:00:00Z";
    await withRollback(db, async () => { expect(await load(hist)).toMatchObject({ status: "loaded" }); });
    const late1 = bundle(); late1.packages[0].revisions[0].reviews[0].at = "2026-10-02T07:00:00Z";   // after the approval at 06:00
    await expect(load(late1)).rejects.toThrow(/dated by its time/);
    const late2 = bundle(); late2.packages[0].gate2[0].review.at = "2026-10-22T02:00:00Z";        // after the verdict on 10-20
    await expect(load(late2)).rejects.toThrow(/not in that order in time/);
    const early = bundle(); early.packages[0].gate2[0].delivery.submitted_at = "2026-10-04T08:00:00Z";   // before rev 2's approval on 10-05
    await expect(load(early)).rejects.toThrow(/not in that order in time/);
    const skip = bundle(); const revs = skip.packages[0].revisions as Json[];
    revs.splice(1, 0, { ...revs[1], rev: 2, gate1: null, created_at: "2026-10-04T01:00:00Z" }); (revs[2] as Json).rev = 3; skip.packages[0].gate2 = [];
    await expect(load(skip)).rejects.toThrow(/approved over a draft/);
    const declared = bundle(); declared.packages[0].gate2[0].delivery.declarations.push({ human: REVIEWER, role: "contributor", agent_label: "" });
    await expect(load(declared)).rejects.toThrow(/declared contributor/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("PR #427 review: blocking findings counted as record_review does, a missing result refused, recorded assessments by the designated reviewer, a recorded predecessor", async () => {
    const listed = bundle(); (listed.packages[0].revisions[0].reviews[0] as Json).findings = [{ severity: "blocking", text: "SYNTHETIC blocker" }];
    await expect(load(listed)).rejects.toThrow(/blocking finding/);
    const noResult = bundle(); delete ((noResult.packages[0].gate2[0].evidence as Json[])[0] as Json).result;
    await expect(load(noResult)).rejects.toThrow(/lacks its evidence/);
    const noAssess = bundle(); (noAssess.packages[0].gate2[0] as Json).assessments = [];
    await expect(load(noAssess)).rejects.toThrow(/lacks its evidence/);
    const noDesignation = bundle(); delete (noDesignation.project as Json).evidence_reviewer;
    await expect(load(noDesignation)).rejects.toThrow(/lacks its evidence/);
    const future = bundle(); future.packages[0].gate2[0].at = "2099-01-01T00:00:00Z";
    await expect(load(future)).rejects.toThrow(/in the future/);
    // rev 1 approved, rev 2 an abandoned draft, rev 3 built on rev 1 and approved: loads (gate1_approve allows it)
    const pred = bundle(); const revs = pred.packages[0].revisions as Json[];
    revs.splice(1, 0, { ...revs[1], rev: 2, gate1: null, created_at: "2026-10-04T01:00:00Z" }); revs[2] = { ...revs[2], rev: 3, predecessor: 1 }; pred.packages[0].gate2 = [];
    await withRollback(db, async () => { expect(await load(pred)).toMatchObject({ status: "loaded" }); });
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("follow-up review: the reviewer's latest word decides, assessments in time order; reviews and revisions not before their parent", async () => {
    const lastNo = bundle(); const as = lastNo.packages[0].gate2[0].assessments as Json[];
    as.unshift({ criterion_id: "AC-1", verdict: "not_satisfied", rationale: "SYNTHETIC: looked again", at: "2026-10-20T05:00:00Z", source: "DEC-919" });
    await expect(load(lastNo)).rejects.toThrow(/lacks its evidence/);
    const sameTime = bundle(); (sameTime.packages[0].gate2[0].assessments as Json[]).push({ criterion_id: "AC-1", verdict: "satisfied", rationale: "SYNTHETIC: twice", at: "2026-10-20T03:00:00Z", source: "DEC-919" });
    await expect(load(sameTime)).rejects.toThrow(/two assessments of one criterion at one time/);
    const early = bundle(); early.packages[0].revisions[0].reviews[0].at = "2026-10-01T00:00:00Z";
    await expect(load(early)).rejects.toThrow(/before its revision/);
    const revEarly = bundle(); revEarly.packages[0].revisions[0].created_at = "2026-10-01T03:01:00Z";
    await expect(load(revEarly)).rejects.toThrow(/before its package/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("PR #427 lows (0101): two assessments at one instant are one time however written (5750000454)", async () => {
    const spelled = bundle(); (spelled.packages[0].gate2[0].assessments as Json[]).push({ criterion_id: "AC-1", verdict: "satisfied", rationale: "SYNTHETIC: again", at: "2026-10-20 10:00 +07", source: "DEC-919" });
    await expect(load(spelled)).rejects.toThrow(/two assessments of one criterion at one time/);
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("PR #427 L2 (0101): a resolved blocking finding no longer stops the approval, as gate1_approve (0083); an unresolved one still does", async () => {
    const withBlocker = (res?: Json[]) => { const b = bundle(); const rv = b.packages[0].revisions[0].reviews[0] as Json;
      rv.findings = [{ severity: "blocking", text: "SYNTHETIC blocker" }]; if (res) rv.resolutions = res; return b; };
    const res = (o: Json = {}) => ({ seq: 1, by: REVIEWER, at: "2026-10-02T05:30:00Z", resolution: "SYNTHETIC: fixed in the package files", source: "DEC-904", ...o });
    await expect(load(withBlocker())).rejects.toThrow(/DEC-902 has an unresolved blocking finding/);
    await expect(load(withBlocker([res({ at: "2026-10-02T06:30:00Z" })]))).rejects.toThrow(/dated before a resolution/);   // after the approval at 06:00
    await expect(load(withBlocker([res({ at: "2026-10-02T04:00:00Z" })]))).rejects.toThrow(/DEC-904 is dated before its review/);
    await expect(load(withBlocker([res({ at: "2099-01-01T00:00:00Z" })]))).rejects.toThrow(/in the future/);
    await expect(load(withBlocker([res({ seq: 2 })]))).rejects.toThrow(/DEC-904 names no finding/);
    await expect(load(withBlocker([res(), res({ source: "DEC-906" })]))).rejects.toThrow(/resolves finding 1 twice/);
    await expect(load(withBlocker([res({ resolution: " " })]))).rejects.toThrow(/states what resolved/);
    const outsiderEmail = (await db.query<{ email: string }>(`select email from users where id = $1`, [U.outsider])).rows[0].email;
    await expect(load(withBlocker([res({ by: outsiderEmail })]))).rejects.toThrow(/not by the member who raised the finding or the approver/);
    await withRollback(db, async () => {
      expect(await load(withBlocker([res({ by: APPROVER })]))).toMatchObject({ status: "loaded" });
      const x = (await db.query<{ rid: string; actor_id: string; created_at: Date; rev: string; sha: string }>(
        `select x.id as rid, x.actor_id, x.created_at, rv.revision_id as rev, rv.subject_sha256 as sha from review_finding_resolutions x join reviews rv on rv.id = x.review_id`)).rows;
      expect(x).toHaveLength(1); expect(x[0].actor_id).toBe(U.stephen); expect(new Date(x[0].created_at).toISOString()).toBe("2026-10-02T05:30:00.000Z");
      expect((await db.query<{ n: number }>(`select unresolved_blocking_findings($1, $2) as n`, [x[0].rev, x[0].sha])).rows[0].n).toBe(0);
      const p = (await db.query<Json>(`select source_ref, original_actor, original_at from bootstrap_provenance where row_table = 'review_finding_resolutions' and row_id = $1`, [x[0].rid])).rows[0];
      expect(p).toMatchObject({ source_ref: "DEC-904", original_actor: U.stephen }); expect(new Date(p.original_at as string).toISOString()).toBe("2026-10-02T05:30:00.000Z");
      // review 1b M-5 (0227): revision_view gives the id of the resolution, so the revision page shows its provenance line
      const rv = (await db.query<{ r: { reviews: Array<{ items: Array<{ resolution: { id: string } | null }> }> } }>(`select revision_view($1, $2) as r`, [x[0].rev, U.demo])).rows[0].r;
      expect(rv.reviews.flatMap((v) => v.items.flatMap((f) => (f.resolution ? [f.resolution.id] : [])))).toEqual([x[0].rid]);
    });
    // a non-blocking finding may be resolved after the approval, as resolve_review_finding allows (local review low 3)
    const later = withBlocker([res(), res({ seq: 2, at: "2026-10-03T00:00:00Z", source: "DEC-907" })]);
    (later.packages[0].revisions[0].reviews[0] as Json).findings = [{ severity: "blocking", text: "SYNTHETIC blocker" }, { severity: "non_blocking", text: "SYNTHETIC nit" }];
    await withRollback(db, async () => { expect(await load(later)).toMatchObject({ status: "loaded" }); expect(await count("review_finding_resolutions")).toBe(2); });
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("PR #427 L3 (0101): a member and the approver carry the time they joined, not before the project; nobody acts before it", async () => {
    const joined = (reviewerFrom: string, approverFrom?: string) => { const b = bundle() as Json & ReturnType<typeof bundle>;
      (b.project as Json).members = [APPROVER, { email: REVIEWER, from: reviewerFrom, source: "PRG-950" }];
      if (approverFrom) (b.project as Json).approver = { email: APPROVER, from: approverFrom }; return b; };
    await expect(load(joined("2026-10-01T02:00:00Z"))).rejects.toThrow(/joined before the project was created/);
    await expect(load(joined("2099-01-01T00:00:00Z"))).rejects.toThrow(/in the future/);
    await expect(load(joined("2026-10-03T00:00:00Z"))).rejects.toThrow(/evidence_reviewer is designated before joining/);   // designated 10-01
    const acted = joined("2026-10-03T00:00:00Z"); acted.project.evidence_reviewer.at = "2026-10-03T00:00:00Z";
    await expect(load(acted)).rejects.toThrow(/DEC-901 is dated before its actor joined the project/);   // reviewed on 10-02
    const apprEarly = joined("2026-10-01T03:30:00Z", "2026-10-01T03:02:00Z"); (apprEarly.project as Json).members = [{ email: APPROVER, from: "2026-10-01T03:04:00Z" }, REVIEWER];
    await expect(load(apprEarly)).rejects.toThrow(/approver .* is assigned before joining the project/);
    // S designates the evidence reviewer as org admin: that row is not held to S's own membership time (local review low 4)
    const sLater = joined("2026-10-01T03:30:00Z", "2026-10-01T04:30:00Z"); sLater.project.created_by = REVIEWER; sLater.packages[0].created_by = REVIEWER;
    (sLater.project as Json).members = [{ email: APPROVER, from: "2026-10-01T04:30:00Z" }, REVIEWER];
    await withRollback(db, async () => { expect(await load(sLater)).toMatchObject({ status: "loaded" }); });
    await expect(load(joined("2026-10-01T03:30:00Z", "2026-09-30T00:00:00Z"))).rejects.toThrow(/approver .* before the project was created/);
    await expect(load(joined("2026-10-01T03:30:00Z", "2026-10-03T00:00:00Z"))).rejects.toThrow(/DEC-902 is dated before its approver was assigned/);
    await withRollback(db, async () => {
      expect(await load(joined("2026-10-01T03:30:00Z", "2026-10-01T03:02:00Z"))).toMatchObject({ status: "loaded" });
      const m = (await db.query<{ id: string; effective_from: Date }>(`select id, effective_from from memberships where user_id = $1 and project_id = (select id from projects where name = 'SYNTHETIC seed project')`, [U.demo])).rows[0];
      expect(new Date(m.effective_from).toISOString()).toBe("2026-10-01T03:30:00.000Z");
      const p = (await db.query<Json>(`select source_ref, original_at from bootstrap_provenance where row_table = 'memberships' and row_id = $1`, [m.id])).rows[0];
      expect(p.source_ref).toBe("PRG-950"); expect(new Date(p.original_at as string).toISOString()).toBe("2026-10-01T03:30:00.000Z");
      const a = (await db.query<{ effective_from: Date }>(`select effective_from from approver_assignments where project_id = (select id from projects where name = 'SYNTHETIC seed project')`)).rows[0];
      expect(new Date(a.effective_from).toISOString()).toBe("2026-10-01T03:02:00.000Z");
      // the default: a member listed by email alone joined when the project was created
      const own = (await db.query<{ effective_from: Date }>(`select effective_from from memberships where user_id = $1 and project_id = (select id from projects where name = 'SYNTHETIC seed project')`, [U.stephen])).rows[0];
      expect(new Date(own.effective_from).toISOString()).toBe("2026-10-01T03:00:00.000Z");
    });
    expect(await count("bootstrap_loads")).toBe(0);
  });

  it("reads times as ISO 8601 with an offset, the same whatever the session's time zone (review M7)", async () => {
    for (const t of ["now", "infinity", "2026-10-02 06:00", "2026-10-02T24:00:00Z", "2026-10-02T06:00:00+99"]) {
      const b = bundle(); b.packages[0].revisions[0].gate1!.at = t;
      await expect(load(b), t).rejects.toThrow(/ISO 8601/);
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
    const tables = ["projects", "memberships", "approver_assignments", "packages", "package_revisions", "contributions", "reviews", "decisions",
      "deliveries", "submissions", "submission_declarations", "submission_reviews", "evidence_items", "assessments", "progress_reports", "evidence_reviewer_designations"];
    const union = tables.map((t) => t === "projects" ? `select 'projects' t, id from projects where id = $1` : `select '${t}' t, id from ${t} where project_id = $1`).join(" union all ");
    const missing = await count(`(${union}) x where not exists (select 1 from bootstrap_provenance p where p.row_table = x.t and p.row_id = x.id)`, [pid]);
    expect(missing).toBe(0);
    const sub = (await db.query<{ id: string }>(`select submission_id as id from decisions where project_id = $1 and gate = 2`, [pid])).rows[0].id;
    expect((await db.query<{ r: unknown[] }>(`select acceptance_blockers_unscoped($1) as r`, [sub])).rows[0].r).toEqual([]);
    // REC-AUDIT-005 H2: the loaded acceptance names the delivered version it accepts, as gate2_accept writes it, so every reader
    // that compares the decision with the submission agrees it is accepted (the trace, a task bundle), not only the delivery page
    const acc = (await db.query<{ decided: string; delivered: string; revision: string }>(
      `select d.subject_sha256 as decided, s.content_sha256 as delivered, s.revision_sha256 as revision from decisions d join submissions s on s.id = d.submission_id where d.project_id = $1 and d.gate = 2`, [pid])).rows[0];
    expect(acc.decided).toBe(acc.delivered); expect(acc.delivered).not.toBe(acc.revision);
    expect((await db.query<{ r: Json }>(`select trace_submission($1, $2, '[]'::jsonb, '[]'::jsonb) as r`, [sub, acc.revision])).rows[0].r).toMatchObject({ accepted: true });
    const p = (await db.query<Json>(`select source_ref, original_actor, original_at, loaded_by from bootstrap_provenance where source_ref = 'DEC-911'`)).rows[0];
    expect(p).toMatchObject({ source_ref: "DEC-911", original_actor: U.stephen, loaded_by: U.stephen });
    expect(new Date(p.original_at as string).toISOString()).toBe("2026-10-05T06:00:00.000Z");
  });

  // REC-AUDIT-005 db-gates-1#0 (0109): the loader writes packages and no authorization row; such a package is active, the state
  // create_package writes, for every reader (it read as nothing: an empty "Authorization:", a Resume button, a paused handoff panel)
  it("a loaded package, which has no authorization row, reads as active", async () => {
    const pkgs = (await db.query<{ id: string }>(`select p.id from packages p join projects j on j.id = p.project_id where j.name = 'SYNTHETIC seed project'`)).rows;
    expect(pkgs.length).toBeGreaterThan(0);
    for (const { id } of pkgs) {
      expect(await count("authorizations where package_id = $1", [id])).toBe(0);
      expect((await db.query<{ r: Json }>(`select package_view($1, $2) as r`, [id, U.stephen])).rows[0].r).toMatchObject({ authorization: "active" });
    }
  });

  // REC-AUDIT-005 db-delivery-1#0 (0109): a Gate 2 decision a load wrote before 0102 keeps the revision's digest (decisions are
  // immutable); the trace reads it as accepted, as the delivery page, releases and handoffs do (verdict accept, one predicate)
  it("an acceptance an earlier load wrote with the revision's digest still reads accepted in the trace", async () => {
    const d = (await db.query<{ id: string; sub: string; revision: string }>(`select d.id, d.submission_id as sub, s.revision_sha256 as revision from decisions d
      join submissions s on s.id = d.submission_id join projects j on j.id = d.project_id where j.name = 'SYNTHETIC seed project' and d.gate = 2`)).rows[0];
    await withRollback(db, async () => {
      await db.exec(`alter table decisions disable trigger decisions_immutable`);
      await db.query(`update decisions set subject_sha256 = $1 where id = $2`, [d.revision, d.id]);   // the row as a pre-0102 load wrote it
      await db.exec(`alter table decisions enable trigger decisions_immutable`);
      expect((await db.query<{ r: Json }>(`select trace_submission($1, $2, '[]'::jsonb, '[]'::jsonb) as r`, [d.sub, d.revision])).rows[0].r).toMatchObject({ accepted: true });
    });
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

  it("pr427-provenance-rest (0226): one read gives the provenance of many rows; the reader rule and the shape check of the single read", async () => {
    const pid = (await db.query<{ id: string }>(`select id from projects where name = 'SYNTHETIC seed project'`)).rows[0].id;
    const d = (await db.query<{ id: string }>(`select id from decisions where project_id = $1 and gate = 2`, [pid])).rows[0].id;
    const sub = (await db.query<{ id: string }>(`select s.id from submissions s where s.project_id = $1 limit 1`, [pid])).rows[0].id;
    const many = async (rows: unknown, who: string) => (await db.query<{ r: Record<string, Json> }>(`select bootstrap_provenances_of($1, $2::jsonb, $3) as r`, [pid, JSON.stringify(rows), who])).rows[0].r;
    const r = await many([{ table: "decisions", id: d }, { table: "submissions", id: sub }, { table: "decisions", id: randomUUID() }], U.demo);
    expect(Object.keys(r).sort()).toEqual([d, sub].sort());
    for (const [t, id] of [["decisions", d], ["submissions", sub]] as const)
      expect(r[id]).toEqual((await db.query<{ r: Json }>(`select bootstrap_provenance_of($1, $2, $3, $4) as r`, [pid, t, id, U.demo])).rows[0].r);
    expect(await many([{ table: "submissions", id: d }], U.demo)).toEqual({});   // the table must match too
    expect(await many([{ table: "decisions", id: d }], U.outsider)).toEqual({});
    for (const bad of [{}, [{ table: "decisions" }], [{ table: 1, id: d }], Array.from({ length: 501 }, () => ({ table: "decisions", id: d }))])
      await expect(many(bad, U.demo)).rejects.toThrow(/\[sdd:input_shape\]/);
    const page = readFileSync(join(__dirname, "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "revisions", "[revisionId]", "page.tsx"), "utf8");
    expect(page).toContain(`...v.reviews.map((r) => ["reviews", r.id] as const), ...resolutions.map((x) => ["review_finding_resolutions", x.id] as const),`);
    expect(page).toContain(`...v.contributions.map((c) => ["contributions", c.id] as const)`);
    expect(page).toContain("<Provenance p={x.p} />");
    expect(page).not.toContain("loadProvenance(projectId");
  });

  it("PR #427 L4 (0101): the delivery page and the progress list show provenance per submission, evidence item, assessment and progress report", async () => {
    const pid = (await db.query<{ id: string }>(`select id from projects where name = 'SYNTHETIC seed project'`)).rows[0].id;
    const del = (await db.query<{ id: string; package_id: string }>(`select id, package_id from deliveries where project_id = $1`, [pid])).rows[0];
    const v = (await db.query<{ r: { submissions: Array<{ id: string; evidence: Array<{ id: string }>; assessments: Array<{ id: string }> }> } }>(`select delivery_view($1, $2) as r`, [del.id, U.demo])).rows[0].r;
    const prov = async (t: string, id: string) => (await db.query<{ r: Json | null }>(`select bootstrap_provenance_of($1, $2, $3, $4) as r`, [pid, t, id, U.demo])).rows[0].r;
    const s = v.submissions[0];
    expect(await prov("submissions", s.id)).toMatchObject({ source_ref: "DEC-920", original_actor: APPROVER });
    expect(s.evidence).toHaveLength(2); for (const e of s.evidence) expect(await prov("evidence_items", e.id)).toMatchObject({ source_ref: "DEC-920" });
    expect(s.assessments).toHaveLength(2); for (const a of s.assessments) expect(await prov("assessments", a.id)).toMatchObject({ source_ref: "DEC-919", original_actor: REVIEWER });
    const pv = (await db.query<{ r: { progress: Array<{ id: string }> } }>(`select package_view($1, $2) as r`, [del.package_id, U.demo])).rows[0].r;
    expect(pv.progress).toHaveLength(1); expect(await prov("progress_reports", pv.progress[0].id)).toMatchObject({ source_ref: "PRG-930" });
    // pr427-provenance-rest: the revision's declared contributions and its reviews
    const rev = (await db.query<{ id: string }>(`select r.id from package_revisions r join bootstrap_provenance p on p.row_table = 'reviews' join reviews x on x.id = p.row_id and x.revision_id = r.id where r.project_id = $1 limit 1`, [pid])).rows[0].id;
    const rv = (await db.query<{ r: { contributions: Array<{ id: string }>; reviews: Array<{ id: string }> } }>(`select revision_view($1, $2) as r`, [rev, U.demo])).rows[0].r;
    expect(rv.reviews.length).toBeGreaterThan(0); for (const x of rv.reviews) expect(await prov("reviews", x.id)).toMatchObject({ source_ref: expect.any(String) });
    expect(rv.contributions.length).toBeGreaterThan(0); for (const x of rv.contributions) expect(await prov("contributions", x.id)).toMatchObject({ source_ref: expect.any(String) });
    // the pages ask for exactly these rows and render them with Provenance (src/ui/Provenance.tsx)
    const page = (...p: string[]) => readFileSync(join(__dirname, "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", ...p), "utf8");
    const delivery = page("deliveries", "[deliveryId]", "page.tsx");
    expect(delivery).toContain(`["submissions", s.id] as const, ...s.evidence.map((e) => ["evidence_items", e.id] as const), ...s.assessments.map((a) => ["assessments", a.id] as const)`);
    expect(delivery).toContain("loadProvenances(projectId, ");   // one read for the page (pr427-provenance-rest, 0226)
    expect(delivery).not.toContain("loadProvenance(projectId");
    for (const x of ["provOf(s.id)", "provOf(e.id)", "provOf(a.id)"]) expect(delivery).toContain(`<Provenance p={${x}} />`);
    const revision = page("revisions", "[revisionId]", "page.tsx");
    // the labels of N2 on the lines of D2's one read (merge of v0.36): a line for each decision, declared contribution, review and resolution
    for (const x of ["...v.decisions.map((d) => [d.id, `", "...v.contributions.map((x) => [x.id, `Contribution declared by ", "...v.reviews.map((x) => [x.id, `Review of ",
      "...resolutions.map((x) => [x.id, `Resolution of finding ", ".map(([id, label]) => ({ id, label, p: provs.get(id) ?? null }))", "<Provenance p={x.p} />"]) expect(revision).toContain(x);
    const pkg = page("page.tsx");
    // review 1b M-5: one read for the progress reports
    expect(pkg).toContain(`loadProvenances(projectId, v.progress.map((p) => ["progress_reports", p.id] as const))`); expect(pkg).toContain("<Provenance p={progressProv[i]} />");
    expect(pkg).not.toContain("loadProvenance(projectId");
    // review 1b M-5 (0227): delivery_view gives the ids of the declarations and the reviews, and the page shows their lines
    const decl = (await db.query<{ id: string }>(`select d.id from submission_declarations d where d.submission_id = $1`, [s.id])).rows.map((x) => x.id).sort();
    expect((s as unknown as { declarations: Array<{ id: string }> }).declarations.map((d) => d.id).sort()).toEqual(decl);
    for (const id of decl) expect(await prov("submission_declarations", id)).toMatchObject({ source_ref: "DEC-920" });
    const revs = (await db.query<{ id: string }>(`select id from submission_reviews where submission_id = $1`, [s.id])).rows.map((x) => x.id).sort();
    expect((s as unknown as { reviews: Array<{ id: string }> }).reviews.map((r) => r.id).sort()).toEqual(revs);
    for (const id of revs) expect(await prov("submission_reviews", id)).not.toBeNull();
    expect(delivery).toContain(`...s.declarations.map((d) => ["submission_declarations", d.id] as const), ...s.reviews.map((r) => ["submission_reviews", r.id] as const)`);
    for (const x of ["provOf(d.id)", "provOf(r.id)"]) expect(delivery).toContain(`<Provenance p={${x}} />`);
  });
});
