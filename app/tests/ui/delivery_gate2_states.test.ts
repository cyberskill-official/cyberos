// REC-AUDIT-005 db-delivery-1 (spec section 5 Delivery row: changes requested is shown as an acceptance blocker; section 6 Gate 2,
// C-32: attribution is never overridden). The delivery page rendered as server markup of the real page against the PGlite harness.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { overrideByAct } from "../god-override-step";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the test reads its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer (AC-41)
type Rev = { revision_id: string; content_sha256: string };
type Sub = { submission_id: string; delivery_id: string; content_sha256: string };
const content = (plan: string) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.6",
  adr_refs: [], plan: { text: plan }, tasks: [{ id: "T-1" }], criteria: [{ id: "AC-01", text: "t", check: "c" }] });
async function approved(pkg: string, pred: string | null, plan: string): Promise<Rev> {
  const r = await q("create_revision", [pkg, pred, content(plan), U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  return r;
}
const submit = (pkg: string, delivery: string | null, r: Rev, output: string, declarations: unknown[] = [{ human_id: U.demo, role: "contributor" }]): Promise<Sub> =>
  q("submit_delivery", [pkg, delivery, delivery ? null : `Delivery ${output}`, r.revision_id, r.content_sha256, output, null, null, JSON.stringify(declarations),
    JSON.stringify([{ criterion_id: "AC-01", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
const satisfied = (s: Sub) => q("record_assessment", [s.submission_id, s.content_sha256, "AC-01", "satisfied", "checked", R, rid()]);
const deliveryPage = async (pkg: string, delivery: string) =>
  renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: delivery }) }));
/** The markup of one version's panel (newest version first on the page). */
// a term's help link (T-DAY01-07) is read as its words
const panel = (h: string, version: number) => { const html = h.replace(/<a [^>]*href="\/help#term-[^"]*">([^<]*)<\/a>/g, "$1"); const start = html.indexOf(`Version ${version} — `); return html.slice(start, html.indexOf("</section>", start)); };

beforeAll(async () => {
  await boot();
  await state.db!.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  as(U.stephen);
});

describe("the generated scope of an acceptance", () => {
  it("evidence that an override act set aside is shown as that, and not as overridden; an incomplete older statement does not break the page", async () => {
    const pkg = (await q("create_package", [state.project, "Set aside", U.stephen, rid()])).package_id; const r = await approved(pkg, null, "v1"); const s = await submit(pkg, null, r, "commit aside"); await satisfied(s);
    const scope = { applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) };
    await q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null, JSON.stringify(scope)]);
    const show = async (g: object) => { await state.db!.exec("set session_replication_role = replica"); await state.db!.query(`update decisions set generated_scope = $2 where submission_id = $1`, [s.submission_id, JSON.stringify(g)]);
      await state.db!.exec("set session_replication_role = origin"); return deliveryPage(pkg, s.delivery_id); };
    const html = await show({ ...scope, applies: true, condition: "god_act", generated_changes: ["app/src/x.ts"], overridden_conditions: ["no run is named"] });
    expect(html).toContain("applicable — evidence sufficiency set aside by an override act"); expect(html).toMatch(/· set aside: .*no run is named/); expect(html).not.toContain("evidence sufficiency overridden");
    expect(await show({ ...scope, condition: "not_applicable" })).toContain("not applicable");
  });
});

describe("acceptance blockers are shown as such only on a version Gate 2 can still decide (db-delivery-1#2, #4)", () => {
  it("an earlier version with every criterion satisfied does not say it has no acceptance blockers", async () => {
    const pkg = (await q("create_package", [state.project, "Earlier version", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "v1");
    const v1 = await submit(pkg, null, r, "commit one");
    await satisfied(v1);
    await submit(pkg, v1.delivery_id, r, "commit two");
    const html = await deliveryPage(pkg, v1.delivery_id);
    const earlier = panel(html, 1);
    expect(earlier).toContain("Version 1 — commit one");
    expect(earlier).not.toContain("No acceptance blockers.");
    expect(earlier).not.toContain("Would block acceptance at Gate 2");
    expect(panel(html, 2)).toContain("Would block delivery acceptance (Gate 2):");   // the latest, undecided version keeps the Gate 2 list
  });

  it("an accepted version whose revision is superseded keeps its open issues visible, not as Gate 2 blockers", async () => {
    const pkg = (await q("create_package", [state.project, "Accepted then superseded", U.stephen, rid()])).package_id;
    const r1 = await approved(pkg, null, "v1");
    const s = await submit(pkg, null, r1, "commit accepted");
    await satisfied(s);
    await q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,
      JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) })]);
    expect(await deliveryPage(pkg, s.delivery_id)).toContain("<strong>Accepted at delivery acceptance (Gate 2)</strong>");
    await approved(pkg, r1.revision_id, "v2");
    const html = await deliveryPage(pkg, s.delivery_id);
    expect(html).toContain("Delivery acceptance (Gate 2)</a>: ACCEPTED");
    expect(html).not.toContain("Would block acceptance at Gate 2");
    expect(html).not.toContain("No acceptance blockers.");
    expect(html).toMatch(/Open issues on this version[^<]*<\/strong><\/p><ul><li>out of date/);
  });
});

