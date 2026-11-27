// T-TEAM01-10 deciding evidence, plan §6 row 84 (DEC-314, Q7; spec REQ-TEAM-05 last part, AC-84; ADR-013 point 7; migration 0127):
// export_review_bundle gives the approver of a one-person package a bundle of exactly one subject — a draft, a ready or an approved
// revision, or a delivery version with its declarations, declared evidence (attachments by SHA-256, present false) and digest — with
// its package's team_size_verdicts in the stored manifest. Every identifier in it is one ADR-013 point 7 allows; a seeded second
// revision, delivery version, decision, review and draft appear in no form. Each export is an exports row of kind review-bundle; the
// answer at the first call and on a replay is export_review_bundle_response's, the stored manifest unchanged. Refused: a member, a
// non-member, S who is not a member, a GOD holder, the approver of a two-person and of a full-separation package.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of export_review_bundle; the tests read its documented fields
const bundle = (kind: "revision" | "delivery", subject: string, actor: string, r = rid()): Promise<any> => t.rpc("export_review_bundle", [kind, subject, actor, r]);
const sha = async (v: unknown) => (await t.one<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(v)])).s;
const exportsOf = (kind: string) => t.count(`exports where kind = $1`, [kind]);

let A: string; let project: string; let pkg: string;
let approved: { id: string; sha: string }; let ready: { id: string; sha: string }; let draft: { id: string; sha: string };
let v1: { id: string; sha: string; delivery: string }; let v2: { id: string; sha: string; delivery: string };
let run: string; let evidenceSha: string; let decision: string; let irRev: string; let irSub: string; let draftId: string; let review: string;

beforeAll(async () => {
  db = await open(); await seed(db);
  A = await t.person("Ann Lee");
  ({ project, pkg } = await t.project(A));
  approved = await t.revision(pkg, A);
  irRev = await t.independentReview(project, approved, A);
  decision = (await t.approve(approved, A)).decision_id;
  const k = await t.generated(project, approved, A);
  run = await t.run(k, approved, A);
  evidenceSha = "e1".padEnd(64, "0");
  await t.q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 7, 'text/plain', 'evidence/e', $2)`, [evidenceSha, A]);
  await t.q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [evidenceSha, project, A]);
  const s = await t.rpc("submit_delivery", [pkg, null, "Delivery", approved.id, approved.sha, "commit G", "d".repeat(64), "Claude Code",
    JSON.stringify([{ human_id: A, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok", object_sha256: evidenceSha, performer: "tester", observed_at: "2026-01-01T00:00:00Z" }]),
    "a note", A, rid(), JSON.stringify([run])]);
  v1 = { id: s.submission_id, sha: s.content_sha256, delivery: s.delivery_id };
  irSub = await t.independentReview(project, v1, A, "Reviewer Bot 3.0", "delivery");
  v2 = await t.submit(pkg, approved, A, { delivery: v1.delivery });
  ready = await t.revision(pkg, A, { predecessor: approved.id });
  draft = await t.revision(pkg, A, { predecessor: approved.id, ready: false });
  draftId = (await t.rpc("create_draft", [project, "Later", A, rid()])).draft_id;
  // a review row on the subject (the approver may not record one through record_review, C-11): seeded directly, to be absent from every bundle
  review = (await t.one<{ id: string }>(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, examined) values ($1, $2, $3, $4, 'seeded') returning id`,
    [approved.id, project, A, approved.sha])).id;
});

/** Every UUID in the bundle's whole serialized text is one of `allowed`; none of `forbidden` appears in any letter case. */
function onlyAllowed(b: unknown, allowed: string[], forbidden: string[]) {
  const text = JSON.stringify(b).toLowerCase();
  for (const f of forbidden) expect(text.includes(f.toLowerCase()), `forbidden ${f}`).toBe(false);
  expect([...new Set(text.match(UUID))].filter((u) => !allowed.includes(u))).toEqual([]);
}

