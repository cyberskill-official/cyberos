// T-PILOT01-04 (REQ-HND-04, AC-53): handoffs, task bundles, project archives and projections download as zip archives holding the
// ordinary files and the manifest; the zip's files and manifest digests match the JSON form the API still returns.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { crc32 } from "node:zlib";
import { boot, as, req, ctx, res, state, serverMock, whole } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as handoffPost } from "@/app/api/v1/revisions/[revisionId]/handoffs/route";
import { GET as handoffGet } from "@/app/api/v1/handoffs/[handoffId]/route";
import { POST as exportsPost } from "@/app/api/v1/exports/route";
import { POST as adaptersPost } from "@/app/api/v1/projects/[projectId]/adapters/route";
import { POST as projectPost } from "@/app/api/v1/revisions/[revisionId]/projections/route";
import { GET as projectionGet } from "@/app/api/v1/projections/[projectionId]/route";
import { zip, zipEntries, downloadZip } from "@/ui/zip";

const rid = () => randomUUID();
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const text = (b: Uint8Array) => new TextDecoder().decode(b);

/** An independent reader: walks the central directory, checks each local header, method (stored) and CRC-32 (node:zlib). */
function unzip(z: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength); const eocd = z.byteLength - 22;
  expect(v.getUint32(eocd, true)).toBe(0x06054b50);
  const n = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true); const out = new Map<string, Uint8Array>();
  for (let i = 0; i < n; i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const crc = v.getUint32(p + 16, true); const size = v.getUint32(p + 20, true); const nameLen = v.getUint16(p + 28, true);
    const name = text(z.subarray(p + 46, p + 46 + nameLen)); const off = v.getUint32(p + 42, true);
    expect(v.getUint32(off, true)).toBe(0x04034b50); expect(v.getUint16(off + 8, true)).toBe(0);
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true); const data = z.subarray(start, start + size);
    expect(crc32(data)).toBe(crc); out.set(name, data); p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

let approved: string;
beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: { title: "P", text: "t — ünïcode" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" }, tasks: [{ id: "T-1", criteria: ["AC-53"] }], criteria: [{ id: "AC-53", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  approved = r.revision_id;
});

describe("zip downloads match the JSON form (AC-53)", () => {
  it("a handoff zip holds every file byte-for-byte (digest = file and manifest record) and the manifest", async () => {
    as(U.demo);
    const h = await res(handoffPost(req("POST", { taskIds: ["T-1"], baseRef: "main@abc", requestId: rid() }), ctx({ revisionId: approved })));
    expect(h.status).toBe(201);
    const json = (await res(handoffGet(req("GET"), ctx({ handoffId: h.body.handoff_id })))).body;
    const files = unzip(zip(zipEntries(json)));
    expect([...files.keys()].sort()).toEqual([...json.files.map((f: { path: string }) => f.path), "manifest.json"].sort());
    for (const f of json.files) { expect(sha(files.get(f.path)!)).toBe(f.sha256); expect(text(files.get(f.path)!)).toBe(f.content); }
    for (const rec of json.manifest.records) expect(sha(files.get(rec.path)!)).toBe(rec.sha256);
    expect(JSON.parse(text(files.get("manifest.json")!))).toEqual(json.manifest);
  });
  it("a projection zip holds the published files with the manifest's digests", async () => {
    as(U.stephen);
    expect((await res(adaptersPost(req("POST", { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: rid() }), ctx({ projectId: state.project })))).status).toBe(201);
    as(U.demo); const p = await res(projectPost(req("POST", { adapter: "speckit", requestId: rid() }), ctx({ revisionId: approved }))); expect(p.status).toBe(201);
    const json = (await res(projectionGet(req("GET"), ctx({ projectionId: p.body.projection_id })))).body;
    const files = unzip(zip(zipEntries(json)));
    expect(files.size).toBe(json.files.length + 1);
    for (const f of json.manifest.files) expect(sha(files.get(f.path)!)).toBe(f.sha256);
    expect(JSON.parse(text(files.get("manifest.json")!))).toEqual(json.manifest);
  });
  it("a task bundle zip holds each record file and the manifest; the revision file is the approved content", async () => {
    as(U.demo);
    const json = (await res(exportsPost(req("POST", { kind: "task-bundle", scope: { revisionId: approved }, requestId: rid() })))).body;
    const files = unzip(zip(zipEntries(json)));
    expect([...files.keys()].sort()).toEqual([...Object.keys(json.files), "manifest.json"].sort());
    for (const [path, value] of Object.entries(json.files)) expect(JSON.parse(text(files.get(path)!))).toEqual(value);
    expect(JSON.parse(text(files.get("manifest.json")!))).toEqual(json.manifest);
    for (const rec of json.manifest.records) expect(files.has(rec.path)).toBe(true);
  });
  it("a project archive zip holds the manifest, each record file it lists (since 0093, T-PORT01-03) and its history", async () => {
    as(U.stephen);
    const json = (await whole(res(exportsPost(req("POST", { kind: "project-archive", scope: { projectId: state.project }, requestId: rid() }))))).body;
    expect(json.manifest.kind).toBe("project-archive");
    const files = unzip(zip(zipEntries(json)));
    expect([...files.keys()].sort()).toEqual(["history.ndjson", "manifest.json", "persons.json", ...json.manifest.records.map((r: { path: string }) => r.path)].sort());
    for (const r of json.manifest.records) expect(JSON.parse(text(files.get(r.path)!))).toEqual(json.files[r.path]);
    expect(JSON.parse(text(files.get("manifest.json")!))).toEqual(json.manifest);
    expect(text(files.get("history.ndjson")!).split("\n").filter(Boolean).map((l) => JSON.parse(l))).toEqual(json.history);
  });
  it("refuses an unsafe or duplicate path; output is deterministic", () => {
    expect(() => zip([{ path: "a", data: "1" }, { path: "a", data: "2" }])).toThrow(/duplicate/);
    expect(() => zip([{ path: "../x", data: "1" }])).toThrow(/unsafe/);
    expect(() => zip([{ path: "/x", data: "1" }])).toThrow(/unsafe/);
    expect(sha(zip([{ path: "a/b.md", data: "é" }]))).toBe(sha(zip([{ path: "a/b.md", data: "é" }])));
    expect(text(unzip(zip([{ path: "a/ü.md", data: "é" }])).get("a/ü.md")!)).toBe("é");
  });
  it("refuses drive letters, dot segments and backslashes; a case-only difference is a duplicate", () => {
    for (const path of ["C:/x", "c:x", "a/C:/x", "./a", "a/./b", "a/.", "a\\b", "a/b/"]) expect(() => zip([{ path, data: "1" }]), path).toThrow(/unsafe/);
    expect(() => zip([{ path: "A.md", data: "1" }, { path: "a.md", data: "2" }])).toThrow(/duplicate/);
    expect(() => zip([{ path: "a/.b.md", data: "1" }, { path: "a/b..md", data: "2" }])).not.toThrow();
  });
  it("revokes the download URL only after the browser has started the download", () => {
    vi.useFakeTimers();
    const click = vi.fn(); const revoke = vi.fn();
    vi.stubGlobal("document", { createElement: () => ({ click }) });
    vi.stubGlobal("URL", Object.assign(Object.create(URL), { createObjectURL: () => "blob:x", revokeObjectURL: revoke }));
    try {
      downloadZip("h", { manifest: {} });
      expect(click).toHaveBeenCalledOnce(); expect(revoke).not.toHaveBeenCalled();
      vi.runAllTimers(); expect(revoke).toHaveBeenCalledWith("blob:x");
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
});
