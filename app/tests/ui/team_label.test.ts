// T-TEAM01-06 deciding evidence, the label shown (REQ-TEAM-06; AC-TEAM-04; plan §6 row TEAM-04; ADR-013 point 6; migration 0127): the
// label in team.ts's words beside each verdict on the stage line, the package's Plan and History tabs, the revision and delivery
// screens and the trace; My work's decide and accept items show the case their gate will apply, and the one-person approver's accept
// item follows the independent review. No label for a two-person Gate 1 verdict without a review, a full-separation verdict or a
// verdict with none; never the override badge's style.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { teamFixtures } from "../team-fixtures";
import { CASE_TEXT, LABEL_TEXT, type TeamLabel as Label } from "@/domain/team";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), notFound: () => { throw new Error("not found"); } }));
import { TeamLabel, labelText, pendingText } from "@/ui/TeamLabel";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import { ItemList } from "@/ui/ItemList";
import { groupQueue } from "@/ui/steps";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const t = teamFixtures(() => state.db!);
const L = (o: Partial<Label>): Label => ({ case: "one", counted: [], full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [], ...o });
const B = "00000000-0000-4000-8000-0000000000b1";

describe("the label's words (team.ts)", () => {
  it("one person: the independent reviewer's identity, or the override that stood in; either gate", () => {
    expect(labelText({ label: L({ independent_review_id: B }), gate: 1, reviewer: "Reviewer Bot 2.1", names: {} })).toBe(`${LABEL_TEXT.one}; ${LABEL_TEXT.oneByReview("Reviewer Bot 2.1")}`);
    expect(labelText({ label: L({}), gate: 2, reviewer: null, names: {} })).toBe(`${LABEL_TEXT.one}; ${LABEL_TEXT.oneByOverride}`);
  });
  it("two people: Gate 2 assessed by, plus reviewed by only with a review; Gate 1 only with a review", () => {
    const names = { [B]: "b@example.test" };
    expect(labelText({ label: L({ case: "two", assessed_by: [B] }), gate: 2, reviewer: null, names })).toBe(LABEL_TEXT.twoAssessed("b@example.test"));
    expect(labelText({ label: L({ case: "two", assessed_by: [B], reviewed_by: [B] }), gate: 2, reviewer: null, names }))
      .toBe(`${LABEL_TEXT.twoAssessed("b@example.test")}, ${LABEL_TEXT.alsoReviewed("b@example.test")}`);
    expect(labelText({ label: L({ case: "two", reviewed_by: [B] }), gate: 1, reviewer: null, names })).toBe(LABEL_TEXT.twoReviewed("b@example.test"));
    expect(labelText({ label: L({ case: "two" }), gate: 1, reviewer: null, names })).toBeNull();
  });
  it("full separation and no label: nothing; a pending gate in the label's words; never the override badge's style", () => {
    expect(labelText({ label: L({ case: "full" }), gate: 2, reviewer: null, names: {} })).toBeNull();
    expect(TeamLabel({ view: null })).toBeNull();
    expect([pendingText("one"), pendingText("two"), pendingText("full"), pendingText(null)]).toEqual([LABEL_TEXT.one, CASE_TEXT.two, null, null]);
    const html = renderToStaticMarkup(TeamLabel({ view: { label: L({}), gate: 1, reviewer: "R", names: {} } })!);
    expect(html).toContain('data-team-label="one"'); expect(html).not.toMatch(/app-tag|<details|overridden/);
  });
});

