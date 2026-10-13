// Agent review 6130228167, low: text/html was on the attachment allow-list (0051), and the Content-Type the bytes were uploaded
// with was never compared with the staged type, so a member could stage text/plain and store text/html behind it. Since 0069
// text/html is not allowed (function and bucket), and bind refuses unless the stored Content-Type (parameters dropped,
// lower-cased) equals the staged type.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock, uploadSigned } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";

const enc = (s: string) => new TextEncoder().encode(s);
const stage = (bytes: Uint8Array, mime: string) => res(stagePost(req("POST", { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength, mime, requestId: randomUUID() }), ctx({ projectId: state.project })));
const bind = (uploadId: string) => res(bindPost(req("POST", { requestId: randomUUID() }), ctx({ uploadId })));

beforeAll(async () => { await boot(); as(U.demo); });

describe("review4 low: attachment types", () => {
  it("text/html cannot be staged", async () => {
    expect((await stage(enc("<p>x</p>"), "text/html")).status).toBe(422);
  });
  it("bind refuses bytes stored with a Content-Type other than the staged one", async () => {
    const bytes = enc("<script>alert(1)</script>");
    const s = (await stage(bytes, "text/plain")).body;
    expect(uploadSigned(`evidence/${s.storage_path}`, bytes, false, "text/html").error).toBeNull();
    const b = await bind(s.upload_id);
    expect(b.status).toBe(422); expect(b.body.message).toMatch(/Content-Type/);
  });
  it("a matching Content-Type (with parameters) binds", async () => {
    const bytes = enc("plain words");
    const s = (await stage(bytes, "text/plain")).body;
    uploadSigned(`evidence/${s.storage_path}`, bytes, false, "Text/Plain; charset=UTF-8");
    expect((await bind(s.upload_id)).status).toBe(200);
  });
});
