// T-GOD-02b deciding evidence (spec v0.3 REQ-J05-04, §6 "Gate 2 accept … or a GOD override recorded on this subject for the
// specific condition", §13 badge; Gate 1 DEC-061): AC-10 Gate 2 part (a cited C-11 override on the exact delivered version stands
// in for the own-contribution review), AC-16 (only a cited C-12 override stands in for evidence sufficiency), AC-18 (an override
// never substitutes for actor identity, digest, a superseded revision, a newer version or attribution; races manufacture nothing)
// and AC-34 (the verdict names the override; badge and count on the delivery, package and project views).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";
import { overrideByAct } from "./god-override-step";

type Sub = { submission_id: string; delivery_id: string; content_sha256: string };
let db: Db; let c11: Sub; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (plan = "p") => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: plan },
  tasks: [{ id: "T-GOD-02b" }], criteria: [{ id: "AC-10", text: "override", check: "t" }, { id: "AC-16", text: "blockers", check: "t" }] });
async function approve(pred: string | null, plan: string) {
  const r = await rpc("create_revision", [pkg, pred, content(plan), U.demo, randomUUID()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
  return r as { revision_id: string; content_sha256: string };
}
const ev = JSON.stringify([{ criterion_id: "AC-10", result: "pass", summary: "ok" }, { criterion_id: "AC-16", result: "pass", summary: "ok" }]);
const submit = (o: { delivery?: string; contributor?: string | null; output?: string } = {}): Promise<Sub> =>
  rpc("submit_delivery", [pkg, o.delivery ?? null, o.delivery ? null : "Delivery", rev.revision_id, rev.content_sha256, o.output ?? "commit 1", null, "Claude Code",
    o.contributor === null ? "[]" : JSON.stringify([{ human_id: o.contributor ?? U.demo, role: "contributor" }]), ev, null, U.demo, randomUUID()]);
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver (AC-41)
const assessAll = async (s: Sub, actor = R) => {
  for (const c of ["AC-10", "AC-16"]) await rpc("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, actor, randomUUID()]);
};
const override = (s: Sub, rule: string, sha = s.content_sha256, actor = U.stephen) =>
  overrideByAct(rpc, [project, rule, "delivery", s.submission_id, sha, `test: ${rule} on ${sha.slice(0, 8)}`, actor, randomUUID()]);
// Every Gate 2 decision states generated scope (AC-42, migration 0026): "not applicable" against the current inventory version
// unless a test passes its own statement.
const notApplicable = async () =>
  JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) });
const accept = async (s: Sub, o: string | null = null, actor = U.stephen, req = randomUUID(), gs?: string) =>
  rpc("gate2_accept", [s.submission_id, s.content_sha256, actor, req, o, gs ?? await notApplicable()]);
const decisions = async (s: Sub) => (await db.query<{ n: number }>(`select count(*)::int n from decisions where submission_id = $1`, [s.submission_id])).rows[0].n;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  // the project's evidence reviewer records assessments (REQ-ACC-07, AC-41; migration 0027)
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  pkg = (await rpc("create_package", [project, "Gate 2 overrides", U.stephen, randomUUID()])).package_id;
  rev = await approve(null, "v1");
  await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
});