// REC-AUDIT-005 db-delivery-1#7: attribution is never overridden (spec section 6 Gate 2; C-32), and gate2_accept refuses a version
// with no contributor before it looks at a cited override. The Gate 2 panel treated "no accountable contributor declared" as one more
// blocker a recorded override of evidence sufficiency stands in for, and offered "Accept … citing the override".
describe("Gate 2 never offers an override for missing attribution, and names what is missing first (db-delivery-1#7)", () => {
  const SRC = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "ReviewActions.tsx"), "utf8");
  it("an unattributed version with an evidence override is not said to be covered by it", async () => {
    await q("grant_god", [U.stephen, U.stephen, rid()]);
    const pkg = (await q("create_package", [state.project, "Unattributed with override", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "v1");
    const s = await submit(pkg, null, r, "commit unattributed", []);
    await overrideByAct(q, [state.project, "C-12", "delivery", s.submission_id, s.content_sha256, "evidence waived for the test", U.stephen, rid()]);
    await expect(q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,
      JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) })])).rejects.toThrow(/no accountable contributor/);
    const html = await deliveryPage(pkg, s.delivery_id);
    expect(html).toMatch(/<strong><a [^>]*href="\/help#term-delivery-acceptance-gate-2">Delivery acceptance \(Gate 2\)<\/a><\/strong>/);   // the term's first use links to help (T-DAY01-07)
    expect(html).not.toMatch(/blocker\(s\) — a recorded override of evidence sufficiency by [^<]* stands in for it/);
    expect(html).toContain("No accountable contributor is declared on this version; no override stands in for attribution.");
    // the button's condition has the attribution term, beside the terms the other UI tests pin
    expect(SRC).toMatch(/const acceptable = changedUnits\.length > 0 && scope\.length === 0 && pendingAck\.length === 0 && attributed && /);
  });
  it("a clean version names the missing units and rationale, not another member's review", async () => {
    const pkg = (await q("create_package", [state.project, "Clean version", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "v1");
    const s = await submit(pkg, null, r, "commit clean");
    await satisfied(s);
    const html = await deliveryPage(pkg, s.delivery_id);
    expect(html).toContain("<strong>No acceptance blockers.</strong>");
    expect(html).not.toContain("Needs another member&#x27;s review.");
    expect(html).toContain("State the changed units and the rationale.");
  });
  // review round 1: with a review required, the hint named the review before the missing units and rationale (the audit's
  // break-check for Gate 2 acceptance: those are named first; "Needs another member's review." only once they are stated)
  it("a version that needs another member's review names the missing units and rationale first", async () => {
    const pkg = (await q("create_package", [state.project, "Approver contributed", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "v1");
    const s = await submit(pkg, null, r, "commit by the approver", [{ human_id: U.stephen, role: "contributor" }]);
    await satisfied(s);
    const html = await deliveryPage(pkg, s.delivery_id);
    expect(html).toContain("required — the approver contributed to this delivery");
    expect(html).not.toContain("Needs another member&#x27;s review.");
    expect(html).toContain("State the changed units and the rationale.");
    expect(SRC).toMatch(/: toState \? `State \$\{toState\}\.`\s*: reviewRequired && reviewOverride === null \?/);
  });
});

// REC-AUDIT-005 db-delivery-1#10 (C-11; 0109 review_present): the review Gate 2 counts is one by someone other than the current
// approver. A member who reviewed and was then appointed approver is told the review is still required, and another member is
// offered the review form.
describe("the own-contribution review the page shows is the one Gate 2 counts (db-delivery-1#10)", () => {
  it("after the reviewer is appointed approver, the page says the review is required and offers it to another member", async () => {
    const pkg = (await q("create_package", [state.project, "Reviewer appointed", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "v1");
    const s = await submit(pkg, null, r, "commit reviewed then appointed", [{ human_id: U.stephen, role: "contributor" }, { human_id: U.demo, role: "contributor" }]);
    await satisfied(s);
    await q("record_submission_review", [s.submission_id, s.content_sha256, "read the diff", U.demo, rid()]);
    await q("appoint_approver", [state.project, U.demo, U.stephen, rid()]);
    try {
      as(U.demo);
      const html = await deliveryPage(pkg, s.delivery_id);
      expect(html).toContain("required — the approver contributed to this delivery, or answered for an agent account that did (the review on record is by the current approver, so it does not count)");
      as(U.stephen);
      expect(await deliveryPage(pkg, s.delivery_id)).toContain("Record review");
    } finally {
      as(U.stephen);
      await q("appoint_approver", [state.project, U.stephen, U.stephen, rid()]);
    }
  });
  // review round 1: the rule decides an undecided version only; an accepted one keeps listing the review its acceptance counted
  it("an accepted version whose reviewer is appointed approver afterwards still lists that review", async () => {
    const pkg = (await q("create_package", [state.project, "Accepted then reviewer appointed", U.stephen, rid()])).package_id;
    const r = await approved(pkg, null, "v1");
    const s = await submit(pkg, null, r, "commit reviewed and accepted", [{ human_id: U.stephen, role: "contributor" }, { human_id: U.demo, role: "contributor" }]);
    await satisfied(s);
    await q("record_submission_review", [s.submission_id, s.content_sha256, "read the accepted diff", U.demo, rid()]);
    await q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,
      JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) })]);
    await q("appoint_approver", [state.project, U.demo, U.stephen, rid()]);
    try {
      const html = await deliveryPage(pkg, s.delivery_id);
      expect(html).toContain("<strong>Accepted at delivery acceptance (Gate 2)</strong>");
      expect(html).toContain(": read the accepted diff");
      expect(html).not.toContain("required — the approver contributed to this delivery");
    } finally {
      await q("appoint_approver", [state.project, U.stephen, U.stephen, rid()]);
    }
  });
});

