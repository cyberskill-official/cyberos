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
    expect(SRC).toMatch(/const twoOverrides = rev\.status === "draft" && needsReview;/);
    expect(SRC).toMatch(/<button disabled=\{busy \|\| !gateRationale\.trim\(\) \|\| twoOverrides\}/);
  });
  it("a recorded review override is not said to stand in on such a draft", async () => {
    await overrideByAct(q, [state.project, "C-11", "revision", rev.revision_id, rev.content_sha256, "review waived for the test", U.stephen, rid()]);
    const html = await page();
    expect(html).not.toMatch(/a recorded override of that review by [^<]* stands in for it/);
    expect(html).toContain(REASON);
  });
});