describe("record_override on a delivered version", () => {
  it("is digest-checked against the exact submission and bound to its project", async () => {
    const s = await submit();
    await expect(override(s, "C-12", "0".repeat(64))).rejects.toThrow(/ERR_STALE/);
    await expect(overrideByAct(rpc, [project, "C-12", "delivery", randomUUID(), s.content_sha256, "x", U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    const other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen])).rows[0].id;
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
    await expect(overrideByAct(rpc, [other, "C-12", "delivery", s.submission_id, s.content_sha256, "x", U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    // an integrity rule is no declared rule code of a GOD act: the proposal is refused before record_override (T-GOD02-04a, H1)
    for (const integrity of ["C-09", "C-14", "C-17"]) await expect(override(s, integrity)).rejects.toThrow(/the rule code [A-Z0-9-]* is not declared/);
    expect((await override(s, "C-12")).status).toBe("recorded");
  });
});

describe("AC-10 at Gate 2: a cited C-11 override stands in for the own-contribution review", () => {
  it("without review or a cited override: refused; with C-11 cited on this digest: accepted, and the verdict names it", async () => {
    const s = c11 = await submit({ contributor: U.stephen }); await assessAll(s);
    await expect(accept(s)).rejects.toThrow(/review required/);
    const o = await override(s, "C-11");
    await expect(accept(s)).rejects.toThrow(/review required/);                         // the override must be cited, never assumed
    const a = await accept(s, o.override_id);
    expect(a).toMatchObject({ status: "accepted", override_id: o.override_id, override_rule: "C-11", overridden_blockers: [] });
    expect((await db.query<any>(`select override_id, verdict, gate from decisions where id = $1`, [a.decision_id])).rows[0])
      .toEqual({ override_id: o.override_id, verdict: "accept", gate: 2 });
  });

  it("AC-34: the named override is badge data on the delivery, package and project views", async () => {
    const v = await rpc("delivery_view", [c11.delivery_id, U.demo]);
    const sub = v.submissions[0];
    expect(sub.decision.override).toMatchObject({ rule_id: "C-11", actor_email: "approver.synthetic@example.test" });
    expect(sub.override_count).toBe(1); expect(sub.overrides[0].rule_id).toBe("C-11");
    expect(v.is_god).toBe(false); expect((await rpc("delivery_view", [c11.delivery_id, U.stephen])).is_god).toBe(true);
    expect((await rpc("package_view", [pkg, U.demo])).override_count).toBe(2);           // C-12 recorded above + this C-11
    expect((await rpc("project_view", [project, U.demo])).packages.find((p: any) => p.id === pkg).override_count).toBe(2);
  });
});

describe("AC-16: only a cited C-12 override stands in for evidence sufficiency", () => {
  it("a C-11 override does not clear blockers; C-12 does, and the verdict lists what it overrode", async () => {
    const s = await submit();                                                             // nothing assessed
    await expect(accept(s)).rejects.toThrow(/not acceptable: \[sdd:criterion_not_assessed\] criterion AC-10 not yet assessed/);
    const wrong = await override(s, "C-11");
    await expect(accept(s, wrong.override_id)).rejects.toThrow(/not acceptable/);
    const f = await rpc("raise_finding", [s.submission_id, s.content_sha256, "blocking", null, "no race test", U.demo, randomUUID()]);
    const o = await override(s, "C-12");
    const a = await accept(s, o.override_id);
    expect(a.override_rule).toBe("C-12");
    expect(a.overridden_blockers).toEqual(["[sdd:criterion_not_assessed] criterion AC-10 not yet assessed", "[sdd:criterion_not_assessed] criterion AC-16 not yet assessed", `[sdd:finding_open] blocking finding ${f.code} open: no race test`]);
  });

  it("an override of a rule Gate 2 does not check, or one recorded on another subject, is refused when cited", async () => {
    const s = await submit(); await assessAll(s);
    for (const rule of ["C-10", "C-26", "C-06-membership"]) {
      const o = await override(s, rule);
      await expect(accept(s, o.override_id)).rejects.toThrow(/does not apply to this gate/);
    }
    const t = await submit({ output: "commit other" });
    const elsewhere = await override(t, "C-12");
    await expect(accept(s, elsewhere.override_id)).rejects.toThrow(/different subject/);
    const onRevision = await overrideByAct(rpc, [project, "C-11", "revision", rev.revision_id, rev.content_sha256, "revision override", U.stephen, randomUUID()]);
    await expect(accept(s, onRevision.override_id)).rejects.toThrow(/different subject/);
    expect(await decisions(s)).toBe(0);
    expect((await accept(s)).status).toBe("accepted");                                    // plain acceptance still works
  });

  // REQ-J05-09 (AC-62, T-STATE01-06): the two rules no gate honours may still be recorded by direct request; neither changes Gate 2
  it("C-26 and C-06-membership recorded by direct request change no Gate 2 outcome, cited or not", async () => {
    const s = await submit({ contributor: U.stephen, output: "commit unhonoured" }); await assessAll(s);
    for (const rule of ["C-26", "C-06-membership"]) {
      const o = await override(s, rule);
      expect(o.status).toBe("recorded");
      await expect(accept(s)).rejects.toThrow(/review required/);
      await expect(accept(s, o.override_id)).rejects.toThrow(/does not apply to this gate/);
    }
    expect(await decisions(s)).toBe(0);
  });
});

describe("AC-42: only a GOD override of C-12 on the same delivered version stands in for the generated-scope proof (T-EVID01-01)", () => {
  const inScope = async (o: Record<string, unknown> = {}) =>
    JSON.stringify({ applies: true, changed_units: ["app/src/gen/a.ts"], coverage_version: await rpc("coverage_inventory_version", [project]), ...o });
  beforeAll(async () => {
    await rpc("record_coverage_unit", [project, "app/src/gen", "generated", "demonstrated generated scope", "{}", "eligible", U.stephen, randomUUID()]);
  });

  it("no proof: refused; a C-11 override or a C-12 override on another version does not let it through; C-12 on this version does and is shown", async () => {
    const s = await submit({ output: "commit gen" }); await assessAll(s);
    await expect(accept(s, null, U.stephen, randomUUID(), await inScope())).rejects.toThrow(/no generation manifest is attached/);
    const c11o = await override(s, "C-11");
    await expect(accept(s, c11o.override_id, U.stephen, randomUUID(), await inScope())).rejects.toThrow(/no generation manifest is attached/);
    const t = await submit({ output: "commit gen other" });
    const elsewhere = await override(t, "C-12");
    await expect(accept(s, elsewhere.override_id, U.stephen, randomUUID(), await inScope())).rejects.toThrow(/different subject/);
    expect(await decisions(s)).toBe(0);
    const o = await override(s, "C-12");
    const a = await accept(s, o.override_id, U.stephen, randomUUID(), await inScope());
    expect(a).toMatchObject({ status: "accepted", override_rule: "C-12" });
    expect(a.overridden_blockers).toEqual(["generated scope (AC-42): the delivery changes generated unit(s) app/src/gen/a.ts and no generation manifest is attached"]);
    expect(a.generated_scope).toMatchObject({ applies: true, condition: "overridden", override_id: o.override_id,
      overridden_conditions: ["generated scope (AC-42): the delivery changes generated unit(s) app/src/gen/a.ts and no generation manifest is attached"] });
    const v = await rpc("delivery_view", [s.delivery_id, U.demo]);
    const sub = v.submissions.find((x: any) => x.id === s.submission_id);
    expect(sub.decision.override).toMatchObject({ id: o.override_id, rule_id: "C-12" });                  // shown with the acceptance (AC-34)
    expect(sub.decision.generated_scope).toMatchObject({ condition: "overridden", override_id: o.override_id });
  });

  it("the override never stands in for the statement itself, the inventory version or its freshness", async () => {
    const s = await submit({ output: "commit gen 2" }); await assessAll(s);
    const o = await override(s, "C-12");
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), o.override_id, null])).rejects.toThrow(/silent on generated scope/);
    await expect(accept(s, o.override_id, U.stephen, randomUUID(), await inScope({ coverage_version: undefined }))).rejects.toThrow(/coverage-inventory version/);
    await expect(accept(s, o.override_id, U.stephen, randomUUID(), await inScope({ coverage_version: "0".repeat(64) }))).rejects.toThrow(/ERR_STALE/);
    await expect(accept(s, o.override_id, U.stephen, randomUUID(), await inScope({ applies: false }))).rejects.toThrow(/generated scope applies/);
    expect(await decisions(s)).toBe(0);
  });
});

