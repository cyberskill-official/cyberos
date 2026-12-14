// REC-AUDIT-004 F-033 (C-33 bug path): an idempotent replay returns a recorded response only to the actor who made the
// request and only for the same operation (AC-02, C-07, REQ-J01-03, REQ-SEC-03). Before migration 0036 replay(request_id)
// had no actor or operation predicate and ran before authorization, so any session that learned a request id read the
// recorded response (an export bundle, a pairing code) through any transition function.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  const pkg = (await rpc("create_package", [project, "P", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, JSON.stringify({
    spec_set: { t: "spec" }, policy_version: "CONST-SDD-001 v0.1", adr_refs: ["ADR-001"],
    criteria: [{ id: "AC-02", text: "deny", check: "denial matrix" }], plan: { t: "plan" }, tasks: [{ id: "T-1", criteria: ["AC-02"] }] }), U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID()]);
});

describe("F-033 replay is scoped to actor and operation", () => {
  it("another actor reusing a request id gets a conflict, never the recorded response", async () => {
    const r = randomUUID();
    const mine = await rpc<{ manifest: { kind: string } }>("export_task_bundle", [rev.revision_id, null, U.demo, r]);
    expect(mine.manifest.kind).toBe("task-bundle");
    // a non-member and an unadmitted user replaying Demo's id on the same operation
    for (const who of [U.outsider, U.pending]) {
      let got: unknown = null;
      await expect(rpc("export_task_bundle", [rev.revision_id, null, who, r]).then((x) => { got = x; })).rejects.toThrow(/ERR_CONFLICT/);
      expect(got).toBeNull();
    }
    // and through a different operation (create_pairing_code needs only an admitted actor)
    await expect(rpc("create_pairing_code", [U.outsider, r])).rejects.toThrow(/ERR_CONFLICT/);
  });

  it("the same actor reusing an id on another operation gets a conflict; on the same operation the recorded response", async () => {
    const r = randomUUID();
    const first = await rpc("create_pairing_code", [U.demo, r]);
    // the recorded response; a pairing code is returned once and the log keeps no code (0186, H-6): a replay answers issued_before (0191, L-1)
    expect(first).toMatchObject({ status: "issued", code: expect.stringMatching(/^[0-9A-F]{20}$/) });
    expect(await rpc("create_pairing_code", [U.demo, r])).toEqual({ status: "issued_before" });
    await expect(rpc("create_package", [project, "Q", U.demo, r])).rejects.toThrow(/ERR_CONFLICT/);
    // the inline replays (save_draft, create_draft, reserve_allowance, settle_reservation) follow the same rule
    const d = randomUUID();
    const draft = await rpc("create_draft", [project, "D", U.demo, d]);
    expect(await rpc("create_draft", [project, "D", U.demo, d])).toEqual(draft);
    await expect(rpc("create_draft", [project, "D", U.stephen, d])).rejects.toThrow(/ERR_CONFLICT/);
  });

  it("no transition function reads request_log by request id alone; the unscoped replay(uuid) is gone", async () => {
    const rows = (await db.query<{ proname: string }>(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname not in ('replay', 'connector_replay')
        and (p.prosrc ~ 'replay\\(p_request_id\\)' or p.prosrc ~ 'from request_log where request_id = p_request_id')
      order by 1`)).rows.map((r) => r.proname);
    expect(rows).toEqual([]);
    const old = await db.query(`select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'replay' and pg_get_function_identity_arguments(p.oid) = 'p_request_id uuid'`);
    expect(old.rows).toEqual([]);
  });
});
