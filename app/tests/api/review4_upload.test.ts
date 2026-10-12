// Agent review 6130228167 medium 3: the stage route issued its signed upload URL without { upsert: false }. The upload token
// (2 h by default) outlives the 1 h intent, so if storage honoured the uploader's x-upsert on a signed upload, the stager could
// replace the bytes after bind and the bound sha256 would no longer describe what is served. The URL is now signed with
// upsert false stated, and an overwrite through it, x-upsert or not, is refused and leaves the bound bytes as measured.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock, uploadSigned } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import { measureStored } from "@/domain/attachments";
import { transitionClient } from "@/db/server";

const BYTES = new TextEncoder().encode("review4 M3 bytes\n");
const SHA = createHash("sha256").update(BYTES).digest("hex");

beforeAll(async () => { await boot(); });

describe("review4 M3: a signed upload cannot replace the bytes after bind", () => {
  it("the URL is signed with upsert false, and an overwrite after bind is refused and changes nothing", async () => {
    as(U.demo);
    const s = (await res(stagePost(req("POST", { sha256: SHA, size: BYTES.byteLength, mime: "text/plain", requestId: randomUUID() }), ctx({ projectId: state.project })))).body;
    const key = `evidence/${s.storage_path}`;
    expect(state.signedUploads.get(key)).toEqual({ upsert: false });
    expect(uploadSigned(key, BYTES).error).toBeNull();
    const b = await res(bindPost(req("POST", { requestId: randomUUID() }), ctx({ uploadId: s.upload_id })));
    expect(b.status).toBe(200);
    const swap = uploadSigned(key, new TextEncoder().encode("swapped after bind\n"), true);   // the stager sends x-upsert
    expect(swap.error?.message).toMatch(/already exists/);
    expect(await measureStored(transitionClient() as never, s.storage_path)).toMatchObject({ size: BYTES.byteLength, sha256: SHA });
  });
});