describe("the review bundle holds only its subject (AC-84)", () => {
  it("a draft, a ready and an approved revision: the content, its digest, the package's count; nothing else", async () => {
    for (const rev of [draft, ready, approved]) {
      const before = await exportsOf("review-bundle");
      const b = await bundle("revision", rev.id, A);
      expect(b.status).toBe("exported");
      expect(b.manifest.kind).toBe("review-bundle");
      expect(b.manifest.team_size_verdicts).toEqual({ one: 1, two: 0 });
      expect(b.manifest.records).toEqual([{ type: "package_revision", id: rev.id, version: rev.sha, path: "records/package_revision.json", sha256: rev.sha }]);
      expect(await sha(b.files["records/package_revision.json"])).toBe(rev.sha);   // the file is the content the digest names
      expect(Object.keys(b.files)).toEqual(["records/package_revision.json"]);
      expect(b.manifest.subject).toMatchObject({ kind: "revision", id: rev.id, package_id: pkg, content_sha256: rev.sha, contributors: [{ human_id: A, kind: "authored", agent_label: null }] });
      expect(b.manifest_sha256).toBe(await sha(b.manifest));
      onlyAllowed(b, [project, b.export_id, A, pkg, rev.id],
        [approved.id, ready.id, draft.id].filter((x) => x !== rev.id).concat([v1.id, v2.id, v1.delivery, decision, irRev, irSub, draftId, run, review]));
      expect(await exportsOf("review-bundle")).toBe(before + 1);
      const row = await t.one<{ kind: string; manifest: unknown; manifest_sha256: string; created_by: string; project_id: string }>(
        `select kind, manifest, manifest_sha256, created_by, project_id from exports where id = $1`, [b.export_id]);
      expect(row).toEqual({ kind: "review-bundle", manifest: b.manifest, manifest_sha256: b.manifest_sha256, created_by: A, project_id: project });
    }
  });
  it("a delivery version: its declarations, declared evidence (attachments by SHA-256, missing), runs and digest; the revision only by id", async () => {
    const b = await bundle("delivery", v1.id, A);
    expect(b.manifest.team_size_verdicts).toEqual({ one: 1, two: 0 });
    const f = b.files["records/delivery_version.json"];
    expect(f).toMatchObject({ id: v1.id, delivery_id: v1.delivery, version: 1, revision_id: approved.id, revision_sha256: approved.sha, content_sha256: v1.sha,
      submitter_id: A, declarations: [{ human_id: A, role: "contributor", agent_label: null }], runs: [run],
      evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok", object_sha256: evidenceSha, performer: "tester" }] });
    expect(b.manifest.records).toEqual([{ type: "delivery_version", id: v1.id, version: v1.sha, path: "records/delivery_version.json", sha256: await sha(f) }]);
    expect(b.manifest.attachments).toEqual([{ sha256: evidenceSha, path: `objects/${evidenceSha}`, size: 7, present: false }]);
    expect(b.manifest.completeness).toEqual({ complete: false, missing: [evidenceSha], externalOnly: [] });
    expect(b.manifest.subject).toEqual({ kind: "delivery", id: v1.id, package_id: pkg, delivery_id: v1.delivery, revision_id: approved.id, content_sha256: v1.sha });
    onlyAllowed(b, [project, b.export_id, A, pkg, v1.id, v1.delivery, approved.id, run], [v2.id, ready.id, draft.id, decision, irRev, irSub, draftId, review]);
    expect(JSON.stringify(b)).not.toContain("spec_set");   // nothing of the delivered revision but its identifier and digest
  });
  it("a replay answers the same manifest through export_review_bundle_response; one exports row", async () => {
    const r = rid(); const before = await exportsOf("review-bundle");
    const first = await bundle("delivery", v1.id, A, r);
    expect(await bundle("delivery", v1.id, A, r)).toEqual(first);
    expect(await t.rpc("export_review_bundle_response", [first.export_id, A])).toEqual(first);
    expect(await exportsOf("review-bundle")).toBe(before + 1);
    // the response selects kind review-bundle only
    const tb = await t.rpc("export_task_bundle", [approved.id, null, A, rid()]);
    await expect(t.rpc("export_review_bundle_response", [tb.export_id, A])).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("who may export a review bundle (AC-84)", () => {
  it("a non-member and S who is not a member: not found; nothing stored", async () => {
    const before = await exportsOf("review-bundle");
    for (const who of [U.outsider, U.stephen]) {
      await expect(bundle("revision", approved.id, who)).rejects.toThrow(/ERR_NOT_FOUND/);
      await expect(bundle("delivery", v1.id, who)).rejects.toThrow(/ERR_NOT_FOUND/);
    }
    await expect(bundle("revision", rid(), A)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(bundle("handoff" as "revision", approved.id, A)).rejects.toThrow(/ERR_NOT_FOUND/);
    expect(await exportsOf("review-bundle")).toBe(before);
  });
  it("a member and a GOD holder who are not the approver: forbidden; nothing stored", async () => {
    const [m, g] = [await t.person(), await t.person()];
    await t.q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [g, U.stephen]);
    const pair = await t.project(A, [m, g]);
    const rev = await t.revision(pair.pkg, A);
    const before = await exportsOf("review-bundle");
    for (const who of [m, g]) await expect(bundle("revision", rev.id, who)).rejects.toThrow(/ERR_FORBIDDEN/);
    expect(await exportsOf("review-bundle")).toBe(before);
  });
  it("the approver of a two-person and of a full-separation package: not_one_person_case; nothing stored", async () => {
    const B = await t.person(); const C = await t.person();
    const two = await t.project(A, [B]); const r2 = await t.revision(two.pkg, A);
    const three = await t.project(A, [B, C]); const r3 = await t.revision(three.pkg, A);
    const before = await exportsOf("review-bundle");
    for (const r of [r2, r3]) await expect(bundle("revision", r.id, A)).rejects.toThrow(/ERR_UNPROCESSABLE: \[team:not_one_person_case\]/);
    await t.setting(true);
    try {
      await expect(bundle("revision", approved.id, A)).rejects.toThrow(/\[team:not_one_person_case\]/);
      await expect(bundle("delivery", v1.id, A)).rejects.toThrow(/\[team:not_one_person_case\]/);
    } finally { await t.setting(false); }
    expect(await exportsOf("review-bundle")).toBe(before);
  });
});
