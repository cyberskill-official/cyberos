// T-UX01-04 (plan §6 row 66; REQ-J01-06, AC-66; migration 0112): every item of the home view carries its subject, package and
// detail as separate values beside its unchanged kind, label, href and time, so the screen composes the sentence; a current member
// sees under in_progress each package whose external work is allowed and whose current approved revision has no delivery yet, and
// no longer once a delivery on that revision exists or while the package is paused; a non-member sees nothing of the project;
// loading the view changes no row of any table.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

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
