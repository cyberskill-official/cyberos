// REC-AUDIT-004 findings on the two gates (C-33 bug path; the approved text is unchanged):
//   F-046  both gates check membership before they disclose an existing decision (AC-02, AC-36 spirit).
//   F-043  a C-10 override at Gate 1 does not stand in for the missing contribution declaration (C-09, C-32, AC-09, AC-10).
// Setup as in gate2.test.ts: one approved revision, one accepted delivery.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import { overrideByAct } from "./god-override-step";

type Rev = { revision_id: string; content_sha256: string };
type Sub = { submission_id: string; content_sha256: string; delivery_id: string };
let db: Db; let project: string; let pkg: string; let rev: Rev; let accepted: Sub;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (plan = "p") => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: plan },
  tasks: [{ id: "T-GUI04-03" }], criteria: [{ id: "AC-16", text: "blockers", check: "t" }] });
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer
const notApplicable = async () =>
  JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"], coverage_version: await rpc<string>("coverage_inventory_version", [project]) });
const logged = async (actor: string) =>
  Number((await db.query<{ n: string }>(`select count(*) as n from request_log where actor_id = $1`, [actor])).rows[0].n);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  pkg = (await rpc("create_package", [project, "Gates", U.stephen, randomUUID()])).package_id;
  rev = await rpc<Rev>("create_revision", [pkg, null, content("v1"), U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
  accepted = await rpc<Sub>("submit_delivery", [pkg, null, "Delivery", rev.revision_id, rev.content_sha256, "commit 1", null, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-16", result: "pass", summary: "ok" }]), null, U.demo, randomUUID()]);
  await rpc("record_assessment", [accepted.submission_id, accepted.content_sha256, "AC-16", "satisfied", "checked", R, randomUUID()]);
  await rpc("gate2_accept", [accepted.submission_id, accepted.content_sha256, U.stephen, randomUUID(), null, await notApplicable()]);
});

describe("F-046 the gates check membership before disclosing a decision", () => {
  it("Gate 1: a non-member gets ERR_NOT_FOUND and nothing is logged; the approver's retry still gets already_decided", async () => {
    const before = await logged(U.outsider);
    await expect(rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.outsider, randomUUID(), null])).rejects.toThrow(/ERR_NOT_FOUND/);
    expect(await logged(U.outsider)).toBe(before);
    const again = await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
    expect(again.status).toBe("already_decided");
  });

  it("Gate 2: a non-member gets ERR_NOT_FOUND and nothing is logged; the approver's retry still gets already_decided", async () => {
    const before = await logged(U.outsider);
    await expect(rpc("gate2_accept", [accepted.submission_id, accepted.content_sha256, U.outsider, randomUUID(), null, await notApplicable()]))
      .rejects.toThrow(/ERR_NOT_FOUND/);
    expect(await logged(U.outsider)).toBe(before);
    const again = await rpc("gate2_accept", [accepted.submission_id, accepted.content_sha256, U.stephen, randomUUID(), null, await notApplicable()]);
    expect(again.status).toBe("already_decided");
  });
});

describe("F-043 a C-10 override never stands in for attribution at Gate 1", () => {
  const godRev = async (plan: string) => {
    const cur = (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;
    return rpc<Rev>("create_revision", [pkg, cur, content(plan), U.demo, randomUUID()]);
  };
  const c10 = (r: Rev) => overrideByAct(rpc, [project, "C-10", "revision", r.revision_id, r.content_sha256, "test: C-10 without attribution", U.stephen, randomUUID()]);

  it("a draft with no contribution declared is refused even with a cited C-10 override; with a declaration it is approved", async () => {
    await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
    const r = await godRev("no attribution");
    const o = await c10(r);
    await expect(rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), o.override_id]))
      .rejects.toThrow(/the override control does not set attribution aside/);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    const a = await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), o.override_id]);
    expect(a).toMatchObject({ status: "approved", override_rule: "C-10" });
  });
});
