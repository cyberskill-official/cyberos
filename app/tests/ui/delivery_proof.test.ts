// T-STATE01-05 (REQ-J05-08, AC-61; plan §6 row 61; REC-AUDIT-005 db-delivery-2 #0, #1): the delivery page lists the runs the shown
// version names and, beside each without a proof by the evidence reviewer, offers the current evidence reviewer who did not create
// the run one control (verdict, notes, generated units) that posts to the proof route; recording stores the proof against that run.
// A run no delivery names is not listed on the home queue, and its proof by direct request is still stored. Before migration 0107
// and this page, no screen recorded a proof. The real page and route run against the PGlite-backed harness.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement, type ReactNode } from "react";
import { boot, as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { ProofActions, proofCall, type NamedRun } from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ProofActions";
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
const CONTROL = `aria-label="Proof verdict for ${NAMED}`;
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
  const k = await q("create_generation_contract", [state.project, rev.revision_id, "gen-p", "e".repeat(64), JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
    "{}", "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-61" }]), U.stephen, rid()]);   // bound to the revision by the approver (AC-95)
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
    expect(html).toContain(CONTROL);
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
      as(who); expect(await page()).not.toContain(CONTROL);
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
    expect(html).not.toContain(CONTROL);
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
  // state01-review-lows: the behaviour of the control, not its source text. Its hook (useAction) is replaced by one that this test holds.
  it("the control is off while a record is in flight or the page refreshes, and one press sends proofCall's request one time", async () => {
    const calls: unknown[][] = []; let busy = false;
    const announce = await import("@/ui/announce");
    const spy = vi.spyOn(announce, "useAction").mockImplementation(() => ({ run: (...a: unknown[]) => { calls.push(a); return Promise.resolve(null); }, busy, region: null }) as never);
    try {
      const run: NamedRun = { id: "r1", kind: "repair", output_commit: null, recorded_by: "a", proof: null, can_prove: true, contract_refusal: null, reviewer_refusal: null, uncounted_proof: null };
      let press: (() => void) | undefined;
      const find = (n: ReactNode): void => { if (Array.isArray(n)) { n.forEach(find); return; }
        const e = n as ReactElement<{ children?: ReactNode; onClick?: () => void }> | null;
        if (e && typeof e === "object" && "props" in e) { if (e.type === "button") press = e.props.onClick; find(e.props.children); } };
      const Probe = () => { const el = ProofActions({ run, place: 1, generatedUnits: [] }); find(el); return el; };
      const html = () => renderToStaticMarkup(createElement(Probe));
      expect(html()).not.toMatch(/<button[^>]* disabled/);
      press!(); expect(calls).toHaveLength(1); expect(calls[0][0]).toEqual(proofCall("r1", "pass", "", []));
      busy = true; expect(html()).toMatch(/<button[^>]* disabled=""[^>]*>Record proof/);
    } finally { spy.mockRestore(); }
  });
});

// T-STATE02-04 (AC-95): a proof is offered only where Gate 2 can count it, and the page says why a run has no proof control.
describe("a run whose generation contract is not approved for the delivered revision (AC-95)", () => {
  const lead = "A proof of this run does not count at delivery acceptance (Gate 2): ";
  it("the evidence reviewer sees no control and no home item, and the page gives the reason and the way out; a direct proof is stored and changes neither", async () => {
    const deliver = async (title: string, contract: { revision: string | null; by: string }) => {
      const p = (await q("create_package", [state.project, title, U.stephen, rid()])).package_id;
      const rev = await q("create_revision", [p, null, JSON.stringify({ spec_set: { title, text: "..." }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: "p" },
        tasks: [{ id: "T-STATE02-04" }], criteria: [{ id: "AC-95", text: "proof", check: "t" }] }), U.demo, rid()]);
      await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]); await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
      await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
      const k = await q("create_generation_contract", [state.project, contract.revision === "own" && contract.by === U.stephen ? rev.revision_id : contract.revision === "own" ? null : contract.revision, title, "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]",
        JSON.stringify([{ check: "c", criterion: "AC-95" }]), contract.by, rid()]);
      // bound by a person who is not the approver: the state of a GOD act or of a row from before 0104 (the function refuses it)
      if (contract.revision === "own" && contract.by !== U.stephen) k.contract_id = (await state.db!.query<{ id: string }>(`insert into generation_contracts (project_id, revision_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
        select project_id, $2, name || ' copy', version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, now(), created_by from generation_contracts where id = $1 returning id`, [k.contract_id, rev.revision_id])).rows[0].id;
      const run = (await q("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", "{}", "{}", "[]", "{}", "agent", "env", "{}", title, JSON.stringify({ [UNIT]: "d".repeat(64) }),
        JSON.stringify([{ check: "c", criterion: "AC-95", outcome: "pass", evidence: "r" }]), "[]", "[]", U.demo, rid()])).run_manifest_id;
      const d = (await q("submit_delivery", [p, null, title, rev.revision_id, rev.content_sha256, title, OUT, "Claude Code", JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
        JSON.stringify([{ criterion_id: "AC-95", result: "pass", summary: "ok" }]), null, U.demo, rid(), JSON.stringify([run])])).delivery_id;
      return { run, d, html: async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: p, deliveryId: d }) })) };
    };
    const other = (await state.db!.query<{ r: string }>(`select revision_id as r from submissions where delivery_id = $1`, [delivery])).rows[0].r;
    for (const [title, contract, words] of [["commit u1", { revision: null, by: U.stephen }, "is not for the revision that this version implements"],
      ["commit u2", { revision: other, by: U.stephen }, "is not for the revision that this version implements"],
      ["commit u3", { revision: "own", by: U.demo }, "was not approved by the project approver of that time"]] as const) {
      const x = await deliver(title, contract); as(R);
      const said = `${lead}its generation contract ${words}. A version that changes generated units needs a proof that counts. To get one, the project approver records a generation contract for this revision. Then the submitter submits a new version that names a run of that contract.`;
      let html = await x.html(); expect(html, title).toContain(said); expect(html).not.toContain("Proof verdict for ");
      expect((await proofItems(R)).filter((w) => w.href.endsWith(x.d))).toEqual([]);
      expect((await post(x.run, "pass", "by direct request", [])).status).toBe(201);
      html = await x.html(); expect(html).toContain("proof <strong>pass</strong>"); expect(html).toContain(said);
    }
    const ok = await deliver("commit u4", { revision: "own", by: U.stephen }); as(R);
    const html = await ok.html(); expect(html).toContain("Proof verdict for "); expect(html).not.toContain(lead);
    expect((await proofItems(R)).filter((w) => w.href.endsWith(ok.d))).toHaveLength(1);
  });
});
