// T-PLAN03-09 database part (0100; REQ-AI-01, REQ-AI-03, REQ-AI-04, AC-06; U-04): S adds a catalog entry only with its evaluation
// record and it starts disabled; an entry without one cannot be enabled; the approver selects only enabled profiles and names at
// most one default; a request without a profile uses the default and is refused profile_unavailable when there is none.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";
import { addCatalogProfile } from "../src/domain/inference";

let db: Db;
type Json = Record<string, unknown>;
const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: Json }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const EVAL = ["sdd/records/evidence/eval/report.md", "a".repeat(64), "2026-11-03T00:00:00Z"];
const add = (name: string, evaluation: unknown[] = EVAL, actor: string = U.stephen, req: string = randomUUID()) =>
  rpc("add_catalog_profile", [name, "ollama", "local", "synthetic-model:1b", "sha256:" + "b".repeat(64), "T1", ...evaluation, actor, req]);
const enable = async (p: string) => {
  const sha = (await rpc("profile_catalog_view", [U.stephen])).conditions_sha256;
  return rpc("set_profile_enabled", [p, true, sha, U.stephen, randomUUID()]);
};
const select = (project: string, p: string, selected: boolean, dflt: boolean, actor: string = U.stephen, req: string = randomUUID()) =>
  rpc("select_project_profile", [project, p, selected, dflt, actor, req]);
const defaultOf = async (project: string) =>
  (await db.query<{ profile_id: string }>(`select profile_id from project_profiles where project_id = $1 and is_default`, [project])).rows.map((r) => r.profile_id);
async function refused(fn: () => Promise<unknown>, re: RegExp) {
  await db.exec("savepoint r");
  await expect(fn()).rejects.toThrow(re);
  await db.exec("rollback to savepoint r");
}

beforeAll(async () => { db = await open(); });

