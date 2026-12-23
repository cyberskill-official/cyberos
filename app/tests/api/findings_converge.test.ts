// T-PILOT01-03 (AC-50; REQ-J03-06, REQ-J03-07; migration 0083): findings recorded with a Gate 1 review are shown with that review;
// a blocking finding is resolved by its raiser or the approver (resolution, actor, time recorded), anyone else is refused; Gate 1 is
// blocked only by unresolved blocking findings; Gate 1 and Gate 2 decisions carry a one-line rationale, stored and shown.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { POST as reviewPost } from "@/app/api/v1/revisions/[revisionId]/reviews/route";
import { POST as approvePost } from "@/app/api/v1/revisions/[revisionId]/approve/route";
import { POST as resolvePost } from "@/app/api/v1/reviews/[reviewId]/findings/[seq]/resolutions/route";
import { POST as acceptPost } from "@/app/api/v1/submissions/[submissionId]/accept/route";

const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000008";    // a member who reviews (the raiser) and is the evidence reviewer
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
type Row = Record<string, string>; let q: (fn: string, args: unknown[]) => Promise<Row>; let pkg: string; let first: string;
const content = (n: string) => JSON.stringify({ spec_set: { n }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: {}, tasks: [{ id: "T", criteria: ["AC-50"] }],
  criteria: [{ id: "AC-50", text: "findings converge", check: "vitest" }] });
const readyRev = async (n: string, pred: string | null = null) => {
  const r = await q("create_revision", [pkg, pred, content(n), U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  return r as { revision_id: string; content_sha256: string };
};
beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn: string, args: unknown[]) => (await db.query<{ r: Row }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'raiser@example.test', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
});

describe("AC-50 findings that converge, and rationale", () => {
  it("a blocking review finding blocks Gate 1 until its raiser or the approver resolves it; anyone else is refused; the resolution and the rationale are shown", async () => {
    const r = await readyRev("a"); first = r.revision_id;
    as(R);
    const rv = await res(reviewPost(req("POST", { subjectSha256: r.content_sha256, examined: "spec and tasks", blocking: 1, requestId: rid(),
      findings: [{ severity: "blocking", text: "AC-50 has no negative case" }, { severity: "non_blocking", text: "typo in the plan" }] }), ctx({ revisionId: r.revision_id })));
    expect(rv.status).toBe(201);
    const reviewId = rv.body.review_id;
    const approve = (b: Record<string, unknown> = {}) => res(approvePost(req("POST", { subjectSha256: r.content_sha256, requestId: rid(), rationale: "criteria testable", ...b }), ctx({ revisionId: r.revision_id })));
    as(U.stephen);
    const blocked = await approve();
    expect(blocked.status).toBe(422); expect(blocked.body.message).toMatch(/unresolved blocking finding/);
    const page = async () => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: r.revision_id }) }));
    let html = await page();
    expect(html).toContain("AC-50 has no negative case"); expect(html).toContain("typo in the plan");   // shown with the review
    expect(html).toMatch(/<input[^>]*aria-label="resolution of finding 1 in the review by raiser@example.test"/);
    expect(html).toMatch(/<input[^>]*aria-label="Gate 1 rationale \(one line\)"/);
    const resolve = (b: Record<string, unknown> = {}, seq = "1") => res(resolvePost(req("POST", { resolution: "negative case added in revision notes", requestId: rid(), ...b }), ctx({ reviewId, seq })));
    as(U.demo); expect((await resolve()).status).toBe(403);         // a member, neither the raiser nor the approver
    as(U.outsider); expect((await resolve()).status).toBe(404);
    as(null); expect((await resolve()).status).toBe(401);
    as(R);
    expect((await resolve({ resolution: " " })).status).toBe(422);
    expect((await resolve({}, "9")).status).toBe(404);
    expect((await resolve()).status).toBe(201);                       // the raiser
    expect((await resolve()).status).toBe(422);                       // already resolved; a resolution is never changed
    as(U.stephen);
    expect((await approve({ rationale: "two\nlines" })).status).toBe(422);
    const ok = await approve(); expect(ok.status).toBe(200);         // the non-blocking finding does not block
    as(U.demo); html = await page();
    expect(html).toMatch(/resolved by raiser@example\.test[^<]*: negative case added in revision notes/);
    expect(html).toContain("criteria testable");
  });

  it("the approver resolves a blocking finding stated by count only; Gate 2 records and shows its rationale", async () => {
    const r = await readyRev("b", first);   // builds on the approved revision a
    const rv = await q("record_review", [r.revision_id, r.content_sha256, "all", "[]", 1, R, rid()]);
    as(U.stephen);
    const approve = () => res(approvePost(req("POST", { subjectSha256: r.content_sha256, requestId: rid() }), ctx({ revisionId: r.revision_id })));
    expect((await approve()).status).toBe(422);
    expect((await res(resolvePost(req("POST", { resolution: "discussed, not a defect", requestId: rid() }), ctx({ reviewId: rv.review_id, seq: "1" })))).status).toBe(201);
    expect((await approve()).status).toBe(200);
    await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
    const s = await q("submit_delivery", [pkg, null, "D", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
      JSON.stringify([{ criterion_id: "AC-50", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
    await q("record_assessment", [s.submission_id, s.content_sha256, "AC-50", "satisfied", "ok", R, rid()]);
    const gs = { applies: false, changedUnits: ["app/x.ts"], coverageVersion: (await q("coverage_inventory_version", [state.project])) as unknown as string };
    const accept = (rationale: string) => res(acceptPost(req("POST", { submissionSha256: s.content_sha256, requestId: rid(), generatedScope: gs, rationale }), ctx({ submissionId: s.submission_id })));
    expect((await accept("a\nb")).status).toBe(422);
    expect((await accept("evidence matches the criterion")).status).toBe(200);
    const html = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: s.delivery_id }) }));
    expect(html).toContain("evidence matches the criterion");
  });
});

