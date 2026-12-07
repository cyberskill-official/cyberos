// T-GOD-02b route conformance: /submissions/:id/overrides and /submissions/:id/accept with overrideId (architecture §3 taxonomy).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as acceptPost } from "@/app/api/v1/submissions/[submissionId]/accept/route";
import { POST as overridePost } from "@/app/api/v1/submissions/[submissionId]/overrides/route";
import { POST as actApproval } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { POST as registerIdentity } from "@/app/api/v1/admin/identities/route";
import { POST as grantGod } from "@/app/api/v1/admin/god/grants/route";

const rid = () => randomUUID();
let sub: { submission_id: string; content_sha256: string };
let q: (fn: string, args: unknown[]) => Promise<any>;
// Every Gate 2 request states generated scope (AC-42, T-EVID01-01): "not applicable" against the current inventory version.
const notApplicable = async () => ({ applies: false, changedUnits: ["app/src/hand-written.ts"], coverageVersion: await q("coverage_inventory_version", [state.project]) });
beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-16", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  sub = await q("submit_delivery", [pkg, null, "R", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-16", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  await q("grant_god", [U.stephen, U.stephen, rid()]);
});

describe("Gate 2 with a GOD override", () => {
  it("403 non-holder · 412 digest · 422 integrity rule · 201 proposed and 200 applied C-12 · 422 bad id · 404 unknown · 200 accepted naming it · 409 · 401", async () => {
    // the statement step (T-GOD02-04a review round 1, H1): the route proposes the GOD act (201 with the statement), its approver approves
    // it naming the statement's digest, and the approval's answer carries record_override's in `result`
    const override = async (b: Record<string, unknown> = {}) => {
      const p = await res(overridePost(req("POST", { projectId: state.project, rule: "C-12", subjectSha256: sub.content_sha256,
        rationale: "evidence accepted by the GOD holder on review", requestId: rid(), ...b }), ctx({ submissionId: sub.submission_id })));
      if (p.status !== 201) return p;
      expect(p.body).toMatchObject({ status: "proposed", operation: "record_override", statement: expect.any(String) });
      return res(actApproval(req("POST", { statementSha256: p.body.statement_sha256, requestId: rid() }), ctx({ actId: p.body.act_id })));
    };
    const accept = async (b: Record<string, unknown> = {}) => res(acceptPost(req("POST", { submissionSha256: sub.content_sha256, requestId: rid(), generatedScope: await notApplicable(), ...b }), ctx({ submissionId: sub.submission_id })));
    as(U.stephen); expect((await accept()).status).toBe(422);                       // AC-16 not yet assessed
    as(U.demo); expect((await override()).status).toBe(403);                        // not a GOD holder
    as(U.stephen); expect((await override({ subjectSha256: "f".repeat(64) })).status).toBe(412);
    expect((await override({ rule: "C-14" })).status).toBe(422);                   // integrity rule
    const o = await override(); expect(o.status).toBe(200); expect(o.body.result.rule_id).toBe("C-12");
    expect((await accept({ overrideId: "nope" })).status).toBe(422);
    expect((await accept({ overrideId: rid() })).status).toBe(404);
    const ok = await accept({ overrideId: o.body.result.override_id });
    expect(ok.status).toBe(200); expect(ok.body).toMatchObject({ status: "accepted", override_rule: "C-12", overridden_blockers: ["criterion AC-16 not yet assessed"] });
    const again = await accept(); expect(again.status).toBe(409); expect(again.body.override_id).toBe(o.body.result.override_id);
    as(null); expect((await accept()).status).toBe(401); expect((await override()).status).toBe(401);
  });
  it("an unattended identity holding GOD: the act is applied at proposal, so record_override's refusal is the route's answer; nothing recorded (review round 10, L3)", async () => {
    // An identity holds no membership (REQ-GOD-02; the memberships trigger refuses it with core:not_admitted).
    // The act names only the rule that the caller chose (here C-12). So no act sets aside record_override's C-06-membership check
    // for an identity. The act is applied at once, the check refuses it, and the route answers 404. Nothing is recorded.
    // No test reaches the 200 for status "applied" yet. The open item god02-override-200-applied (PRG-2800, PRG-2939) holds this.
    as(U.stephen);
    const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
      new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    const id = await res(registerIdentity(post("/api/v1/admin/identities", { name: "Override Job", answerableUserId: U.demo, unattended: true,
      expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: rid() })));
    expect(id.status).toBe(201);
    expect((await res(grantGod(post("/api/v1/admin/god/grants", { userId: id.body.identity_id, standingStatement: "Standing statement of Override Job.", requestId: rid() })))).status).toBe(201);
    const counts = async () => (await state.db!.query<{ o: number; a: number }>(
      `select (select count(*) from overrides where actor_id = $1) as o, (select count(*) from god_acts where holder = $1) as a`, [id.body.identity_id])).rows[0];
    as(null);                                                           // the credential alone, no session
    const r = await res(overridePost(post(`/api/v1/submissions/${sub.submission_id}/overrides`, { projectId: state.project, rule: "C-12",
      subjectSha256: sub.content_sha256, rationale: "applied by the unattended job", requestId: rid() }, { authorization: `Bearer ${id.body.credential}` }),
      ctx({ submissionId: sub.submission_id })));
    expect(r.status).toBe(404);
    expect(await counts()).toEqual({ o: 0, a: 0 });
  });
});
