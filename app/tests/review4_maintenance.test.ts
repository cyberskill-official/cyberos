// Agent review 6130228167, lows on 0060: (1) inference_job_view is a read, but it called the guarded expire_jobs(), so during a
// recovery window viewing a job raised ERR_MAINTENANCE, contrary to "reads keep working"; (2) set_maintenance answered a replay
// before checking is_org_admin. Since 0068 the view skips the expiry sweep while a window is open, and set_maintenance checks S
// first, so a caller who is not S (no longer S included) gets ERR_FORBIDDEN even with a request id S used.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async <T = Record<string, unknown>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("review4 lows: maintenance window", () => {
  it("a job is viewable while a window is open", async () => {
    const draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id as string;
    await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
    const local = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
    await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, local, U.stephen]);
    await rpc("pair_device", [(await rpc<{ code: string }>("create_pairing_code", [U.demo, randomUUID()])).code, "mac", createHash("sha256").update("m").digest("hex")]);
    const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id as string;
    const job = (await rpc("create_inference_request", [conv, local, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
    await rpc("set_maintenance", [true, "restore drill", U.stephen, randomUUID()]);
    try {
      expect(await rpc("inference_job_view", [job, U.demo])).toMatchObject({ job_id: job, status: "queued" });
    } finally {
      await rpc("set_maintenance", [false, "done", U.stephen, randomUUID()]);
    }
  });

  it("set_maintenance checks S before it answers a replay", async () => {
    const req = randomUUID();
    await rpc("set_maintenance", [false, null, U.stephen, req]);
    await expect(rpc("set_maintenance", [false, null, U.demo, req])).rejects.toThrow(/ERR_FORBIDDEN/);
    const s = await db.query<{ s: string }>(`select prosrc as s from pg_proc where proname = 'set_maintenance'`);
    expect(s.rows[0].s.search(/is_org_admin\(p_actor\)/)).toBeLessThan(s.rows[0].s.search(/replay\(p_request_id/));
  });
});