describe("pr315 lows: old reviews and the resolution lock order", () => {
  it("L2: a review listing a blocking-severity finding with blocking_count 0 (recorded before 0083) does not block Gate 1, as before", async () => {
    const p2 = (await q("create_package", [state.project, "P-old", U.stephen, rid()])).package_id;
    const r = await q("create_revision", [p2, null, content("old"), U.demo, rid()]);
    await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    const db = state.db!;
    const rv = (await db.query<{ id: string }>(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined)
      values ($1, $2, $3, $4, $5, 0, 'all') returning id`, [r.revision_id, state.project, R, r.content_sha256, JSON.stringify([{ severity: "blocking", text: "old" }])])).rows[0].id;
    expect((await db.query<{ severity: string }>(`select severity from review_findings_of($1)`, [rv])).rows).toEqual([{ severity: "non_blocking" }]);
    expect((await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid()])).status).toBe("approved");
  });

  it("L3: resolve_review_finding takes the project lock, then the package lock, and checks membership and authority under them", async () => {
    const s = (await state.db!.query<{ s: string }>(`select prosrc as s from pg_proc where proname = 'resolve_review_finding'`)).rows[0].s;
    const project = s.search(/from projects where id = rv\.project_id for no key update/);
    const pkgLock = s.search(/from packages where id = v_package for share/);
    expect(project).toBeGreaterThanOrEqual(0);
    expect(pkgLock).toBeGreaterThan(project);
    // re-checked under the lock: membership and authority come from finding_resolver_refusals (0227, blocking-count-reader)
    expect(s.slice(pkgLock).search(/v_why := finding_resolver_refusals\(rv\.project_id, rv\.reviewer_id, p_actor\)/)).toBeGreaterThan(0);
    const rule = (await state.db!.query<{ s: string }>(`select prosrc as s from pg_proc where proname = 'finding_resolver_refusals'`)).rows[0].s;
    expect(rule).toContain("is_current_member(p_project, p_actor)");
    expect(s.slice(0, pkgLock).search(/is_current_approver/)).toBe(-1);                                     // authority only under the lock
  });
});
