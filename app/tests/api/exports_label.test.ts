// T-TEAM01-06 deciding evidence, the label exported (REQ-TEAM-06, REQ-EXP-03; AC-TEAM-04; plan §6 row TEAM-04; migration 0127): the
// archive and the task bundle store `team_size_verdicts: {one, two}` in their manifest, so manifest_sha256 covers it (AC-53's digest
// match holds); the archive carries each independent review at records/independent_reviews/<id>.json with its report listed by SHA-256
// and marked missing, and each decision record its label; the trace route and the bundle's trace.json carry the count first, each
// verdict's label and the independent reviews; the zip writes the count first in manifest.json. Verdicts with no label are not counted.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { boot, as, req, res, state, serverMock, whole } from "./_harness";
import { teamFixtures, rid } from "../team-fixtures";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as exportsPost } from "@/app/api/v1/exports/route";
import { GET as traceGet } from "@/app/api/v1/revisions/[revisionId]/trace/route";
import { zipEntries } from "@/ui/zip";

const t = teamFixtures(() => state.db!);
let A: string; let project: string; let rev: { id: string; sha: string }; let sub: { id: string; sha: string };
let irRev: string; let irSub: string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the export route's JSON body; the tests read its documented fields
const post = async (body: { kind: string } & Record<string, unknown>): Promise<any> => {
  const r = await res(exportsPost(req("POST", body))); expect(r.status).toBe(201);
  return (body.kind === "project-archive" ? await whole(r) : r).body;
};
const sha = async (v: unknown) => (await t.one<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(v)])).s;
const first = (text: string) => Object.keys(JSON.parse(text))[0];

beforeAll(async () => {
  await boot();
  A = await t.person("Ann Lee");
  const made = await t.project(A); project = made.project; const pkg = made.pkg;
  rev = await t.revision(pkg, A);
  irRev = await t.independentReview(project, rev, A, "Reviewer Bot 2.1");
  await t.approve(rev, A);
  sub = await t.submit(pkg, rev, A);
  await t.assess(sub, A);
  irSub = await t.independentReview(project, sub, A, "Reviewer Bot 3.0", "delivery");
  await t.accept(sub, A);
});

describe("the archive and the bundle count the one- and two-person verdicts (REQ-TEAM-06, REQ-EXP-03)", () => {
  it("the project archive: the count in the stored manifest, the independent reviews as records, their reports missing, the labels in the decisions", async () => {
    as(A);
    const a = await post({ kind: "project-archive", scope: { projectId: project }, requestId: rid() });
    expect(a.manifest.team_size_verdicts).toEqual({ one: 2, two: 0 });
    expect(a.manifest_sha256).toBe(await sha(a.manifest));   // AC-53: the count is part of the digest the export row stores
    expect((await t.one<{ m: unknown }>(`select manifest as m from exports where id = $1`, [a.export_id])).m).toEqual(a.manifest);
    const irs = a.manifest.records.filter((r: { type: string }) => r.type === "independent_review");
    expect(irs.map((r: { id: string }) => r.id).sort()).toEqual(t.sorted([irRev, irSub]));
    for (const r of irs) {
      expect(r.path).toBe(`records/independent_reviews/${r.id}.json`);
      expect(a.files[r.path]).toMatchObject({ id: r.id, recorded_by: A });
      expect(r.sha256).toBe(await sha(a.files[r.path]));
      const report = a.files[r.path].report_sha256 as string;
      expect(a.manifest.attachments).toContainEqual(expect.objectContaining({ sha256: report, path: `objects/${report}`, present: false }));
      expect(a.manifest.completeness.missing).toContain(report);
    }
    const decisions = a.manifest.records.filter((r: { type: string }) => r.type === "decision").map((r: { path: string }) => a.files[r.path]);
    expect(decisions.map((d: { team_label: { case: string } }) => d.team_label.case)).toEqual(["one", "one"]);
    // the zip writes the count first in manifest.json; the digest is unchanged by key order
    expect(first(zipEntries(a).find((e) => e.path === "manifest.json")!.data as string)).toBe("team_size_verdicts");
  });
  it("the task bundle: the package's count in the stored manifest; its trace.json carries the count first", async () => {
    as(A);
    const b = await post({ kind: "task-bundle", scope: { revisionId: rev.id }, requestId: rid() });
    expect(b.manifest.team_size_verdicts).toEqual({ one: 2, two: 0 });
    expect(b.manifest_sha256).toBe(await sha(b.manifest));
    expect(b.files["trace.json"].team_size_verdicts).toEqual({ one: 2, two: 0 });
    const entries = zipEntries(b);
    expect(first(entries.find((e) => e.path === "manifest.json")!.data as string)).toBe("team_size_verdicts");
    expect(first(entries.find((e) => e.path === "trace.json")!.data as string)).toBe("team_size_verdicts");
  });
  it("a project whose verdicts have no label (the seed's) counts none", async () => {
    as(U.stephen);
    const a = await post({ kind: "project-archive", scope: { projectId: state.project }, requestId: rid() });
    expect(a.manifest.team_size_verdicts).toEqual({ one: 0, two: 0 });
  });
  it("a two-person verdict is counted as two", async () => {
    const [P, M] = [await t.person(), await t.person()];
    const two = await t.project(P, [M]);
    await t.approve(await t.revision(two.pkg, M), P);
    as(P);
    const a = await post({ kind: "project-archive", scope: { projectId: two.project }, requestId: rid() });
    expect(a.manifest.team_size_verdicts).toEqual({ one: 0, two: 1 });
  });
});

describe("the trace route (REQ-TEAM-06)", () => {
  it("answers with the count first, each verdict's label and the independent reviews, their reports marked missing", async () => {
    as(A);
    const r = await traceGet(new Request(`http://test.local/api/v1/revisions/${rev.id}/trace`), { params: Promise.resolve({ revisionId: rev.id }) });
    const text = await r.text(); const tr = JSON.parse(text);
    expect(first(text)).toBe("team_size_verdicts");
    expect(tr.team_size_verdicts).toEqual({ one: 2, two: 0 });
    expect(tr.decisions.map((d: { gate: number; team_label: { case: string } }) => [d.gate, d.team_label.case]).sort()).toEqual([[1, "one"], [2, "one"]]);
    expect(tr.independent_reviews).toEqual([expect.objectContaining({ id: irRev, identity: "Reviewer Bot 2.1", recorded_by: A, report: expect.objectContaining({ present: false }) })]);
    const s = tr.deliveries[0].submissions[0];
    expect(s.decision.team_label).toMatchObject({ case: "one", independent_review_id: irSub });
    expect(s.independent_reviews).toEqual([expect.objectContaining({ id: irSub, subject_kind: "delivery", report: expect.objectContaining({ present: false }) })]);
  });
});
