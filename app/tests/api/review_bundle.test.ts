// T-TEAM01-10 deciding evidence through the route, plan §6 row 84 (DEC-314, Q7; spec REQ-TEAM-05 last part, AC-84; ADR-013 point 7;
// migration 0128): POST /api/v1/exports with kind review-bundle and scope {revisionId} or {submissionId}. The approver of a one-person
// package gets 201 with the stored manifest and the one file; the zip holds that file and the manifest, AC-53's digest match holding
// for the new kind; a replay answers the same. Signed out 401; a non-member and S who is not a member 404; a member and a GOD holder
// 403; the approver of a two-person and of a full-separation package 422 not_one_person_case; nothing stored. The "Download for the
// independent reviewer" control sits beside the independent-review form, shown under the form's own condition. Synthetic data.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, req, res, state, serverMock } from "./_harness";
import { teamFixtures, rid } from "../team-fixtures";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { POST as exportsPost } from "@/app/api/v1/exports/route";
import { zip, zipEntries, unzip } from "@/ui/zip";
import { IndependentReviewForm } from "@/ui/IndependentReviewForm";
import { TEAM_CODES } from "@/domain/team";
import { refusalSentence } from "@/ui/refusal";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const t = teamFixtures(() => state.db!);
const text = (b: Uint8Array) => new TextDecoder().decode(b);
const sha = async (v: unknown) => (await t.one<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(v)])).s;
const post = (scope: Record<string, unknown>, requestId = rid()) => res(exportsPost(req("POST", { kind: "review-bundle", scope, requestId })));
const stored = () => t.count(`exports where kind = 'review-bundle'`);

let A: string; let solo: { project: string; pkg: string }; let rev: { id: string; sha: string }; let sub: { id: string; sha: string; delivery: string };
beforeAll(async () => {
  await boot();
  A = await t.person("Ann Lee"); solo = await t.project(A);
  rev = await t.revision(solo.pkg, A);
  await t.independentReview(solo.project, rev, A);
  await t.approve(rev, A);
  sub = await t.submit(solo.pkg, rev, A);
});

describe("the review bundle through the route (AC-84)", () => {
  it("a revision and a delivery version: 201, kind review-bundle, the stored manifest, AC-53's zip and digest match", async () => {
    as(A);
    for (const [scope, path] of [[{ revisionId: rev.id }, "records/package_revision.json"], [{ submissionId: sub.id }, "records/delivery_version.json"]] as const) {
      const raw = await exportsPost(req("POST", { kind: "review-bundle", scope, requestId: rid() })); expect(raw.status).toBe(201);
      const r = { body: await raw.json() };
      expect(raw.headers.get("content-disposition")).toBe(`attachment; filename="review-bundle-${r.body.export_id}.json"`);
      const json = r.body;
      expect(json.manifest.kind).toBe("review-bundle");
      expect(json.manifest.team_size_verdicts).toEqual({ one: 1, two: 0 });
      expect(Object.keys(json.files)).toEqual([path]);
      expect(json.manifest_sha256).toBe(await sha(json.manifest));
      expect((await t.one<{ m: unknown; k: string }>(`select manifest as m, kind as k from exports where id = $1`, [json.export_id]))).toEqual({ m: json.manifest, k: "review-bundle" });
      // AC-53, as tests/api/zip_downloads.test.ts checks the task bundle: each file and the manifest, byte-for-byte the JSON form
      const files = unzip(zip(zipEntries(json)));
      expect([...files.keys()].sort()).toEqual([...Object.keys(json.files), "manifest.json"].sort());
      for (const [p, value] of Object.entries(json.files)) expect(JSON.parse(text(files.get(p)!))).toEqual(value);
      expect(JSON.parse(text(files.get("manifest.json")!))).toEqual(json.manifest);
      for (const rec of json.manifest.records) { expect(files.has(rec.path)).toBe(true); expect(rec.sha256).toBe(await sha(JSON.parse(text(files.get(rec.path)!)))); }
      expect(Object.keys(JSON.parse(text(files.get("manifest.json")!)))[0]).toBe("team_size_verdicts");
    }
  });
  it("a replay with the same request id answers the same export; one row", async () => {
    as(A); const r = rid(); const before = await stored();
    const a = await post({ submissionId: sub.id }, r); const b = await post({ submissionId: sub.id }, r);
    expect([a.status, b.status]).toEqual([201, 201]); expect(b.body).toEqual(a.body);
    expect(await stored()).toBe(before + 1);
  });
  it("the scope names exactly one subject", async () => {
    as(A); const before = await stored();
    for (const scope of [{}, { revisionId: rev.id, submissionId: sub.id }, { revisionId: "x" }, { projectId: solo.project }])
      expect((await post(scope)).status, JSON.stringify(scope)).toBe(422);
    expect(await stored()).toBe(before);
  });
});

describe("who may export it (AC-84)", () => {
  const refusedWith = (x: { status: number; body: Record<string, unknown> }) => {
    expect([x.status, x.body.error, x.body.reason]).toEqual([422, "UNPROCESSABLE", "team:not_one_person_case"]);
    expect(refusalSentence({ ok: false, status: x.status, data: x.body })).toBe(`${TEAM_CODES.not_one_person_case.sentence} ${TEAM_CODES.not_one_person_case.clears}`);
  };
  it("signed out 401; a non-member and S who is not a member 404; nothing stored", async () => {
    const before = await stored();
    as(null); expect((await post({ revisionId: rev.id })).status).toBe(401);
    for (const who of [U.outsider, U.stephen, U.demo]) {
      as(who);
      expect((await post({ revisionId: rev.id })).status, who).toBe(404);
      expect((await post({ submissionId: sub.id })).status, who).toBe(404);
    }
    expect(await stored()).toBe(before);
  });
  it("a member and a GOD holder who are not the approver 403; nothing stored", async () => {
    const [m, g] = [await t.person(), await t.person()];
    await t.q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [g, U.stephen]);
    const pair = await t.project(A, [m, g]); const r = await t.revision(pair.pkg, m);
    const before = await stored();
    for (const who of [m, g]) { as(who); expect((await post({ revisionId: r.id })).status, who).toBe(403); }
    expect(await stored()).toBe(before);
  });
  it("the approver of a two-person and of a full-separation package 422 not_one_person_case; nothing stored", async () => {
    const [B, C] = [await t.person(), await t.person()];
    const two = await t.project(A, [B]); const r2 = await t.revision(two.pkg, A);
    const three = await t.project(A, [B, C]); const r3 = await t.revision(three.pkg, A);
    const before = await stored(); as(A);
    refusedWith(await post({ revisionId: r2.id })); refusedWith(await post({ revisionId: r3.id }));
    await t.setting(true);
    try { refusedWith(await post({ revisionId: rev.id })); refusedWith(await post({ submissionId: sub.id })); }
    finally { await t.setting(false); }
    expect(await stored()).toBe(before);
  });
});

describe("the control beside the independent-review form", () => {
  const form = (canRecord: boolean) => renderToStaticMarkup(createElement(IndependentReviewForm, { projectId: solo.project, kind: "delivery", subjectId: sub.id, subjectSha: sub.sha, reviews: [], canRecord, teamCase: "one", fullSeparation: false, decided: false, otherNeeded: false }));
  it("shown with the form (the approver, one person), absent without it", () => {
    expect(form(true)).toContain("Download for the independent reviewer");
    expect(form(false)).not.toContain("Download for the independent reviewer");
  });
});
