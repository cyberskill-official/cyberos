// T-PILOT01-08 (REQ-TRC-01, AC-54): for an accepted delivery, the revision page and the capability page show each criterion
// with its tasks, delivery, evidence, assessment and verdict, matching trace_revision (the trace AC-29 checks) row by row.
// Both real pages are rendered as server markup against the PGlite-backed harness.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import CapabilitiesPage from "@/app/projects/[projectId]/capabilities/page";
import { TraceView, type Trace } from "@/ui/TraceView";
import { assessmentText, verdictText } from "@/ui/verdict";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer (AC-41)
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
let pkg: string; let rev: string;

beforeAll(async () => {
  await boot();
  await state.db!.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  pkg = (await q("create_package", [state.project, "Traced", U.stephen, rid()])).package_id;
  const content = { spec_set: { title: "S", text: "t" }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: "p" }, capabilities: ["CAP-TRACE"],
    criteria: [{ id: "AC-1", text: "first", check: "unit test one" }, { id: "AC-2", text: "second", check: "unit test two" }],
    tasks: [{ id: "T-1", criteria: ["AC-1"] }, { id: "T-2", criteria: ["AC-1", "AC-2"] }] };
  const r = await q("create_revision", [pkg, null, JSON.stringify(content), U.demo, rid()]); rev = r.revision_id;
  await q("declare_contribution", [rev, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [rev, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [rev, r.content_sha256, U.stephen, rid(), null]);
  const ev = JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "first passes" }, { criterion_id: "AC-2", result: "pass", summary: "second passes" }]);
  const s = await q("submit_delivery", [pkg, null, "Traced delivery", rev, r.content_sha256, "commit 1", null, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), ev, null, U.demo, rid()]);
  for (const c of ["AC-1", "AC-2"]) await q("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, R, rid()]);
  const scope = JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) });
  await q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null, scope]);
  as(U.stephen);
});

// Each (criterion, submission) row on the page carries exactly what the trace holds for it.
function expectMatchesTrace(html: string, trace: Trace) {
  const subs = trace.deliveries.flatMap((d) => (d.submissions ?? []).map((s) => ({ d, s })));
  expect(subs.length).toBeGreaterThan(0);
  expect(subs.some(({ s }) => s.accepted)).toBe(true);
  for (const { d, s } of subs) for (const c of s.criteria) {
    const row = html.match(new RegExp(`<tr[^>]*data-criterion="${c.criterion_id}"[^>]*data-submission="${s.id}"[^>]*>([\\s\\S]*?)</tr>`))?.[1];
    expect(row, `${c.criterion_id} / ${s.id}`).toBeDefined();
    for (const t of c.tasks) expect(row).toContain(t);
    expect(row).toContain(esc(c.check ?? ""));
    expect(row).toContain(`${esc(d.title)} v${s.version}`);
    for (const e of c.evidence) { expect(row).toContain(esc(e.summary ?? "")); expect(row).toContain(e.result); }
    expect(row).toContain(assessmentText(c.assessment!.verdict));
    expect(row).toContain(verdictText(s.decision!.verdict));   // the shown word of the verdict (ui/verdict.ts)
  }
}

describe("trace view (T-PILOT01-08, AC-54)", () => {
  it("the revision page shows each criterion with its tasks, delivery, evidence, assessment and verdict, matching the trace", async () => {
    const trace = await q("trace_revision", [rev, U.stephen]);
    const html = renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: rev }) }));
    expectMatchesTrace(html, trace);
    expect((trace as Trace).deliveries[0].submissions![0].criteria.find((c) => c.criterion_id === "AC-2")!.tasks).toEqual(["T-2"]);
  });

  it("the capability page shows the same per-criterion trace for the revision behind the capability", async () => {
    const trace = await q("trace_revision", [rev, U.stephen]);
    const html = renderToStaticMarkup(await CapabilitiesPage({ params: Promise.resolve({ projectId: state.project }) }));
    expect(html).toContain("CAP-TRACE");
    expectMatchesTrace(html, trace);
  });

  it("an assessment of not_satisfied shows in the words of the delivery screen (review of b9a22db5a)", async () => {
    const trace = await q("trace_revision", [rev, U.stephen]) as Trace;
    trace.deliveries[0].submissions![0].criteria[0].assessment!.verdict = "not_satisfied";
    const html = renderToStaticMarkup(TraceView({ trace, projectId: state.project }));
    expect(html).toContain("<td>not satisfied (v1)</td>");
    expect(html).not.toContain("not_satisfied");
  });
});
