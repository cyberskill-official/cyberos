// REC-AUDIT-005 db-delivery-2#3 (spec section 13 "reconciliation prompts for overlaps"): the capabilities page said "reconcile again"
// whenever the last reconciliation was stale, also when the overlap had ended (one package changes the capability now). It then
// pointed the approver to a form it did not show and an action reconcile_capability refuses ("no open overlap"). The page now asks
// for a new reconciliation only while the overlap is open, and otherwise says there is nothing to reconcile.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import CapabilitiesPage from "@/app/projects/[projectId]/capabilities/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the test reads its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const CAP = "CAP-stale";
const content = (plan: string, capabilities: string[]) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.6",
  adr_refs: [], plan: { text: plan }, tasks: [{ id: "T-1" }], criteria: [{ id: "AC-01", text: "t", check: "c" }], capabilities });
async function approved(pkg: string, pred: string | null, plan: string, caps: string[]) {
  const r = await q("create_revision", [pkg, pred, content(plan, caps), U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  return r as { revision_id: string };
}
const page = async () => renderToStaticMarkup(await CapabilitiesPage({ params: Promise.resolve({ projectId: state.project }) }));
const cap = async () => (await q("capability_view", [state.project, U.stephen])).capabilities.find((c: { capability_id: string }) => c.capability_id === CAP);

beforeAll(async () => { await boot(); as(U.stephen); });

describe("a stale reconciliation asks for another only while the overlap is open (db-delivery-2#3)", () => {
  it("after the overlap ends, the page says there is nothing to reconcile instead of 'reconcile again'", async () => {
    const p1 = (await q("create_package", [state.project, "Cap A", U.stephen, rid()])).package_id;
    const p2 = (await q("create_package", [state.project, "Cap B", U.stephen, rid()])).package_id;
    await approved(p1, null, "a", [CAP]);
    const b1 = await approved(p2, null, "b", [CAP]);
    const open = await cap();
    await q("reconcile_capability", [state.project, CAP, open.state_sha256, null, "both intents add the same resume view", U.stephen, rid()]);
    await approved(p2, b1.revision_id, "b without the capability", []);   // B's next approved revision drops it; B accepted nothing for it
    const c = await cap();
    expect([c.overlap_open, c.last_reconciliation.stale]).toEqual([false, true]);
    const html = await page();
    expect(html).not.toContain("reconcile again");
    expect(html).toContain("the state has changed since; it is no longer an overlap, so there is nothing to reconcile.");
    expect(html).not.toContain("Record reconciliation");
  });
  it("while the overlap is open again, the stale reconciliation still asks for another, beside the form", async () => {
    const p3 = (await q("create_package", [state.project, "Cap C", U.stephen, rid()])).package_id;
    await approved(p3, null, "c", [CAP]);
    expect([(await cap()).overlap_open, (await cap()).last_reconciliation.stale]).toEqual([true, true]);
    const html = await page();
    expect(html).toContain("the state has changed since; reconcile again.");
    expect(html).toContain("Record reconciliation");
  });
});