describe("AC-18: never overridden — actor, digest, attribution, newer version, superseded revision; races", () => {
  it("actor identity, the submission digest and missing attribution are never overridden", async () => {
    const s = await submit();
    const o = await override(s, "C-12");
    await expect(accept(s, o.override_id, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(rpc("gate2_accept", [s.submission_id, "f".repeat(64), U.stephen, randomUUID(), o.override_id])).rejects.toThrow(/ERR_STALE/);
    const noAttr = await submit({ contributor: null });
    const oa = await override(noAttr, "C-12");
    await expect(accept(noAttr, oa.override_id)).rejects.toThrow(/no accountable contributor/);
    expect(await decisions(s) + await decisions(noAttr)).toBe(0);
  });

  it("an override on version 1 does not carry to version 2, and cannot accept version 1 once version 2 exists", async () => {
    const v1 = await submit();
    const o = await override(v1, "C-12");
    const v2 = await submit({ delivery: v1.delivery_id, output: "commit 2" });
    await expect(accept(v1, o.override_id)).rejects.toThrow(/only the latest version/);
    await expect(accept(v2, o.override_id)).rejects.toThrow(/different subject/);
    await expect(accept(v2)).rejects.toThrow(/not acceptable/);
  });

  it("concurrent acceptances citing one override yield one decision; a retry returns it", async () => {
    const s = await submit();
    const o = await override(s, "C-12");
    const req = randomUUID();
    const results = await Promise.allSettled([accept(s, o.override_id, U.stephen, req), accept(s, o.override_id), accept(s, o.override_id)]);
    const ids = new Set(results.filter((r) => r.status === "fulfilled").map((r: any) => r.value.decision_id));
    expect(ids.size).toBe(1); expect(await decisions(s)).toBe(1);
    const again = await accept(s, o.override_id);
    expect(again).toMatchObject({ status: "already_decided", override_id: o.override_id });
  });

  it("override + Gate 2 racing a replacement Gate 1 approval resolves by order; afterwards the override cannot revive the old scope", async () => {
    const s = await submit(); const o = await override(s, "C-12");
    const old = await submit({ output: "commit old" }); const oo = await override(old, "C-12");
    const replacement = await rpc("create_revision", [pkg, rev.revision_id, content("v2"), U.demo, randomUUID()]);
    await rpc("declare_contribution", [replacement.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [replacement.revision_id, replacement.content_sha256, U.demo, randomUUID()]);
    const [g2, g1] = await Promise.allSettled([accept(s, o.override_id), rpc("gate1_approve", [replacement.revision_id, replacement.content_sha256, U.stephen, randomUUID(), null])]);
    expect(g1.status).toBe("fulfilled");
    if (g2.status === "fulfilled") expect(g2.value).toMatchObject({ status: "accepted", override_rule: "C-12" });
    else expect(String(g2.reason)).toMatch(/superseded revision/);
    await expect(accept(old, oo.override_id)).rejects.toThrow(/superseded revision/);
    expect(await decisions(old)).toBe(0);
  });

  it("anon and authenticated cannot execute the overriding Gate 2", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select gate2_accept($1,$2,$3,$4,$5)`, [randomUUID(), "a".repeat(64), U.stephen, randomUUID(), randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select record_override($1,'C-12','delivery',$2,$3,'x',$4,$5)`, [project, randomUUID(), "a".repeat(64), U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
      });
    }
  });
});
