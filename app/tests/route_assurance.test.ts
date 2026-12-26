// T-AIPORT01-03 deciding evidence, server side (migration 0029; plan §4.5, §4.6; EVAL-ATTEST-T2; spec REQ-AI-05, REQ-AI-11;
// DEC-019; AC-27, V08 drift and revocation): operator attestations bound to a configuration digest, the required tier carried by
// the claim, and the result's observed assurance re-checked against the job and the device's current attestation.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

type Json = Record<string, unknown>;
let db: Db; let project: string; let conv: string; let t2Profile: string; let t1Profile: string; let TOK: string; let device: string;
// Since 0030 renew, result and fail name the claim they belong to. These older tests pass the job's current claim (looked up
// here) so they keep testing what they were written for; stale-claim rejection is tested in connector_availability.test.ts.
const OLD_ARITY: Record<string, number> = { connector_renew: 2, connector_result: 4, connector_fail: 5 };
async function withClaim(fn: string, args: unknown[]): Promise<unknown[]> {
  if (OLD_ARITY[fn] !== args.length) return args;
  const c = await db.query<{ claim_id: string | null }>(`select claim_id from inference_jobs where id = $1`, [args[1]]);
  return [args[0], args[1], c.rows[0]?.claim_id ?? null, ...args.slice(2)];
}
const rpc = async (fn: string, rawArgs: unknown[]) => { const args = await withClaim(fn, rawArgs); const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const CFG = h("ollama|0.12.3|gemma4:e4b|a1b2c3|Q4_K_M|131072");
const OLLAMA_STATEMENTS = { loopback_only: true, no_cloud_models: true, no_tool_integrations: true, chat_storage_off: true, logs_within_7_days: true, no_synced_copies: true, loss_reported_as_incident: true,
  ollama_host_loopback: true, not_signed_in_cloud: true, no_api_key: true, context_set_explicitly: true };
const attest = (over: { device?: string; runtime?: string; cfg?: string; statements?: Json; expires?: string | null; actor?: string } = {}) =>
  rpc("record_attestation", [over.device ?? device, over.runtime ?? "ollama", over.cfg ?? CFG, JSON.stringify(over.statements ?? OLLAMA_STATEMENTS), over.expires ?? null, over.actor ?? U.demo, randomUUID()]);
const queue = async (profile: string) => (await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
const claim = async (job: string) => { const c = await rpc("connector_claim", [TOK]); expect(c.job_id).toBe(job); return c; };
const result = (job: string, assurance: Json | undefined) => rpc("connector_result", [TOK, job, JSON.stringify({ proposal: { intent: "x" }, ...(assurance ? { observed: { assurance } } : {}) }), randomUUID()]);
const cleanup = (job: string) => rpc("connector_fail", [TOK, job, "assurance_unmet", "test cleanup", randomUUID()]);
// Since 0074 a row guard refuses any UPDATE of device_attestations but the supersession columns (agent review 6138206684 low 4).
// These tests move a row's dates to simulate time passing, so that one statement runs with the guard off, as the owner, in one
// transaction (as a backfilling migration does, 0049).
const backdate = async (sql: string, params: unknown[]) => {
  await db.exec("begin; alter table device_attestations disable trigger device_attestations_guard, disable trigger device_attestations_limit");
  try { await db.query(sql, params); await db.exec("alter table device_attestations enable trigger device_attestations_guard, enable trigger device_attestations_limit; commit"); }
  catch (e) { await db.exec("rollback"); throw e; }
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  const draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id as string;
  t2Profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled) values ('ollama-protected', 'ollama', 'local', 'gemma4:e4b', true) returning id`)).rows[0].id;
  t1Profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('ollama-fixtures', 'ollama', 'local', 'gemma4:e4b', true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $4), ($1, $3, $4)`, [project, t2Profile, t1Profile, U.stephen]);
  TOK = h("device-token-assurance");
  const c = await rpc("create_pairing_code", [U.demo, randomUUID()]);
  device = (await rpc("pair_device", [c.code, "Demo's MacBook", TOK])).device_id as string;
});

