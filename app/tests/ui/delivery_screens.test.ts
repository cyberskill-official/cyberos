// T-UX01-07 (plan §6 rows 68 and 69; REQ-UI-04, AC-68 and AC-69 on these screens): the delivery shows the package's stage, the latest
// version open and earlier ones folded, one table per version with each criterion's claim, attachment, assessment and the assess
// control in its row; the one primary action is the evidence reviewer's next assessment, the approver's acceptance when nothing
// blocks, or the submitter's new version when blocked; the submit form is in numbered parts with Submit as its primary action.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import NewDelivery from "@/app/projects/[projectId]/packages/[packageId]/deliveries/new/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-0000000000e7";
const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.4", adr_refs: ["ADR-007"],
  criteria: [{ id: "AC-1", text: "renders", check: "smoke" }, { id: "AC-2", text: "persists", check: "vitest" }], plan: { text: "p" }, tasks: [{ id: "T-1", title: "t", criteria: ["AC-1", "AC-2"] }] });
const primaries = (html: string) => [...html.matchAll(/<(?:button|a)[^>]*data-primary-action="true"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe("delivery and submit screens (PGlite)", () => {
  let pkg: string; let rev: { revision_id: string; content_sha256: string }; let delivery: string;
  const page = async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: delivery }) }));
  const submit = (version: string, d: string | null = null) => q("submit_delivery", [pkg, d, "Screens delivery", rev.revision_id, rev.content_sha256, version, null, "tool",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }, { criterion_id: "AC-2", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  beforeAll(async () => {
    await boot();
    await state.db!.exec(`insert into users (id, email, admitted_at) values ('${R}', 'evidence.reviewer@example.test', now())`);
    await q("add_member", [state.project, R, U.stephen, rid()]);
    await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
    pkg = (await q("create_package", [state.project, "Delivery screens", U.demo, rid()])).package_id;
    rev = await q("create_revision", [pkg, null, content, U.demo, rid()]);
    await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
    await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
    delivery = (await submit("commit v1")).delivery_id;
    await submit("commit v2", delivery);
  });

  it("the latest version open, the earlier one folded; one table per criterion with the assess control in its row", async () => {
    as(R);
    const html = await page();
    expect(html).toContain("<h2>Version 2</h2>");
    expect(html).toMatch(/<h2>Earlier versions<\/h2>[\s\S]*<details><summary>Version 1 — commit v1/);
    expect(html).toContain("<th>Criterion</th><th>Claim</th><th>Attachment</th><th>Assessment</th><th>Assess</th>");
    for (const c of ["AC-1", "AC-2"]) expect(html).toContain(`>Record the assessment of ${c}</button>`);
    expect(html).toMatch(/data-stage="delivery-review"><strong><a href="\/help\?stage=delivery-review#stage-delivery-review">Delivery in review<\/a>\.<\/strong>/);
  });

  // ux01-07 review: each fingerprint's summary names what it is, so a screen reader does not hear "fingerprint" many times
  it("no fingerprint summary is a bare 'fingerprint'; the revision fingerprint is named", async () => {
    as(R);
    const html = await page();
    expect(html).not.toContain("<summary>fingerprint</summary>");
    expect(html).toContain("<summary>revision fingerprint</summary>");
  });

  it("the submit form of another package does not find this delivery (REC-AUDIT-005 ui-server-1#6)", async () => {
    as(U.demo);
    const other = (await q("create_package", [state.project, "Another package", U.demo, rid()])).package_id;
    const r2 = await q("create_revision", [other, null, content, U.demo, rid()]);
    await q("declare_contribution", [r2.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await q("mark_ready", [r2.revision_id, r2.content_sha256, U.demo, rid()]);
    await q("gate1_approve", [r2.revision_id, r2.content_sha256, U.stephen, rid(), null]);
    const form = async (packageId: string) => { try { return renderToStaticMarkup(await NewDelivery({ params: Promise.resolve({ projectId: state.project, packageId }), searchParams: Promise.resolve({ delivery }) })); } catch (e) { return (e as { digest?: string }).digest ?? String(e); } };
    expect(await form(pkg)).toContain("New version of");
    expect(await form(other)).not.toContain("New version of");
  });

  // ux01-evidence-nb NB-2 (REQ-UI-03 (2)): the two views that offer no form had a section heading and no purpose
  it("each view without the form has one title and one purpose sentence, and says what to do next", async () => {
    const view = async (packageId: string, d?: string) => renderToStaticMarkup(await NewDelivery({ params: Promise.resolve({ projectId: state.project, packageId }), searchParams: Promise.resolve({ delivery: d }) }));
    as(U.demo);
    const unplanned = (await q("create_package", [state.project, "No approved plan", U.demo, rid()])).package_id;
    const none = await view(unplanned);
    as(R);   // a member who is not one of the delivery's owners
    const other = await view(pkg, delivery);
    for (const [html, title] of [[none, "Submit a delivery"], [other, "New version of “Screens delivery”"]] as const) {
      expect([...html.matchAll(/<h1>([^<]*)<\/h1>/g)].map((m) => m[1])).toEqual([title]);
      const purpose = [...html.matchAll(/<p data-purpose="true">([^<]*)<\/p>/g)].map((m) => m[1]);
      expect(purpose).toHaveLength(1); expect(purpose[0].match(/\./g)).toHaveLength(1);   // one sentence
      expect(html).not.toContain("<h2>"); expect(html).not.toContain("Submit the delivery</button>");
    }
    expect(none).toContain("This package has no approved revision yet."); expect(none).toContain("the project approver decides on the revision&#x27;s screen"); expect(none).toContain(`<a href="/projects/${state.project}/packages/${unplanned}">The package</a>`);
    expect(other).toContain("add a version to it."); expect(other).toContain("Start a new delivery</a> instead.");
  });

  // NB-2: a criterion that the evidence reviewer must assess again was not offered as the next one
  it("an assessment by a person who is now the approver: the criterion is the evidence reviewer's next one again", async () => {
    const X = "00000000-0000-4000-8000-0000000000e8"; const N = "00000000-0000-4000-8000-0000000000e9";
    await state.db!.exec("begin");
    try {
      await state.db!.exec(`insert into users (id, email, admitted_at) values ('${X}', 'first.reviewer@example.test', now()), ('${N}', 'next.reviewer@example.test', now())`);
      for (const u of [X, N]) await q("add_member", [state.project, u, U.stephen, rid()]);
      await q("designate_evidence_reviewer", [state.project, X, U.stephen, rid()]);
      const latest = (await q("delivery_view", [delivery, X])).submissions.find((s: { is_latest: boolean }) => s.is_latest);
      for (const c of ["AC-1", "AC-2"]) await q("record_assessment", [latest.id, latest.content_sha256, c, "satisfied", "fine", X, rid()]);
      await q("designate_evidence_reviewer", [state.project, N, U.stephen, rid()]);
      await q("appoint_approver", [state.project, X, U.stephen, rid()]);
      as(N);
      const again = (await q("delivery_view", [delivery, N])).submissions.find((s: { is_latest: boolean }) => s.is_latest);
      expect(again.acceptance_blockers.filter((b: string) => /assess/.test(b))).toHaveLength(2);
      expect(primaries(await page())).toEqual(["Record the assessment of AC-1"]);
      await q("record_assessment", [latest.id, latest.content_sha256, "AC-1", "satisfied", "fine", N, rid()]);
      expect(primaries(await page())).toEqual(["Record the assessment of AC-2"]);
    } finally { await state.db!.exec("rollback"); as(U.demo); }
  });

  it("the evidence reviewer's primary action is the next criterion to assess, and moves on as each is assessed", async () => {
    as(R);
    const latest = (await q("delivery_view", [delivery, R])).submissions.find((s: { is_latest: boolean }) => s.is_latest);
    expect(primaries(await page())).toEqual(["Record the assessment of AC-1"]);
    await q("record_assessment", [latest.id, latest.content_sha256, "AC-1", "satisfied", "fine", R, rid()]);
    expect(primaries(await page())).toEqual(["Record the assessment of AC-2"]);
    await q("record_assessment", [latest.id, latest.content_sha256, "AC-2", "satisfied", "fine", R, rid()]);
    expect(primaries(await page())).toEqual([]);   // nothing left for the evidence reviewer
  });

  // L-A review M-1: the id of a criterion is free text, so it can have a space or hold the words of a blocker
  it("a criterion whose id has a space, or the words of a blocker, is offered as the next assessment", async () => {
    await state.db!.exec("begin");
    try {
      const ids = ["AC 1", "contributor not yet assessed"];
      const p2 = (await q("create_package", [state.project, "Spaced ids", U.demo, rid()])).package_id;
      const r2 = await q("create_revision", [p2, null, JSON.stringify({ ...JSON.parse(content), criteria: ids.map((id) => ({ id, text: "renders", check: "smoke" })), tasks: [{ id: "T-1", title: "t", criteria: ids }] }), U.demo, rid()]);
      await q("declare_contribution", [r2.revision_id, U.demo, "authored", null, U.demo, rid()]);
      await q("mark_ready", [r2.revision_id, r2.content_sha256, U.demo, rid()]);
      await q("gate1_approve", [r2.revision_id, r2.content_sha256, U.stephen, rid(), null]);
      const d2 = (await q("submit_delivery", [p2, null, "Spaced ids", r2.revision_id, r2.content_sha256, "commit 1", null, "tool", JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
        JSON.stringify(ids.map((id) => ({ criterion_id: id, result: "pass", summary: "ok" }))), null, U.demo, rid()])).delivery_id;
      as(R);
      const next = async () => primaries(renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: p2, deliveryId: d2 }) })));
      const latest = (await q("delivery_view", [d2, R])).submissions[0];
      for (const id of latest.criteria as string[]) {
        expect(await next()).toEqual([`Record the assessment of ${id}`]);
        await q("record_assessment", [latest.id, latest.content_sha256, id, "satisfied", "fine", R, rid()]);
      }
      expect((latest.criteria as string[]).slice().sort()).toEqual(ids);
      expect(await next()).toEqual([]);
    } finally { await state.db!.exec("rollback"); as(U.demo); }
  });

  // L-A delta review M-1 and L-1: a finding's words and an empty criterion id
  it("an open blocking finding that holds a blocker's words gives the submitter no new version to submit; a criterion with an empty id is offered for assessment", async () => {
    await state.db!.exec("begin");
    try {
      const p2 = (await q("create_package", [state.project, "Finding words", U.demo, rid()])).package_id;
      const r2 = await q("create_revision", [p2, null, JSON.stringify({ ...JSON.parse(content), criteria: [{ id: "", text: "renders", check: "smoke" }], tasks: [{ id: "T-1", title: "t", criteria: [""] }] }), U.demo, rid()]);
      await q("declare_contribution", [r2.revision_id, U.demo, "authored", null, U.demo, rid()]);
      await q("mark_ready", [r2.revision_id, r2.content_sha256, U.demo, rid()]);
      await q("gate1_approve", [r2.revision_id, r2.content_sha256, U.stephen, rid(), null]);
      const d2 = (await q("submit_delivery", [p2, null, "Finding words", r2.revision_id, r2.content_sha256, "commit 1", null, "tool", JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
        JSON.stringify([{ criterion_id: "", result: "pass", summary: "ok" }]), null, U.demo, rid()])).delivery_id;
      const html = async (who: string) => { as(who); return renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: p2, deliveryId: d2 }) })); };
      expect(primaries(await html(R))).toEqual(["Record the assessment of "]);
      const latest = (await q("delivery_view", [d2, R])).submissions[0];
      await q("record_assessment", [latest.id, latest.content_sha256, "", "satisfied", "fine", R, rid()]);
      await q("raise_finding", [latest.id, latest.content_sha256, "blocking", null, "The contributor list is empty; docs are out of date", R, rid()]);
      const submitter = await html(U.demo);
      expect(submitter).toContain('data-stage="delivery-review"'); expect(primaries(submitter)).toEqual([]);
    } finally { await state.db!.exec("rollback"); as(U.demo); }
  });

  it("with nothing blocking, the approver's acceptance is the primary action; the member who submitted has none", async () => {
    as(U.stephen);
    const html = await page();
    expect(html).toMatch(/data-stage="delivery-acceptance"/);
    expect(primaries(html)).toEqual(["Accept this delivery"]);
    as(U.demo);
    expect(primaries(await page())).toEqual([]);
  });

  it("the submit form: numbered parts, Submit the delivery as its primary action, the statement that it does not accept", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await NewDelivery({ params: Promise.resolve({ projectId: state.project, packageId: pkg }), searchParams: Promise.resolve({}) }));
    expect([...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1])).toEqual(["1. Delivered version", "2. Runs behind this version", "3. Who is accountable", "4. Evidence per criterion", "5. Note and submit"]);
    expect(primaries(html)).toEqual(["Submit the delivery"]);
    expect(html).toContain("Submitting records the delivery; it does not accept it.");
  });
});
