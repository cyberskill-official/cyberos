// AC-75 (catalog part; T-KEYS01-04; spec REQ-KEY-11; plan §6 row 75): S adds a cloud profile with its evaluation record through
// POST /api/v1/admin/profiles and it starts disabled; an endpoint that is not HTTPS or not on the adapter's provider host is refused
// with its code, by the route and again by the database for a direct call; anyone but S is refused. A workstation entry is added as
// before (0100).
import { describe, it, expect, vi, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { as, boot, req, res, serverMock, state } from "./_harness";
import { U } from "../db";

vi.mock("@/db/server", () => serverMock());
const { POST } = await import("@/app/api/v1/admin/profiles/route");

const EVAL = { evaluationRef: "sdd/records/evidence/eval/cloud-report.json", evaluationSha256: "c".repeat(64), evaluatedAt: "2026-11-20T00:00:00Z" };
const cloud = (over: Record<string, unknown> = {}) => ({ name: `cloud-${randomUUID().slice(0, 8)}`, routeClass: "cloud", adapter: "anthropic",
  endpoint: "https://api.anthropic.com/v1/messages", modelId: "claude-model-for-tests", tier: "T2", estCostUsd: 0.05, ...EVAL, requestId: randomUUID(), ...over });
const post = async (body: unknown) => res(POST(req("POST", body)));
const row = async (id: string) => (await state.db!.query<Record<string, unknown>>(
  `select route_class, runtime, adapter, endpoint, model_id, enabled, paid, est_cost_usd, evaluation_sha256 from profiles where id = $1`, [id])).rows[0];

beforeAll(boot);

describe("S adds a cloud profile (AC-75, REQ-KEY-11)", () => {
  it("with its evaluation record it is added disabled, runtime cloud:<adapter>, adapter and endpoint stored; a replay answers the same", async () => {
    as(U.stephen); const body = cloud();
    const r = await post(body);
    expect(r.status).toBe(201); expect(r.body).toMatchObject({ status: "added", enabled: false });
    expect(await row(r.body.profile_id)).toEqual({ route_class: "cloud", runtime: "cloud:anthropic", adapter: "anthropic",
      endpoint: "https://api.anthropic.com/v1/messages", model_id: "claude-model-for-tests", enabled: false, paid: true, est_cost_usd: "0.0500", evaluation_sha256: "c".repeat(64) });
    expect((await post(body)).body).toEqual(r.body);
  });

  it("an endpoint that is not https:// is refused endpoint_not_https; nothing is stored", async () => {
    as(U.stephen);
    for (const endpoint of ["http://api.anthropic.com/v1/messages", "api.anthropic.com/v1/messages", "ftp://api.anthropic.com/", null]) {
      const b = cloud({ endpoint }); const r = await post(b);
      expect(r.status, String(endpoint)).toBe(422); expect(r.body.message).toMatch(/^endpoint_not_https: /);
      expect((await state.db!.query(`select 1 from profiles where name = $1`, [b.name])).rows).toHaveLength(0);
    }
  });

  it("an endpoint on another host is refused endpoint_wrong_host, look-alikes included", async () => {
    as(U.stephen);
    for (const endpoint of ["https://api.example.com/v1/messages", "https://api.anthropic.com.example.com/v1/messages", "https://user@api.anthropic.com/v1/messages",
      "https://api.anthropic.com:8443/v1/messages", "https://API.ANTHROPIC.COM/v1/messages", "https://127.0.0.1:9999/v1/messages"]) {
      const r = await post(cloud({ endpoint }));
      expect(r.status, endpoint).toBe(422); expect(r.body.message, endpoint).toMatch(/^endpoint_wrong_host: /);
    }
  });

  it("an adapter outside the registry is refused adapter_unknown", async () => {
    as(U.stephen);
    const r = await post(cloud({ adapter: "openai", endpoint: "https://api.openai.com/v1/chat/completions" }));
    expect(r.status).toBe(422); expect(r.body.message).toMatch(/^adapter_unknown: /);
  });

  it("the database refuses the same on a direct call that skips the route's check, and its constraint holds for any writer", async () => {
    const rpc = (args: unknown[]) => state.db!.query(`select add_catalog_profile(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args);
    const base = (endpoint: string, adapter = "anthropic") => [`direct-${randomUUID().slice(0, 8)}`, `cloud:${adapter}`, "cloud", "m", null, "T2",
      EVAL.evaluationRef, EVAL.evaluationSha256, EVAL.evaluatedAt, adapter, endpoint, 0.05, U.stephen, randomUUID()];
    await expect(rpc(base("http://api.anthropic.com/v1/messages"))).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: endpoint_not_https/);
    await expect(rpc(base("https://evil.example/v1/messages"))).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: endpoint_wrong_host/);
    await expect(rpc(base("https://api.anthropic.com/v1/messages", "nope"))).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: adapter_unknown/);
    await expect(state.db!.query(`insert into profiles (name, runtime, route_class, model_id, adapter, endpoint, paid, est_cost_usd) values ('sql-cloud', 'cloud:anthropic', 'cloud', 'm', 'anthropic', 'https://evil.example/', true, 0.05)`))
      .rejects.toThrow(/profiles_endpoint_check/);
    await expect(state.db!.query(`insert into profiles (name, runtime, route_class, model_id, adapter, endpoint, paid, est_cost_usd) values ('sql-local', 'ollama', 'local', 'm', 'anthropic', 'https://api.anthropic.com/', true, 0.05)`))
      .rejects.toThrow(/profiles_cloud_fields_check/);
    const noEstimate = base("https://api.anthropic.com/v1/messages"); noEstimate[11] = null;
    await expect(rpc(noEstimate)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: estimate_required/);
    for (const est of [0, -1, 0.00004, "NaN"]) {
      const b = base("https://api.anthropic.com/v1/messages"); b[11] = est;
      await expect(rpc(b), String(est)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: estimate_required/);
    }
    await expect(state.db!.query(`insert into profiles (name, runtime, route_class, model_id, adapter, endpoint) values ('sql-unpaid', 'cloud:anthropic', 'cloud', 'm', 'anthropic', 'https://api.anthropic.com/v1/messages')`))
      .rejects.toThrow(/profiles_cloud_estimate_check/);   // DEC-318: unpaid, for any writer
    await expect(state.db!.query(`insert into profiles (name, runtime, route_class, model_id, adapter, endpoint, paid, est_cost_usd) values ('sql-zero', 'cloud:anthropic', 'cloud', 'm', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0)`))
      .rejects.toThrow(/profiles_cloud_estimate_check/);
    expect((await state.db!.query(`select 1 from pg_proc where proname = 'add_catalog_profile' and pronargs = 13`)).rows).toEqual([]);   // the unpaid overload is gone
  });

  it("a cloud entry without an estimated cost per request above zero is refused estimate_required (DEC-318); nothing is stored", async () => {
    as(U.stephen);
    for (const estCostUsd of [undefined, null, 0, -0.05, 0.00004, "0.05", Number.NaN, 1e9]) {
      const body = cloud({ estCostUsd }); const r = await post(body);
      expect(r.status, String(estCostUsd)).toBe(422); expect(r.body.message).toMatch(/^estimate_required:/);
      expect((await state.db!.query(`select 1 from profiles where name = $1`, [body.name])).rows).toEqual([]);
    }
  });

  it("anyone but S is refused, and nothing is stored", async () => {
    for (const who of [U.demo, U.outsider]) {
      as(who); const b = cloud(); const r = await post(b);
      expect(r.status).toBe(403); expect((await state.db!.query(`select 1 from profiles where name = $1`, [b.name])).rows).toHaveLength(0);
    }
    as(null); expect((await post(cloud())).status).toBe(401);
  });

  it("a workstation entry is added as before, and cannot carry an adapter or an endpoint", async () => {
    as(U.stephen);
    const r = await post({ name: "local-x", routeClass: "local", runtime: "ollama", modelId: "gemma4:e4b", tier: "T2", ...EVAL, requestId: randomUUID() });
    expect(r.status).toBe(201);
    expect(await row(r.body.profile_id)).toMatchObject({ route_class: "local", runtime: "ollama", adapter: null, endpoint: null, enabled: false });
    const rpc = await state.db!.query(`select add_catalog_profile('local-y', 'ollama', 'local', 'm', null, 'T2', 'r', $1, now(), 'anthropic', 'https://api.anthropic.com/', null, $2, $3) as r`,
      ["c".repeat(64), U.stephen, randomUUID()]).catch((e: Error) => e);
    expect(String(rpc)).toMatch(/only a cloud profile names an adapter and an endpoint/);
    const est = await state.db!.query(`select add_catalog_profile('local-z', 'ollama', 'local', 'm', null, 'T2', 'r', $1, now(), null, null, 0.05, $2, $3) as r`,
      ["c".repeat(64), U.stephen, randomUUID()]).catch((e: Error) => e);
    expect(String(est)).toMatch(/ERR_UNPROCESSABLE: \[core:estimate_not_cloud\] This is refused because only a cloud profile takes an estimated cost per request\. .* Detail: estimate_not_cloud/);
    expect(await row(r.body.profile_id)).toMatchObject({ paid: false, est_cost_usd: "0.0000" });   // a workstation entry stays unpaid (0100)
  });
});
