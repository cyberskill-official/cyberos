// API conformance (architecture §3 error taxonomy; gen-draft-v1 deciding check "API contract conformance").
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { PUT as draftPut, GET as draftGet } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";
import { POST as draftsPost } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as admit } from "@/app/api/v1/admin/users/route";
import { POST as membersPost } from "@/app/api/v1/projects/[projectId]/members/route";
import { POST as objectAccess } from "@/app/api/v1/objects/[sha]/access/route";
import { POST as packagesPost } from "@/app/api/v1/projects/[projectId]/packages/route";
import { POST as revisionsPost } from "@/app/api/v1/packages/[packageId]/revisions/route";
import { POST as contributionsPost } from "@/app/api/v1/revisions/[revisionId]/contributions/route";
import { POST as readyPost } from "@/app/api/v1/revisions/[revisionId]/ready/route";
import { POST as approvePost } from "@/app/api/v1/revisions/[revisionId]/approve/route";
import { POST as exportsPost } from "@/app/api/v1/exports/route";
import { POST as inferencePost } from "@/app/api/v1/inference/requests/route";
import { POST as conversationsPost } from "@/app/api/v1/projects/[projectId]/conversations/route";

const rid = () => randomUUID();
beforeAll(boot);

describe("PUT /projects/:id/drafts/:draftId", () => {
  let draft: string;
  it("201 create · 200 saved · 409 conflict with both versions · 422 bad body · 404 non-member · 401 signed out · 404 unknown draft", async () => {
    as(U.stephen);
    const c = await res(draftsPost(req("POST", { title: "D", requestId: rid() }), ctx({ projectId: state.project })));
    expect(c.status).toBe(201); draft = c.body.draft_id;
    const p = (b: unknown) => res(draftPut(req("PUT", b), ctx({ projectId: state.project, draftId: draft })));
    expect((await p({ expectedVersion: 0, content: { a: 1 }, requestId: rid() })).status).toBe(200);
    const conflict = await p({ expectedVersion: 0, content: { a: 2 }, requestId: rid() });
    expect(conflict.status).toBe(409); expect(conflict.body.current.version).toBe(1); expect(conflict.body.yours.content).toEqual({ a: 2 });
    expect((await p({ expectedVersion: -1, content: {}, requestId: rid() })).status).toBe(422);
    expect((await p({ expectedVersion: 1, content: [], requestId: rid() })).status).toBe(422);
    expect((await p({ expectedVersion: 1, content: {}, requestId: "nope" })).status).toBe(422);
    as(U.outsider); expect((await p({ expectedVersion: 1, content: { a: 3 }, requestId: rid() })).status).toBe(404);
    as(null); expect((await p({ expectedVersion: 1, content: { a: 3 }, requestId: rid() })).status).toBe(401);
    as(U.stephen); expect((await res(draftPut(req("PUT", { expectedVersion: 0, content: {}, requestId: rid() }), ctx({ projectId: state.project, draftId: randomUUID() })))).status).toBe(404);
    const got = await res(draftGet(req("GET"), ctx({ projectId: state.project, draftId: draft })));   // read under RLS as the member
    expect(got.status).toBe(200); expect(got.body.id).toBe(draft); expect(got.body.current.version).toBe(1);
    as(U.outsider); expect((await res(draftGet(req("GET"), ctx({ projectId: state.project, draftId: draft })))).status).toBe(404);   // RLS hides it: as absent
  });
});

describe("admission and membership", () => {
  it("S admits (200); A cannot (403); A adds admitted member (201), non-admitted (422)", async () => {
    const NEW = "00000000-0000-4000-8000-000000000020";
    as(U.demo); expect((await res(admit(req("POST", { userId: NEW, email: "n@example.test", requestId: rid() })))).status).toBe(403);
    as(U.stephen); expect((await res(admit(req("POST", { userId: NEW, email: "n@example.test", requestId: rid() })))).status).toBe(200);
    expect((await res(membersPost(req("POST", { userId: NEW, requestId: rid() }), ctx({ projectId: state.project })))).status).toBe(201);
    expect((await res(membersPost(req("POST", { userId: U.pending, requestId: rid() }), ctx({ projectId: state.project })))).status).toBe(422);
  });
});

