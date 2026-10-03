// T-GOD-02b deciding evidence (spec v0.3 REQ-J05-04, §6 "Gate 2 accept … or a GOD override recorded on this subject for the
// specific condition", §13 badge; Gate 1 DEC-061): AC-10 Gate 2 part (a cited C-11 override on the exact delivered version stands
// in for the own-contribution review), AC-16 (only a cited C-12 override stands in for evidence sufficiency), AC-18 (an override
// never substitutes for actor identity, digest, a superseded revision, a newer version or attribution; races manufacture nothing)
// and AC-34 (the verdict names the override; badge and count on the delivery, package and project views).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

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
const assessAll = async (s: Sub, actor = U.stephen) => {
  for (const c of ["AC-10", "AC-16"]) await rpc("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, actor, randomUUID()]);
};
const override = (s: Sub, rule: string, sha = s.content_sha256, actor = U.stephen) =>
  rpc("record_override", [project, rule, "delivery", s.submission_id, sha, `test: ${rule} on ${sha.slice(0, 8)}`, actor, randomUUID()]);
const accept = (s: Sub, o: string | null = null, actor = U.stephen, req = randomUUID()) => rpc("gate2_accept", [s.submission_id, s.content_sha256, actor, req, o]);
const decisions = async (s: Sub) => (await db.query<{ n: number }>(`select count(*)::int n from decisions where submission_id = $1`, [s.submission_id])).rows[0].n;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Gate 2 overrides", U.stephen, randomUUID()])).package_id;
  rev = await approve(null, "v1");
  await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
});

describe("record_override on a delivered version", () => {
  it("is digest-checked against the exact submission and bound to its project", async () => {
    const s = await submit();
    await expect(override(s, "C-12", "0".repeat(64))).rejects.toThrow(/ERR_STALE/);
    await expect(rpc("record_override", [project, "C-12", "delivery", randomUUID(), s.content_sha256, "x", U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    const other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen])).rows[0].id;
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
    await expect(rpc("record_override", [other, "C-12", "delivery", s.submission_id, s.content_sha256, "x", U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    for (const integrity of ["C-09", "C-14", "C-17"]) await expect(override(s, integrity)).rejects.toThrow(/not an overridable process rule/);
    expect((await override(s, "C-12")).status).toBe("recorded");
  });
});

describe("AC-10 at Gate 2: a cited C-11 override stands in for the own-contribution review", () => {
  it("without review or a cited override: refused; with C-11 cited on this digest: accepted, and the verdict names it", async () => {
    const s = c11 = await submit({ contributor: U.stephen }); await assessAll(s, U.demo);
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
    expect(sub.decision.override).toMatchObject({ rule_id: "C-11", actor_email: "thai-anh.trinh@cyberskill.world" });
    expect(sub.override_count).toBe(1); expect(sub.overrides[0].rule_id).toBe("C-11");
    expect(v.is_god).toBe(false); expect((await rpc("delivery_view", [c11.delivery_id, U.stephen])).is_god).toBe(true);
    expect((await rpc("package_view", [pkg, U.demo])).override_count).toBe(2);           // C-12 recorded above + this C-11
    expect((await rpc("project_view", [project, U.demo])).packages.find((p: any) => p.id === pkg).override_count).toBe(2);
  });
});

describe("AC-16: only a cited C-12 override stands in for evidence sufficiency", () => {
  it("a C-11 override does not clear blockers; C-12 does, and the verdict lists what it overrode", async () => {
    const s = await submit();                                                             // nothing assessed
    await expect(accept(s)).rejects.toThrow(/not acceptable: criterion AC-10 not yet assessed/);
    const wrong = await override(s, "C-11");
    await expect(accept(s, wrong.override_id)).rejects.toThrow(/not acceptable/);
    const f = await rpc("raise_finding", [s.submission_id, s.content_sha256, "blocking", null, "no race test", U.demo, randomUUID()]);
    const o = await override(s, "C-12");
    const a = await accept(s, o.override_id);
    expect(a.override_rule).toBe("C-12");
    expect(a.overridden_blockers).toEqual(["criterion AC-10 not yet assessed", "criterion AC-16 not yet assessed", `blocking finding ${f.code} open: no race test`]);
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
    const onRevision = await rpc("record_override", [project, "C-11", "revision", rev.revision_id, rev.content_sha256, "revision override", U.stephen, randomUUID()]);
    await expect(accept(s, onRevision.override_id)).rejects.toThrow(/different subject/);
    expect(await decisions(s)).toBe(0);
    expect((await accept(s)).status).toBe("accepted");                                    // plain acceptance still works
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
    const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
    const pinned = (f: () => Promise<void>) => (pin ? pin(f) : f());
    for (const role of ["anon", "authenticated"]) {
      await pinned(async () => {
        await db.exec(`set role ${role}`);
        try {
          await expect(db.query(`select gate2_accept($1,$2,$3,$4,$5)`, [randomUUID(), "a".repeat(64), U.stephen, randomUUID(), randomUUID()])).rejects.toThrow(/permission denied/);
          await expect(db.query(`select record_override($1,'C-12','delivery',$2,$3,'x',$4,$5)`, [project, randomUUID(), "a".repeat(64), U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        } finally { await db.exec(`reset role`); }
      });
    }
  });
});
