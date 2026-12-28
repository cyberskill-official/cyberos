// REC-AUDIT-005 db-gates-1#6 (spec section 6: one override record referenced by the verdict): a draft that the approver contributed
// to, with no review by another member, needs both the readiness condition and the review overridden, and a Gate 1 verdict names
// one override. gate1_approve then refuses every verdict (citing the readiness override fails the review; the review override fails
// readiness), yet the page enabled Approve and, with a review override recorded, said it "stands in". The button is now off on
// that combination and the page says why and what the ways forward are.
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
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import { overrideByAct } from "../god-override-step";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the test reads its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.6", adr_refs: [], plan: { text: "p" }, tasks: [], criteria: [] });
const SRC = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "revisions", "[revisionId]", "RevisionActions.tsx"), "utf8");
const REASON = "This verdict would need two overrides, of the readiness condition and of the review by another member, and a verdict names one.";
let pkg: string; let rev: { revision_id: string; content_sha256: string };
const page = async () => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: rev.revision_id }) }));

beforeAll(async () => {
  await boot(); as(U.stephen);
  await q("grant_god", [U.stephen, U.stephen, rid()]);
  pkg = (await q("create_package", [state.project, "Two overrides", U.stephen, rid()])).package_id;
  rev = await q("create_revision", [pkg, null, content, U.stephen, rid()]);   // a draft with readiness blockers (no tasks, no criteria)
  await q("declare_contribution", [rev.revision_id, U.stephen, "authored", null, U.stephen, rid()]);   // the approver contributed
  await overrideByAct(q, [state.project, "C-10", "revision", rev.revision_id, rev.content_sha256, "readiness waived for the test", U.stephen, rid()]);
});

describe("Gate 1 on a draft needing two overrides is off and says why (db-gates-1#6)", () => {
  it("the server refuses the only verdict the page offers", async () => {
    const o = (await overrideByAct(q, [state.project, "C-10", "revision", rev.revision_id, rev.content_sha256, "again", U.stephen, rid()])).override_id;
    await expect(q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), o])).rejects.toThrow(/review required/);
  });
  it("the page states the reason and the ways forward, and Approve is off on this combination", async () => {
    const html = await page();
    expect(html).toContain(REASON);
    expect(html).toContain("make a new revision that can be marked ready, or ask the organization owner to appoint another approver");
    expect(SRC).toMatch(/const twoOverrides = incomplete && needsReview;/);
    expect(SRC).toMatch(/<button disabled=\{busy \|\| !gateRationale\.trim\(\) \|\| twoOverrides\}/);
  });
  it("a recorded review override is not said to stand in on such a draft", async () => {
    await overrideByAct(q, [state.project, "C-11", "revision", rev.revision_id, rev.content_sha256, "review waived for the test", U.stephen, rid()]);
    const html = await page();
    expect(html).not.toMatch(/a recorded override of that review by [^<]* stands in for it/);
    expect(html).toContain(REASON);
  });
});

// A GOD act can make a revision ready with content that is not complete. gate1_approve refuses it (C-10), so the page does not
// offer Approve, says why and gives the way on. A readiness override stands in for it, as on a draft.
describe("Gate 1 on a ready revision whose content is not complete", () => {
  const NOT = "This revision cannot be approved: its content is not complete. The readiness list above says what is missing.";
  const WAY = "To go on, write a new revision with the missing content, or ask the organization owner to record an override of the readiness condition.";
  const ready = async (declare: boolean) => {
    const m = (await state.db!.query<{ id: string }>(`insert into users (id, email, display_name, admitted_at, admitted_by) values ($1, $2, 'Member', now(), $3) returning id`, [rid(), `${rid()}@example.org`, U.stephen])).rows[0].id;
    pkg = (await q("create_package", [state.project, "Ready, not complete", U.stephen, rid()])).package_id;
    rev = await q("create_revision", [pkg, null, declare ? content : JSON.stringify({ policy_version: "p", criteria: [{ id: "AC-1", check: "c" }], tasks: [{ id: "T-1" }] }), U.stephen, rid()]);
    await q("add_member", [state.project, m, U.stephen, rid()]);
    if (declare) await q("declare_contribution", [rev.revision_id, m, "authored", null, U.stephen, rid()]);
    await state.db!.exec("set session_replication_role = replica");   // the state that a GOD act leaves
    await state.db!.query(`update package_revisions set status = 'ready', ready_at = now(), ready_by = $2 where id = $1`, [rev.revision_id, m]);
    await state.db!.exec("set session_replication_role = origin");
  };
  it("Approve is not offered, and the reason and the way on are there; the gate refuses the same verdict", async () => {
    await ready(true); const html = await page();
    expect(html).toContain(NOT); expect(html).toContain(WAY); expect(html).toContain("Write a new revision"); expect(html).not.toMatch(/Approve this plan/);
    await expect(q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid()])).rejects.toThrow(/\[C-10\] .*content of the revision is not complete/);
  });
  it("with a readiness override, Approve cites it, and the gate takes it", async () => {
    const o = (await overrideByAct(q, [state.project, "C-10", "revision", rev.revision_id, rev.content_sha256, "readiness waived for the test", U.stephen, rid()])).override_id;
    const html = await page(); expect(html).not.toContain(NOT); expect(html).toMatch(/Approve this plan [0-9a-f]{12}… citing the override of /); expect(html).toMatch(/Not complete \(<!-- -->\d+<!-- --> blocker\(s\)\)|Not complete \(\d+ blocker/);
    expect(await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), o])).toMatchObject({ status: "approved", override_rule: "C-10" });
  });
  it("when the review is missing too, the page names only the new revision, because an override would not be sufficient", async () => {
    await ready(true); await q("declare_contribution", [rev.revision_id, U.stephen, "authored", null, U.stephen, rid()]); const html = await page();
    expect(html).toContain(`${NOT} To go on, write a new revision with the missing content.`); expect(html).not.toContain("record an override of the readiness condition");
  });
  it("a member who is not the approver has one primary action: the new revision, and not the review", async () => {
    await ready(true); const m = (await state.db!.query<{ id: string }>(`select ready_by as id from package_revisions where id = $1`, [rev.revision_id])).rows[0].id;
    as(m); try { const html = await page(); expect(html).toContain("Record review"); expect(html.match(/data-primary-action="true"/g)).toHaveLength(1); expect(html).toMatch(/data-primary-action="true"[^>]*>Write a new revision/); } finally { as(U.stephen); }
  });
  it("with no contributor, the page asks for the contribution, which no override replaces", async () => {
    await ready(false); const html = await page();
    expect(html).toContain("This revision cannot be approved: no contributor is declared. To go on, declare the contribution above."); expect(html).not.toMatch(/Approve this plan/);
    await expect(q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid()])).rejects.toThrow(/\[sdd:attribution_missing\]/);
  });
});
