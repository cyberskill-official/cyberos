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
import { proposeOverride } from "@/domain/godActs";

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
      expect(p.body.rule_codes).toEqual([b.rule ?? "C-12"]);   // a member's act names only the chosen rule (DEC-437)
      return res(actApproval(req("POST", { statementSha256: p.body.statement_sha256, requestId: rid() }), ctx({ actId: p.body.act_id })));
    };
    const accept = async (b: Record<string, unknown> = {}) => res(acceptPost(req("POST", { submissionSha256: sub.content_sha256, requestId: rid(), generatedScope: await notApplicable(), ...b }), ctx({ submissionId: sub.submission_id })));
    as(U.stephen); expect((await accept()).status).toBe(422);                       // AC-16 not yet assessed
    as(U.demo); expect((await override()).status).toBe(403);                        // not a GOD holder
    // sm2-god-batch C-2: the proposal itself answers 412 for a digest that is not the subject's, and no act stays proposed
    const actsBefore = Number((await state.db!.query<{ n: string }>(`select count(*) as n from god_acts`)).rows[0].n);
    as(U.stephen); expect((await override({ subjectSha256: "f".repeat(64) })).status).toBe(412);
    expect(Number((await state.db!.query<{ n: string }>(`select count(*) as n from god_acts`)).rows[0].n)).toBe(actsBefore);
    expect((await override({ rule: "C-14" })).status).toBe(422);                   // integrity rule
    const o = await override(); expect(o.status).toBe(200); expect(o.body.result.rule_id).toBe("C-12");
    expect((await accept({ overrideId: "nope" })).status).toBe(422);
    expect((await accept({ overrideId: rid() })).status).toBe(404);
    const ok = await accept({ overrideId: o.body.result.override_id });
    expect(ok.status).toBe(200); expect(ok.body).toMatchObject({ status: "accepted", override_rule: "C-12", overridden_blockers: ["[sdd:criterion_not_assessed] criterion AC-16 not yet assessed"] });
    const again = await accept(); expect(again.status).toBe(409); expect(again.body.override_id).toBe(o.body.result.override_id);
    as(null); expect((await accept()).status).toBe(401); expect((await override()).status).toBe(401);
  });
  it("an unattended identity holding GOD: the act names C-06-membership too, is applied at proposal, and the route answers 200 with the override recorded (DEC-437)", async () => {
    // This identity holds no membership: only a current agent account does (0165). The memberships trigger refuses it with core:not_admitted.
    // So its override act names C-06-membership with the chosen rule (DEC-437), and record_override's membership check is set aside.
    // The act is applied at once under the standing statement. The route answers 200 with record_override's answer in `result`.
    // This closes the open item god02-override-200-applied (PRG-2800, PRG-2939).
    as(U.stephen);
    const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
      new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    const id = await res(registerIdentity(post("/api/v1/admin/identities", { name: "Override Job", answerableUserId: U.demo, unattended: true,
      expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: rid() })));
    expect(id.status).toBe(201);
    expect((await res(grantGod(post("/api/v1/admin/god/grants", { userId: id.body.identity_id, standingStatement: "Standing statement of Override Job.", requestId: rid() })))).status).toBe(201);
    const counts = async () => (await state.db!.query<{ o: number; a: number }>(
      `select (select count(*)::int from overrides where actor_id = $1) as o, (select count(*)::int from god_acts where holder = $1) as a`, [id.body.identity_id])).rows[0];
    as(null);                                                           // the credential alone, no session
    const r = await res(overridePost(post(`/api/v1/submissions/${sub.submission_id}/overrides`, { projectId: state.project, rule: "C-12",
      subjectSha256: sub.content_sha256, rationale: "applied by the unattended job", requestId: rid() }, { authorization: `Bearer ${id.body.credential}` }),
      ctx({ submissionId: sub.submission_id })));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "applied", rule_codes: ["C-12", "C-06-membership"], result: { status: "recorded", rule_id: "C-12" } });
    expect(Number((await counts()).o)).toBe(1); expect(Number((await counts()).a)).toBe(1);
    const act = (await state.db!.query<{ rule_codes: string[]; state: string }>(`select rule_codes, state from god_acts where holder = $1`, [id.body.identity_id])).rows[0];
    expect(act).toEqual({ rule_codes: ["C-12", "C-06-membership"], state: "applied" });
  });
  it("a person holding GOD who is not a member: the act names C-06-membership too, waits for its approver, and then answers 200 with one override recorded (DEC-437)", async () => {
    await q("grant_god", [U.outsider, U.stephen, rid()]);
    as(U.outsider);
    const p = await res(overridePost(req("POST", { projectId: state.project, rule: "C-12", subjectSha256: sub.content_sha256,
      rationale: "an outsider's override", requestId: rid() }), ctx({ submissionId: sub.submission_id })));
    expect(p.status).toBe(201); expect(p.body.rule_codes).toEqual(["C-12", "C-06-membership"]);
    expect(Number((await state.db!.query<{ n: number }>(`select count(*)::int as n from overrides where actor_id = $1`, [U.outsider])).rows[0].n)).toBe(0);
    const a = await res(actApproval(req("POST", { statementSha256: p.body.statement_sha256, requestId: rid() }), ctx({ actId: p.body.act_id })));
    expect(a.status).toBe(200); expect(a.body.result).toMatchObject({ status: "recorded", rule_id: "C-12", actor_id: U.outsider });
    expect(Number((await state.db!.query<{ n: number }>(`select count(*)::int as n from overrides where actor_id = $1`, [U.outsider])).rows[0].n)).toBe(1);
  });
  // An unattended identity that holds GOD, and the route's answer to its override (the credential alone, no session).
  const identityOverride = async (name: string, body: Record<string, unknown>) => {
    as(U.stephen);
    const post = (url: string, b: unknown, headers: Record<string, string> = {}) =>
      new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(b) });
    const id = await res(registerIdentity(post("/api/v1/admin/identities", { name, answerableUserId: U.demo, unattended: true,
      expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: rid() })));
    expect(id.status).toBe(201);
    expect((await res(grantGod(post("/api/v1/admin/god/grants", { userId: id.body.identity_id, standingStatement: `Standing statement of ${name}.`, requestId: rid() })))).status).toBe(201);
    as(null);
    const r = await res(overridePost(post(`/api/v1/submissions/${sub.submission_id}/overrides`, { projectId: state.project, subjectSha256: sub.content_sha256,
      rationale: "applied by the unattended job", requestId: rid(), ...body }, { authorization: `Bearer ${id.body.credential}` }), ctx({ submissionId: sub.submission_id })));
    const n = (await state.db!.query<{ o: number; a: number }>(`select (select count(*)::int from overrides where actor_id = $1) as o,
      (select count(*)::int from god_acts where holder = $1) as a`, [id.body.identity_id])).rows[0];
    return { r, overrides: Number(n.o), acts: Number(n.a) };
  };
  it("an identity's override of C-06-membership itself: the act names the code once, and the route answers 200 (review round 4, H1)", async () => {
    const { r, overrides, acts } = await identityOverride("Membership Override Job", { rule: "C-06-membership" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "applied", rule_codes: ["C-06-membership"], result: { status: "recorded", rule_id: "C-06-membership" } });
    expect({ overrides, acts }).toEqual({ overrides: 1, acts: 1 });
  });
  it("an identity names a project that does not hold the submission: 404, and no override and no act stay (review round 4, L4 a)", async () => {
    const other = (await q("create_project", ["Other project", U.stephen, U.stephen, rid()])).project_id as string;
    const { r, overrides, acts } = await identityOverride("Other Project Job", { projectId: other, rule: "C-12" });
    expect(r.status).toBe(404);
    expect({ overrides, acts }).toEqual({ overrides: 0, acts: 0 });
  });
  it("a failed membership read: proposeOverride throws, and no act is proposed (review round 4, L4 b)", async () => {
    const calls: string[] = [];
    const stub = { rpc: async (fn: string) => {
      calls.push(fn);
      if (fn === "god_subject_digest") return { data: { subject_sha256: "a".repeat(64) }, error: null };
      if (fn === "is_current_member") return { data: null, error: { message: "connection lost", code: "08006", details: "", hint: "" } };
      return { data: { status: "proposed" }, error: null };
    } } as unknown as Parameters<typeof proposeOverride>[0];
    await expect(proposeOverride(stub, { projectId: state.project, rule: "C-12", subjectKind: "delivery", subjectId: sub.submission_id,
      subjectSha256: sub.content_sha256, rationale: "r", actorId: U.outsider, requestId: rid() })).rejects.toThrow();
    expect(calls).toEqual(["is_current_god", "god_subject_digest", "is_current_member"]);   // the subject check asks first (C-2); the stub's caller holds no GOD
  });
});
