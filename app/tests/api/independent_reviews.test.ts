// T-TEAM01-02 deciding evidence, plan §6 rows 81 and TEAM-01 through the routes (spec REQ-TEAM-05, AC-81, AC-TEAM-01's record checks;
// ADR-013 point 5; migration 0123): POST /api/v1/revisions/:id/independent-reviews and POST /api/v1/submissions/:id/independent-reviews.
// The report goes through the real stage and bind routes; a non-member and S who is not a member get 404, a member and a GOD holder
// 403, the approver of a two-person or full-separation package 422 not_one_person_case, each with nothing stored; every team refusal
// carries its code as `reason`; the revision and delivery screens list each record with its kind, identity, what was examined and its
// report's SHA-256, and offer the form to the approver only while the case is one person. Real routes on PGlite; synthetic data.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { POST as revisionPost } from "@/app/api/v1/revisions/[revisionId]/independent-reviews/route";
import { POST as submissionPost } from "@/app/api/v1/submissions/[submissionId]/independent-reviews/route";
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { TEAM_CODES } from "@/domain/team";
import { refusalSentence } from "@/ui/refusal";

const rid = () => randomUUID();
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const stored = async () => (await one<{ n: number }>(`select count(*)::int as n from independent_reviews`)).n;
let n = 0;
async function person(display: string | null = null) {
  const id = randomUUID(); const email = `api${++n}.synthetic@example.test`;
  await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, $3, now())`, [id, email, display]);
  return { id, email };
}
type Fx = { project: string; pkg: string; rev: { id: string; sha: string }; sub: { id: string; sha: string }; delivery: string };
/** A project whose members are `others` and the approver, its package created after, a revision and a delivery version. */
async function fixture(approver: string, others: string[] = []): Promise<Fx> {
  const project = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Solo', $1) returning id`, [U.stephen])).id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [project, approver, U.stephen, rid()]);
  for (const o of others) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, o, U.stephen]);
  const pkg = (await one<{ r: { package_id: string } }>(`select create_package($1, 'Solo package', $2, $3) as r`, [project, approver, rid()])).r.package_id;
  const rev = (await one<{ r: { revision_id: string; content_sha256: string } }>(`select create_revision($1, null, $2, $3, $4) as r`,
    [pkg, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [], criteria: [{ id: "AC-1", text: "one", check: "vitest" }] }), approver, rid()])).r;
  const delivery = (await one<{ id: string }>(`insert into deliveries (project_id, package_id, title, created_by) values ($1, $2, 'D', $3) returning id`, [project, pkg, approver])).id;
  const sub = await one<{ id: string; sha: string }>(`insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, submitter_id, content_sha256, request_id)
    values ($1, $2, $3, 1, $4, $5, 'commit c', $6, repeat('b', 64), $7) returning id, content_sha256 as sha`, [delivery, project, pkg, rev.revision_id, rev.content_sha256, approver, rid()]);
  return { project, pkg, rev: { id: rev.revision_id, sha: rev.content_sha256 }, sub, delivery };
}
let r = 0;
/** The report through the real routes: stage, the browser's put (the harness's bucket), bind. `bind: false` leaves it staged. */
async function report(project: string, bind = true) {
  const bytes = new TextEncoder().encode(`synthetic review report ${++r}\n`); const sha256 = createHash("sha256").update(bytes).digest("hex");
  const s = await res(stagePost(req("POST", { sha256, size: bytes.byteLength, mime: "text/plain", requestId: rid() }), ctx({ projectId: project })));
  expect(s.status).toBe(201);
  state.blobs.set(`evidence/${s.body.storage_path}`, bytes); state.blobTypes.set(`evidence/${s.body.storage_path}`, "text/plain");
  if (bind) expect((await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: s.body.upload_id })))).status).toBe(200);
  return { uploadId: s.body.upload_id as string, sha256 };
}
const body = (sha: string, uploadId: string | null, o: Record<string, unknown> = {}) =>
  ({ subjectSha256: sha, reviewerKind: "agent", identity: "Reviewer Bot 2.1", examined: "the whole subject", uploadId, requestId: rid(), ...o });
const postRevision = (f: Fx, b: Record<string, unknown>) => res(revisionPost(req("POST", b), ctx({ revisionId: f.rev.id })));
const postVersion = (f: Fx, b: Record<string, unknown>) => res(submissionPost(req("POST", b), ctx({ submissionId: f.sub.id })));
const refusedWith = (x: { status: number; body: Record<string, unknown> }, code: keyof typeof TEAM_CODES) => {
  expect([x.status, x.body.error, x.body.reason]).toEqual([422, "UNPROCESSABLE", `team:${code}`]);
  expect(refusalSentence({ ok: false, status: x.status, data: x.body })).toBe(`${TEAM_CODES[code].sentence} ${TEAM_CODES[code].clears}`);
};

let A: { id: string; email: string }; let solo: Fx; let rep: { uploadId: string; sha256: string };
beforeAll(async () => {
  await boot();
  A = await person("Ann Lee"); solo = await fixture(A.id);
  as(A.id); rep = await report(solo.project);
});

