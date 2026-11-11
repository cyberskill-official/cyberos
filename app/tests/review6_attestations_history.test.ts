// Agent review 6138206684 low 4: 0073 stopped TRUNCATE, but service_role could still DELETE (and UPDATE any column of)
// device_attestations, whose rows are superseded or revoked, never deleted (0029, 0031). Since 0074 service_role holds no
// DELETE, and a BEFORE UPDATE OR DELETE row guard (range_end_guard of 0056) refuses every DELETE and every UPDATE other than
// superseded_at, revoked_at and revoked_by going from null to a value, once: what record_attestation and revoke_attestation set.
// Probed as service_role and as the migration owner.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

type Json = Record<string, unknown>;
let db: Db; let device: string; let first: string; let second: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const CFG = h("ollama|review6");
const STATEMENTS = { loopback_only: true, no_cloud_models: true, no_tool_integrations: true, chat_storage_off: true, logs_within_7_days: true,
  no_synced_copies: true, loss_reported_as_incident: true, ollama_host_loopback: true, not_signed_in_cloud: true, no_api_key: true, context_set_explicitly: true };
const attest = () => rpc("record_attestation", [device, "ollama", CFG, JSON.stringify(STATEMENTS), null, U.demo, randomUUID()]);
const REFUSED = /permission denied|immutable/;
const asService = (sql: string, params: unknown[] = []) => asRole(db, "service_role", () => db.query(sql, params));

beforeAll(async () => {
  db = await open(); await seed(db);
  const c = await rpc("create_pairing_code", [U.demo, randomUUID()]);
  device = (await rpc("pair_device", [c.code, "Demo's review6 Mac", h("device-token-review6")])).device_id as string;
  first = (await attest()).attestation_id as string;
  second = (await attest()).attestation_id as string;   // supersedes the first
});

describe("review6 low 4: device_attestations rows are never deleted or rewritten", () => {
  it("service_role holds no DELETE, and a DELETE as service_role is refused", async () => {
    const r = await db.query<{ d: boolean }>(`select has_table_privilege('service_role', 'device_attestations'::regclass, 'DELETE') as d`);
    expect(r.rows[0].d).toBe(false);
    await expect(asService(`delete from device_attestations where id = $1`, [first])).rejects.toThrow(REFUSED);
    expect((await db.query(`select 1 from device_attestations where id = $1`, [first])).rows).toHaveLength(1);
  });

  it("the row guard refuses a DELETE by the owner too", async () => {
    await expect(db.query(`delete from device_attestations where id = $1`, [first])).rejects.toThrow(/immutable/);
  });

  it("an UPDATE of any other column, or of a supersession column once set, is refused for service_role and the owner", async () => {
    for (const sql of [`update device_attestations set config_sha256 = repeat('0', 64) where id = $1`,
                       `update device_attestations set statements = '{}' where id = $1`,
                       `update device_attestations set attested_at = now() - interval '1 day' where id = $1`,
                       `update device_attestations set expires_at = now() + interval '1 day' where id = $1`,
                       `update device_attestations set superseded_at = null where id = $1`]) {
      await expect(asService(sql, [first])).rejects.toThrow(/immutable/);
      await expect(db.query(sql, [first])).rejects.toThrow(/immutable/);
    }
  });

  it("superseding and revoking still work through the functions", async () => {
    expect((await rpc("revoke_attestation", [first, U.demo, randomUUID()])).status).toBe("revoked");   // superseded, then revoked
    expect((await rpc("revoke_attestation", [second, U.demo, randomUUID()])).status).toBe("revoked");
    const third = (await attest()).attestation_id as string;
    const fourth = (await attest()).attestation_id as string;
    const rows = (await db.query<{ id: string; superseded: boolean; revoked: boolean }>(
      `select id, superseded_at is not null as superseded, revoked_at is not null as revoked from device_attestations where id = any($1)`,
      [[first, second, third, fourth]])).rows;
    const by = Object.fromEntries(rows.map((r) => [r.id, [r.superseded, r.revoked]]));
    expect(by).toEqual({ [first]: [true, true], [second]: [false, true], [third]: [true, false], [fourth]: [false, false] });
  });

  it("the listing derives one state per row from those columns: a revoked row is revoked even when also superseded (T-STATE01-07, 0108)", async () => {
    const third = (await db.query<{ id: string }>(`select id from device_attestations where device_id = $1 and superseded_at is not null and revoked_at is null`, [device])).rows[0].id;
    const fourth = ((await rpc("current_attestation", [device])) as { id: string }).id;
    const rows = (await rpc("attestation_listing", [U.stephen])).attestations as Array<{ attestation_id: string; state: string }>;
    const state = Object.fromEntries(rows.filter((r) => [first, second, third, fourth].includes(r.attestation_id)).map((r) => [r.attestation_id, r.state]));
    expect(state).toEqual({ [first]: "revoked", [second]: "revoked", [third]: "superseded", [fourth]: "current" });
    await expect(rpc("attestation_listing", [U.demo])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});
