// T-STATE01-06 (REQ-J05-09, AC-62; plan §6 row 62; REC-AUDIT-005 db-gates-1 #9, #10): the override control on a revision offers only
// the rules Gate 1 honours (C-10, C-11), on a delivery version only those Gate 2 honours (C-11, C-12); each of the five rules of the
// closed list has its own plain-word name; the detail of an override its subject's gate does not honour says that no gate honours
// it, and an honoured one's does not. Before, both controls offered all five rules, two of them under one name, and nothing said
// which overrides a gate would never cite. The real pages run against the PGlite-backed harness.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { OverrideBadge, OverrideList, type Override } from "@/ui/Shell";
import { ruleName } from "@/ui/refusal";
import { GATE1_OVERRIDE_RULES, GATE2_OVERRIDE_RULES, OVERRIDE_RULES } from "@/domain/god";
import { overrideByAct } from "../god-override-step";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const NO_GATE = "No gate honours this override";
/** The option values of the "Rule to override" select. */
const offered = (html: string) => {
  const m = /<select aria-label="Rule to override"[^>]*>([\s\S]*?)<\/select>/.exec(html);
  if (!m) throw new Error("no override control on the page");
  return [...m[1].matchAll(/<option value="([^"]+)"/g)].map((x) => x[1]);
};
const o = (rule_id: string, subject_kind: string): Override => ({ id: `${subject_kind}-${rule_id}`, rule_id, subject_kind, subject_sha256: "a".repeat(64),
  actor_id: U.stephen, actor_email: "approver.synthetic@example.test", rationale: "why", at: "2026-11-11T00:00:00Z" });
let pkg: string; let revision: { revision_id: string; content_sha256: string }; let delivery: string;

beforeAll(async () => {
  await boot();
  await q("grant_god", [U.stephen, U.stephen, rid()]);
  pkg = (await q("create_package", [state.project, "Overrides", U.stephen, rid()])).package_id;
  const content = (plan: string) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: plan },
    tasks: [{ id: "T-1" }], criteria: [{ id: "AC-01", text: "t", check: "c" }] });
  const approved = await q("create_revision", [pkg, null, content("approved"), U.demo, rid()]);
  await q("declare_contribution", [approved.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [approved.revision_id, approved.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [approved.revision_id, approved.content_sha256, U.stephen, rid(), null]);
  delivery = (await q("submit_delivery", [pkg, null, "Delivery", approved.revision_id, approved.content_sha256, "commit 1", null, null,
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-01", result: "pass", summary: "ok" }]), null, U.demo, rid()])).delivery_id;
  revision = await q("create_revision", [pkg, approved.revision_id, content("next"), U.demo, rid()]) as typeof revision;
  as(U.stephen);
});

describe("the override control offers only the rules its gate honours (AC-62)", () => {
  it("a revision offers C-10 and C-11 only; a delivery version C-11 and C-12 only", async () => {
    const rev = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: revision.revision_id }) }));
    expect(offered(rev)).toEqual(["C-10", "C-11"]);
    const del = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: delivery }) }));
    expect(offered(del)).toEqual(["C-11", "C-12"]);
    expect([...GATE1_OVERRIDE_RULES]).toEqual(["C-10", "C-11"]); expect([...GATE2_OVERRIDE_RULES]).toEqual(["C-11", "C-12"]);
  });

  it("each of the five rules of the closed list has its own plain-word name", () => {
    const names = OVERRIDE_RULES.map(ruleName);
    expect(OVERRIDE_RULES).toHaveLength(5);
    expect(new Set(names).size).toBe(5);
    for (const n of names) { expect(n).not.toBe("another process rule"); expect(n).not.toMatch(/\b(C|DEC|AC|REQ)-\d/); }
    expect(ruleName("C-26")).toBe("per-action authorization");
    expect(ruleName("C-06-membership")).toBe("an admission or membership prerequisite");
  });
});

describe("the detail of an override its subject's gate does not honour says so (AC-62)", () => {
  const notHonoured = [["revision", "C-12"], ["revision", "C-26"], ["revision", "C-06-membership"], ["delivery", "C-10"], ["delivery", "C-26"], ["delivery", "C-06-membership"]];
  const honoured = [["revision", "C-10"], ["revision", "C-11"], ["delivery", "C-11"], ["delivery", "C-12"]];
  /** The expandable detail of the one listed override (the line above it keeps its approved format). */
  const detail = (x: Override) => {
    const html = renderToStaticMarkup(createElement(OverrideList, { overrides: [x] }));
    return /<details>([\s\S]*?)<\/details>/.exec(html)![1];
  };
  it.each(notHonoured)("on a %s, %s: no gate honours it", (kind, rule) => {
    expect(detail(o(rule, kind))).toContain(NO_GATE);
    const badge = renderToStaticMarkup(createElement(OverrideBadge, { decision: "recorded", o: o(rule, kind) }));
    expect(badge).toContain(NO_GATE);
    expect(/<summary[^>]*>([\s\S]*?)<\/summary>/.exec(badge)![1]).not.toContain(NO_GATE);   // the badge line itself is unchanged
  });
  it.each(honoured)("on a %s, %s: nothing is added", (kind, rule) => {
    expect(detail(o(rule, kind))).not.toContain(NO_GATE);
    expect(renderToStaticMarkup(createElement(OverrideBadge, { decision: "approved", o: o(rule, kind) }))).not.toContain(NO_GATE);
  });
  it("on the revision page, a recorded C-12 override's detail says no gate honours it", async () => {
    await overrideByAct(q, [state.project, "C-12", "revision", revision.revision_id, revision.content_sha256, "recorded by direct request", U.stephen, rid()]);
    const rev = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: revision.revision_id }) }));
    expect(rev).toMatch(new RegExp(`<strong>evidence sufficiency</strong> overridden by[\\s\\S]*?<details>[\\s\\S]*?${NO_GATE}[\\s\\S]*?</details>`));
  });
});
