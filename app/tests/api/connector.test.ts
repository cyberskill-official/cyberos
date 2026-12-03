import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as codes } from "@/app/api/v1/devices/pairing-codes/route";
import { POST as pair } from "@/app/api/v1/connector/pair/route";
import { POST as claim } from "@/app/api/v1/connector/claim/route";
import { POST as result } from "@/app/api/v1/connector/jobs/[jobId]/result/route";
import { POST as draftsPost } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as conversationsPost } from "@/app/api/v1/projects/[projectId]/conversations/route";
// Each request carries its route's own address, so the module guard reads the route it serves (review round 11, L-e).
// Synthetic fixtures run at tier T1 (DEC-019); the assurance rules themselves are tested in route_assurance.test.ts.
const T1 = { assurance: { tier: "T1" } };
import { POST as inferencePost } from "@/app/api/v1/inference/requests/route";
const rid = () => randomUUID();
/** A device-signed request to the connector route at `path` (each test names its route's own address, T-MOD01-08 audit, L-6). */
const auth = (token: string, body?: unknown, path = "/api/v1/connector/claim") => new Request(`http://test.local${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
beforeAll(boot);
describe("connector over HTTP", () => {
  it("pair (201, token once) → claim (401 without token, 200 none/claimed) → result (200 stored, not applied); bad token 403", async () => {
    as(U.demo);
    const code = (await res(codes(req("POST", { requestId: rid() }, "http://test.local/api/v1/devices/pairing-codes")))).body.code;
    const p = await res(pair(req("POST", { code, deviceName: "mac" }, "http://test.local/api/v1/connector/pair"))); expect(p.status).toBe(201); const token = p.body.device_token; expect(token).toMatch(/^cyb_/);
    expect((await res(claim(req("POST", undefined, "http://test.local/api/v1/connector/claim")))).status).toBe(401);   // the route's own address (review round 10, L4)
    expect((await res(claim(auth("cyb_wrong_token_value_xxxxxxxx")))).status).toBe(403);
    expect((await res(claim(auth(token)))).body.status).toBe("none");
    const local = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
    await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, local, U.stephen]);
    const d = (await res(draftsPost(req("POST", { title: "D", requestId: rid() }, `http://test.local/api/v1/projects/${state.project}/drafts`), ctx({ projectId: state.project })))).body.draft_id;
    const c = (await res(conversationsPost(req("POST", { draftId: d, intent: "i", requestId: rid() }, `http://test.local/api/v1/projects/${state.project}/conversations`), ctx({ projectId: state.project })))).body.conversation_id;
    const q = await res(inferencePost(req("POST", { conversationId: c, profileId: local, requestId: rid() }, "http://test.local/api/v1/inference/requests"))); expect(q.status).toBe(202);
    const cl = await res(claim(auth(token))); expect(cl.body).toMatchObject({ status: "claimed", job_id: q.body.job_id });
    const r = await res(result(auth(token, { requestId: rid(), claimId: cl.body.claim_id, observed: T1, proposal: { intent: "from local model" } }, `/api/v1/connector/jobs/${q.body.job_id}/result`), ctx({ jobId: q.body.job_id })));
    expect(r.status).toBe(200); expect(r.body).toMatchObject({ status: "stored", applied: false });
    expect((await res(result(auth(token, { requestId: rid(), claimId: cl.body.claim_id, observed: T1, proposal: {} }, `/api/v1/connector/jobs/${q.body.job_id}/result`), ctx({ jobId: q.body.job_id })))).status).toBe(412);   // no longer held
  });
});
