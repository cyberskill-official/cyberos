// T-GUI02-02 / T-GUI02-04 deciding evidence:
// AC-05 — an inspected request contains only current work and selected authorized references (nothing unselected,
//         nothing from another project); AC-07 — cap exhaustion, concurrency and retries cannot exceed the allowance.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let other: string; let draft: string; let otherDraft: string; let conv: string;
const SHA_MINE = "c".repeat(64); const SHA_OTHER = "d".repeat(64);
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const select = (type: string, id: string, actor = U.stephen) => rpc("select_context", [conv, type, id, actor, randomUUID()]);
const request = (profile: string | null, req = randomUUID()) => rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.stephen, req]);
const reserve = (amount: number, req = randomUUID(), job: string | null = null) => rpc("reserve_allowance", [job, amount, U.stephen, req]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  other = (await rpc("create_project", ["Other project", U.demo, U.stephen, randomUUID()])).project_id;
  draft = (await rpc("create_draft", [project, "D", U.stephen, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "x" }), U.stephen, randomUUID()]);
  otherDraft = (await rpc("create_draft", [other, "OD", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [other, otherDraft, 0, JSON.stringify({ intent: "other" }), U.demo, randomUUID()]);
  conv = (await rpc("start_conversation", [project, draft, "ctx", U.stephen, randomUUID()])).conversation_id;
  for (const [sha, p, by] of [[SHA_MINE, project, U.stephen], [SHA_OTHER, other, U.demo]] as const) {
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 1, 'text/plain', $2, $3)`, [sha, `evidence/${p}/${sha}`, by]);
    await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, p, by]);
  }
});

describe("AC-05 selected context is limited to authorized current-project references", () => {
  it("selects a draft and an object of this project, hashed at selection", async () => {
    const d = await select("draft", draft); const o = await select("object", SHA_MINE);
    expect(d.content_sha256).toMatch(/^[0-9a-f]{64}$/); expect(o.content_sha256).toBe(SHA_MINE);
  });
  it("refuses references from another project, indistinguishably from absent", async () => {
    await expect(select("draft", otherDraft)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(select("object", SHA_OTHER)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(select("object", "e".repeat(64))).rejects.toThrow(/ERR_NOT_FOUND/);
  });
  it("a non-member cannot select context", async () => {
    await expect(select("draft", draft, U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
  });
  it("the captured request carries current work + exactly the live selections, and a removed selection disappears", async () => {
    const unselected = (await rpc("create_draft", [project, "unselected", U.stephen, randomUUID()])).draft_id;
    const r1 = await request(null);
    expect(r1.request.source_draft).toMatchObject({ draft_id: draft, version: 1 });
    expect(r1.request.selected_context.map((c: any) => c.ref_id).sort()).toEqual([SHA_MINE, draft].sort());
    expect(JSON.stringify(r1.request)).not.toContain(unselected); expect(JSON.stringify(r1.request)).not.toContain(otherDraft); expect(JSON.stringify(r1.request)).not.toContain(SHA_OTHER);
    const sel = await db.query<{ id: string }>(`select id from context_selections where conversation_id = $1 and ref_type = 'object'`, [conv]);
    await rpc("deselect_context", [sel.rows[0].id, U.stephen, randomUUID()]);
    const r2 = await request(null);
    expect(r2.request.selected_context.map((c: any) => c.ref_id)).toEqual([draft]);
    expect(r2.request_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("§13 states and AC-07 allowance", () => {
  it("with no profile enabled the request is captured but refused: profile_unavailable, with cap and reset shown", async () => {
    const r = await request(null);
    expect(r).toMatchObject({ status: "refused", reason: "sdd:profile_unavailable" });
    expect(Number(r.allowance.cap_usd)).toBe(0); expect(r.allowance.reset_period).toBe("monthly");
    const j = await db.query<{ status: string }>(`select status from inference_jobs where id = $1`, [r.job_id]); expect(j.rows[0].status).toBe("refused");
  });
  it("an enabled but paid profile is refused by the USD 0 cap before any call; a zero-cost local profile queues", async () => {
    const paid = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled) values ('cloud-x', 'cloud:x', 'cloud', 'x-1', true, 0.05, true) returning id`)).rows[0].id;
    const local = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, enabled) values ('ollama-gemma4', 'ollama', 'local', 'gemma4:e4b', false, true) returning id`)).rows[0].id;
    await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3), ($1, $4, $3)`, [project, paid, U.stephen, local]);
    // the organization's key, so the request reaches the cap (REQ-KEY-05: an organization-key request keeps REQ-AI-07; 0117)
    await db.query(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'x', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [paid, U.stephen]);
    const rp = await request(paid); expect(rp).toMatchObject({ status: "refused", reason: "sdd:allowance_cap" });
    const rl = await request(local); expect(rl.status).toBe("queued"); expect(rl.request.cost_reservation_usd).toBe(0);
    const n = await db.query<{ n: number }>(`select count(*)::int as n from allowance_reservations where status = 'reserved' and amount_usd > 0`); expect(n.rows[0].n).toBe(0);
  });
  it("an enabled profile not selected for this project is unavailable here", async () => {
    const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled) values ('lmstudio-bonsai', 'lmstudio', 'local', 'Ternary-Bonsai-2-27B', true) returning id`)).rows[0].id;
    expect(await request(p)).toMatchObject({ status: "refused", reason: "sdd:profile_unavailable" });
  });
  it("concurrency and retries cannot exceed a synthetic cap of 1.00: two 0.60 reservations → one refused; retry of the same request does not double-reserve; release frees it", async () => {
    await db.query(`update org_policy set cap_usd = 1.00 where id = 1`);
    const reqA = randomUUID();
    const [a, b] = await Promise.all([reserve(0.6, reqA), reserve(0.6)]);
    expect([a.status, b.status].sort()).toEqual(["refused", "reserved"]);
    const again = await reserve(0.6, reqA); expect(again).toEqual(a);                          // retry = same answer, no new row
    const st = await rpc("allowance_status", []); expect(Number(st.reserved_usd)).toBeCloseTo(0.6);
    const reserved = [a, b].find((x) => x.status === "reserved")!;
    await rpc("settle_reservation", [reserved.reservation_id, "released", null, U.stephen, randomUUID()]);
    expect((await reserve(0.6)).status).toBe("reserved");
    await db.query(`update org_policy set cap_usd = 0 where id = 1`);
  });
});