describe("the screens show the labels (one person)", () => {
  let A: string; let project: string; let pkg: string; let rev: { id: string; sha: string }; let sub: { id: string; sha: string; delivery: string };
  const one = esc(`${LABEL_TEXT.one}; ${LABEL_TEXT.oneByReview("Reviewer Bot 2.1")}`);
  beforeAll(async () => {
    await boot();
    A = await t.person("Ann Lee");
    ({ project, pkg } = await t.project(A));
    rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A, "Reviewer Bot 2.1");
  });
  it("My work's decide item says the case Gate 1 will apply", async () => {
    as(A);
    const items = (await t.rpc("resume_view", [A])).projects.find((p: { project_id: string }) => p.project_id === project).waiting;
    expect(items.find((w: { kind: string }) => w.kind === "decide")).toMatchObject({ team_case: "one" });
    // the item list renders it in the label's words (My work's list does the same with the grouped item, which carries team_case)
    expect(renderToStaticMarkup(ItemList({ items: items.filter((w: { kind: string }) => w.kind === "decide") }))).toContain(`(${esc(LABEL_TEXT.one)})`);
    expect(groupQueue({ projects: [{ project_id: project, name: "Team", waiting: items }], admission: [] }, () => "")["your turn"].find((w) => w.kind === "decide")).toMatchObject({ team_case: "one" });
  });
  it("Gate 1: the revision screen, the stage line and the package's Plan and History tabs show the label", async () => {
    await t.approve(rev, A);
    as(A);
    const r = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: project, packageId: pkg, revisionId: rev.id }) }));
    expect(r.split(one).length - 1).toBeGreaterThanOrEqual(3);   // the stage line, the decision and the trace
    expect(r).toMatch(new RegExp(`class="app-stage"[^]*?${one.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    const p = renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: project, packageId: pkg }), searchParams: Promise.resolve({ tab: "history" }) }));
    expect(p).toMatch(/href="\/help#term-plan-approval-gate-1">Plan approval \(Gate 1\)<\/a> of revision #1/);   // the term links to help (T-DAY01-07)
    expect(p.split(one).length - 1).toBe(3);   // the stage line, the Plan tab's revision row, the History tab's verdict
  });
  it("Gate 2: the accept item waits for the independent review of the exact version (not the own-work review), then the delivery screen shows the label", async () => {
    sub = await t.submit(pkg, rev, A);
    await t.assess(sub, A);
    const accept = async () => (await t.rpc("resume_view", [A])).projects.find((p: { project_id: string }) => p.project_id === project).waiting.filter((w: { kind: string }) => w.kind === "accept");
    expect(await accept()).toEqual([]);
    await t.independentReview(project, sub, A, "Reviewer Bot 3.0", "delivery");
    expect(await accept()).toEqual([expect.objectContaining({ team_case: "one" })]);
    await t.accept(sub, A);
    as(A);
    const d = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: project, packageId: pkg, deliveryId: sub.delivery }) }));
    expect(d.split(esc(`${LABEL_TEXT.one}; ${LABEL_TEXT.oneByReview("Reviewer Bot 3.0")}`)).length - 1).toBe(2);   // the stage line and the decision
  });
});

describe("two people and full separation", () => {
  it("a two-person Gate 2 verdict names the assessor; its Gate 1 verdict with no review shows no label", async () => {
    const [A, M] = [await t.person(), await t.person()];
    const { project, pkg } = await t.project(A, [M]);
    await t.designate(project, M);
    const rev = await t.revision(pkg, M);
    await t.approve(rev, A);
    const sub = await t.submit(pkg, rev, M);
    await t.assess(sub, M);
    await t.accept(sub, A);
    const email = (await t.one<{ e: string }>(`select email as e from users where id = $1`, [M])).e;
    as(A);
    const d = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: project, packageId: pkg, deliveryId: sub.delivery }) }));
    expect(d).toContain(esc(LABEL_TEXT.twoAssessed(email)));
    expect(d).not.toContain(LABEL_TEXT.alsoReviewed(email));
    // the Gate 1 verdict (the approver did not contribute) carries a two-person label that shows nothing
    const g1 = (await t.rpc("revision_view", [rev.id, A])).decisions[0].team_label;
    expect(g1.label).toMatchObject({ case: "two", reviewed_by: [] }); expect(labelText(g1)).toBeNull();
    const r = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: project, packageId: pkg, revisionId: rev.id }) }));
    // every label there is the acceptance's: the stage line (standing on it), its decision and the trace's Gate 2 cell; none for Gate 1
    // the trace names people by name too (review EV1-01 of the SDD-TEAM-01 delivery): all three by name, none by id
    expect(r.split("data-team-label").length - 1).toBe(3); expect(r.split(esc(LABEL_TEXT.twoAssessed(email))).length - 1).toBe(3);
    expect(r).not.toContain(LABEL_TEXT.twoAssessed(M));
  });
  it("a full-separation verdict (three people) shows no label on its package", async () => {
    const [A, M, N] = [await t.person(), await t.person(), await t.person()];
    const { project, pkg } = await t.project(A, [M, N]);
    const rev = await t.revision(pkg, M);
    await t.approve(rev, A);
    expect((await t.one<{ c: string }>(`select team_label->>'case' as c from decisions where revision_id = $1`, [rev.id])).c).toBe("full");
    as(A);
    const p = renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: project, packageId: pkg }), searchParams: Promise.resolve({ tab: "history" }) }));
    expect(p).toMatch(/href="\/help#term-plan-approval-gate-1">Plan approval \(Gate 1\)<\/a> of revision #1/);   // the term links to help (T-DAY01-07)
    expect(p).not.toContain("data-team-label");
  });
});