describe("recording an attestation (EVAL-ATTEST-T2)", () => {
  it("only the owner attests its own device, with every statement for its runtime affirmed and a sha256 configuration digest", async () => {
    await expect(attest({ actor: U.stephen })).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(attest({ statements: { ...OLLAMA_STATEMENTS, not_signed_in_cloud: false } })).rejects.toThrow(/statement not_signed_in_cloud is not affirmed/);
    const { context_set_explicitly: _c, ...missing } = OLLAMA_STATEMENTS; void _c;
    await expect(attest({ statements: missing })).rejects.toThrow(/context_set_explicitly/);
    await expect(attest({ runtime: "lmstudio" })).rejects.toThrow(/runtime_auth_on is not affirmed/);   // LM Studio needs its own statements
    await expect(attest({ cfg: "not-a-digest" })).rejects.toThrow(/sha256 hex digest/);
    await expect(attest({ runtime: "cloud:openai" })).rejects.toThrow(/lmstudio or ollama/);
    await expect(attest({ expires: "2020-01-01T00:00:00Z" })).rejects.toThrow(/future/);
    const a = await attest(); expect(a).toMatchObject({ status: "attested", device_id: device, config_sha256: CFG });
    const b = await attest(); expect(b.attestation_id).not.toBe(a.attestation_id);   // a new one supersedes the old
    const cur = (await db.query<{ n: number }>(`select count(*)::int as n from device_attestations where device_id = $1 and superseded_at is null and revoked_at is null`, [device])).rows[0].n;
    expect(cur).toBe(1);
  });
  it("clients hold no privilege on device_attestations or the attestation functions", async () => {
    const r = await db.query<{ g: string }>(`select grantee as g from information_schema.role_table_grants where table_name = 'device_attestations' and grantee in ('anon', 'authenticated', 'PUBLIC')`);
    expect(r.rows).toEqual([]);
    const f = await db.query<{ ok: boolean }>(`select has_function_privilege('authenticated', 'record_attestation(uuid, text, text, jsonb, timestamptz, uuid, uuid)', 'execute') as ok`);
    expect(f.rows[0].ok).toBe(false);
  });
});

describe("claim carries the required tier and the attestation", () => {
  it("a profile without a tier requires T2 (DEC-019 protected content); a fixtures profile requires T1", async () => {
    const j = await queue(t2Profile); const c = await claim(j);
    expect((c.assurance as Json).required_tier).toBe("T2");
    expect(((c.assurance as Json).attestation as Json)).toMatchObject({ runtime: "ollama", config_sha256: CFG });
    await cleanup(j);
    const j1 = await queue(t1Profile); const c1 = await claim(j1);
    expect((c1.assurance as Json).required_tier).toBe("T1");
    expect((await result(j1, { tier: "T1" })).assurance_tier).toBe("T1");
  });
});