describe("authority (AC-81)", () => {
  it("signed out 401; a non-member and S who is not a member 404; nothing stored", async () => {
    as(null); expect((await postRevision(solo, body(solo.rev.sha, rep.uploadId))).status).toBe(401);
    for (const who of [U.outsider, U.stephen, U.demo]) {
      as(who);
      expect((await postRevision(solo, body(solo.rev.sha, rep.uploadId))).status, who).toBe(404);
      expect((await postVersion(solo, body(solo.sub.sha, rep.uploadId))).status, who).toBe(404);
    }
    expect(await stored()).toBe(0);
  });
  it("a member and a GOD holder who are not the approver 403; nothing stored", async () => {
    const [m, g] = [await person(), await person()];
    await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [g.id, U.stephen]);
    const pair = await fixture(A.id, [m.id, g.id]);
    for (const who of [m.id, g.id]) {
      as(who);
      expect((await postRevision(pair, body(pair.rev.sha, rep.uploadId))).status, who).toBe(403);
      expect((await postVersion(pair, body(pair.sub.sha, rep.uploadId))).status, who).toBe(403);
    }
    expect(await stored()).toBe(0);
  });
  it("the approver of a two-person and of a full-separation package is refused not_one_person_case; nothing stored", async () => {
    const two = await fixture(A.id, [(await person()).id]);
    as(A.id); const up = await report(two.project);
    refusedWith(await postRevision(two, body(two.rev.sha, up.uploadId)), "not_one_person_case");
    refusedWith(await postVersion(two, body(two.sub.sha, up.uploadId)), "not_one_person_case");
    await q(`select set_full_separation(true, $1, $2)`, [U.stephen, rid()]);
    try {
      refusedWith(await postRevision(solo, body(solo.rev.sha, rep.uploadId)), "not_one_person_case");
      refusedWith(await postVersion(solo, body(solo.sub.sha, rep.uploadId)), "not_one_person_case");
    } finally { await q(`select set_full_separation(false, $1, $2)`, [U.stephen, rid()]); }
    expect(await stored()).toBe(0);
  });
});

describe("the record's checks through the route (AC-TEAM-01)", () => {
  it("another digest: independent_review_subject", async () => {
    as(A.id);
    refusedWith(await postRevision(solo, body("c".repeat(64), rep.uploadId)), "independent_review_subject");
    refusedWith(await postVersion(solo, body(solo.rev.sha, rep.uploadId)), "independent_review_subject");
    expect(await stored()).toBe(0);
  });
  it("each empty field, and a report staged but not bound or bound to another project: independent_review_incomplete", async () => {
    as(A.id);
    for (const o of [{ reviewerKind: "" }, { identity: "" }, { identity: "  " }, { examined: "" }, { uploadId: null }, { uploadId: "not-a-uuid" }])
      refusedWith(await postRevision(solo, body(solo.rev.sha, rep.uploadId, o)), "independent_review_incomplete");
    refusedWith(await postRevision(solo, body(solo.rev.sha, (await report(solo.project, false)).uploadId)), "independent_review_incomplete");
    const other = await fixture(A.id, [(await person()).id]);
    refusedWith(await postVersion(solo, body(solo.sub.sha, (await report(other.project)).uploadId)), "independent_review_incomplete");
    expect(await stored()).toBe(0);
  });
  it("an identity naming the approver (email, account id, display name as whole words, any case): independent_review_names_actor", async () => {
    as(A.id);
    for (const identity of [A.email.toUpperCase(), `run by ${A.id}`, "ann LEE (agent)"])
      refusedWith(await postRevision(solo, body(solo.rev.sha, rep.uploadId, { identity })), "independent_review_names_actor");
    expect(await stored()).toBe(0);
  });
  it("the approver records a valid review of each subject: 201, the report's SHA-256 recorded", async () => {
    as(A.id);
    const a = await postRevision(solo, body(solo.rev.sha, rep.uploadId, { identity: "Annabel Leeds", examined: "plan and criteria" }));
    expect([a.status, a.body.status, a.body.report_sha256]).toEqual([201, "recorded", rep.sha256]);
    const b = await postVersion(solo, body(solo.sub.sha, rep.uploadId, { reviewerKind: "person", identity: "Outside Reviewer", examined: "version 1 output" }));
    expect([b.status, b.body.status]).toEqual([201, "recorded"]);
    expect(await stored()).toBe(2);
    await expect(q(`delete from independent_reviews where id = $1`, [a.body.independent_review_id])).rejects.toThrow();
    await expect(q(`update independent_reviews set examined = 'x' where id = $1`, [a.body.independent_review_id])).rejects.toThrow();
    expect(await stored()).toBe(2);
  });
});

