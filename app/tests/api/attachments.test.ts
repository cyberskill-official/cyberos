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
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { loggableMessage, logStorageError } from "@/domain/readpaths";
import { HIDING } from "../../installer/unseen.mjs";
import unseen from "../support/note_unseen_cases.json";
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import { POST as deliveriesPost } from "@/app/api/v1/packages/[packageId]/deliveries/route";
import { POST as accessPost } from "@/app/api/v1/objects/[sha]/access/route";

const rid = () => randomUUID();
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const BYTES = new TextEncoder().encode("vitest report: 42 passed\n");
const SHA = createHash("sha256").update(BYTES).digest("hex");
let packageId: string; let deliveryId: string; let rev: { revision_id: string; content_sha256: string };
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
  it("stage: 201 with a signed upload URL · 422 oversize, bad type, bad digest · 404 non-member or unknown project · 401 signed out", async () => {
    as(U.demo);
    const s = await stage();
    expect(s.status).toBe(201);
    expect(s.body).toMatchObject({ status: "staged", sha256: SHA, storage_path: `evidence/${state.project}/${SHA}/${s.body.upload_id}` });
    expect(s.body.upload_url).toContain(`/upload/sign/evidence/evidence/${state.project}/${SHA}/${s.body.upload_id}`);
    expect((await stage({ size: 100 * 1024 * 1024 + 1 })).status).toBe(422);
    expect((await stage({ mime: "application/x-msdownload" })).status).toBe(422);
    expect((await stage({ sha256: "nope" })).status).toBe(422);
    expect((await stage({}, randomUUID())).status).toBe(404);   // an unknown project is refused like a foreign one (no existence probe)
    as(U.outsider); expect((await stage()).status).toBe(404);
    as(null); expect((await stage()).status).toBe(401);
  });

  it("a storage that does not answer is 503 core:storage_unavailable, not a fault of the request; nothing is bound (REC-AUDIT-005 domain-1#1, db-storage-ops-1#1)", async () => {
    as(U.demo);
    const down = async <T,>(f: () => Promise<T>) => { state.storageDown = true; try { return await f(); } finally { state.storageDown = false; } };
    const refused = { status: 503, body: { error: "UNAVAILABLE", reason: "core:storage_unavailable" } };
    expect(await down(() => stage())).toMatchObject(refused);
    const bytes = new TextEncoder().encode("outage\n"); const sha = createHash("sha256").update(bytes).digest("hex");
    const s = (await stage({ sha256: sha, size: bytes.byteLength })).body;
    state.blobs.set(`evidence/${s.storage_path}`, bytes); state.blobTypes.set(`evidence/${s.storage_path}`, "text/plain");
    expect(await down(() => bind(s.upload_id))).toMatchObject(refused);
    expect((await bind(s.upload_id)).status).toBe(200);   // the upload is kept: the same bind passes when the storage answers
    expect(await down(() => res(accessPost(req("POST", { projectId: state.project }), ctx({ sha }))))).toMatchObject(refused);
  });
  it("the server log gets the storage's error name, status and message at each of the three calls, and never an address or a token (review of N2b, L-2)", async () => {
    as(U.demo); const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const bytes = new TextEncoder().encode("logged\n"); const sha = createHash("sha256").update(bytes).digest("hex");
      const s = (await stage({ sha256: sha, size: bytes.byteLength })).body;
      state.blobs.set(`evidence/${s.storage_path}`, bytes); state.blobTypes.set(`evidence/${s.storage_path}`, "text/plain");
      state.storageDown = true;
      await stage(); await bind(s.upload_id); state.storageDown = false; await bind(s.upload_id); state.storageDown = true;
      await res(accessPost(req("POST", { projectId: state.project }), ctx({ sha })));
      const lines = log.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("storage failed: "));
      expect(lines).toEqual(["signed upload address", "read of an uploaded file", "signed download address"].map((w) => `storage failed: ${w}: StorageUnknownError, status none: fetch failed`));
      log.mockClear();
      logStorageError("test", { name: "StorageApiError", status: 500, message: "failed https://s.test/o/x?token=abc and token=def" });
      expect(log.mock.calls).toEqual([["storage failed: test: StorageApiError, status 500: message left out: it can contain a credential"]]);
    } finally { state.storageDown = false; log.mockRestore(); }
  });
  it("a storage message with a sign of a credential or an address is left out as a whole (reviews 2 and 3 of N2b)", () => {
    const v = "v4lue-of-the-t0ken"; const part = Buffer.from('{"alg":"HS256"}').toString("base64url"); const jwt = [part, part, "c2lnbmF0dXJl"].join(".");
    const url = `https://s.test/o?t=${v}`; const enc = encodeURIComponent;
    const forms = [
      `access_token=${v}&a=1`, `upload_token=${v}`, `{"token":"${v}","a":1}`, `{\\"token\\":\\"${v}\\"}`, `{'token': '${v}'}`, `token: ${v}`, `token%3D${v}`,
      `apikey=${v}`, `api key ${v}`, `X-Amz-Signature=${v}`, `client_secret=${v}`, `password ${v}`, `Credential=${v}`, `AUTHORIZATION: ${v}`,
      `Bearer ${v}`, `Basic ${v}`, `Bearer "${v}"`, `Bearer\n${v}`, `"token":"${v.slice(0, 9)}\n${v.slice(9)}"`, `"token":"${v}`, enc(`{"token":"${v}"}`), enc(enc(`{"a":"${v}"}`)),
      jwt, `${part}.`, "sb_" + "secret_" + v, "sb_" + "publishable_" + v,
      url, enc(url), enc(enc(url)), url.replaceAll("/", "\\/"), url.replaceAll("/", "\\\\/"), url.replaceAll("/", "\\u002f"), `postgres://u:${v}@h/d`, `Invalid key: ${v}`, `${v} Invalid key`,
    ];
    for (const [i, f] of forms.entries()) for (const text of [f, `x ${f} y`, `${"x ".repeat(300)}${f}`]) expect(loggableMessage(text), `form ${i}`).toBe("message left out: it can contain a credential");
  });
  it("a character that draws nothing inside a sign does not hide it: the shared list, and the characters that a note refuses (unseen-other-scans)", () => {
    const points = [...unseen.ranges.map(([from]) => parseInt(from, 16)), ...HIDING.map(([from]) => from || 1), 0x1b, 0x202e, 0xe0041];
    for (const n of points) { const c = String.fromCodePoint(n);
      for (const sign of ["token", "password", "eyJ", "sb_"]) expect([n, loggableMessage(`wrong ${sign[0]}${c}${sign.slice(1)} value`)]).toEqual([n, "message left out: it can contain a credential"]); }
    expect(loggableMessage("Bucket not\u200b found")).toBe("Bucket not\u200b found");
  });
  it("an ordinary storage message stays readable: one line, cut after 200 characters (review 3 of N2b)", () => {
    for (const plain of ["The resource was not found", "Object not found", "Bucket not found", "fetch failed", "HTTP 502 error", "Bad Gateway", "The resource already exists", "The object exceeded the maximum allowed size",
      "new row violates row-level security policy", "jwt expired", "Invalid Compact JWS", "This operation was aborted", "connect ECONNREFUSED 127.0.0.1:54321",
      "Invalid key", "The specified key does not exist.", "Invalid API key", "Invalid Signature", "signature verification failed", "No token returned by API"]) expect(loggableMessage(plain)).toBe(plain);
    expect(loggableMessage("Bucket\r\n not\u2028found\u001b\n")).toBe("Bucket not found");
    expect(loggableMessage("x".repeat(200))).toBe("x".repeat(200)); expect(loggableMessage("x".repeat(201))).toBe(`${"x".repeat(200)}...`);
    expect(loggableMessage("wrong value 4f2a")).toBe("wrong value 4f2a");   // the limit that the comment names
  });

  it("bind: 422 before the bytes are stored and when they differ; 200 once the stored bytes match; then the sha is submittable and retrievable", async () => {
    as(U.demo);
    const s = (await stage()).body;
    expect((await bind(s.upload_id)).status).toBe(422);                                      // nothing uploaded yet
    state.blobs.set(`evidence/${s.storage_path}`, new TextEncoder().encode("tampered")); state.blobTypes.set(`evidence/${s.storage_path}`, "text/plain");
    const bad = await bind(s.upload_id);
    expect(bad.status).toBe(422); expect(bad.body.message).toMatch(/do not match/);
    state.blobs.set(`evidence/${s.storage_path}`, BYTES); state.blobTypes.set(`evidence/${s.storage_path}`, "text/plain");
    as(U.outsider); expect((await bind(s.upload_id)).status).toBe(404);
    as(U.stephen); expect((await bind(s.upload_id)).status).toBe(403);                      // a member, but not the stager (F-052 review)
    as(U.demo);
    const ok = await bind(s.upload_id);
    expect(ok.status).toBe(200); expect(ok.body).toMatchObject({ status: "bound", sha256: SHA, size_bytes: BYTES.byteLength });
    expect((await bind(randomUUID())).status).toBe(404);   // an unknown upload is refused like a foreign one
    expect((await stage()).body.status).toBe("already_bound");

    const sub = await res(deliveriesPost(req("POST", { title: "With attachment", revisionId: rev.revision_id, revisionSha256: rev.content_sha256, outputRef: "commit a1",
      outputSha256: "d".repeat(64), declarations: [{ human_id: U.demo, role: "contributor", agent_label: null }],
      evidence: [{ criterion_id: "AC-15", result: "pass", summary: "report attached", check_ref: "vitest", object_sha256: SHA, performer: "demo", observed_at: "2026-10-12T10:00:00Z" }],
      requestId: rid() }), ctx({ packageId })));
    expect(sub.status).toBe(201); deliveryId = sub.body.delivery_id;
    const acc = await res(accessPost(req("POST", { projectId: state.project }), ctx({ sha: SHA })));
    expect(acc.status).toBe(200); expect(acc.body.url).toContain(`evidence/${state.project}/${SHA}`);
  });

  it("the result form offers a file control per criterion that stages, uploads and binds (not only a free-text digest)", async () => {
    as(U.demo);
    const html = renderToStaticMarkup(await NewDeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId }), searchParams: Promise.resolve({}) }));
    expect(html).toMatch(/<input[^>]*type="file"[^>]*aria-label="attachment for AC-15"/);
  });

  // T-PILOT01-06 (AC-52, REQ-J05-07): the attachment opens through a signed link that expires; a non-member is refused; the
  // evidence reviewer sees it beside each criterion in the assessment form.
  it("evidence that opens: a member gets an expiring signed link, a non-member 404; the delivery page and the assessment form offer it", async () => {
    const access = () => res(accessPost(req("POST", { projectId: state.project }), ctx({ sha: SHA })));
    as(U.stephen);
    const ok = await access();
    expect(ok.status).toBe(200); expect(ok.body.expires_in_seconds).toBe(60); expect(ok.body.url).toContain("ttl=60");
    as(U.outsider); expect((await access()).status).toBe(404);
    as(null); expect((await access()).status).toBe(401);
    const R = "00000000-0000-4000-8000-000000000007";
    const db = state.db!;
    await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'er@example.test', now())`);
    await db.query("select add_member($1,$2,$3,$4)", [state.project, R, U.stephen, rid()]);
    await db.query("select designate_evidence_reviewer($1,$2,$3,$4)", [state.project, R, U.stephen, rid()]);
    const page = async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId, deliveryId }) }));
    const open = /<button[^>]*aria-label="open attachment for AC-15"/g;
    as(U.demo); expect((await page()).match(open)?.length).toBe(1);   // evidence table only; demo is no assessor
    as(R); const html = await page();
    expect(html.match(open)?.length).toBe(2);                         // evidence table and beside AC-15 in the assessment form
    expect(html).toMatch(/Assess[\s\S]*AC-15[\s\S]*open attachment for AC-15/);
  });
});
