// T-UX01-04 (plan §6 row 66; REQ-J01-06, AC-66; migration 0112): every item of the home view carries its subject, package and
// detail as separate values beside its unchanged kind, label, href and time, so the screen composes the sentence (each of the 18
// kinds of src/ui/steps.ts QUEUE_KINDS seeded and read here; F-UX-01); a current member
// sees under in_progress each package whose external work is allowed and whose current approved revision has no delivery yet, and
// no longer once a delivery on that revision exists or while the package is paused; a non-member sees nothing of the project;
// loading the view changes no row of any table.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import { QUEUE_KINDS } from "../src/ui/steps";

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rid = () => randomUUID();
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a view function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await db.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
type Item = { kind: string; label: string; href: string; at: string | null; subject: string; package: string | null; detail: string | null };
type View = { projects: Array<{ project_id: string; waiting: Item[]; in_progress: Item[] }>; admission: Item[] };
const view = async (actor: string) => (await rpc("resume_view", [actor])) as View;
const here = async (actor: string) => (await view(actor)).projects.find((p) => p.project_id === project);
const content = (title: string) => JSON.stringify({ spec_set: { title, text: "..." }, policy_version: "CONST-SDD-001 v0.4",
  criteria: [{ id: "AC-66", text: "queue", check: "home queue test" }], plan: { text: "p" }, tasks: [{ id: "T-UX01-04", criteria: ["AC-66"] }], adr_refs: ["ADR-001"] });

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Queue values", U.stephen, rid()])).package_id;
  rev = await rpc("create_revision", [pkg, null, content("Queue values"), U.demo, rid()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
  // a second package with a draft revision that has readiness blockers, and a question in a conversation, for the value checks
  const other = (await rpc("create_package", [project, "Blocked values", U.demo, rid()])).package_id;
  await rpc("create_revision", [other, null, JSON.stringify({ spec_set: { title: "x", text: "x" }, criteria: [{ id: "AC-01", text: "x" }] }), U.demo, rid()]);
  const draft = (await rpc("create_draft", [project, "Values draft", U.demo, rid()])).draft_id;
  const conv = (await rpc("start_conversation", [project, draft, "values", U.demo, rid()])).conversation_id;
  await rpc("ask_question", [conv, "Who reads the queue?", "manual", U.demo, rid()]);
});

