// db1-10-views-flag (DEC-416 DB1-10 A; REQ-TEAM-05, AC-81; ADR-013 point 5; plan row 81): independent_review_ok is the one function
// that says which independent review counts. The gate, the label, the two views, the trace, the export and the screens give its
// answer, also after a new member, a removed report, a new approver, changed content and a decision. Synthetic data only.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { teamFixtures } from "../team-fixtures";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), notFound: () => { throw new Error("not found"); } }));
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { IndependentReviewList } from "@/ui/IndependentReviewForm";
import { TraceView } from "@/ui/TraceView";
import { needsOtherReview, reviewCounts } from "@/ui/verdict";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const t = teamFixtures(() => state.db!);
const q = (s: string, p: unknown[] = []) => state.db!.query(s, p);
type Rows = Array<{ id: string; counts: boolean }>;
const counted = (rows: Rows) => { for (const r of rows) expect(typeof r.counts).toBe("boolean"); return rows.filter((r) => r.counts).map((r) => r.id); };
const gateReads = async (kind: "revision" | "delivery", s: { id: string; sha: string }) =>
  (await q(`select independent_review_ok($1, $2, $3) as id`, [kind, s.id, s.sha])).rows.map((r) => (r as { id: string | null }).id).filter(Boolean);
/** The counted reviews of a revision, by the function that the gate reads, by the view and by the trace: always one answer. */
async function ofRevision(rev: { id: string; sha: string }, actor: string) {
  const all = [await gateReads("revision", rev), counted((await t.rpc("revision_view", [rev.id, actor])).independent_reviews), counted((await t.rpc("trace_revision", [rev.id, actor])).independent_reviews)];
  expect(all[1]).toEqual(all[0]); expect(all[2]).toEqual(all[0]);
  return all[0];
}
/** The same for a delivery version. */
async function ofDelivery(rev: { id: string }, sub: { id: string; sha: string; delivery: string }, actor: string) {
  const v = (await t.rpc("delivery_view", [sub.delivery, actor])).submissions.find((s: { id: string }) => s.id === sub.id);
  const tr = (await t.rpc("trace_revision", [rev.id, actor])).deliveries.flatMap((d: { submissions: Array<{ id: string }> }) => d.submissions).find((s: { id: string }) => s.id === sub.id);
  const all = [await gateReads("delivery", sub), counted(v.independent_reviews), counted(tr.independent_reviews)];
  expect(all[1]).toEqual(all[0]); expect(all[2]).toEqual(all[0]);
  return all[0];
}
const join = (project: string, user: string) => q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, user, U.stephen]);
const dropReport = (project: string, review: string) =>
  q(`update object_bindings set tombstoned_at = now() where project_id = $1 and sha256 = (select report_sha256 from independent_reviews where id = $2)`, [project, review]);
const marks = (html: string) => [...html.matchAll(/data-independent-review="([^"]+)"[\s\S]*?data-review-counts="(true|false)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2] === "true", m[3]]);

beforeAll(async () => { await boot(); });

