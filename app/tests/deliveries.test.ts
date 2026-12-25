// T-GUI04-01 deciding evidence: AC-15 (spec v0.3 REQ-J05-01, §7; Gate 1 DEC-061). The result form records exact references,
// contribution/operator declarations separately from submitter and tool, per-criterion evidence and protected attachments;
// contradictory declarations block; submission neither modifies nor accepts. A changed delivered version is a new submission.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (over: Record<string, unknown> = {}) => JSON.stringify({
  spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: ["ADR-001"], plan: { text: "p" }, tasks: [{ id: "T-GUI04-01" }],
  criteria: [{ id: "AC-15", text: "result form", check: "submission test" }, { id: "AC-08", text: "race", check: "race test" }], ...over });
const SHA_A = "a".repeat(64); const SHA_OUT = "b".repeat(64); const SHA_UNBOUND = "c".repeat(64);
const decl = (h: string, role = "contributor", agent: string | null = null) => ({ human_id: h, role, agent_label: agent });
const ev = (c: string, result = "pass", extra: Record<string, unknown> = {}) => ({ criterion_id: c, result, summary: `${c} ${result}`, check_ref: "vitest", ...extra });
const submit = (o: { delivery?: string | null; title?: string | null; revision?: string; sha?: string; output?: string; outSha?: string | null; tool?: string | null;
                     declarations?: unknown[]; evidence?: unknown[]; actor?: string; req?: string } = {}) =>
  rpc("submit_delivery", [pkg, o.delivery ?? null, o.title === undefined ? "First delivery" : o.title, o.revision ?? rev.revision_id, o.sha ?? rev.content_sha256,
    o.output ?? "commit 1234567", o.outSha === undefined ? SHA_OUT : o.outSha, o.tool === undefined ? "Claude Code" : o.tool,
    JSON.stringify(o.declarations ?? [decl(U.stephen, "contributor"), decl(U.stephen, "operator", "Claude Opus 5.5")]),
    JSON.stringify(o.evidence ?? [ev("AC-15", "pass", { object_sha256: SHA_A, performer: "demo", observed_at: "2026-10-12T09:00:00Z" }), ev("AC-08")]), null, o.actor ?? U.demo, o.req ?? randomUUID()]);

