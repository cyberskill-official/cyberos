// T-GOD-01 route conformance (architecture §3 taxonomy): /admin/god/grants, /admin/god/revocations, /revisions/:id/overrides.
// T-GOD-02: /revisions/:id/approve with overrideId (422 override for another gate/subject · 412 override digest · 200 named).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as revocations } from "@/app/api/v1/admin/god/revocations/route";
import { POST as overrides } from "@/app/api/v1/revisions/[revisionId]/overrides/route";
import { POST as packagesPost } from "@/app/api/v1/projects/[projectId]/packages/route";
import { POST as revisionsPost } from "@/app/api/v1/packages/[packageId]/revisions/route";
import { POST as contributionsPost } from "@/app/api/v1/revisions/[revisionId]/contributions/route";
import { POST as readyPost } from "@/app/api/v1/revisions/[revisionId]/ready/route";
import { POST as approvePost } from "@/app/api/v1/revisions/[revisionId]/approve/route";
import { POST as actApproval } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { POST as registerIdentity } from "@/app/api/v1/admin/identities/route";

const rid = () => randomUUID();
beforeAll(boot);
// the statement step (T-GOD02-04a review round 1, H1): the overrides route proposes the GOD act and answers 201 with the statement;
// the approver approves it naming the statement's digest, and the approval's answer carries record_override's in `result`
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the routes' JSON answers
async function overrideStep(proposal: Promise<{ status: number; body: any }>) {
  const p = await proposal; if (p.status !== 201) return p;
  expect(p.body).toMatchObject({ status: "proposed", operation: "record_override", subject_kind: "projects", statement: expect.any(String) });
  return res(actApproval(req("POST", { statementSha256: p.body.statement_sha256, requestId: rid() }), ctx({ actId: p.body.act_id })));
}

describe("GOD grants/revocations and overrides", () => {
  let revisionId: string; let sha: string;
  it("201 grant · 200 unchanged · 403 non-S · 422 bad body · 401 signed out", async () => {
    as(U.demo);
    expect((await res(grants(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(403);
    as(null);
    expect((await res(grants(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(401);
    as(U.stephen);
    expect((await res(grants(req("POST", { userId: "nope", requestId: rid() })))).status).toBe(422);
    expect((await res(grants(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(201);
    expect((await res(grants(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(200);
  });
  it("201 proposed and 200 applied override · 403 non-holder · 412 stale digest · 422 integrity rule · 404 unknown revision", async () => {
    as(U.stephen);
    const p = await res(packagesPost(req("POST", { title: "P", requestId: rid() }), ctx({ projectId: state.project })));
    const content = { spec_set: { title: "t", text: "x" }, policy_version: "CONST-SDD-001 v0.2", criteria: [{ id: "AC-34", text: "v", check: "c" }], plan: { text: "p" }, tasks: [{ id: "T-GOD-01" }], adr_refs: [] };
    const r = await res(revisionsPost(req("POST", { predecessorId: null, content, requestId: rid() }), ctx({ packageId: p.body.package_id })));
    expect(r.status).toBe(201); revisionId = r.body.revision_id; sha = r.body.content_sha256;
    const post = (b: unknown, id = revisionId) => overrideStep(res(overrides(req("POST", b), ctx({ revisionId: id }))));
    const body = (over: Record<string, unknown> = {}) => ({ projectId: state.project, rule: "C-11", subjectSha256: sha, rationale: "route test", requestId: rid(), ...over });
    as(U.demo);
    expect((await post(body())).status).toBe(403);
    as(U.stephen);
    expect((await post(body({ subjectSha256: "0".repeat(64) }))).status).toBe(412);
    expect((await post(body({ rule: "C-14" }))).status).toBe(422);
    expect((await post(body({ rationale: "" }))).status).toBe(422);
    expect((await post(body(), randomUUID())).status).toBe(404);
    const ok = await post(body());
    expect(ok.status).toBe(200);
    expect(ok.body.result).toMatchObject({ status: "recorded", rule_id: "C-11", subject_id: revisionId, actor_id: U.stephen });
  });
  it("an unattended identity's override on a revision: the act names C-06-membership too and the route answers 200 applied (DEC-437)", async () => {
    // The revisions route calls the same proposeOverride as the submissions route (tests/api/gate2_overrides.test.ts).
    as(U.stephen);
    const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
      new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    const id = await res(registerIdentity(post("/api/v1/admin/identities", { name: "Revision Override Job", answerableUserId: U.demo, unattended: true,
      expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: rid() })));
    expect(id.status).toBe(201);
    expect((await res(grants(post("/api/v1/admin/god/grants", { userId: id.body.identity_id, standingStatement: "Standing statement of Revision Override Job.", requestId: rid() })))).status).toBe(201);
    as(null);                                                           // the credential alone, no session
    const r = await res(overrides(post(`/api/v1/revisions/${revisionId}/overrides`, { projectId: state.project, rule: "C-11", subjectSha256: sha,
      rationale: "applied by the unattended job", requestId: rid() }, { authorization: `Bearer ${id.body.credential}` }), ctx({ revisionId })));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "applied", rule_codes: ["C-11", "C-06-membership"],
      result: { status: "recorded", rule_id: "C-11", subject_id: revisionId, actor_id: id.body.identity_id } });
  });
  it("200 revoke · 200 unchanged · 403 non-S; overrides survive", async () => {
    as(U.demo);
    expect((await res(revocations(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(403);
    as(U.stephen);
    const a = await res(revocations(req("POST", { userId: U.stephen, requestId: rid() })));
    expect(a.status).toBe(200); expect(a.body.status).toBe("revoked");
    expect((await res(revocations(req("POST", { userId: U.stephen, requestId: rid() })))).body.status).toBe("unchanged");
    // the revoked holder's override survives (the identity's override of DEC-437 on this revision is another holder's)
    const n = await state.db!.query<{ n: number }>(`select count(*)::int as n from overrides where subject_id = $1 and actor_id = $2`, [revisionId, U.stephen]);
    expect(n.rows[0].n).toBe(1);
  });
  it("T-GOD-02: approve citing an override — 422 review required without it · 422 override for another gate · 404 unknown · 200 names it", async () => {
    as(U.stephen);
    expect((await res(grants(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(201);   // re-grant after the revocation above
    expect((await res(contributionsPost(req("POST", { humanId: U.stephen, kind: "authored", agentLabel: "Claude", requestId: rid() }), ctx({ revisionId })))).status).toBe(201);
    expect((await res(readyPost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId })))).status).toBe(200);
    const approve = (b: Record<string, unknown>) => res(approvePost(req("POST", { subjectSha256: sha, requestId: rid(), ...b }), ctx({ revisionId })));
    expect((await approve({})).status).toBe(422);                                                         // Stephen contributed; no review (C-11)
    expect((await approve({ overrideId: "nope" })).status).toBe(422);
    expect((await approve({ overrideId: randomUUID() })).status).toBe(404);
    const c12 = await overrideStep(res(overrides(req("POST", { projectId: state.project, rule: "C-12", subjectSha256: sha, rationale: "wrong gate", requestId: rid() }), ctx({ revisionId }))));
    expect((await approve({ overrideId: c12.body.result.override_id })).status).toBe(422);
    const c11 = (await state.db!.query<{ id: string }>(`select id from overrides where subject_id = $1 and rule_id = 'C-11'`, [revisionId])).rows[0].id;   // recorded in the test above
    const a = await approve({ overrideId: c11 });
    expect(a.status).toBe(200); expect(a.body).toMatchObject({ status: "approved", override_id: c11, override_rule: "C-11" });
    expect((await approve({})).status).toBe(409);
  });
});
