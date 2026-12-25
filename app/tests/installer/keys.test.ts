// T-KEYS01-01 deciding evidence, installer part (ADR-010 point 2; REQ-KEY-07, REQ-KEY-08; plan §6 row 73): `cli.mjs keys rotate`
// moves every provider_keys row to the current key-encryption key version in one transaction, and stops with nothing changed when
// a row cannot be read (reported by slot and time only, never removed); `keys reset --cause kek_unavailable|restored` removes every
// row, each removal recorded with the cause. The configuration is the installation's, verified before the one connection; no key,
// ciphertext or configured secret reaches the output. PGlite with every migration applied stands in for the database.
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { parseKeysArgs } from "../../installer/keys.mjs";
import { saveKey, unseal } from "@/domain/keys";
import type { SupabaseClient } from "@supabase/supabase-js";
import { U, seed } from "../db";
import { secretsIn } from "./_secrets";
import { installed } from "./_installed";
import { DB_PASSWORD, SECRET_NAMES, configFile, tmp, values, world } from "./_world";

const V1 = Buffer.alloc(32, 1), V2 = Buffer.alloc(32, 2);
const KEY = "sk-test-" + "r".repeat(40);
const conf = (extra: Record<string, string>) => configFile(tmp(), { ...values(), ...extra });

async function pglite() {
  const db = await installed();
  await seed(db);
  const w = world();
  w.io.connect = () => {
    w.calls.connect++;
    return { connect: async () => {}, query: (sql: string, params?: unknown[]) => { w.calls.queries.push(sql); return db.query(sql, params) as never; }, end: async () => {} };
  };
  const client = { rpc: async (fn: string, args: Record<string, unknown>) => {
    const k = Object.keys(args);
    return { data: (await db.query<{ r: unknown }>(`select ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`, k.map((n) => args[n]))).rows[0].r, error: null };
  }, from: () => ({ select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () =>   // saveKey reads the profile's adapter
    ({ data: (await db.query(`select adapter from profiles where id = $1`, [id])).rows[0] ?? null, error: null }) }) }) }) } as unknown as SupabaseClient;
  const profile = async () => (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`, [`c-${randomUUID()}`])).rows[0].id;
  const save = async (version: number, kek: Buffer) =>
    saveKey(client, { profileId: await profile(), ownerKind: "organization", key: KEY, actorId: U.stephen, requestId: randomUUID() }, { current: version, keys: new Map([[version, kek]]) });
  const rows = async () => (await db.query<{ key_id: string; profile_id: string; owner_kind: "organization"; owner_user: null; kek_version: number; ciphertext: string; nonce: string }>(
    `select id as key_id, profile_id, owner_kind, owner_user, kek_version, ciphertext, nonce from provider_keys order by id`)).rows;
  return { db, w, save, rows };
}
const output = (w: ReturnType<typeof world>) => w.output();
const noSecrets = (text: string) => [...SECRET_NAMES.map((n) => values()[n]), DB_PASSWORD, KEY, V1.toString("base64"), V2.toString("base64")].filter((s) => text.includes(s));

describe("keys: the command line (exit 2)", () => {
  it("takes rotate, or reset with a cause of kek_unavailable or restored, and --config; nothing else", async () => {
    expect(parseKeysArgs(["keys", "rotate", "--config", "c.env"])).toEqual({ command: "rotate", config: "c.env" });
    expect(parseKeysArgs(["keys", "reset", "--cause", "restored"])).toEqual({ command: "reset", cause: "restored" });
    const w = world();
    for (const argv of [["keys"], ["keys", "rotate", "--cause", "restored"], ["keys", "reset"], ["keys", "reset", "--cause", "withdrawn"], ["keys", "list"], ["keys", "rotate", "--report", "r.json"]])
      expect(await main(argv, w.io), argv.join(" ")).toBe(2);
    expect(w.calls.connect).toBe(0);
  });
});

describe("keys rotate", () => {
  it("re-encrypts every row to the current version in one transaction; each still opens, under the new version only", async () => {
    const { w, save, rows } = await pglite();
    await save(1, V1); await save(1, V1); await save(2, V2);
    const cfg = conf({ PROVIDER_KEY_ENCRYPTION_KEY_V1: V1.toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_V2: V2.toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "2" });
    expect(await main(["keys", "rotate", "--config", cfg], w.io)).toBe(0);
    expect(output(w)).toMatch(/2 of 3 key\(s\) re-encrypted to version 2/);
    const after = await rows();
    expect(after.map((r) => r.kek_version)).toEqual([2, 2, 2]);
    for (const r of after) {
      expect(unseal(r, { keyId: r.key_id, profileId: r.profile_id, ownerKind: r.owner_kind, ownerUser: r.owner_user, kekVersion: 2 }, V2)).toBe(KEY);
      expect(unseal(r, { keyId: r.key_id, profileId: r.profile_id, ownerKind: r.owner_kind, ownerUser: r.owner_user, kekVersion: 1 }, V1)).toBeNull();
    }
    expect(noSecrets(output(w))).toEqual([]);
  });
  it("a row whose version is not configured stops the run: nothing changed, the slot named by profile and time, nothing removed", async () => {
    const { w, save, rows } = await pglite();
    await save(1, V1); await save(3, Buffer.alloc(32, 3));
    const before = await rows();
    const cfg = conf({ PROVIDER_KEY_ENCRYPTION_KEY_V1: V1.toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_V2: V2.toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "2" });
    expect(await main(["keys", "rotate", "--config", cfg], w.io)).toBe(1);
    expect(output(w)).toMatch(/1 key\(s\) cannot be read and nothing was rotated: .*\/organization saved .*version 3 is not configured/);
    expect(await rows()).toEqual(before);
    expect(noSecrets(output(w))).toEqual([]);
  });
  it("without a current key-encryption key there is nothing to rotate to, and no connection is opened", async () => {
    const { w } = await pglite();
    expect(await main(["keys", "rotate", "--config", conf({})], w.io)).toBe(1);
    expect(output(w)).toMatch(/PROVIDER_KEY_ENCRYPTION_KEY_CURRENT is not set/);
    expect(w.calls.connect).toBe(0);
  });
  it("a short key-encryption key is refused by name before any connection, its value never printed", async () => {
    const { w } = await pglite();
    const short = Buffer.alloc(16, 9).toString("base64");
    expect(await main(["keys", "rotate", "--config", conf({ PROVIDER_KEY_ENCRYPTION_KEY_V1: short, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" })], w.io)).toBe(1);
    expect(secretsIn(output(w), { "short key": short })).toEqual([]);
    expect(output(w)).toMatch(/PROVIDER_KEY_ENCRYPTION_KEY_V1 is malformed/);
    expect(w.calls.connect).toBe(0);
  });
});

describe("keys reset", () => {
  it.each(["kek_unavailable", "restored"])("--cause %s removes every row, each removal recorded with the cause and no actor", async (cause) => {
    const { db, w, save } = await pglite();
    await save(1, V1); await save(1, V1);
    expect(await main(["keys", "reset", "--cause", cause, "--config", conf({})], w.io)).toBe(0);
    expect(output(w)).toMatch(new RegExp(`2 key\\(s\\) removed, cause ${cause}`));
    expect((await db.query(`select 1 from provider_keys`)).rows).toHaveLength(0);
    expect((await db.query(`select 1 from provider_key_events where event = 'removed' and cause = $1 and actor_id is null`, [cause])).rows).toHaveLength(2);
    expect(noSecrets(output(w))).toEqual([]);
  });
});