describe("result assurance is re-checked on the server", () => {
  const current = async () => (await db.query<{ id: string }>(`select id from device_attestations where device_id = $1 and superseded_at is null and revoked_at is null`, [device])).rows[0]?.id;
  it("T2 job: refused without assurance, at T1, at T0 and at the reserved T3; stored at T2 with the current attestation and digest", async () => {
    const j = await queue(t2Profile); await claim(j);
    await expect(result(j, undefined)).rejects.toThrow(/no observed assurance/);
    await expect(result(j, { tier: "T1" })).rejects.toThrow(/assurance T1 below the required T2/);
    await expect(result(j, { tier: "T0" })).rejects.toThrow(/below the required T2/);
    await expect(result(j, { tier: "T3", attestation_id: await current(), config_sha256: CFG })).rejects.toThrow(/reserved/);
    await expect(result(j, { tier: "T9" })).rejects.toThrow(/unknown or reserved/);
    const ok = await result(j, { tier: "T2", attestation_id: await current(), config_sha256: CFG });
    expect(ok).toMatchObject({ status: "stored", assurance_tier: "T2" });
  });
  it("T0 is never accepted, even on a T1 job", async () => {
    const j = await queue(t1Profile); await claim(j);
    await expect(result(j, { tier: "T0" })).rejects.toThrow(/below the required T1/);
    await cleanup(j);
  });
  it("V08 drift: a T2 claim with a configuration digest other than the attested one lapses", async () => {
    const j = await queue(t2Profile); await claim(j);
    await expect(result(j, { tier: "T2", attestation_id: await current(), config_sha256: h("quantization changed to Q8_0") })).rejects.toThrow(/configuration changed since attestation/);
    await cleanup(j);
  });
  it("a superseded attestation no longer counts", async () => {
    const old = await current(); await attest();
    const j = await queue(t2Profile); await claim(j);
    await expect(result(j, { tier: "T2", attestation_id: old, config_sha256: CFG })).rejects.toThrow(/not the current attestation/);
    await cleanup(j);
  });
  it("V08 revocation: once the owner revokes it, a T2 claim on it lapses; another member cannot revoke; S can", async () => {
    const att = await current();
    await expect(rpc("revoke_attestation", [att, U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    const j = await queue(t2Profile); const c = await claim(j);
    expect(((c.assurance as Json).attestation as Json).id).toBe(att);
    expect((await rpc("revoke_attestation", [att, U.demo, randomUUID()])).status).toBe("revoked");
    await expect(result(j, { tier: "T2", attestation_id: att, config_sha256: CFG })).rejects.toThrow(/not the current attestation/);
    await cleanup(j);
    const again = (await attest()).attestation_id as string;
    expect((await rpc("revoke_attestation", [again, U.stephen, randomUUID()])).status).toBe("revoked");   // S (org admin)
    const j2 = await queue(t2Profile); const c2 = await claim(j2);
    expect((c2.assurance as Json).attestation).toBeNull();
    await cleanup(j2);
  });
  it("an expired attestation no longer counts", async () => {
    const id = (await attest({ expires: new Date(Date.now() + 3600_000).toISOString() })).attestation_id as string;
    await backdate(`update device_attestations set expires_at = now() - interval '1 second' where id = $1`, [id]);
    const j = await queue(t2Profile); const c = await claim(j);
    expect((c.assurance as Json).attestation).toBeNull();
    await expect(result(j, { tier: "T2", attestation_id: id, config_sha256: CFG })).rejects.toThrow(/not the current attestation/);
    await cleanup(j);
  });
  it("a revoked device cannot be attested; the new failure reasons are accepted", async () => {
    await expect(rpc("connector_fail", [TOK, randomUUID(), "assurance_unmet", "", randomUUID()])).rejects.toThrow(/ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )job not held/);   // reason accepted; a job not held answers alike (0088)
    for (const reason of ["route_not_local", "capability_missing"]) { const j = await queue(t1Profile); await claim(j); expect((await rpc("connector_fail", [TOK, j, reason, "x", randomUUID()])).reason).toBe(reason); }
    await rpc("revoke_device", [device, U.demo, randomUUID()]);
    await expect(attest()).rejects.toThrow(/device revoked/);
  });
});

describe("maximum attestation age 30 days (DEC-083, migration 0031)", () => {
  let dev: string; let TOKA: string;
  beforeAll(async () => {
    TOKA = h("device-token-cadence");
    dev = (await rpc("pair_device", [(await rpc("create_pairing_code", [U.demo, randomUUID()])).code, "Demo's other Mac", TOKA])).device_id as string;
  });
  const att = (expires: string | null) => rpc("record_attestation", [dev, "ollama", CFG, JSON.stringify(OLLAMA_STATEMENTS), expires, U.demo, randomUUID()]);
  const cur = async () => (await db.query<{ r: Json | null }>(`select current_attestation($1) as r`, [dev])).rows[0].r;
  it("no expiry given → valid for 30 days; an expiry beyond 30 days is refused; a shorter one is kept", async () => {
    const a = await att(null);
    const days = (Date.parse(String(a.expires_at)) - Date.now()) / 86_400_000; expect(days).toBeGreaterThan(29.9); expect(days).toBeLessThanOrEqual(30);
    await expect(att(new Date(Date.now() + 31 * 86_400_000).toISOString())).rejects.toThrow(/valid at most 30 days/);
    const short = await att(new Date(Date.now() + 7 * 86_400_000).toISOString());
    expect(Date.parse(String(short.expires_at))).toBeLessThan(Date.now() + 8 * 86_400_000);
    expect((await cur())?.id).toBe(short.attestation_id);
  });
  it("an attestation older than 30 days is no longer current, whatever its stored expiry says", async () => {
    const a = await att(null);
    await backdate(`update device_attestations set attested_at = now() - interval '31 days', expires_at = null where id = $1`, [a.attestation_id]);
    expect(await cur()).toBeNull();
    await backdate(`update device_attestations set attested_at = now() - interval '29 days', expires_at = now() + interval '300 days' where id = $1`, [a.attestation_id]);
    expect((await cur())?.id).toBe(a.attestation_id);   // within 30 days of attestation
    await backdate(`update device_attestations set attested_at = now() - interval '30 days 1 minute' where id = $1`, [a.attestation_id]);
    expect(await cur()).toBeNull();
  });
});