describe("the approver who assessed the evidence (REQ-TEAM-03)", () => {
  it("the page gives the reason and no control that is refused; after the evidence reviewer records the assessment again, the control is back", async () => {
    const pkg = (await q("create_package", [state.project, "Own assessment", U.stephen, rid()])).package_id; const r = await approved(pkg, null, "v1"); const s = await submit(pkg, null, r, "commit own"); await satisfied(s);
    const CONTROL = "Accept this delivery"; const REASON = "You recorded an assessment of this version that counts now, so you do not accept it yet."; const before = await deliveryPage(pkg, s.delivery_id); expect(before).toContain(CONTROL); expect(before).not.toContain(REASON);
    await state.db!.query(`insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id) values ($1, $2, 'AC-01', 2, 'satisfied', 'r', $3, $4)`, [s.submission_id, state.project, U.stephen, rid()]);
    const after = await deliveryPage(pkg, s.delivery_id); expect(after).toContain(REASON); expect(after).not.toContain(CONTROL);
    await satisfied(s); const later = await deliveryPage(pkg, s.delivery_id); expect(later).toContain(CONTROL); expect(later).not.toContain(REASON);
  });
  it("a holder who is the evidence reviewer, and accepts in the owner's place, reads who can accept, and not to ask themselves", async () => {
    const pkg = (await q("create_package", [state.project, "Reviewer holds the right", U.stephen, rid()])).package_id; const r = await approved(pkg, null, "v1"); const s = await submit(pkg, null, r, "commit reviewer"); await satisfied(s);
    await q("grant_god", [R, U.stephen, rid()]); as(R);
    try { const html = await deliveryPage(pkg, s.delivery_id); expect(html).toContain("The organization owner, who is the approver here, can accept it."); expect(html).not.toContain("Ask the evidence reviewer to record it again."); expect(html).not.toContain("Accept this delivery"); }
    finally { as(U.stephen); await q("revoke_god", [R, U.stephen, rid()]); }
  });
  it("when the owner assessed the version, a holder who accepts in the owner's place reads why nobody accepts it yet, and gets no control", async () => {
    const pkg = (await q("create_package", [state.project, "Owner assessed", U.stephen, rid()])).package_id; const r = await approved(pkg, null, "v1"); const s = await submit(pkg, null, r, "commit owner assessed"); await satisfied(s);
    await state.db!.query(`insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id) values ($1, $2, 'AC-01', 2, 'satisfied', 'r', $3, $4)`, [s.submission_id, state.project, U.stephen, rid()]);
    await q("grant_god", [R, U.stephen, rid()]); as(R);
    try { const html = await deliveryPage(pkg, s.delivery_id); expect(html).toContain("So nobody accepts it for the owner yet."); expect(html).not.toContain("can accept it."); expect(html).not.toContain("Accept this delivery"); }
    finally { as(U.stephen); await q("revoke_god", [R, U.stephen, rid()]); }
  });
});