describe("the screens list each record (AC-81)", () => {
  const revisionPage = async () => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: solo.project, packageId: solo.pkg, revisionId: solo.rev.id }) }));
  const deliveryPage = async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: solo.project, packageId: solo.pkg, deliveryId: solo.delivery }) }));
  it("the revision screen's Before approval and the delivery version show kind, identity, examined and the report's SHA-256; the approver gets the form", async () => {
    as(A.id);
    const rv = await revisionPage();
    expect(rv).toContain("Independent review");
    expect(rv).toMatch(/Agent <strong>Annabel Leeds<\/strong>: examined &quot;plan and criteria&quot;/);
    expect(rv).toContain(`<code>${rep.sha256}</code>`);
    expect(rv).toContain("Record the independent review");
    const dv = await deliveryPage();
    expect(dv).toMatch(/Person <strong>Outside Reviewer<\/strong>: examined &quot;version 1 output&quot;/);
    expect(dv).toContain(`<code>${rep.sha256}</code>`);
    expect(dv).toContain("Record the independent review");
  });
  it("a member who is not the approver sees the records but no form", async () => {
    const m = await person();
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [solo.project, m.id, U.stephen]);   // the case is now two
    as(m.id);
    const rv = await revisionPage();
    expect(rv).toContain("Annabel Leeds"); expect(rv).not.toContain("Record the independent review");
    const dv = await deliveryPage();
    expect(dv).toContain("Outside Reviewer"); expect(dv).not.toContain("Record the independent review");
  });
});

// REC-AUDIT-006 L-9 (Stephen chose option A): the report was bound, then the page reloaded and the form lost its upload id. Staging
// the same file again answers already_bound with the upload that bound it, read back from the server; the form names that upload,
// and the record uses it. With no bound upload the form still asks for one.
describe("a bound report survives a reload (L-9)", () => {
  const stageBytes = async (project: string, bytes: Uint8Array) => res(stagePost(req("POST",
    { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength, mime: "text/plain", requestId: rid() }), ctx({ projectId: project })));
  it("the same file staged again answers already_bound with the bound upload; the record uses it", async () => {
    as(A.id); const f = await fixture(A.id);
    const bytes = new TextEncoder().encode("synthetic review report before a reload\n");
    const first = await stageBytes(f.project, bytes);
    state.blobs.set(`evidence/${first.body.storage_path}`, bytes); state.blobTypes.set(`evidence/${first.body.storage_path}`, "text/plain");
    expect((await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: first.body.upload_id })))).status).toBe(200);
    // the reload: a new form stages the same file
    const again = await stageBytes(f.project, bytes);
    expect([again.status, again.body.status, again.body.upload_id]).toEqual([200, "already_bound", first.body.upload_id]);
    expect(again.body.upload_url).toBeUndefined();   // nothing to upload again
    const r = await postRevision(f, body(f.rev.sha, again.body.upload_id as string, { identity: "Reload Reviewer" }));
    expect([r.status, r.body.status, r.body.report_sha256]).toEqual([201, "recorded", createHash("sha256").update(bytes).digest("hex")]);
  });
  it("another member's bound file gives no upload id: the form refuses it and asks for a new file (REQ-TEAM-05, review round 3 M-2)", async () => {
    const B = await person(); const f = await fixture(A.id, [B.id]);
    as(B.id);
    const bytes = new TextEncoder().encode("synthetic report bound by another member\n");
    const first = await stageBytes(f.project, bytes);
    state.blobs.set(`evidence/${first.body.storage_path}`, bytes); state.blobTypes.set(`evidence/${first.body.storage_path}`, "text/plain");
    expect((await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: first.body.upload_id })))).status).toBe(200);
    as(A.id);
    const mine = await stageBytes(f.project, bytes);
    expect([mine.status, mine.body.status, mine.body.upload_id]).toEqual([200, "already_bound", null]);
    as(B.id);   // the member who bound it gets their own upload back
    expect((await stageBytes(f.project, bytes)).body.upload_id).toBe(first.body.upload_id);
  });
  it("with no bound upload the form still asks for one: a staged but unbound file is staged again with a new upload", async () => {
    as(A.id); const f = await fixture(A.id);
    const bytes = new TextEncoder().encode("synthetic review report never bound\n");
    const first = await stageBytes(f.project, bytes);
    const again = await stageBytes(f.project, bytes);
    expect([again.status, again.body.status]).toEqual([201, "staged"]);
    expect(again.body.upload_id).not.toBe(first.body.upload_id);
    expect(typeof again.body.upload_url).toBe("string");
    refusedWith(await postRevision(f, body(f.rev.sha, first.body.upload_id as string)), "independent_review_incomplete");
  });
  it("the form takes the upload id from that answer, and keeps Record off until a report is bound", () => {
    const src = readFileSync(join(__dirname, "..", "..", "src", "ui", "IndependentReviewForm.tsx"), "utf8");
    expect(src).toMatch(/if \(typeof s\.data\.upload_id === "string"\) \{\s*setReport\(\{ state: "bound", uploadId: s\.data\.upload_id, sha256, size: file\.size \}\);/);
    expect(src).toMatch(/disabled=\{busy \|\| report\.state !== "bound" \|\| !identity\.trim\(\) \|\| !examined\.trim\(\)\}/);
    // the refusal of a file that another upload bound runs the handler in tests/ui/independent_review_attach.test.ts (round 4 L-b)
  });
});