describe("S adds catalog entries with their evaluation record", () => {
  it("an entry starts disabled with its evaluation; anyone but S, or no evaluation record, is refused; replay answers the same", async () => {
    await withRollback(db, async () => {
      await seed(db);
      const req = randomUUID(); const r = await add("eval-a", EVAL, U.stephen, req);
      expect(r).toMatchObject({ status: "added", enabled: false });
      expect(await add("eval-a", EVAL, U.stephen, req)).toEqual(r);
      expect((await db.query(`select enabled, evaluation_sha256, route_class from profiles where id = $1`, [r.profile_id])).rows[0])
        .toEqual({ enabled: false, evaluation_sha256: "a".repeat(64), route_class: "local" });
      await refused(() => add("eval-b", EVAL, U.demo), /ERR_FORBIDDEN/);
      await refused(() => add("eval-c", [null, null, null]), /needs its evaluation record/);
      await refused(() => add("eval-a"), /ERR_CONFLICT/);
      await refused(() => rpc("add_catalog_profile", ["eval-d", "ollama", "cloud", "m", null, null, ...EVAL, U.stephen, randomUUID()]), /route class must be local/);
      await refused(() => rpc("add_catalog_profile", ["eval-t0", "ollama", "local", "m", null, "T0", ...EVAL, U.stephen, randomUUID()]), /tier must be T1 or T2/);
      await refused(() => rpc("add_catalog_profile", ["eval-nt", "ollama", "local", "m", null, null, ...EVAL, U.stephen, randomUUID()]), /tier must be T1 or T2/);
      await refused(() => rpc("add_catalog_profile", ["eval-cloud", "cloud:x", "cloud", "m", null, null, ...EVAL, U.stephen, randomUUID()]), /runtime must be lmstudio or ollama/);   // DEC-021
    });
  });
  it("an entry without an evaluation record (inserted by SQL) cannot be enabled", async () => {
    await withRollback(db, async () => {
      await seed(db);
      const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id) values ('no-eval', 'ollama', 'local', 'm') returning id`)).rows[0].id;
      await refused(() => enable(p), /no evaluation record/);
      const q = (await add("eval-e")).profile_id as string;
      expect(await enable(q)).toMatchObject({ status: "enabled" });
    });
  });
});

describe("the approver selects a project's profiles and its default", () => {
  it("only enabled profiles, only by the approver; one default that moves; deselecting the default clears it", async () => {
    await withRollback(db, async () => {
      const { project } = await seed(db);
      const a = (await add("eval-f")).profile_id as string; const b = (await add("eval-g")).profile_id as string;
      await refused(() => select(project, a, true, true), /only a profile the organization owner has enabled/);
      await enable(a); await enable(b);
      await refused(() => select(project, a, true, true, U.demo), /ERR_FORBIDDEN/);
      await refused(() => select(project, a, false, true), /only a selected profile can be the default/);
      const req = randomUUID(); const r = await select(project, a, true, true, U.stephen, req);
      expect(r).toMatchObject({ status: "selected", default_profile_id: a });
      expect(await select(project, a, true, true, U.stephen, req)).toEqual(r);
      expect(await select(project, b, true, true)).toMatchObject({ default_profile_id: b });
      expect(await defaultOf(project)).toEqual([b]);
      expect(await rpc("project_profiles_view", [project, U.demo])).toEqual({ is_approver: false, profiles: [
        expect.objectContaining({ id: a, selected: true, is_default: false }), expect.objectContaining({ id: b, selected: true, is_default: true })] });
      await refused(() => rpc("project_profiles_view", [project, U.pending]), /ERR_NOT_FOUND/);
      await refused(() => select(project, a, false, false, U.pending), /ERR_NOT_FOUND/);
      expect(await select(project, b, false, false)).toMatchObject({ status: "deselected", default_profile_id: null });
      expect(await defaultOf(project)).toEqual([]);
    });
  });
});

describe("a request without a profile uses the project's default (AC-06)", () => {
  it("no default: refused profile_unavailable; with a default: queued on it", async () => {
    await withRollback(db, async () => {
      const { project } = await seed(db);
      const draft = (await rpc("create_draft", [project, "D", U.stephen, randomUUID()])).draft_id;
      const conv = (await rpc("start_conversation", [project, draft, "ctx", U.stephen, randomUUID()])).conversation_id;
      const request = () => rpc("create_inference_request", [conv, null, "discovery.propose", "gen-draft-v1", U.stephen, randomUUID()]);
      expect(await request()).toMatchObject({ status: "refused", reason: "sdd:profile_unavailable" });
      const a = (await add("eval-h")).profile_id as string; await enable(a); await select(project, a, true, true);
      const r = await request();
      expect(r).toMatchObject({ status: "queued" });
      expect((await db.query(`select profile_id from inference_jobs where id = $1`, [r.job_id])).rows[0]).toEqual({ profile_id: a });
      expect((await db.query<{ request: { profile: Json } }>(`select request from inference_jobs where id = $1`, [r.job_id])).rows[0].request.profile).toMatchObject({ id: a });
      // S disables the default: requests are refused, never moved to another profile; the approver still sees it, marked disabled
      await rpc("set_profile_enabled", [a, false, null, U.stephen, randomUUID()]);
      expect(await request()).toMatchObject({ status: "refused", reason: "sdd:profile_unavailable" });
      expect((await rpc("project_profiles_view", [project, U.stephen])).profiles).toEqual([expect.objectContaining({ id: a, enabled: false, is_default: true })]);
    });
  });
});

describe("the add-profile API refuses an impossible evaluation date before the database (review 6627021781 L2)", () => {
  it("2026-02-30, a bare number and a date without time are 422; nothing is called", async () => {
    const db = { rpc: () => { throw new Error("must not be called"); } } as never;
    const b = { name: "n", runtime: "ollama", routeClass: "local", modelId: "m", tier: "T1", evaluationRef: "r", evaluationSha256: "a".repeat(64) };
    for (const evaluatedAt of ["2026-02-30T00:00:00Z", "12345", "2026-11-03"])
      await expect(addCatalogProfile(db, { ...b, evaluatedAt }, U.stephen, randomUUID())).rejects.toThrow(/evaluatedAt must be a UTC date-time/);
  });
});
