// T-STATE01-05 (REQ-J05-08, AC-61; plan §6 row 61; REC-AUDIT-005 db-delivery-2 #0, #1): the delivery page lists the runs the shown
// version names and, beside each without a proof by the evidence reviewer, offers the current evidence reviewer who did not create
// the run one control (verdict, notes, generated units) that posts to the proof route; recording stores the proof against that run.
// A run no delivery names is not listed on the home queue, and its proof by direct request is still stored. Before migration 0107
// and this page, no screen recorded a proof. The real page and route run against the PGlite-backed harness.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { proofCall } from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ProofActions";
import { intentRequest } from "@/ui/outcomes";
import { POST as proofRoute } from "@/app/api/v1/run-manifests/[runId]/proofs/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver
const UNIT = "app/src/generated.ts";
const OUT = "ab".repeat(32);   // the output's digest: the page names it as the output fingerprint (review L-2 of N2)
let pkg: string; let delivery: string; let named: string; let unnamed: string;
const page = async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: delivery }) }));
// the one named run, by its place and name, never its id (review M-4 of N2); the unnamed run never has a control
const NAMED = "1. clean-regeneration run recorded by ";
const control = (_run: string) => `aria-label="Proof verdict for ${NAMED}`;
const proofItems = async (actor: string) => ((await q("resume_view", [actor])) as unknown as { projects: Array<{ project_id: string; waiting: Array<{ kind: string; label: string; href: string }> }> })
  .projects.find((p) => p.project_id === state.project)!.waiting.filter((w) => w.kind === "proof");
const post = (run: string, verdict: string, notes: string, units: string[]) => {
  const c = proofCall(run, verdict, notes, units);
  expect(c.url).toBe(`/api/v1/run-manifests/${run}/proofs`);
  return res(proofRoute(req("POST", { ...c.body, requestId: rid() }), ctx({ runId: run })));
};

beforeAll(async () => {
  await boot();
  await state.db!.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  await q("record_coverage_unit", [state.project, UNIT, "generated", "generated from the spec", "{}", "eligible", U.stephen, rid()]);
  pkg = (await q("create_package", [state.project, "Proved", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: { title: "p", text: "..." }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: "p" },
    tasks: [{ id: "T-STATE01-05" }], criteria: [{ id: "AC-61", text: "proof", check: "t" }] });
  const rev = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
  const k = await q("create_generation_contract", [state.project, null, "gen-p", "e".repeat(64), JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
    "{}", "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-61" }]), U.demo, rid()]);
  const run = async (output: string) => (await q("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", "{}", "{}",
    JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]), "{}", "agent", "env", "{}", output, JSON.stringify({ [UNIT]: "d".repeat(64) }),
    JSON.stringify([{ check: "c", criterion: "AC-61", outcome: "pass", evidence: "r" }]), "[]", "[]", U.demo, rid()])).run_manifest_id;
  named = await run("commit p1"); unnamed = await run("commit p2");
  delivery = (await q("submit_delivery", [pkg, null, "Proof delivery", rev.revision_id, rev.content_sha256, "commit p1", OUT, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-61", result: "pass", summary: "ok" }]), null, U.demo, rid(),
    JSON.stringify([named])])).delivery_id;
});

