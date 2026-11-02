// Security review of the review4 Content-Type check at bind (follow-up to agent review 6130228167, low): the check took the
// media type as `split(";")[0]`, which does not parse a Content-Type the way a browser does. The Fetch standard's MIME type
// extraction splits a header value on commas and keeps the last valid type, so `text/plain;,text/html` was bound as text/plain
// by the app and rendered as text/html by a browser. Since this commit one strict parser decides: a single type/subtype of
// token characters, lower-cased, with no parameter but an optional charset; anything else (a comma, another parameter, an empty
// or missing type) is refused, and the essence must equal the staged type exactly (no prefix or substring match). The access
// route signs its URL as a download, so storage serves the bytes with Content-Disposition: attachment.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock, uploadSigned } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import { POST as accessPost } from "@/app/api/v1/objects/[sha]/access/route";
import { parseMediaType } from "@/domain/attachments";

let n = 0;
/** Stage `mime`, upload unique bytes stored with `contentType`, bind; the bind response. */
async function attempt(contentType: string, mime = "text/plain") {
  const bytes = new TextEncoder().encode(`content-type probe ${++n}`);
  const s = (await res(stagePost(req("POST", { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength, mime, requestId: randomUUID() }), ctx({ projectId: state.project })))).body;
  uploadSigned(`evidence/${s.storage_path}`, bytes, false, contentType);
  return { ...(await res(bindPost(req("POST", { requestId: randomUUID() }), ctx({ uploadId: s.upload_id })))), sha: s.sha256 as string };
}

beforeAll(async () => { await boot(); as(U.demo); });

describe("one strict media-type parser decides at bind", () => {
  it("the differential: text/plain;,text/html (a browser reads text/html) is refused", async () => {
    const r = await attempt("text/plain;,text/html");
    expect(r.status).toBe(422); expect(r.body.message).toMatch(/Content-Type/);
  });
  it.each(["text/plain, text/plain", "text/plain; foo=bar", "text/plainx", "text/plain/x", "text", "", "application/octet-stream"])(
    "%j is refused for a text/plain intent", async (ct) => {
      expect((await attempt(ct)).status).toBe(422);
    });
  it.each(["text/plain", "TEXT/PLAIN", "text/plain; charset=utf-8", "text/plain;charset=\"UTF-8\""])("%j binds a text/plain intent", async (ct) => {
    expect((await attempt(ct)).status).toBe(200);
  });
  it("parseMediaType returns the lower-case essence or null", () => {
    expect(parseMediaType("Image/PNG")).toBe("image/png");
    expect(parseMediaType("text/plain;,text/html")).toBeNull();
    expect(parseMediaType("text/html; charset=utf-8; x=1")).toBeNull();
  });
  it("the access URL is signed as a download (Content-Disposition: attachment)", async () => {
    const r = await attempt("text/plain");
    const acc = await res(accessPost(req("POST", { projectId: state.project }), ctx({ sha: r.sha })));
    expect(acc.status).toBe(200); expect(acc.body.url).toMatch(/[?&]download=/);
  });
});
