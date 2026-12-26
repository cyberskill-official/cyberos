// T-PORT01-03 route (REQ-EXP-04, AC-23): S posts the project archive zip exactly as the export downloads it (T-PILOT01-04's
// zipEntries of the JSON form); the server reads the zip (stored entries, CRC-32 checked), hashes object bytes and calls
// import_project_archive. A changed byte in the zip is refused before anything is read; the claims grant nothing.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, res, state, serverMock, whole } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as exportsPost } from "@/app/api/v1/exports/route";
import { POST as importPost } from "@/app/api/v1/admin/recovery-imports/route";
import { unzip, zip, zipEntries } from "@/ui/zip";
import { readArchive } from "@/domain/recovery";

const rid = () => randomUUID();
const b64 = (z: Uint8Array) => Buffer.from(z).toString("base64");
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the export route's JSON body; the tests read its documented fields
let archiveZip: Uint8Array; let exported: { manifest: any; files: Record<string, unknown>; history: unknown[]; export_id: string };
/** The zip with one byte of the first file's data changed (a JSON value byte, past the local header and name). */
const flipped = (z: Uint8Array) => { const b = z.slice(); const start = 30 + new DataView(b.buffer).getUint16(26, true); b[start + 5] ^= 1; return b; };

beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const r = await q("create_revision", [pkg, null, JSON.stringify({ spec_set: { t: "ü" }, policy_version: "v", criteria: [{ id: "AC-23", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-23"] }] }), U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  as(U.stephen);
  exported = (await whole(res(exportsPost(req("POST", { kind: "project-archive", scope: { projectId: state.project }, requestId: rid() }))))).body;
  archiveZip = zip(zipEntries(exported));
});

describe("reading the archive zip", () => {
  it("the downloaded zip reads back to the export's JSON form: manifest, record files, history", () => {
    const a = readArchive(archiveZip);
    expect(a.manifest).toEqual(exported.manifest); expect(a.files).toEqual(exported.files); expect(a.history).toEqual(exported.history);
    expect(Object.keys(a.files).length).toBe(exported.manifest.records.length + 1);   // and persons.json
  });
  it("object bytes are hashed by the server, not taken from the archive's word", () => {
    const path = `objects/${"0".repeat(64)}`;
    const listed = { ...exported, manifest: { ...exported.manifest, attachments: [{ sha256: "0".repeat(64), path, size: 3, present: true }] } };
    const a = readArchive(zip([...zipEntries(listed), { path, data: "abc" }]));
    expect(a.objects[path]).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("object bytes that no attachment lists are refused with a code, as an unlisted record file is (PR #363 review, finding 8)", async () => {
    const extra = zip([...zipEntries(exported), { path: `objects/${"0".repeat(64)}`, data: "abc" }]);
    expect(() => readArchive(extra)).toThrow(/1 file under objects\/ is not listed in the manifest's attachments/);
    as(U.stephen);
    const r = await res(importPost(req("POST", { projectId: state.project, archive: b64(extra), origin: "by hand", requestId: rid() })));
    expect(r).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "sdd:input_shape" } });
  });
  it("a changed byte, a truncated file, a compressed entry or a missing manifest is refused", () => {
    const bad = flipped(archiveZip);
    expect(() => unzip(bad)).toThrow(/CRC-32/);
    expect(() => readArchive(bad)).toThrow(/archive refused/);
    expect(() => unzip(archiveZip.subarray(0, archiveZip.length - 30))).toThrow();
    const stored = zip([{ path: "a.json", data: "{}" }]).slice(); const v = new DataView(stored.buffer);
    const cd = v.getUint32(stored.length - 6, true); v.setUint16(cd + 10, 8, true);   // claim deflate in the central directory
    expect(() => unzip(stored)).toThrow(/compressed/);
    expect(() => readArchive(zip([{ path: "history.ndjson", data: "" }]))).toThrow(/no manifest\.json/);
  });
});

describe("POST /api/v1/admin/recovery-imports", () => {
  it("S imports the archive as downloaded: 201 with recorded-export provenance; the same request replays", async () => {
    as(U.stephen); const requestId = rid();
    const body = { projectId: state.project, archive: b64(archiveZip), requestId };
    const r = await res(importPost(req("POST", body)));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: "imported", provenance: "recorded-export", export_id: exported.export_id, complete: true });
    expect(r.body.records.held).toBe(exported.manifest.records.length);
    expect((await res(importPost(req("POST", body)))).body).toEqual(r.body);
    expect((await res(importPost(req("POST", { ...body, requestId: rid() })))).status).toBe(409);   // the same archive again
  });
  it("a member is 403, signed out 401, a damaged zip 422, another project 422, a missing requestId 422", async () => {
    as(U.demo);
    expect((await res(importPost(req("POST", { projectId: state.project, archive: b64(archiveZip), requestId: rid() })))).status).toBe(403);
    as(null);
    expect((await res(importPost(req("POST", { projectId: state.project, archive: b64(archiveZip), requestId: rid() })))).status).toBe(401);
    as(U.stephen);
    const bad = flipped(archiveZip);
    const d = await res(importPost(req("POST", { projectId: state.project, archive: b64(bad), requestId: rid() })));
    expect(d.status).toBe(422); expect(d.body.message).toMatch(/CRC-32/);
    const other = (await state.db!.query<{ r: { project_id: string } }>(`select create_project('Other', $1, $1, $2) as r`, [U.stephen, rid()])).rows[0].r.project_id;
    expect((await res(importPost(req("POST", { projectId: other, archive: b64(archiveZip), requestId: rid() })))).status).toBe(422);
    expect((await res(importPost(req("POST", { projectId: state.project, archive: "not base64!", requestId: rid() })))).status).toBe(422);
    expect((await res(importPost(req("POST", { projectId: state.project, archive: b64(archiveZip) })))).status).toBe(422);
  });
});