describe("POST /objects/:sha/access", () => {
  it("200 with a 60 s URL for a member · 404 non-member · 404 unbound · 422 bad sha", async () => {
    const SHA = "9".repeat(64);
    await state.db!.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 5, 'text/plain', $2, $3)`, [SHA, `evidence/${state.project}/${SHA}`, U.stephen]);
    await state.db!.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [SHA, state.project, U.stephen]);
    as(U.demo); const ok = await res(objectAccess(req("POST", { projectId: state.project }), ctx({ sha: SHA })));
    expect(ok.status).toBe(200); expect(ok.body.url).toContain("ttl=60"); expect(ok.body.expires_in_seconds).toBe(60);
    as(U.outsider); expect((await res(objectAccess(req("POST", { projectId: state.project }), ctx({ sha: SHA })))).status).toBe(404);
    as(U.stephen); expect((await res(objectAccess(req("POST", { projectId: state.project }), ctx({ sha: "8".repeat(64) })))).status).toBe(404);
    expect((await res(objectAccess(req("POST", { projectId: state.project }), ctx({ sha: "zz" })))).status).toBe(422);
  });
});

describe("package → ready → Gate 1 → export", () => {
  it("maps 201/422(blockers)/200/403/412/409/201 exactly", async () => {
    as(U.demo);
    const pkg = (await res(packagesPost(req("POST", { title: "P", requestId: rid() }), ctx({ projectId: state.project })))).body.package_id;
    const bad = await res(revisionsPost(req("POST", { content: { spec_set: {}, policy_version: "", criteria: [{ id: "AC-1", text: "t" }], plan: {}, tasks: [] }, requestId: rid() }), ctx({ packageId: pkg })));
    expect(bad.status).toBe(201);
    const blocked = await res(readyPost(req("POST", { subjectSha256: bad.body.content_sha256, requestId: rid() }), ctx({ revisionId: bad.body.revision_id })));
    expect(blocked.status).toBe(422); expect(blocked.body.blockers).toEqual(expect.arrayContaining(["policy version missing", "criterion AC-1 has no deciding check", "no bounded tasks"]));
    const good = await res(revisionsPost(req("POST", { predecessorId: null, content: { spec_set: {}, policy_version: "v0.1", criteria: [{ id: "AC-1", text: "t", check: "c" }], plan: {}, tasks: [{ id: "T-1" }] }, requestId: rid() }), ctx({ packageId: pkg })));
    const rev = good.body.revision_id; const sha = good.body.content_sha256;
    expect((await res(contributionsPost(req("POST", { humanId: U.demo, kind: "authored", agentLabel: "Claude", requestId: rid() }), ctx({ revisionId: rev })))).status).toBe(201);
    expect((await res(readyPost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId: rev })))).status).toBe(200);
    expect((await res(approvePost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId: rev })))).status).toBe(403);          // Demo is not the approver
    as(U.stephen);
    expect((await res(approvePost(req("POST", { subjectSha256: "0".repeat(64), requestId: rid() }), ctx({ revisionId: rev })))).status).toBe(412);
    const a = await res(approvePost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId: rev })));
    expect(a.status).toBe(200); expect(a.body.status).toBe("approved");
    const again = await res(approvePost(req("POST", { subjectSha256: sha, requestId: rid() }), ctx({ revisionId: rev })));
    expect(again.status).toBe(409); expect(again.body.decision_id).toBe(a.body.decision_id);
    as(U.demo);
    const bundle = await res(exportsPost(req("POST", { kind: "task-bundle", scope: { revisionId: rev }, requestId: rid() })));
    expect(bundle.status).toBe(201); expect(bundle.body.manifest.records[0].sha256).toBe(sha);
    expect((await res(exportsPost(req("POST", { kind: "project-archive", scope: { projectId: state.project }, requestId: rid() })))).status).toBe(403);
    expect((await res(exportsPost(req("POST", { kind: "zip", scope: {}, requestId: rid() })))).status).toBe(422);
  });
});

describe("POST /inference/requests", () => {
  it("423 profile unavailable, request captured; 422 missing conversation id", async () => {
    as(U.stephen);
    const d = (await res(draftsPost(req("POST", { title: "D2", requestId: rid() }), ctx({ projectId: state.project })))).body.draft_id;
    const c = (await res(conversationsPost(req("POST", { draftId: d, intent: "i", requestId: rid() }), ctx({ projectId: state.project })))).body.conversation_id;
    const r = await res(inferencePost(req("POST", { conversationId: c, requestId: rid() })));
    // the answer carries the declared code (T-GOD02-04c, DEC-403: "the reason each route answers changing with it"); the stored
    // refusal_reason keeps profile_unavailable (INFERENCE_REFUSAL_CODES)
    expect(r.status).toBe(423); expect(r.body.reason).toBe("sdd:profile_unavailable"); expect(r.body.request.schema).toBe("neutral-request/v1");
    expect((await res(inferencePost(req("POST", { requestId: rid() })))).status).toBe(422);
  });
});
