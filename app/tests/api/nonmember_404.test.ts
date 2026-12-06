// DEC-160 ("1A") extended to the API (2026-10-20): a signed-in person who is not a current member of the thing's project gets the
// same 404 and body for an id that exists as for one that does not, so the API never confirms existence to a non-member; a member
// whose role does not allow the action still gets 403; a permitted member still gets 200 (migration 0086).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as packagesPost } from "@/app/api/v1/projects/[projectId]/packages/route";
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { GET as handoffsGet } from "@/app/api/v1/packages/[packageId]/handoffs/route";
import { POST as authorizationPost } from "@/app/api/v1/packages/[packageId]/authorization/route";
import { POST as revisionsPost } from "@/app/api/v1/packages/[packageId]/revisions/route";
import { POST as deliveriesPost } from "@/app/api/v1/packages/[packageId]/deliveries/route";
import { GET as traceGet } from "@/app/api/v1/revisions/[revisionId]/trace/route";
import { POST as approvePost } from "@/app/api/v1/revisions/[revisionId]/approve/route";
import { GET as deliveryGet } from "@/app/api/v1/deliveries/[deliveryId]/route";
import { POST as acceptPost } from "@/app/api/v1/submissions/[submissionId]/accept/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import { POST as accessPost } from "@/app/api/v1/objects/[sha]/access/route";
import { POST as exportsPost } from "@/app/api/v1/exports/route";

const rid = () => randomUUID();
const BYTES = new TextEncoder().encode("evidence\n");
const SHA = createHash("sha256").update(BYTES).digest("hex");
const content = { spec_set: { title: "t", text: "x" }, policy_version: "CONST-SDD-001 v0.3", criteria: [{ id: "AC-1", text: "v", check: "c" }], plan: { text: "p" }, tasks: [{ id: "T-1" }], adr_refs: [] };
let packageId: string; let revisionId: string; let revisionSha: string; let deliveryId: string; let submissionId: string; let uploadId: string;

beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  packageId = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const r = await q("create_revision", [packageId, null, JSON.stringify(content), U.demo, rid()]); revisionId = r.revision_id; revisionSha = r.content_sha256;
  await q("declare_contribution", [revisionId, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [revisionId, revisionSha, U.demo, rid()]);
  await q("gate1_approve", [revisionId, revisionSha, U.stephen, rid(), null]);
  as(U.demo);
  const d = await res(deliveriesPost(req("POST", { title: "R", revisionId, revisionSha256: revisionSha, outputRef: "commit abc1234", toolLabel: "Claude Code",
    declarations: [{ human_id: U.demo, role: "contributor", agent_label: null }], evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }], requestId: rid() }), ctx({ packageId })));
  expect(d.status).toBe(201); deliveryId = d.body.delivery_id; submissionId = d.body.submission_id;
  const s = await res(stagePost(req("POST", { sha256: SHA, size: BYTES.byteLength, mime: "text/plain", requestId: rid() }), ctx({ projectId: state.project })));
  expect(s.status).toBe(201); uploadId = s.body.upload_id;
  await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 9, 'text/plain', $2, $3)`, ["7".repeat(64), `evidence/${state.project}/x`, U.stephen]);
  await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, ["7".repeat(64), state.project, U.stephen]);
});

/** The outsider (admitted, member of no project) asks for an existing id and for a fresh one: both 404, same body. */
async function sameNotFound(call: (id: string) => Promise<{ status: number; body: unknown }>, existing: string, missing: string = randomUUID()) {
  as(U.outsider);
  const a = await call(existing); const b = await call(missing);
  expect(a.status).toBe(404); expect(b).toEqual(a);
  return a;
}

describe("a non-member cannot tell an existing id from a missing one (404, same body)", () => {
  it("projects/:id/packages: 404 for a foreign project and for an unknown one; 201 for a member", async () => {
    const post = (projectId: string) => res(packagesPost(req("POST", { title: "X", requestId: rid() }), ctx({ projectId })));
    expect((await sameNotFound(post, state.project)).body).toEqual({ error: "NOT_FOUND", message: "NOT_FOUND" });
    as(U.demo); expect((await post(state.project)).status).toBe(201);
  });

  it("packages/:id/handoffs (GET), revisions (POST), deliveries (POST): 404 · member 200/201", async () => {
    await sameNotFound((id) => res(handoffsGet(req("GET"), ctx({ packageId: id }))), packageId);
    await sameNotFound((id) => res(revisionsPost(req("POST", { predecessorId: null, content, requestId: rid() }), ctx({ packageId: id }))), packageId);
    await sameNotFound((id) => res(deliveriesPost(req("POST", { title: "R", revisionId, revisionSha256: revisionSha, outputRef: "commit abc1234",
      declarations: [{ human_id: U.demo, role: "contributor", agent_label: null }], evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }], requestId: rid() }), ctx({ packageId: id }))), packageId);
    as(U.demo); expect((await res(handoffsGet(req("GET"), ctx({ packageId })))).status).toBe(200);
  });

  it("packages/:id/authorization: 404 non-member · 403 a member who is not the approver · 200 the approver", async () => {
    const post = (id: string) => res(authorizationPost(req("POST", { state: "paused", reason: "r", requestId: rid() }), ctx({ packageId: id })));
    await sameNotFound(post, packageId);
    as(U.demo); expect((await post(packageId)).status).toBe(403);
    as(U.stephen); expect((await post(packageId)).status).toBe(200);
    expect((await res(authorizationPost(req("POST", { state: "active", requestId: rid() }), ctx({ packageId })))).status).toBe(200);
  });

  it("revisions/:id/trace (GET) and approve (POST): 404 · member 200 · member not the approver 403", async () => {
    await sameNotFound((id) => res(traceGet(req("GET"), ctx({ revisionId: id }))), revisionId);
    await sameNotFound((id) => res(approvePost(req("POST", { subjectSha256: revisionSha, requestId: rid() }), ctx({ revisionId: id }))), revisionId);
    as(U.demo); expect((await res(traceGet(req("GET"), ctx({ revisionId })))).status).toBe(200);
    const db = state.db!; const q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
    const undecided = await q("create_revision", [(await q("create_package", [state.project, "Q", U.stephen, rid()])).package_id, null, JSON.stringify(content), U.demo, rid()]);
    expect((await res(approvePost(req("POST", { subjectSha256: undecided.content_sha256, requestId: rid() }), ctx({ revisionId: undecided.revision_id })))).status).toBe(403);
  });

  it("deliveries/:id (GET) and submissions/:id/accept (POST): 404 · member 200 · member not the approver 403", async () => {
    await sameNotFound((id) => res(deliveryGet(req("GET"), ctx({ deliveryId: id }))), deliveryId);
    const accept = (id: string) => res(acceptPost(req("POST", { submissionSha256: "0".repeat(64), requestId: rid() }), ctx({ submissionId: id })));
    await sameNotFound(accept, submissionId);
    as(U.demo); expect((await res(deliveryGet(req("GET"), ctx({ deliveryId })))).status).toBe(200);
    expect((await accept(submissionId)).status).toBe(403);
  });

  it("attachments/:uploadId/bind: 404 non-member or unknown upload · 403 a member who did not stage it", async () => {
    const bind = (id: string) => res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: id })));
    await sameNotFound(bind, uploadId);
    as(U.stephen); expect((await bind(uploadId)).status).toBe(403);
    as(U.demo); expect((await bind(randomUUID())).status).toBe(404);
  });

  it("exports kind project-archive: 404 for a foreign and an unknown project (#324 review M-1) · 403 a member not the approver · 201 the approver", async () => {
    const post = (projectId: string) => res(exportsPost(req("POST", { kind: "project-archive", scope: { projectId }, requestId: rid() })));
    await sameNotFound(post, state.project);
    as(U.demo); expect((await post(state.project)).status).toBe(403);
    as(U.stephen); expect((await post(state.project)).status).toBe(201);
  });

  it("objects/:sha/access: 404 for a non-member, bound or not · member 200", async () => {
    await sameNotFound((sha) => res(accessPost(req("POST", { projectId: state.project }), ctx({ sha }))), "7".repeat(64), "6".repeat(64));
    as(U.demo); expect((await res(accessPost(req("POST", { projectId: state.project }), ctx({ sha: "7".repeat(64) })))).status).toBe(200);
  });
  // review of 29e77c747, L1: since migration 0156 the database raises a missing record as [sdd:record_missing] and a non-member as
  // [C-06-membership], both ERR_NOT_FOUND. The codes differ in the raise, but the answer removes the text, so the bodies are equal.
  it("deliveries/:id: the raise names sdd:record_missing or C-06-membership, but the 404 bodies are equal and carry no reason", async () => {
    const db = state.db!;
    const raw = async (id: string) => { try { await db.query(`select delivery_view($1, $2)`, [id, U.outsider]); return ""; } catch (e) { return (e as Error).message; } };
    expect(await raw(randomUUID())).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] /);
    expect(await raw(deliveryId)).toMatch(/^ERR_NOT_FOUND: \[C-06-membership\] /);
    const a = await sameNotFound((id) => res(deliveryGet(req("GET"), ctx({ deliveryId: id }))), deliveryId);
    expect(a.body).toEqual({ error: "NOT_FOUND", message: "NOT_FOUND" });
  });
});
