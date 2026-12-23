// replay-args-hash (migration 0230, app/src/db/requestHash.ts and requestHashInputs.ts; review 6130228167 low, PRG-809, SDD-SEC-01): the API layer hashes
// what the client sent, once for each write request, and each database call of that request carries the hash in a header that
// PostgREST gives to SQL as request.headers. A request id used again with other inputs is refused with the conflict that exists
// (core:invariant) and changes nothing. A correct retry gets the first answer, also when the server computes other values (a
// report, a probe, a projection) the second time. A row or a call with no hash keeps the rule of the operation and the actor.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seed, withRollback, U, type Db } from "./db";
import { ADAPTER_VERSIONS, type VersionRegistry } from "@/adapters";
import { speckit } from "@/adapters/speckit";
import { projectRevision, setAdapterConfig } from "@/domain/projections";
import { applyMigration, dryRunMigration, rollbackMigration } from "@/domain/adapterMigration";
import { REQUEST_SHA256_HEADER, currentRequestSha256, requireKeyLeftOut, withRequestHash } from "@/db/requestHash";
import { probeChecks, runProbe } from "@/ops/health";
import { HASH_FORM, KEY_ROUTE_FIELDS, canonicalJson, requestSha256, runWithRequestHash } from "@/db/requestHashInputs";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

