// T-TEAM01-06 deciding evidence (AC-TEAM-04; plan §6 row TEAM-04; ADR-013 point 7; migration 0127): the archive of a one-person project
// holding an independent review, downloaded as its zip, is imported by the trusted recovery import (S, POST
// /api/v1/admin/recovery-imports), each record claimed — the independent reviews as a review is (held here; the claimed actor
// recorded_by) — and the count `team_size_verdicts` passes through unchanged. An independent review this installation does not hold
// is a claim, and is claimed before on a later import with the same content.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { boot, as, req, res, state, serverMock, whole } from "./api/_harness";
import { teamFixtures, rid } from "./team-fixtures";
import { U } from "./db";
vi.mock("@/db/server", () => serverMock());
import { POST as exportsPost } from "@/app/api/v1/exports/route";
import { POST as importPost } from "@/app/api/v1/admin/recovery-imports/route";
import { zip, zipEntries } from "@/ui/zip";

const t = teamFixtures(() => state.db!);
const b64 = (z: Uint8Array) => Buffer.from(z).toString("base64");
let A: string; let project: string; let irs: string[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the export route's JSON body; the tests read its documented fields
let exported: any;
type Claim = { record_type: string; record_id: string; status: string; claimed_actor: string | null; mapped_user_id: string | null };
const claims = (imp: string) => t.q<Claim>(`select record_type, record_id, status, claimed_actor, mapped_user_id::text from recovery_claims where import_id = $1 and kind = 'record' order by seq`, [imp]);

beforeAll(async () => {
  await boot();
  A = await t.person("Ann Lee");
  const made = await t.project(A); project = made.project;
  const rev = await t.revision(made.pkg, A);
  irs = [await t.independentReview(project, rev, A, "Reviewer Bot 2.1")];
  await t.approve(rev, A);
  const sub = await t.submit(made.pkg, rev, A);
  await t.assess(sub, A);
  irs.push(await t.independentReview(project, sub, A, "Reviewer Bot 3.0", "delivery"));
  await t.accept(sub, A);
  as(A);
  exported = (await whole(res(exportsPost(req("POST", { kind: "project-archive", scope: { projectId: project }, requestId: rid() }))))).body;
});

describe("the recovery import of a one-person project's archive (AC-TEAM-04)", () => {
  it("S imports the archive as downloaded: each record claimed, each independent review held with its recorder as the claimed actor", async () => {
    as(U.stephen);
    const r = await res(importPost(req("POST", { projectId: project, archive: b64(zip(zipEntries(exported))), requestId: rid() })));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: "imported", provenance: "recorded-export", export_id: exported.export_id, complete: false });
    expect(r.body.records.held).toBe(exported.manifest.records.length);
    const c = await claims(r.body.import_id);
    expect(c.map((x) => `${x.record_type}/${x.record_id}`).sort()).toEqual(exported.manifest.records.map((x: { type: string; id: string }) => `${x.type}/${x.id}`).sort());
    const ir = c.filter((x) => x.record_type === "independent_review");
    expect(ir.map((x) => x.record_id).sort()).toEqual(t.sorted(irs));
    for (const x of ir) expect(x).toMatchObject({ status: "held", claimed_actor: A, mapped_user_id: A });
    // the count is a top-level field of the stored manifest: the import passes it through unchanged
    const m = (await t.one<{ m: { team_size_verdicts: unknown } }>(`select manifest as m from recovery_imports where id = $1`, [r.body.import_id])).m;
    expect(m.team_size_verdicts).toEqual({ one: 2, two: 0 });
  });
  it("an independent review not held here is a claim, then claimed before; a different body under its id is refused", async () => {
    const ghost = rid();
    const archive = (exportId: string, examined = "the whole revision, again") => {
      const m = structuredClone(exported.manifest); const files = structuredClone(exported.files);
      const r = m.records.find((x: { type: string }) => x.type === "independent_review");
      const body = { ...files[r.path], id: ghost, examined }; delete files[r.path];
      r.id = ghost; r.path = `records/independent_reviews/${ghost}.json`; files[r.path] = body;
      m.export.id = exportId;
      return { manifest: m, files, history: exported.history, objects: {} };
    };
    const signed = async (a: ReturnType<typeof archive>) => {
      const r = a.manifest.records.find((x: { id: string }) => x.id === ghost);
      r.sha256 = (await t.one<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(a.files[r.path])])).s;
      return a;
    };
    const imp = async (a: ReturnType<typeof archive>) => t.rpc("import_project_archive", [project, JSON.stringify(a), "{}", "a copy kept off site", U.stephen, rid()]);
    const first = await imp(await signed(archive(rid())));
    expect((await claims(first.import_id)).find((x) => x.record_id === ghost)).toMatchObject({ record_type: "independent_review", status: "claim", claimed_actor: A });
    const again = await imp(await signed(archive(rid())));
    expect((await claims(again.import_id)).find((x) => x.record_id === ghost)).toMatchObject({ status: "claimed-before" });
    await expect(imp(await signed(archive(rid(), "something else")))).rejects.toThrow(/was imported before with other content/);
  });
});
