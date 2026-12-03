// T-GOD02-06, review round 1 (H2): every export's manifest records the GOD record (0150's BEFORE INSERT trigger exports_god_record),
// and the trigger computes the manifest's digest again over the manifest it stores. Each of the four export kinds then answers and
// stores one digest, the digest of the manifest it answers: canonical_sha256(answer.manifest) = answer.manifest_sha256 =
// exports.manifest_sha256; a handoff also stores it in handoffs.manifest_sha256, which handoff_files and the package's handoff list
// (package_handoffs) read, so a handoff's manifest verifies by the digest it is given (AC-53). The reviewer's probe found a handoff
// answering the digest of the manifest before the GOD record block; record_handoff now takes the digest the trigger stored.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seed, U, type Db } from "./db";
import { teamFixtures } from "./team-fixtures";
import { createHandoff } from "@/domain/handoffs";

let db: Db; const t = teamFixtures(() => db); let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answers of the export functions; the test reads their documented fields
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await db.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const canonical = async (v: unknown) => (await db.query<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(v)])).rows[0].s;
const stored = async (exportId: string) => (await db.query<{ s: string; k: string }>(`select manifest_sha256 as s, kind as k from exports where id = $1`, [exportId])).rows[0];
/** A service-role client over the test database, for the domain function the handoff route calls. */
const client = () => ({ rpc: async (fn: string, args: Record<string, unknown>) => {
  const keys = Object.keys(args); const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
  try { const r = await db.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, vals); return { data: r.rows[0]?.r ?? null, error: null }; }
  catch (e) { return { data: null, error: { message: (e as Error).message } }; } } }) as unknown as SupabaseClient;
const content = () => JSON.stringify({ spec_set: { title: "Handoff", text: "x" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" },
  tasks: [{ id: "T-A", title: "Handoff bundle", criteria: ["AC-26"] }], criteria: [{ id: "AC-26", text: "continue", check: "handoffs.test" }] });

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Export digests", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, content(), U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
}, 120_000);

describe("one digest per export, the digest of the manifest it answers (H2; REQ-GOD-07, AC-53)", () => {
  it("the task bundle, the review bundle and the complete archive: canonical(answer.manifest) = answer.manifest_sha256 = exports.manifest_sha256", async () => {
    // the review bundle is the approver's of a one-person package (REQ-TEAM-05): its own person, project and revision
    const ann = await t.person("Ann Lee"); const one = await t.project(ann); const annRev = await t.revision(one.pkg, ann);
    const answers: Array<[string, { export_id: string; manifest: { god_record?: unknown }; manifest_sha256: string }]> = [
      ["task-bundle", await rpc("export_task_bundle", [rev.revision_id, JSON.stringify(["T-A"]), U.demo, randomUUID()])],
      ["review-bundle", await rpc("export_review_bundle", ["revision", annRev.id, ann, randomUUID()])],
      ["project-archive", await rpc("export_project_archive", [project, U.stephen, randomUUID(), JSON.stringify({ source: "none" })])],
    ];
    for (const [kind, a] of answers) {
      expect(a.manifest.god_record, kind).toBeDefined();
      expect(await canonical(a.manifest), kind).toBe(a.manifest_sha256);
      expect(await stored(a.export_id), kind).toEqual({ s: a.manifest_sha256, k: kind });
    }
  });
  it("a handoff: the same digest in its answer, the export row, the handoff row, handoff_files and the package's handoff list", async () => {
    const h = await createHandoff(client(), rev.revision_id, { taskIds: ["T-A"], baseRef: "main@abc1234", requestId: randomUUID() }, U.demo, "https://cyberos.test") as
      { handoff_id: string; export_id: string; manifest_sha256: string };
    const f = await rpc("handoff_files", [h.handoff_id, U.demo]);
    expect(f.manifest.god_record).toMatchObject({ head: { seq: expect.any(Number) } });
    const digest = await canonical(f.manifest);
    expect(h.manifest_sha256).toBe(digest);
    expect(f.manifest_sha256).toBe(digest);
    const row = (await db.query<{ e: string; h: string; k: string }>(`select e.manifest_sha256 as e, h.manifest_sha256 as h, e.kind as k from handoffs h join exports e on e.id = h.export_id where h.id = $1`, [h.handoff_id])).rows[0];
    expect(row).toEqual({ e: digest, h: digest, k: "handoff" });
    const listed = (await rpc("package_handoffs", [pkg, U.demo]) as Array<{ id: string; manifest_sha256: string }>).find((x) => x.id === h.handoff_id);
    expect(listed?.manifest_sha256).toBe(digest);
  });
  it("a handoff retried with the same request id answers the same digest (the request log keeps the stored one)", async () => {
    // a minimal valid pair of files, their digests computed by the database (the route's domain function builds the real ones)
    const files = await Promise.all([["HANDOFF.md", "# Handoff\n"], ["handoff.json", "{}"]].map(async ([path, text]) => ({ path, content: text, bytes: Buffer.byteLength(text),
      sha256: (await db.query<{ s: string }>(`select encode(sha256(convert_to($1, 'UTF8')), 'hex') as s`, [text])).rows[0].s })));
    const args = [rev.revision_id, rev.content_sha256, JSON.stringify(["T-A"]), "main@def5678", null, null, null, null, "{}", JSON.stringify(files), U.demo, randomUUID()];
    const first = await rpc("record_handoff", args);
    const again = await rpc("record_handoff", args);
    expect(again).toEqual(first);
    expect((await stored(first.export_id)).s).toBe(first.manifest_sha256);
    expect((await db.query<{ h: string }>(`select manifest_sha256 as h from handoffs where id = $1`, [first.handoff_id])).rows[0].h).toBe(first.manifest_sha256);
  });
});