let db: Db; let project: string; let rev: { revision_id: string; content_sha256: string };
const HDR = (sha: string | null) => JSON.stringify(sha ? { [REQUEST_SHA256_HEADER]: sha } : {});
/** A call as PostgREST makes it: request.headers set for this statement only. */
const call = async <T = Record<string, string>>(fn: string, args: unknown[], headers = "{}"): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`with h as materialized (select set_config('request.headers', $${args.length + 1}, true) as s) select ${fn}(${ph}) as r from h`,
    [...args, headers])).rows[0].r;
};
/** The domain's client: each call carries the headers that the real transition client sends (withRequestHash). */
const client = () => ({ rpc: async (fn: string, args: Record<string, unknown>) => {
  const keys = Object.keys(args); const vals = keys.map((k) => { const v = args[k]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
  const headers = JSON.stringify(Object.fromEntries(withRequestHash(new Headers())));
  try {
    const r = await db.query<{ r: unknown }>(`with h as materialized (select set_config('request.headers', $${keys.length + 1}, true) as s)
      select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r from h`, [...vals, headers]);
    return { data: r.rows[0]?.r ?? null, error: null };
  } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
} }) as unknown as SupabaseClient;
/** Runs fn as the route of this write request runs it: with the request's hash for every database call. */
const asRequest = <T>(path: string, body: Record<string, unknown>, fn: () => Promise<T>) =>
  runWithRequestHash(new Request(`http://test.local${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), fn);
const logged = async (id: string) =>
  (await db.query<{ args_sha256: string | null }>(`select args_sha256 from request_log where request_id = $1`, [id])).rows[0]?.args_sha256;
const A = "a".repeat(64), B = "b".repeat(64);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  const pkg = (await call("create_package", [project, "Hash", U.stephen, randomUUID()])).package_id;
  rev = await call("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "Hash", text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [],
    plan: { text: "p" }, tasks: [{ id: "T-1" }], criteria: [{ id: "AC-02", text: "t", check: "c" }] }), U.demo, randomUUID()]);
  await call("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await call("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await call("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
  await setAdapterConfig(client(), project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen, ADAPTER_VERSIONS);
});
afterAll(async () => { await db.close?.(); });

describe("the database compares the request's hash", () => {
  it("the same hash gets the first answer; another hash a conflict, and nothing changes", async () => {
    const r = randomUUID();
    const first = await call("create_package", [project, "Hash A", U.stephen, r], HDR(A));
    expect(await logged(r)).toBe(A);
    expect(await call("create_package", [project, "Hash A", U.stephen, r], HDR(A))).toEqual(first);
    await expect(call("create_package", [project, "Hash B", U.stephen, r], HDR(B))).rejects.toThrow(
      /ERR_CONFLICT: \[core:invariant\] .*request id already used for another request/);
    await expect(call("create_package", [project, "Hash B", U.stephen, r], HDR(B))).rejects.toMatchObject({ code: "CY409" });
    const titles = (await db.query<{ title: string }>(`select title from packages where project_id = $1 and title like 'Hash %'`, [project])).rows;
    expect(titles.map((t) => t.title)).toEqual(["Hash A"]);
  });

  it("no hash: a row with none, or a call with none, keeps the rule of the operation and the actor", async () => {
    const old = randomUUID();
    const p = await call("create_package", [project, "Old row", U.stephen, old]);
    expect(await logged(old)).toBeNull();
    expect(await call("create_package", [project, "other", U.stephen, old], HDR(B))).toEqual(p);
    const r = randomUUID();
    const q = await call("create_package", [project, "Hashed row", U.stephen, r], HDR(A));
    expect(await call("create_package", [project, "other", U.stephen, r])).toEqual(q);   // no API request runs: a script, a callback
    await expect(call("create_package", [project, "Hashed row", U.demo, r])).rejects.toThrow(/ERR_CONFLICT/);
  });

  it("only the request's hash is stored: a value that an insert gives, or a header that is not a hash, is not", async () => {
    await withRollback(db, async () => {
      const r = randomUUID(), s = randomUUID();
      await db.query(`insert into request_log (request_id, operation, actor_id, response, args_sha256) values ($1, 'x', $2, '{}', $3)`, [r, U.stephen, A]);
      expect(await logged(r)).toBeNull();
      await call("create_package", [project, "Bad header", U.stephen, s], HDR("not-a-hash"));
      expect(await logged(s)).toBeNull();
    });
  });

  it("a header of one call is not left for the next call in the same transaction", async () => {
    await withRollback(db, async () => {
      const r = randomUUID(), s = randomUUID();
      await call("create_package", [project, "Leak 1", U.stephen, r], HDR(A));
      await call("create_package", [project, "Leak 2", U.stephen, s]);
      expect([await logged(r), await logged(s)]).toEqual([A, null]);
    });
  });

  it("connector_replay has the same rule, and keeps its rules of the operation, the actor and the job (review M-3)", async () => {
    const r = randomUUID(), job = randomUUID(), old = randomUUID();
    const resp = { status: "stored", job_id: job };
    await db.query(`with h as materialized (select set_config('request.headers', $4, true) as s)
      insert into request_log (request_id, operation, actor_id, response) select $1, 'connector_result', $2, $3::jsonb from h`, [r, U.stephen, JSON.stringify(resp), HDR(A)]);
    expect(await logged(r)).toBe(A);
    expect(await call("connector_replay", [r, "connector_result", U.stephen, job], HDR(A))).toEqual(resp);
    expect(await call("connector_replay", [r, "connector_result", U.stephen, job])).toEqual(resp);   // a call with no hash
    await expect(call("connector_replay", [r, "connector_result", U.stephen, job], HDR(B))).rejects.toThrow(
      /ERR_CONFLICT: \[core:invariant\] .*request id already used for another operation/);
    // its SQLSTATE is CY409, so the API names the conflict (`conflict: request_id_reused`) for the workstation program too (review
    // of ee682482c, L-3)
    await expect(call("connector_replay", [r, "connector_result", U.stephen, job], HDR(B))).rejects.toMatchObject({ code: "CY409" });
    await expect(call("connector_replay", [r, "connector_result", U.stephen, randomUUID()], HDR(A))).rejects.toThrow(/ERR_CONFLICT/);
    // the same id for another operation (a failure after a recorded result) or by another user (review of fd579988a, L-2)
    await expect(call("connector_replay", [r, "connector_fail", U.stephen, job], HDR(A))).rejects.toThrow(/ERR_CONFLICT/);
    await expect(call("connector_replay", [r, "connector_result", U.demo, job], HDR(A))).rejects.toThrow(/ERR_CONFLICT/);
    await db.query(`insert into request_log (request_id, operation, actor_id, response) values ($1, 'connector_result', $2, $3::jsonb)`, [old, U.stephen, JSON.stringify(resp)]);
    expect(await call("connector_replay", [old, "connector_result", U.stephen, job], HDR(B))).toEqual(resp);   // a row with no hash
  });
});

describe("the health probe's request_hash check (review M-2)", () => {
  it("ok when the hash reaches SQL through the database client", async () => {
    expect(await runProbe({ database: async () => undefined, auth: async () => undefined, request_hash: probeChecks(client, {}).request_hash }))
      .toMatchObject({ status: "ok", checks: { request_hash: "ok" } });
  });
  it("fail when the header is lost or the read is refused; left out on another error of the read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const check = (rpc: () => Promise<{ data: unknown; error: { code?: string; message: string } | null }>) =>
      runProbe({ database: async () => undefined, auth: async () => undefined, request_hash: probeChecks(() => ({ rpc }) as never, {}).request_hash });
    expect(await check(async () => ({ data: null, error: null }))).toMatchObject({ status: "fail", checks: { request_hash: "fail" } });   // a lost header
    expect(await check(async () => ({ data: A, error: null }))).toMatchObject({ status: "fail", checks: { request_hash: "fail" } });      // another hash
    for (const code of ["PGRST202", "42883", "42501"]) {
      expect(await check(async () => ({ data: null, error: { code, message: "refused" } })), code).toMatchObject({ status: "fail", checks: { request_hash: "fail" } });
    }
    expect((await check(async () => ({ data: null, error: { message: "connection refused" } }))).checks).not.toHaveProperty("request_hash");
    // the hash the check sends is the one that the database client puts on its call
    let seen: string | null = null;
    expect(await check(async () => { seen = currentRequestSha256(); return { data: seen, error: null }; })).toMatchObject({ status: "ok" });
    expect(seen).toMatch(/^[0-9a-f]{64}$/);
    expect(currentRequestSha256()).toBeNull();
  });
  it("ops_request_hash runs for service_role only", async () => {
    const acl = (await db.query<{ r: string }>(`select array_to_string(proacl, ',') as r from pg_proc where proname = 'ops_request_hash'`)).rows[0].r;
    expect(acl).toMatch(/service_role=X/);
    expect(acl).not.toMatch(/(^|,)(anon|authenticated)=|(^|,)=X/);
  });
});

describe("the request's hash (requestSha256)", () => {
  const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
  const h = (body: unknown, url = "http://x/api/v1/p/1/q", method = "POST") => requestSha256(method, url, enc(body));
  it("is the method, the path and the query with the body, without the request id, in one canonical form", () => {
    expect(h({ a: 1, b: { d: 2, c: [1, 2] }, requestId: "x" })).toBe(h({ b: { c: [1, 2], d: 2 }, a: 1, requestId: "y" }));
    expect(h({ a: 1 })).not.toBe(h({ a: 2 }));
    expect(h({ a: 1 })).not.toBe(h({ a: 1 }, "http://x/api/v1/p/2/q"));   // a path value is an input
    expect(h({ a: 1 })).not.toBe(h({ a: 1 }, "http://x/api/v1/p/1/q", "PUT"));
    expect(h({}, "http://x/api/v1/p?requestId=1&b=2&a=1")).toBe(h({}, "http://x/api/v1/p?a=1&requestId=9&b=2"));
    expect(h({}, "http://x/api/v1/p?a=1")).not.toBe(h({}, "http://x/api/v1/p?a=2"));
    expect(requestSha256("POST", "http://x/u", new Uint8Array([1, 2]))).not.toBe(requestSha256("POST", "http://x/u", new Uint8Array([1, 3])));
    expect(h({ a: 1 }, "http://x/u", "GET")).toBeNull();
    expect(canonicalJson({ b: 1, a: undefined, c: null })).toBe('{"b":1,"c":null}');
  });

  it("holds the version of its form, so that a later form gives other hashes (review L-6)", () => {
    expect(HASH_FORM).toBe("cyberos-request-v1");
    const v1 = createHash("sha256").update(canonicalJson([HASH_FORM, "POST", "/api/v1/p", [], { a: 1 }])).digest("hex");
    expect(h({ a: 1 }, "http://x/api/v1/p")).toBe(v1);
  });

  it("reads the path as the router serves it, so an encoded spelling is the same request (review L-3)", () => {
    expect(h({ a: 1 }, "http://x/api/v1/p/%31/q")).toBe(h({ a: 1 }, "http://x/api/v1/p/1/q"));
  });

  it("counts a body too deep for the canonical form by its bytes, and does not throw (review L-5; review of fd579988a, L-1)", () => {
    // a JSON object, so the canonical form reads it and its recursion stops; an array would count by its bytes before that
    const deepObject = (n: number) => new TextEncoder().encode('{"a":' + "[".repeat(n) + "]".repeat(n) + "}");
    const deep = deepObject(20000), deep2 = deepObject(20001);
    const a = requestSha256("POST", "http://x/api/v1/p", deep);
    const byBytes = (b: Uint8Array) => createHash("sha256").update(canonicalJson([HASH_FORM, "POST", "/api/v1/p", [], { bytes_sha256: createHash("sha256").update(b).digest("hex") }])).digest("hex");
    expect(() => canonicalJson(JSON.parse(new TextDecoder().decode(deep)))).toThrow();   // the body is too deep for the canonical form
    expect(a).toBe(byBytes(deep));                                                         // so the catch counts it by its bytes
    expect(requestSha256("POST", "http://x/api/v1/p", deep)).toBe(a);
    expect(requestSha256("POST", "http://x/api/v1/p", deep2)).toBe(byBytes(deep2));
    expect(byBytes(deep2)).not.toBe(a);
  });
});

describe("key routes (ADR-010 point 6): the hash holds no key", () => {
  const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
  it("the key fields of a key route are not in the hash", () => {
    for (const path of ["/api/v1/keys", `/api/v1/admin/profiles/${randomUUID()}/organization-key`]) {
      const p = randomUUID();
      expect(requestSha256("POST", `http://x${path}`, enc({ profileId: p, key: "sk-one" })))
        .toBe(requestSha256("POST", `http://x${path}`, enc({ profileId: p, key: "sk-two" })));
    }
    expect(requestSha256("POST", "http://x/api/v1/other", enc({ key: "sk-one" }))).not.toBe(requestSha256("POST", "http://x/api/v1/other", enc({ key: "sk-two" })));
    // an encoded spelling of a key route is that route (servedPath), so its key is also left out (review L-3)
    expect(requestSha256("POST", "http://x/api/v1/%6Beys", enc({ key: "sk-one" }))).toBe(requestSha256("POST", "http://x/api/v1/keys", enc({ key: "sk-two" })));
  });

  it("a body of a key route that is not a JSON object gives no hash, because its bytes would hold the key (review L-3)", () => {
    const bytes = (s: string) => new TextEncoder().encode(s);
    for (const b of ["sk-raw-key", '["sk-in-an-array"]', '"sk-a-string"', "[".repeat(20000) + "]".repeat(20000),
      // a JSON object too deep for the canonical form: the catch gives no hash (review of fd579988a, L-1)
      '{"key":"sk-deep","a":' + "[".repeat(20000) + "]".repeat(20000) + "}"]) {
      expect(requestSha256("POST", "http://x/api/v1/keys", bytes(b)), b.slice(0, 20)).toBeNull();
    }
    expect(requestSha256("POST", "http://x/api/v1/keys", new Uint8Array())).toMatch(/^[0-9a-f]{64}$/);
  });

  it("KEY_ROUTE_FIELDS names every route that saves a key", () => {
    const root = join(__dirname, "..", "src", "app");
    const routes: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f === "route.ts" && /\bsaveKey\(/.test(readFileSync(p, "utf8"))) routes.push(p); } };
    walk(join(root, "api"));
    expect(routes.length).toBeGreaterThanOrEqual(2);
    for (const r of routes) {
      const path = "/" + relative(root, dirname(r)).split(sep).map((s) => s.replace(/^\[.+\]$/, randomUUID())).join("/");
      expect(KEY_ROUTE_FIELDS.some((k) => k.path.test(path)), path).toBe(true);
    }
  });

  it("a key is saved only in a request whose hash left the key out, or outside a request (fail closed)", async () => {
    const run = (path: string) => runWithRequestHash(new Request(`http://x${path}`, { method: "POST", body: "{}" }), async () => requireKeyLeftOut());
    await expect(run("/api/v1/keys")).resolves.toBeUndefined();
    await expect(run("/api/v1/some/new/key-route")).rejects.toThrow(/KEY_ROUTE_FIELDS/);
    expect(() => requireKeyLeftOut()).not.toThrow();
  });
});

