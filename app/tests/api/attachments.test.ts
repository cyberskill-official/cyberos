// REC-AUDIT-004 F-052 (DEC-120) route conformance: POST /projects/:id/attachments (stage) and POST /attachments/:id/bind, the
// result form's file control, then submit and retrieve (spec section 7 steps 1-4; architecture section 4; AC-15).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import NewDeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/new/page";
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import { POST as deliveriesPost } from "@/app/api/v1/packages/[packageId]/deliveries/route";
import { POST as accessPost } from "@/app/api/v1/objects/[sha]/access/route";

const rid = () => randomUUID();
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const BYTES = new TextEncoder().encode("vitest report: 42 passed\n");
const SHA = createHash("sha256").update(BYTES).digest("hex");
let packageId: string; let rev: { revision_id: string; content_sha256: string };
const stage = (b: Record<string, unknown> = {}, projectId = state.project) =>
  res(stagePost(req("POST", { sha256: SHA, size: BYTES.byteLength, mime: "text/plain", requestId: rid(), ...b }), ctx({ projectId })));
const bind = (uploadId: string) => res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId })));

beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  packageId = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  rev = (await q("create_revision", [packageId, null, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T", criteria: ["AC-15"] }],
    criteria: [{ id: "AC-15", text: "result form", check: "vitest" }] }), U.demo, rid()])) as unknown as { revision_id: string; content_sha256: string };
  await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
});

describe("stage → upload → bind → submit → retrieve", () => {
  it("stage: 201 with a signed upload URL · 422 oversize, bad type, bad digest · 403 non-member or unknown project · 401 signed out", async () => {
    as(U.demo);
    const s = await stage();
    expect(s.status).toBe(201);
    expect(s.body).toMatchObject({ status: "staged", sha256: SHA, storage_path: `evidence/${state.project}/${SHA}/${s.body.upload_id}` });
    expect(s.body.upload_url).toContain(`/upload/sign/evidence/evidence/${state.project}/${SHA}/${s.body.upload_id}`);
    expect((await stage({ size: 100 * 1024 * 1024 + 1 })).status).toBe(422);
    expect((await stage({ mime: "application/x-msdownload" })).status).toBe(422);
    expect((await stage({ sha256: "nope" })).status).toBe(422);
    expect((await stage({}, randomUUID())).status).toBe(403);   // an unknown project is refused like a foreign one (no existence probe)
    as(U.outsider); expect((await stage()).status).toBe(403);
    as(null); expect((await stage()).status).toBe(401);
  });

  it("bind: 422 before the bytes are stored and when they differ; 200 once the stored bytes match; then the sha is submittable and retrievable", async () => {
    as(U.demo);
    const s = (await stage()).body;
    expect((await bind(s.upload_id)).status).toBe(422);                                      // nothing uploaded yet
    state.blobs.set(`evidence/${s.storage_path}`, new TextEncoder().encode("tampered")); state.blobTypes.set(`evidence/${s.storage_path}`, "text/plain");
    const bad = await bind(s.upload_id);
    expect(bad.status).toBe(422); expect(bad.body.message).toMatch(/do not match/);
    state.blobs.set(`evidence/${s.storage_path}`, BYTES); state.blobTypes.set(`evidence/${s.storage_path}`, "text/plain");
    as(U.outsider); expect((await bind(s.upload_id)).status).toBe(403);
    as(U.stephen); expect((await bind(s.upload_id)).status).toBe(403);                      // a member, but not the stager (F-052 review)
    as(U.demo);
    const ok = await bind(s.upload_id);
    expect(ok.status).toBe(200); expect(ok.body).toMatchObject({ status: "bound", sha256: SHA, size_bytes: BYTES.byteLength });
    expect((await bind(randomUUID())).status).toBe(403);   // an unknown upload is refused like a foreign one
    expect((await stage()).body.status).toBe("already_bound");

    const sub = await res(deliveriesPost(req("POST", { title: "With attachment", revisionId: rev.revision_id, revisionSha256: rev.content_sha256, outputRef: "commit a1",
      outputSha256: "d".repeat(64), declarations: [{ human_id: U.demo, role: "contributor", agent_label: null }],
      evidence: [{ criterion_id: "AC-15", result: "pass", summary: "report attached", check_ref: "vitest", object_sha256: SHA, performer: "demo", observed_at: "2026-10-12T10:00:00Z" }],
      requestId: rid() }), ctx({ packageId })));
    expect(sub.status).toBe(201);
    const acc = await res(accessPost(req("POST", { projectId: state.project }), ctx({ sha: SHA })));
    expect(acc.status).toBe(200); expect(acc.body.url).toContain(`evidence/${state.project}/${SHA}`);
  });

  it("the result form offers a file control per criterion that stages, uploads and binds (not only a free-text digest)", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await NewDeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId }), searchParams: Promise.resolve({}) }));
    expect(html).toMatch(/<input[^>]*type="file"[^>]*aria-label="attachment for AC-15"/);
  });
});