describe("a regeneration proof is recorded on the delivery page (AC-61)", () => {
  it("lists the run the version names and offers the proof control to the evidence reviewer only, never to the run's creator", async () => {
    as(R);
    const html = await page();
    const who = html.match(/Proof verdict for 1\. clean-regeneration run recorded by ([^"]+)"/)?.[1] ?? "";
    expect(who).not.toBe("");
    const name = `${NAMED}${who}`;
    expect(html).toContain(`${name} <details class="app-inline-block"><summary>run id</summary><code>${named}</code></details>, for commit p1`);
    expect(html).toContain(control(named));
    expect(html).toContain(`<button aria-label="Record proof for ${name}">Record proof</button>`);   // names its run (review round 1)
    expect(html).toContain(`aria-label="Proof notes for ${name}"`);
    expect(html).toMatch(new RegExp(`aria-label="Generated units the proof of ${name.replace(/[.]/g, "\\.")} covers"[^>]*>.*<option value="${UNIT}">`));
    // a run's id only in its folded detail, where a blocker that names the full id can be matched (REQ-UI-05 (4); review R-1 of N2)
    expect(html).toContain(`<details class="app-inline-block"><summary>run id</summary><code>${named}</code></details>`);
    const outsideDetail = html.replace(/<details[^>]*>[\s\S]*?<\/details>/g, "");
    expect(outsideDetail).not.toContain(named.slice(0, 8));
    expect(outsideDetail).not.toContain(unnamed.slice(0, 8));
    expect(html.match(/Proof verdict for /g)).toHaveLength(1);
    expect(html).toContain(`output <details class="app-inline-block"><summary>output fingerprint</summary><code title="${OUT}">${OUT.slice(0, 12)}…</code></details>`);
    const item = html.slice(html.lastIndexOf(`${name} <details`));
    expect(item.slice(0, item.indexOf("</li>"))).not.toMatch(/\b(C|DEC|AC|REQ)-\d/);   // plain words on screen (REQ-UI-02)
    for (const who of [U.demo, U.stephen]) {          // the run's creator; a member who is not the evidence reviewer
      as(who); expect(await page()).not.toContain(control(named));
    }
  });

  it("the home item opens this delivery page; recording through the route stores the proof against that run and ends the offer", async () => {
    const [w] = await proofItems(R);
    expect(w.href).toBe(`/projects/${state.project}/packages/${pkg}/deliveries/${delivery}`);
    as(U.demo);
    expect((await post(named, "pass", "", [])).status).toBe(403);   // the run's creator is refused by the route too
    as(R);
    const r = await post(named, "pass", "regenerated cleanly", [UNIT]);
    expect(r.status).toBe(201);
    const stored = (await state.db!.query<{ run_manifest_id: string; assessed_by: string; verdict: string; notes: string }>(
      `select run_manifest_id, assessed_by, verdict, notes from proofs where id = $1`, [r.body.proof_id])).rows[0];
    expect(stored).toEqual({ run_manifest_id: named, assessed_by: R, verdict: "pass", notes: "regenerated cleanly" });
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from coverage_units where unit = $1 and last_proof_id = $2`, [UNIT, r.body.proof_id])).rows[0].n).toBe(1);
    const html = await page();
    expect(html).not.toContain(control(named));
    expect(html).toContain("proof <strong>pass</strong> by the evidence reviewer reviewer@example.test");
    expect(await proofItems(R)).toEqual([]);
  });

  it("a run no delivery names is not listed, and its proof by direct request is stored", async () => {
    expect((await proofItems(R)).filter((w) => w.label.includes(unnamed.slice(0, 8)))).toEqual([]);
    as(R);
    const r = await post(unnamed, "fail", "outputs differ", []);
    expect(r.status).toBe(201);
    expect((await state.db!.query<{ run_manifest_id: string }>(`select run_manifest_id from proofs where id = $1`, [r.body.proof_id])).rows[0].run_manifest_id).toBe(unnamed);
  });
});

// Review round 1: Record proof had no busy state and made a new request id per click, so a double click stored two proofs.
describe("Record proof sends one proof per intent", () => {
  it("a retry of the same intent reuses its request id; a changed intent gets a new one", () => {
    let n = 0; const fresh = () => `id-${++n}`;
    const a = intentRequest(null, "k1", fresh);
    expect(intentRequest(a, "k1", fresh)).toBe(a);
    expect(intentRequest(a, "k2", fresh)).toEqual({ key: "k2", id: "id-2" });
  });
  it("the control is off while a record is in flight or the page refreshes, and sends the intent's request id", () => {
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "ProofActions.tsx"), "utf8");
    expect(src).toMatch(/setBusy\(true\);\s*try \{[\s\S]*\} finally \{ setBusy\(false\); \}/);
    expect(src).toMatch(/const c = proofCall\([^;]+\);\s*const r = await sendIntent\(c\);/);   // the intent form (T-STATE02-02)
    expect(src).toMatch(/disabled=\{busy \|\| s\.refreshing\} onClick=\{\(\) => void record\(\)\}>Record proof</);
  });
});