async function approvedRevision(c = content(), pred: string | null = null) {
  const r = await rpc("create_revision", [pkg, pred, c, U.demo, randomUUID()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
  return r as { revision_id: string; content_sha256: string };
}

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Second wave", U.stephen, randomUUID()])).package_id;
  rev = await approvedRevision();
  await db.exec(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values
                   ('${SHA_A}', 10, 'text/plain', 'evidence/${project}/${SHA_A}', '${U.demo}'), ('${SHA_UNBOUND}', 10, 'text/plain', 'evidence/x/${SHA_UNBOUND}', '${U.demo}');
                 insert into object_bindings (sha256, project_id, created_by) values ('${SHA_A}', '${project}', '${U.demo}');`);
});

describe("AC-15 result form", () => {
  it("records exact references, and declarations separately from the submitter and the tool", async () => {
    const r = await submit();
    expect(r.status).toBe("submitted"); expect(r.version).toBe(1); expect(r.blockers).toEqual([]);
    const v = await rpc("delivery_view", [r.delivery_id, U.demo]);
    const s = v.submissions[0];
    expect(s.revision_id).toBe(rev.revision_id); expect(s.revision_sha256).toBe(rev.content_sha256); expect(s.is_current_revision).toBe(true);
    expect(s.output_ref).toBe("commit 1234567"); expect(s.output_sha256).toBe(SHA_OUT); expect(s.tool_label).toBe("Claude Code");
    expect(s.submitter).toBe("reviewer.synthetic@example.test");   // Demo uploaded …
    expect(s.declarations).toEqual([                        // … Stephen is the accountable contributor and the agent operator
      { id: expect.any(String), email: "approver.synthetic@example.test", role: "contributor", agent_label: null },   // the id: 0227
      { id: expect.any(String), email: "approver.synthetic@example.test", role: "operator", agent_label: "Claude Opus 5.5" }]);
    expect(s.evidence.map((e: any) => [e.criterion_id, e.result, e.object_sha256])).toEqual([["AC-08", "pass", null], ["AC-15", "pass", SHA_A]]);
    expect(s.content_sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("unresolved attribution and missing or failing evidence are listed as blockers (they block acceptance, not recording)", async () => {
    const r = await submit({ title: "No attribution", declarations: [], evidence: [ev("AC-15", "fail")] });
    expect(r.blockers).toEqual(["[sdd:attribution_missing] no accountable contributor declared (U-06, C-09)", "[sdd:evidence_not_passing] criterion AC-15 has no passing evidence", "[sdd:evidence_missing] criterion AC-08 has no evidence"]);
  });

  it("contradictory or invalid declarations are refused", async () => {
    await expect(submit({ declarations: [decl(U.stephen), decl(U.stephen)] })).rejects.toThrow(/contradictory declarations/);
    await expect(submit({ declarations: [decl(U.stephen, "operator")] })).rejects.toThrow(/names the agent or model/);
    await expect(submit({ declarations: [{ human_id: null, role: "contributor", agent_label: "Claude" }] })).rejects.toThrow(/agent identity is not attribution/);
    await expect(submit({ declarations: [decl(U.outsider)] })).rejects.toThrow(/not an admitted current member/);
    await expect(submit({ declarations: [decl(U.pending)] })).rejects.toThrow(/not an admitted current member/);   // member but not admitted
    await expect(submit({ declarations: [decl(U.demo, "reviewer")] })).rejects.toThrow(/role must be/);
  });

  it("evidence must name the revision's criteria and attachments must already be bound to this project", async () => {
    await expect(submit({ evidence: [ev("AC-99")] })).rejects.toThrow(/not in the approved revision/);
    await expect(submit({ evidence: [ev("AC-15", "pass", { object_sha256: SHA_UNBOUND })] })).rejects.toThrow(/not bound to this project/);
    await expect(submit({ evidence: [ev("AC-15", "maybe")] })).rejects.toThrow(/result must be/);
    await expect(submit({ evidence: [{ criterion_id: "AC-15", result: "pass", summary: " " }] })).rejects.toThrow(/summary/);
  });

  // REC-AUDIT-004 F-050 (DEC-120): an evidence item that binds an attachment is the bind record of spec section 7 step 2 —
  // it names the performer and the observation time, and the delivery version it binds to is identified by its output digest.
  it("an attachment-bearing evidence item names performer and observation time; its submission names the output digest (audit4-F050)", async () => {
    const att = (extra: Record<string, unknown>) => [ev("AC-15", "pass", { object_sha256: SHA_A, ...extra }), ev("AC-08")];
    await expect(submit({ evidence: att({ observed_at: "2026-10-12T10:00:00Z" }) })).rejects.toThrow(/performer/);
    await expect(submit({ evidence: att({ performer: " ", observed_at: "2026-10-12T10:00:00Z" }) })).rejects.toThrow(/performer/);
    await expect(submit({ evidence: att({ performer: "demo" }) })).rejects.toThrow(/observation time/);
    await expect(submit({ outSha: null, evidence: att({ performer: "demo", observed_at: "2026-10-12T10:00:00Z" }) })).rejects.toThrow(/output digest/);
    const ok = await submit({ title: "Bind record", evidence: att({ performer: "demo", observed_at: "2026-10-12T10:00:00Z" }) });
    expect(ok.status).toBe("submitted");
    // evidence without an attachment keeps performer and observation time optional
    expect((await submit({ title: "No attachment", outSha: null, evidence: [ev("AC-15"), ev("AC-08")] })).status).toBe("submitted");
  });

  it("exact references are enforced: unapproved revision, stale digest, missing output, other project's member", async () => {
    const draft = await rpc("create_revision", [pkg, rev.revision_id, content({ plan: { text: "edited" } }), U.demo, randomUUID()]);
    await expect(submit({ revision: draft.revision_id, sha: draft.content_sha256 })).rejects.toThrow(/has not passed Gate 1/);
    await expect(submit({ sha: "f".repeat(64) })).rejects.toThrow(/ERR_STALE/);
    await expect(submit({ output: "  " })).rejects.toThrow(/outputRef/);
    await expect(submit({ outSha: "xyz" })).rejects.toThrow(/outputSha256/);
    await expect(submit({ actor: U.outsider })).rejects.toThrow(/ERR_NOT_FOUND/);
  });

  it("submission neither modifies approved content nor accepts; its records are immutable; retries return the same answer", async () => {
    const snap = async () => (await db.query<{ s: string }>(`select (select count(*) from decisions)::text || '/' ||
        (select string_agg(id::text || status || content_sha256, ',' order by id) from package_revisions) || '/' ||
        (select current_approved_revision::text from packages where id = '${pkg}') as s`)).rows[0].s;
    const before = await snap(); const req = randomUUID();
    const a = await submit({ title: "Retry", req }); const b = await submit({ title: "Retry", req });
    expect(b).toEqual(a); expect(await snap()).toBe(before);
    for (const sql of [`update submissions set output_ref = 'x' where id = '${a.submission_id}'`, `delete from evidence_items where submission_id = '${a.submission_id}'`,
                       `update submission_declarations set role = 'operator' where submission_id = '${a.submission_id}'`]) {
      await expect(db.exec(sql)).rejects.toThrow(/immutable/);
    }
  });

  it("a changed delivered version is a new submission; after a replacement approval the old one is out of date (AC-14 prerequisite)", async () => {
    const first = await submit({ title: "Versioned" });
    const second = await submit({ delivery: first.delivery_id, title: null, output: "commit 89abcde" });
    expect(second.version).toBe(2); expect(second.delivery_id).toBe(first.delivery_id);
    const replacement = await approvedRevision(content({ plan: { text: "replacement" } }), rev.revision_id);
    const v = await rpc("delivery_view", [first.delivery_id, U.stephen]);
    expect(v.submissions.map((s: any) => [s.version, s.output_ref, s.is_current_revision])).toEqual([[2, "commit 89abcde", false], [1, "commit 1234567", false]]);
    expect(v.submissions[0].blockers[0]).toMatch(/^\[sdd:revision_superseded\] out of date/);
    const third = await submit({ delivery: first.delivery_id, title: null, revision: replacement.revision_id, sha: replacement.content_sha256, output: "commit fedcba9" });
    expect(third.version).toBe(3); expect(third.blockers).toEqual([]);
    const list = await rpc("package_deliveries", [pkg, U.demo]);
    expect(list.find((d: any) => d.id === first.delivery_id).latest_version).toBe(3);
  });

  it("reads: members only (views and RLS); anon and authenticated cannot execute the transitions", async () => {
    const r = await submit({ title: "Reads" });
    await expect(rpc("delivery_view", [r.delivery_id, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(rpc("package_deliveries", [pkg, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select submit_delivery($1,null,'x',$2,$3,'c',null,null,'[]','[]',null,$4,$5)`, [pkg, rev.revision_id, rev.content_sha256, U.demo, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select delivery_view($1,$2)`, [r.delivery_id, U.demo])).rejects.toThrow(/permission denied/);
      });
    }
  });
});