describe("a correct retry gets the first answer when the server computes other values the second time", () => {
  const v020 = { ...speckit, describe: () => ({ ...speckit.describe(), adapterVersion: "0.2.0" }), project: (r: Parameters<typeof speckit.project>[0], o: Parameters<typeof speckit.project>[1]) =>
    ({ ...speckit.project(r, o), adapterVersion: "0.2.0" }) };
  const REG: VersionRegistry = { speckit: { "0.1.0": speckit, "0.2.0": v020 }, openspec: ADAPTER_VERSIONS.openspec };
  const path = `/api/v1/projects/${"p"}/adapters/migrations`;
  it("apply_adapter_migration, rollback_adapter_migration and record_projection; a changed apply with the same id is refused", async () => {
    const dry = await asRequest(path, { adapter: "speckit", action: "dry_run", toVersion: "0.2.0" }, () =>
      dryRunMigration(client(), project, { adapter: "speckit", toVersion: "0.2.0", requestId: randomUUID() }, U.stephen, REG));
    const ap = randomUUID();
    const applyBody = { adapter: "speckit", action: "apply", toVersion: "0.2.0", reportSha256: dry.report_sha256, requestId: ap };
    const apply = (b: Record<string, unknown>) => asRequest(path, b, () => applyMigration(client(), project, b, U.stephen, REG));
    const a1 = await apply(applyBody);
    expect(a1.status).toBe("applied");
    expect(await logged(ap)).toMatch(/^[0-9a-f]{64}$/);
    expect(await apply(applyBody)).toEqual(a1);   // the probe and the report are computed again: the answer is the first one
    await expect(apply({ ...applyBody, reportSha256: "c".repeat(64) })).rejects.toThrow(/ERR_CONFLICT|another request/);
    const pr = randomUUID();
    const projBody = { adapter: "speckit", requestId: pr };
    const project_ = () => asRequest(`/api/v1/revisions/${rev.revision_id}/projections`, projBody, () => projectRevision(client(), rev.revision_id, projBody, U.demo, REG));
    const p1 = await project_();
    expect(p1.status).toBe("published");
    expect(await project_()).toMatchObject({ status: "published", projection_id: p1.projection_id });
    const rb = randomUUID();
    const rbBody = { adapter: "speckit", action: "rollback", requestId: rb };
    const rollback = () => asRequest(path, rbBody, () => rollbackMigration(client(), project, rbBody, U.stephen, REG));
    const r1 = await rollback();
    expect(r1.status).toBe("rolled_back");
    expect(await rollback()).toEqual(r1);
  });
});