describe("separate values on every item (AC-66)", () => {
  it("each waiting item keeps its fields and carries a subject, its package and a detail", async () => {
    const decide = (await here(U.stephen))!.waiting.find((w) => w.kind === "decide")!;
    expect(decide).toMatchObject({ label: expect.stringMatching(/^Ready for your Gate 1 decision: Queue values — revision #1$/), subject: "Queue values — revision #1", package: "Queue values", detail: null });
    const demo = (await here(U.demo))!.waiting;
    expect(demo.find((w) => w.kind === "blockers")).toMatchObject({ subject: "Blocked values — revision #1", package: "Blocked values", detail: expect.stringMatching(/^\d+ readiness blockers?$/) });
    expect(demo.find((w) => w.kind === "question")).toMatchObject({ subject: "Values draft", package: null, detail: "Who reads the queue?" });
    for (const w of [...(await here(U.stephen))!.waiting, ...demo]) {
      expect(typeof w.subject, w.kind).toBe("string");
      expect(Object.keys(w)).toEqual(expect.arrayContaining(["kind", "label", "href", "at", "subject", "package", "detail"]));
    }
    const admission = (await view(U.stephen)).admission[0];
    expect(admission).toMatchObject({ kind: "admission", subject: "pending@example.test" });
  });

  // every other kind the view returns (F-UX-01): each seeded on a package of its own, each approved package given a delivery so the
  // "in progress" checks below see only the first package
  it("every kind of item carries its subject, its package and its detail", async () => {
    const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver
    await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'evidence.synthetic@example.test', now())`);
    await rpc("add_member", [project, R, U.stephen, rid()]);
    await rpc("designate_evidence_reviewer", [project, R, U.stephen, rid()]);
    const pkgOf = async (title: string) => (await rpc("create_package", [project, title, U.stephen, rid()])).package_id as string;
    const ready = async (p: string, title: string, author: string) => {
      const r = await rpc("create_revision", [p, null, content(title), author, rid()]);
      await rpc("declare_contribution", [r.revision_id, author, "authored", null, author, rid()]);
      await rpc("mark_ready", [r.revision_id, r.content_sha256, author, rid()]);
      return r as { revision_id: string; content_sha256: string };
    };
    const approved = async (title: string) => { const p = await pkgOf(title); const r = await ready(p, title, U.demo);
      await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]); return { p, r }; };
    const deliver = (a: { p: string; r: { revision_id: string; content_sha256: string } }, title: string, declared: string[], runs: string[] = []) =>
      rpc("submit_delivery", [a.p, null, title, a.r.revision_id, a.r.content_sha256, runs.length ? "deadbeef" : "commit v1", null, "Claude Code", JSON.stringify(declared.map((h) => ({ human_id: h, role: "contributor" }))),
        JSON.stringify([{ criterion_id: "AC-66", result: "pass", summary: "ok" }]), null, U.demo, rid(), JSON.stringify(runs)]);

    // the evidence reviewer: a delivery to assess, naming a run (by Demo) awaiting a proof
    const values = await approved("Assess values");   // the approver binds the contract to its revision (AC-95)
    const contract = await rpc("create_generation_contract", [project, values.r.revision_id, "gen-values", "e".repeat(64), JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
      "{}", "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-66" }]), U.stephen, rid()]);
    const run = (await rpc("record_run_manifest", [contract.contract_id, contract.contract_sha256, "clean-regeneration", "{}", "{}", JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
      "{}", "agent", "env", "{}", "deadbeef", JSON.stringify({ "x.ts": "d".repeat(64) }), JSON.stringify([{ check: "c", criterion: "AC-66", outcome: "pass", evidence: "r" }]), "[]", "[]", U.demo, rid()])).run_manifest_id as string;
    await deliver(values, "Assess delivery", [U.demo], [run]);
    // the submitter: an assessment and a finding; the approver: the same version, assessed and unblocked, to decide
    const assessed = await deliver(await approved("Accept values"), "Accept delivery", [U.demo]);
    await rpc("record_assessment", [assessed.submission_id, assessed.content_sha256, "AC-66", "satisfied", "checked", R, rid()]);
    await rpc("raise_finding", [assessed.submission_id, assessed.content_sha256, "non_blocking", "AC-66", "values finding", R, rid()]);
    // a delivery the approver contributed to, with no review yet
    await deliver(await approved("Delivery review values"), "Reviewed delivery", [U.demo, U.stephen]);
    // a ready revision the approver contributed to; a review recorded on the first package's revision; a blocking finding on another
    await ready(await pkgOf("Review values"), "Review values", U.stephen);
    await rpc("record_review", [rev.revision_id, rev.content_sha256, "read it", "[]", 0, R, rid()]);
    const blocked = await ready(await pkgOf("Blocked review values"), "Blocked review values", U.demo);
    await rpc("record_review", [blocked.revision_id, blocked.content_sha256, "read it", JSON.stringify([{ severity: "blocking", text: "no tests" }]), 1, R, rid()]);
    // a paused package; Demo's save conflict and an unapplied proposal in their conversation
    await rpc("set_authorization", [await pkgOf("Paused values"), "paused", "quiet", U.stephen, rid()]);
    const draft = (await rpc("create_draft", [project, "Conflict values", U.demo, rid()])).draft_id;
    await rpc("save_draft", [project, draft, 0, JSON.stringify({ text: "theirs" }), U.stephen, rid()]);
    await rpc("save_draft", [project, draft, 0, JSON.stringify({ text: "stale" }), U.demo, rid()]);
    const conv = (await db.query<{ id: string }>(`select id from conversations where project_id = $1`, [project])).rows[0].id;
    await rpc("propose", [conv, 0, JSON.stringify({ text: "proposal" }), "manual", U.demo, rid()]);

    const of = async (actor: string, kind: string, pkgTitle: string | null) => (await here(actor))!.waiting.filter((w) => w.kind === kind && w.package === pkgTitle);
    const one = async (actor: string, kind: string, pkgTitle: string | null) => { const xs = await of(actor, kind, pkgTitle); expect(xs, `${kind} on ${pkgTitle}`).toHaveLength(1); return xs[0]; };
    expect(await one(R, "assess", "Assess values")).toMatchObject({ subject: "Assess delivery — version 1", detail: "1 of 1 criteria not assessed" });
    expect(await one(R, "proof", "Assess values")).toMatchObject({ subject: "Assess delivery — version 1", detail: expect.stringMatching(/^1\. clean-regeneration run recorded by \S+@\S+ for deadbeef$/) });   // run_name (0224)
    expect(await one(U.demo, "assessment", "Accept values")).toMatchObject({ subject: "Accept delivery — version 1", detail: "AC-66: satisfied — checked" });
    expect(await one(U.demo, "finding", "Accept values")).toMatchObject({ subject: "Accept delivery — version 1", detail: expect.stringMatching(/^F-1, non-blocking, \w+: values finding$/) });
    expect(await one(U.stephen, "accept", "Accept values")).toMatchObject({ subject: "Accept delivery — version 1", detail: null });
    expect(await one(R, "delivery_review_needed", "Delivery review values")).toMatchObject({ subject: "Reviewed delivery — version 1", detail: "the project approver contributed to it" });
    expect(await one(U.demo, "review_needed", "Review values")).toMatchObject({ subject: "Review values — revision #1", detail: "the project approver contributed to it" });
    expect(await one(U.stephen, "review_recorded", "Queue values")).toMatchObject({ subject: "Queue values — revision #1", detail: "by evidence.synthetic@example.test, blocking findings: 0" });
    expect(await one(U.stephen, "blocked", "Blocked review values")).toMatchObject({ subject: "Blocked review values — revision #1",
      detail: "1 unresolved blocking finding; the raiser or you resolve each" });
    expect(await one(U.stephen, "paused", "Paused values")).toMatchObject({ subject: "Paused values", detail: null });
    expect(await one(U.demo, "conflict", null)).toMatchObject({ subject: "Conflict values", detail: null });
    expect(await one(U.demo, "proposal", null)).toMatchObject({ subject: "Values draft", detail: "proposed" });
    // the organization owner's own proposed override act (revision v0.26.8, T-GOD02-09): an item of no project, beside the projects
    const outsider = "00000000-0000-4000-8000-000000000006";
    await db.exec(`insert into users (id, email, admitted_at) values ('${outsider}', 'outsider.synthetic@example.test', now())`);
    const sha = (await rpc("god_subject_digest", ["projects", project, U.stephen])).subject_sha256 as string;
    const act = (await rpc("propose_god_act", ["add_member", JSON.stringify(["core:not_owner"]), "projects", project, sha,
      JSON.stringify({ p_user: outsider }), null, null, U.stephen, rid()])).act_id as string;
    const acts = (await view(U.stephen) as View & { god_acts: Item[] }).god_acts;
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ kind: "god_act", href: `/god/acts/${act}`, subject: expect.stringMatching(/^add member on /), package: null, detail: null });
    expect((await view(U.demo) as View & { god_acts: Item[] }).god_acts).toEqual([]);
    // every kind of src/ui/steps.ts QUEUE_KINDS is now seeded here, deliver below
    const seen = new Set([...(await here(U.stephen))!.waiting, ...(await here(U.demo))!.waiting, ...(await here(R))!.waiting, ...acts].map((w) => w.kind));
    expect([...seen, "admission", "deliver"].sort()).toEqual(Object.keys(QUEUE_KINDS).sort());
  });
});

describe("in progress: approved work with no delivery yet (REQ-J01-06)", () => {
  it("appears to every current member once the revision is approved, and not before", async () => {
    expect((await here(U.demo))!.in_progress).toEqual([]);
    await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
    for (const who of [U.demo, U.stephen]) {   // U.pending is a member row but not admitted, so no current member
      expect((await here(who))!.in_progress, who).toEqual([expect.objectContaining({ kind: "deliver", subject: "Queue values — revision #1", package: "Queue values",
        href: `/projects/${project}/packages/${pkg}`, at: expect.any(String) })]);
    }
  });
  it("a non-member sees nothing of the project", async () => {
    expect((await view(U.outsider)).projects.find((p) => p.project_id === project)).toBeUndefined();
  });
  it("is gone while the package is paused, and back once it is resumed", async () => {
    await rpc("set_authorization", [pkg, "paused", "quiet week", U.stephen, rid()]);
    expect((await here(U.demo))!.in_progress).toEqual([]);
    await rpc("set_authorization", [pkg, "active", "back", U.stephen, rid()]);
    expect((await here(U.demo))!.in_progress.map((w) => w.kind)).toEqual(["deliver"]);
  });
  it("is gone once a delivery on the current approved revision exists", async () => {
    await rpc("submit_delivery", [pkg, null, "Queue delivery", rev.revision_id, rev.content_sha256, "commit u4", null, "Claude Code",
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-66", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
    expect((await here(U.demo))!.in_progress).toEqual([]);
  });
  it("loading the view changes no row of any table, and it stays STABLE", async () => {
    const tables = (await db.query<{ t: string }>(`select tablename t from pg_tables where schemaname = 'public' order by 1`)).rows.map((r) => r.t);
    const count = async () => Promise.all(tables.map(async (t) => (await db.query<{ n: number }>(`select count(*)::int n from public.${t}`)).rows[0].n));
    const before = await count();
    for (const who of [U.stephen, U.demo, U.outsider, U.pending]) await view(who);
    expect(await count()).toEqual(before);
    expect((await db.query<{ v: string }>(`select provolatile v from pg_proc where proname = 'resume_view'`)).rows[0].v).toBe("s");
  });
});