describe("one answer to whether an independent review counts (AC-81)", () => {
  it("a revision: the newest counts; a removed report gives the older one; a second member ends the count, and the gate then refuses", async () => {
    const A = await t.person("Ann Lee"); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
    expect(await ofRevision(rev, A)).toEqual([]);
    const first = await t.independentReview(project, rev, A); const second = await t.independentReview(project, rev, A, "Reviewer Bot 2.2");
    expect(await ofRevision(rev, A)).toEqual([second]);
    await dropReport(project, second);
    expect(await ofRevision(rev, A)).toEqual([first]);
    await join(project, await t.person("Bo Kim"));
    expect(await ofRevision(rev, A)).toEqual([]);
    await expect(t.approve(rev, A)).rejects.toThrow();
  });
  it("a review that names the approver of now does not count", async () => {
    const A = await t.person("Ann Lee"); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
    const ir = await t.independentReview(project, rev, A, "Cleo Park of Example");
    expect(await ofRevision(rev, A)).toEqual([ir]);
    await q(`update users set display_name = 'Cleo Park' where id = $1`, [A]);
    expect(await ofRevision(rev, A)).toEqual([]);
  });
  it("a decided revision and a decided delivery version keep the review that the label names, after a new review, a removed report and a new member", async () => {
    const A = await t.person("Ann Lee"); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A); const named = await t.independentReview(project, rev, A, "Reviewer Bot 2.2");
    const d1 = await t.approve(rev, A);
    expect((await t.label(d1.decision_id))!.independent_review_id).toBe(named);
    const sub = await t.submit(pkg, rev, A); await t.assess(sub, A);
    expect(await ofDelivery(rev, sub, A)).toEqual([]);
    const old = await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery"); const irSub = await t.independentReview(project, sub, A, "Reviewer Bot 2.2", "delivery");
    expect(await ofDelivery(rev, sub, A)).toEqual([irSub]);
    const d2 = await t.accept(sub, A);
    expect((await t.label(d2.decision_id))!.independent_review_id).toBe(irSub);
    await t.independentReview(project, rev, A, "Reviewer Bot 2.3"); await t.independentReview(project, sub, A, "Reviewer Bot 2.3", "delivery");
    for (const r of [named, irSub]) await dropReport(project, r);
    await join(project, await t.person("Bo Kim"));
    expect(await ofRevision(rev, A)).toEqual([named]);
    expect(await ofDelivery(rev, sub, A)).toEqual([irSub]);
    expect(await gateReads("revision", { id: rev.id, sha: "c".repeat(64) })).toEqual([]);
    // the screens give the same answer in words
    as(A);
    const p = { projectId: project, packageId: pkg };
    const onRevision = marks(renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ ...p, revisionId: rev.id }) }) as ReactElement));
    expect(onRevision).toHaveLength(3);
    expect(onRevision.filter(([, c]) => c)).toEqual([[named, true, reviewCounts(true)]]);
    const html = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ ...p, deliveryId: sub.delivery }) }) as ReactElement);
    expect(marks(html).filter(([, c]) => c)).toEqual([[irSub, true, reviewCounts(true)]]);
    expect(marks(html)).toContainEqual([old, false, reviewCounts(false)]);
    // the section speaks of the recorded decision, not of the gate now (review of 02a059036, L-2)
    expect(html).toContain("The decision on this subject is recorded. The list says which review that decision counted.");
    for (const now of ["More than one person is counted", "One person is counted for this package, so", "requires full separation"]) expect(html).not.toContain(now);
  });
  it("an undecided subject whose package needs another member's review: the section gives the true reason, two people or the setting (L-1)", async () => {
    const A = await t.person("Ann Lee"); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A); await t.independentReview(project, rev, A);
    const done = await t.project(A); const base = await t.revision(done.pkg, A); await t.independentReview(done.project, base, A); await t.approve(base, A);
    const sub = await t.submit(done.pkg, base, A); await t.independentReview(done.project, sub, A, "Reviewer Bot 2.1", "delivery");
    as(A);
    const pages = async () => [renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: project, packageId: pkg, revisionId: rev.id }) }) as ReactElement),
      renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: done.project, packageId: done.pkg, deliveryId: sub.delivery }) }) as ReactElement)];
    const one = "One person is counted for this package, so"; const two = "More than one person is counted for this package now."; const setting = "The organization owner requires full separation.";
    const says = (html: string) => [one, two, setting].map((x) => html.includes(x));
    for (const html of await pages()) expect(says(html)).toEqual([true, false, false]);
    await t.setting(true);
    try { for (const html of await pages()) { expect(says(html)).toEqual([false, false, true]); expect(marks(html).map((m) => m[1])).toEqual([false]); } } finally { await t.setting(false); }
    for (const p of [project, done.project]) await join(p, await t.person("Bo Kim"));
    for (const html of await pages()) expect(says(html)).toEqual([false, true, false]);
  });
  it("a holder with a part in the subject, whom the only review names: each page says that another review is necessary, and the gate refuses (L-3)", async () => {
    const holder = await t.person("Hana Holder"); const { project, pkg } = await t.project(U.stephen); const rev = await t.revision(pkg, U.stephen);
    await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [holder, U.stephen]);
    const raised = (kind: string, subject: Record<string, string>) => q(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by)
      values ($1, $2, $3, repeat('c', 64), 'r', 'g', 'd', $4)`, [kind, project, JSON.stringify(subject), holder]);
    const page = async (sub?: { delivery: string }) => renderToStaticMarkup(await (sub ? DeliveryPage({ params: Promise.resolve({ projectId: project, packageId: pkg, deliveryId: sub.delivery }) })
      : RevisionPage({ params: Promise.resolve({ projectId: project, packageId: pkg, revisionId: rev.id }) })) as ReactElement);
    const form = "the review that counts for the organization owner names you"; const other = "that does not name you";
    await raised("gate1", { revision: rev.id }); await t.independentReview(project, rev, U.stephen, "Hana Holder of Example");
    as(holder); let html = await page();
    expect(html).toContain(form); expect(html).toContain("No independent review of this exact content that does not name you is recorded: the organization owner records one first."); expect(html).not.toContain("this exact content is recorded");
    await expect(t.approve(rev, holder)).rejects.toThrow(/C-11/);
    as(U.stephen); expect(await page()).not.toContain(other);   // the owner has no such condition
    await t.independentReview(project, rev, U.stephen); as(holder); expect(await page()).not.toContain(other);
    await t.approve(rev, U.stephen); const sub = await t.submit(pkg, rev, U.stephen); await t.assess(sub, U.stephen);
    await raised("gate2", { submission: sub.id }); await t.independentReview(project, sub, U.stephen, "Hana Holder of Example", "delivery");
    html = await page(sub);
    expect(html).toContain(form); expect(html).toContain("No independent review of this exact version that does not name you is recorded."); expect(html).not.toContain("takes the place of the review by another member");
    await t.independentReview(project, sub, U.stephen, "Reviewer Bot 2.1", "delivery"); expect(await page(sub)).not.toContain(other);
  });
  it("a revision approved with an override of the review counts none, also when a review comes later", async () => {
    const A = await t.person("Ann Lee"); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
    const o = await t.override(project, rev, A);
    await t.approve(rev, A, o);
    await t.independentReview(project, rev, A);
    expect(await ofRevision(rev, A)).toEqual([]);
    as(A);
    const html = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: project, packageId: pkg, revisionId: rev.id }) }) as ReactElement);
    expect(html).toContain("The recorded decision counted none of these reviews.");
  });
});

describe("the words of the list and of the trace", () => {
  const review = (id: string, counts: boolean) => ({ id, kind: "agent" as const, identity: "Bot", examined: "x", report_sha256: "c".repeat(64), subject_sha256: "a".repeat(64), recorded_by: "x@example.test", recorded_at: "2026-11-28T10:00:00Z", counts });
  const list = (counts: boolean[], decided = false) => renderToStaticMarkup(createElement(IndependentReviewList, { reviews: counts.map((c, i) => review(`r${i}`, c)), subjectSha: "a".repeat(64), decided }));
  it("when no review counts, the list says the conditions; when one counts, it does not", () => {
    expect(list([false, false])).toContain("The gate counts none of these reviews. A review counts when it names exactly this content");
    expect(list([false, true])).not.toContain("counts none");
    expect(list([false], true)).not.toContain("The gate counts the newest such review");
    expect(marks(list([false, true]))).toEqual([["r0", false, "does not count at the gate"], ["r1", true, "counts at the gate"]]);
  });
  it("another review is necessary only for an open subject, when a review counts and the condition of this person is open", () => {
    const need = (met: boolean, decided: boolean, counts: boolean[]) => needsOtherReview({ met, decided, reviews: counts.map((c) => ({ counts: c })) });
    expect(need(false, false, [false, true])).toBe(true);
    expect([need(true, false, [true]), need(false, true, [true]), need(false, false, [false]), need(false, false, [])]).toEqual([false, false, false, false]);
  });
  it("the trace says it for each review", () => {
    const ir = (id: string, counts: boolean) => ({ id, reviewer_kind: "agent", identity: id, subject_sha256: "a".repeat(64), report: { sha256: "c".repeat(64), present: false }, counts });
    const html = renderToStaticMarkup(createElement(TraceView, { trace: { criteria: [], tasks: [], deliveries: [], independent_reviews: [ir("i1", true), ir("i2", false)] }, projectId: "p" }));
    expect(html).toMatch(/by i1 [\s\S]*? — counts at the gate<\/li><li[^>]*>Independent review by i2 [\s\S]*? — does not count at the gate<\/li>/);
  });
});
