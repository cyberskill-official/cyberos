// T-STATE02-09 (revision v0.39, DEC-556; spec REQ-UI-03 (7), AC-93; migration 0235): after a lost answer and a new read of the page, a
// second press is a request with a new id. An identical adapter save and an identical context selection then record nothing: the
// answer is the record that exists, with the status `unchanged`. The screens are in tests/ui/identical_second_press.test.ts.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { writeSync } from "node:fs";
import { open, seed, U, withSessions, type Db, type Session } from "./db";
import { speckit } from "@/adapters/speckit";
import { toRevisionInput } from "@/domain/projections";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const rid = () => randomUUID();
let db: Db; let project: string; let draft: string; let other: string;
type On = Pick<Session, "query">;
type Answer = Record<string, unknown>;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[], on: On = db): Promise<T> =>
  (await on.query<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const count = async (from: string, args: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n from ${from}`, args)).rows[0].n;
const PROBE = { compatible: true, reasons: [], supportedRange: "=1.0.14.dev0", adapterVersion: "0.1.0" };
type Save = { enabled?: boolean; declared?: unknown; probe?: unknown; version?: string | null; actor?: string; id?: string; on?: On };
const save = (o: Save = {}): Promise<Answer> => rpc<Answer>("set_adapter_config", [project, "speckit", o.enabled ?? true, JSON.stringify(o.declared ?? { version: "1.0.14.dev0" }),
  o.actor ?? U.stephen, o.id ?? rid(), o.probe === null ? null : JSON.stringify(o.probe ?? PROBE), o.version === undefined ? "0.1.0" : o.version], o.on);
const generations = () => count("adapter_configs where project_id = $1 and adapter = 'speckit'", [project]);
const select = (conversation: string, ref: string, actor = U.stephen, on?: On): Promise<Answer> => rpc<Answer>("select_context", [conversation, "draft", ref, actor, rid()], on);
const rows = (conversation: string) => count("context_selections where conversation_id = $1 and removed_at is null", [conversation]);
const conversation = async (): Promise<string> => (await rpc("start_conversation", [project, draft, "second press", U.stephen, rid()])).conversation_id;
const draftWith = async (title: string): Promise<string> => {
  const id = (await rpc("create_draft", [project, title, U.stephen, rid()])).draft_id;
  await rpc("save_draft", [project, id, 0, JSON.stringify({ intent: title }), U.stephen, rid()]);
  return id;
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = await draftWith("Selected"); other = await draftWith("Another");
});

describe("AC-93 a second identical adapter save", () => {
  it("answers `unchanged` with the newest generation and writes nothing; a projection of that generation is published, not refused as stale", async () => {
    const pkg = (await rpc("create_package", [project, "Second press", U.stephen, rid()])).package_id;
    const rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "S", text: "A spec." }, policy_version: "P", adr_refs: ["ADR-002"], plan: { text: "p" },
      tasks: [{ id: "T-1", title: "One", criteria: ["AC-93"] }], criteria: [{ id: "AC-93", text: "once", check: "identical_second_press.test" }] }), U.demo, rid()]);
    await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
    await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
    const id = rid(); const first = await save({ id });
    expect(first).toMatchObject({ status: "configured", generation: 1 });
    // the projection is computed at the generation of the first save, then the second press arrives
    const input = toRevisionInput(await rpc<Parameters<typeof toRevisionInput>[0]>("projection_source", [rev.revision_id, "speckit", U.demo]));
    const p = speckit.project(input, { configGeneration: 1 }); const d = speckit.validateProjection(p, input);
    const stored = await count("request_log");
    expect(await save()).toEqual({ ...first, status: "unchanged" });
    expect(await generations()).toBe(1); expect(await count("request_log")).toBe(stored);
    expect(await save({ id })).toEqual(first);   // the first request sent again gets its stored answer
    expect(await rpc("record_projection", [rev.revision_id, p.sourceSha256, p.adapter, p.adapterVersion, p.templateDigest, 1, p.namespace,
      JSON.stringify(p.files), JSON.stringify(p.mapping), JSON.stringify(p.loss), JSON.stringify(d), U.demo, rid()])).toMatchObject({ status: "published" });
  });
  it("a save that differs in one of the four settings is recorded, also when an older generation had the same settings", async () => {
    let g = await generations();
    const recorded = async (o: Save) => { expect(await save(o)).toMatchObject({ status: "configured", generation: ++g }); expect(await generations()).toBe(g); };
    await recorded({ enabled: false });
    await recorded({});                                              // the settings of generation 1, which is not the newest
    await recorded({ declared: { version: "1.0.14.dev0", formats: ["spec.md"] } });
    await recorded({ declared: {}, probe: { ...PROBE, compatible: false } });
    await recorded({ declared: {}, probe: null });
    expect(await save({ declared: {}, probe: null, version: null })).toMatchObject({ status: "unchanged", generation: g });   // no version named: the pin stays
    expect(await generations()).toBe(g);
  });
  it("the toolkit version is one of the settings: the first save that stores it is recorded", async () => {
    const openspec = (version: string | null) => rpc("set_adapter_config", [project, "openspec", true, "{}", U.stephen, rid(), null, version]);
    expect(await openspec(null)).toMatchObject({ status: "configured", generation: 1, adapter_version: null });
    expect(await openspec("0.1.0")).toMatchObject({ status: "configured", generation: 2, adapter_version: "0.1.0" });
    expect(await openspec("0.1.0")).toMatchObject({ status: "unchanged", generation: 2, adapter_version: "0.1.0" });
    await expect(openspec("0.2.0")).rejects.toThrow(/\[sdd:adapter_pinned\]/);
  });
  it("a person with no right is refused as before, also with the same settings", async () => {
    await expect(save({ actor: U.demo, declared: {}, probe: null })).rejects.toThrow(/\[sdd:not_approver\]/);
  });
});

describe("AC-93 a second identical context selection", () => {
  it("answers the first selection with the status `unchanged` and adds no row, for each member; the AI request holds the reference once", async () => {
    const c = await conversation(); const first = await select(c, draft); const stored = await count("request_log");
    expect(first).toMatchObject({ status: "selected" });
    for (const actor of [U.stephen, U.demo]) expect(await select(c, draft, actor)).toEqual({ ...first, status: "unchanged" });
    expect(await rows(c)).toBe(1); expect(await count("request_log")).toBe(stored);
    const sent = await rpc<{ request: { selected_context: { ref_id: string }[] } }>("create_inference_request", [c, null, "discovery.propose", "gen-draft-v1", U.stephen, rid()]);
    expect(sent.request.selected_context.map((x) => x.ref_id)).toEqual([draft]);
  });
  it("another reference, the same reference in another conversation, after its removal, or with a changed content is a new selection", async () => {
    const c = await conversation(); const first = await select(c, draft);
    expect(await select(c, other)).toMatchObject({ status: "selected" });
    expect(await select(await conversation(), draft)).toMatchObject({ status: "selected" });
    await rpc("deselect_context", [first.selection_id, U.stephen, rid()]);
    const again = await select(c, draft);
    expect(again.status).toBe("selected"); expect(again.selection_id).not.toBe(first.selection_id);
    await rpc("save_draft", [project, draft, 1, JSON.stringify({ intent: "changed" }), U.stephen, rid()]);
    const changed = await select(c, draft);
    expect(changed.status).toBe("selected"); expect(changed.content_sha256).not.toBe(again.content_sha256);
    expect(await rows(c)).toBe(3);
  });
  it("duplicates that exist stay, and the answer is the oldest of them", async () => {
    const c = await conversation(); const first = await select(c, draft);
    await db.query(`insert into context_selections (conversation_id, project_id, ref_type, ref_id, content_sha256, created_by, created_at)
      select conversation_id, project_id, ref_type, ref_id, content_sha256, created_by, created_at + interval '1 minute' from context_selections where id = $1`, [first.selection_id]);
    expect(await select(c, draft)).toEqual({ ...first, status: "unchanged" }); expect(await rows(c)).toBe(2);
  });
  it("a person with no right and a reference that does not exist are refused as before", async () => {
    const c = await conversation(); await select(c, draft);
    await expect(select(c, draft, U.outsider)).rejects.toThrow(/\[C-06-membership\]/);
    await expect(select(c, rid())).rejects.toThrow(/\[sdd:record_missing\]/);
  });
});

// Two copies in flight need two sessions, and PGlite has one. Without a real Postgres, the name of the part and this line say so.
if (!REMOTE) writeSync(2, "AC-93: the two-session tests of an identical save and selection are NOT RUN here (STAGING_DATABASE_URL is not set; PGlite has one session)\n");
describe.skipIf(!REMOTE)("AC-93 two identical copies in flight (NOT RUN without STAGING_DATABASE_URL: PGlite has one session)", () => {
  async function race(send: (on: On) => Promise<Answer>) {
    let answers: Answer[] = [];
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin");
      const first = await send(a); const second = send(b);
      for (let t = 0; ; t += 50) {   // the second copy waits for the first
        if ((await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [a.pid, b.pid])).rows[0].w) break;
        if (t > 15_000) throw new Error("the second copy did not wait for the first");
        await new Promise((r) => setTimeout(r, 50));
      }
      await a.query("commit");
      answers = [first, await second];
    });
    return answers;
  }
  it("the second save waits for the first and answers its generation", async () => {
    const g = await generations(); const declared = { version: "1.0.14.dev0", formats: [rid()] };
    const [first, second] = await race((on) => save({ declared, on }));
    expect(first).toMatchObject({ status: "configured", generation: g + 1 }); expect(second).toEqual({ ...first, status: "unchanged" });
    expect(await generations()).toBe(g + 1);
  }, 180_000);
  it("the second selection waits for the first and answers it", async () => {
    const c = await conversation(); const [first, second] = await race((on) => select(c, draft, U.stephen, on));
    expect(first.status).toBe("selected"); expect(second).toEqual({ ...first, status: "unchanged" }); expect(await rows(c)).toBe(1);
  }, 180_000);
});
