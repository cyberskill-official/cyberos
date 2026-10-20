// T-GUI04-01 route conformance (architecture §3 taxonomy): POST /packages/:id/deliveries.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as packagesPost } from "@/app/api/v1/projects/[projectId]/packages/route";
import { POST as revisionsPost } from "@/app/api/v1/packages/[packageId]/revisions/route";
import { POST as contributionsPost } from "@/app/api/v1/revisions/[revisionId]/contributions/route";
import { POST as readyPost } from "@/app/api/v1/revisions/[revisionId]/ready/route";
import { POST as approvePost } from "@/app/api/v1/revisions/[revisionId]/approve/route";
import { POST as deliveriesPost } from "@/app/api/v1/packages/[packageId]/deliveries/route";

const rid = () => randomUUID();
beforeAll(boot);

describe("POST /packages/:id/deliveries", () => {
  it("201 submitted · 422 bad body / unapproved / contradictory · 412 stale digest · 404 non-member · 401 signed out · 404 unknown package", async () => {
    as(U.stephen);
    const p = await res(packagesPost(req("POST", { title: "D", requestId: rid() }), ctx({ projectId: state.project })));
    const packageId = p.body.package_id;
    const content = { spec_set: { title: "t", text: "x" }, policy_version: "CONST-SDD-001 v0.3", criteria: [{ id: "AC-15", text: "v", check: "c" }], plan: { text: "p" }, tasks: [{ id: "T-GUI04-01" }], adr_refs: [] };
    as(U.demo);
    const r = await res(revisionsPost(req("POST", { predecessorId: null, content, requestId: rid() }), ctx({ packageId })));
    const revisionId = r.body.revision_id; const sha = r.body.content_sha256;
    const body = (over: Record<string, unknown> = {}) => ({ title: "Result", revisionId, revisionSha256: sha, outputRef: "commit abc1234", toolLabel: "Claude Code",
      declarations: [{ human_id: U.demo, role: "contributor", agent_label: null }], evidence: [{ criterion_id: "AC-15", result: "pass", summary: "ok" }], requestId: rid(), ...over });
    const post = (b: unknown, id = packageId) => res(deliveriesPost(req("POST", b), ctx({ packageId: id })));

    expect((await post(body())).status).toBe(422);                                      // revision not yet approved
    await res(contributionsPost(req("POST", { humanId: U.demo, kind: "authored", requestId: rid() }), ctx({ revisionId })));
    await res(readyPost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId })));
    as(U.stephen); expect((await res(approvePost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId })))).status).toBe(200);

    as(U.demo);
    const ok = await post(body());
    expect(ok.status).toBe(201); expect(ok.body.version).toBe(1); expect(ok.body.blockers).toEqual([]);
    expect((await post(body({ outputRef: "" }))).status).toBe(422);
    expect((await post(body({ revisionSha256: "f".repeat(64) }))).status).toBe(412);
    expect((await post(body({ declarations: [{ human_id: U.demo, role: "contributor" }, { human_id: U.demo, role: "contributor" }] }))).status).toBe(422);
    expect((await post(body({ evidence: "not an array" }))).status).toBe(422);
    const badTime = await post(body({ evidence: [{ criterion_id: "AC-15", result: "pass", summary: "ok", observed_at: "yesterday" }] }));   // audit4-F050
    expect(badTime.status).toBe(422); expect(badTime.body.message).toMatch(/observed_at must be an ISO 8601 time/);
    // DEC-133: the named runs reach the transition, which checks them; a malformed list is refused before it
    expect((await post(body({ runs: "run-1" }))).status).toBe(422);
    expect((await post(body({ runs: ["run-1"] }))).body.message).toMatch(/runs\[0\]/);
    const unknownRun = await post(body({ runs: [randomUUID()] }));
    expect(unknownRun.status).toBe(422); expect(unknownRun.body.message).toMatch(/is not a run manifest of this project/);
    expect((await post(body(), randomUUID())).status).toBe(404);
    as(U.outsider); expect((await post(body())).status).toBe(404);
    as(null); expect((await post(body())).status).toBe(401);
  });
});
