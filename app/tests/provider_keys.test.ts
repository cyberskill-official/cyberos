// T-KEYS01-01 deciding evidence, database part (spec REQ-KEY-02, REQ-KEY-07, REQ-KEY-08, REQ-KEY-10; AC-73, AC-KEY-03 storage part;
// plan §6 rows 73 and KEY-03; ADR-010 points 1 to 4; migration 0113). A slot holds at most one row; a save and a replacement each
// write a new row whose id was generated before encrypting, a replacement deleting the old one; every save, replacement, removal
// with its cause and invalid marking writes one history entry with actor, profile, time and key source and no key material; a
// refusal names its code and stores nothing; no client role, nor the service role, reads the table; one function returns a
// ciphertext; a row that does not decrypt answers key_unavailable and is not removed. Synthetic keys only (LSN-029).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptForSend, markKeyInvalid, removeKey, saveKey } from "@/domain/keys";
import type { ProviderKeks } from "@/config/installation";
import { asRole, open, openLocal, seed, U, withRollback, type Db } from "./db";

let db: Db;
const KEKS: ProviderKeks = { current: 1, keys: new Map([[1, Buffer.alloc(32, 1)]]) };
const KEY = "sk-test-" + "a".repeat(40), KEY2 = "sk-test-" + "b".repeat(40);
/** supabase-js's rpc over the test database: a named-notation call, errors returned as { error }. */
const client = () => ({
  rpc: async (fn: string, args: Record<string, unknown>) => {
    const k = Object.keys(args);
    try {
      const r = await db.query<{ r: unknown }>(`select ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`, k.map((n) => args[n]));
      return { data: r.rows[0].r, error: null };
    } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  },
  // supabase-js's from(table).select(columns).eq(column, value).maybeSingle(), for saveKey's authority read (sm2 C-8)
  from: (table: string) => ({ select: (cols: string) => ({ eq: (col: string, v: unknown) => ({ maybeSingle: async () =>
    ({ data: (await db.query(`select ${cols} from ${table} where ${col} = $1`, [v])).rows[0] ?? null, error: null }) }) }) }),
}) as unknown as SupabaseClient;
const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0].n;
const cloud = async () => (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm-1', repeat('a', 64)) returning id`, [`c-${randomUUID()}`])).rows[0].id;
const local = async () => (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'lmstudio', 'local', 'm-1', repeat('a', 64)) returning id`, [`l-${randomUUID()}`])).rows[0].id;
const save = (profileId: string, key = KEY, actorId: string = U.stephen, ownerKind: "organization" | "member" = "organization") =>
  saveKey(client(), { profileId, ownerKind, key, actorId, requestId: randomUUID() }, KEKS);
const rows = async () => (await db.query<{ id: string; state: string; kek_version: number }>(`select id, state, kek_version from provider_keys order by saved_at, id`)).rows;
const events = async () => (await db.query<Record<string, unknown>>(`select profile_id, owner_kind, owner_user, actor_id, event, cause, at from provider_key_events order by ctid`)).rows;
async function refused(fn: () => Promise<unknown>, re: RegExp) {
  await db.exec("savepoint r");
  await expect(fn()).rejects.toThrow(re);
  await db.exec("rollback to savepoint r");
}

beforeAll(async () => { db = await open(); });

// sm2 C-8, option B (DEC-416): authority comes before key availability. With no key-encryption key a save or a removal still
// answers the authority refusal first; only a person with the authority learns that keys are unavailable (REQ-KEY-07: every key
// action is unavailable then, the removal included; review round 3, M-3).
describe("authority before key availability (sm2 C-8)", () => {
  const saveNoKek = (p: string, actorId: string, ownerKind: "organization" | "member") =>
    saveKey(client(), { profileId: p, ownerKind, key: KEY, actorId, requestId: randomUUID() }, null);
  it("no key-encryption key: not admitted is core:not_admitted, not S on the organization's key is core:not_owner, else core:key_unavailable", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      expect(await saveNoKek(p, U.pending, "organization")).toEqual({ status: "refused", reason: "core:not_admitted" });
      expect(await saveNoKek(p, U.pending, "member")).toEqual({ status: "refused", reason: "core:not_admitted" });
      expect(await saveNoKek(p, randomUUID(), "member")).toEqual({ status: "refused", reason: "core:not_admitted" });   // no such person
      expect(await saveNoKek(p, U.demo, "organization")).toEqual({ status: "refused", reason: "core:not_owner" });
      expect(await saveNoKek(p, U.stephen, "organization")).toEqual({ status: "refused", reason: "core:key_unavailable" });
      expect(await saveNoKek(p, U.demo, "member")).toEqual({ status: "refused", reason: "core:key_unavailable" });
      expect(await count("provider_keys")).toBe(0);
      expect(await count("provider_key_events")).toBe(0);
    });
  });
  it("with a key-encryption key the same people get the same authority refusals (the other order of the two failures)", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      expect(await save(p, KEY, U.pending)).toEqual({ status: "refused", reason: "core:not_admitted" });
      expect(await save(p, KEY, U.demo)).toEqual({ status: "refused", reason: "core:not_owner" });
      expect(await count("provider_keys")).toBe(0);
    });
  });
  it("no key-encryption key, a removal: not admitted core:not_admitted, no authority core:not_key_owner, else core:key_unavailable; nothing removed", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      await save(p);
      const rm = (actorId: string, ownerKind: "organization" | "member", ownerUser: string | null, cause: "removed_by_owner" | "removed_by_s") =>
        removeKey(client(), { profileId: p, ownerKind, ownerUser, cause, actorId, requestId: randomUUID() }, null);
      expect(await rm(U.pending, "organization", null, "removed_by_owner")).toEqual({ status: "refused", reason: "core:not_admitted" });
      expect(await rm(U.demo, "organization", null, "removed_by_owner")).toEqual({ status: "refused", reason: "core:not_key_owner" });
      expect(await rm(U.demo, "member", U.stephen, "removed_by_owner")).toEqual({ status: "refused", reason: "core:not_key_owner" });   // another person's key
      expect(await rm(U.demo, "member", U.stephen, "removed_by_s")).toEqual({ status: "refused", reason: "core:not_key_owner" });       // not S
      expect(await rm(U.stephen, "organization", null, "removed_by_owner")).toEqual({ status: "refused", reason: "core:key_unavailable" });
      expect(await rm(U.demo, "member", U.demo, "removed_by_owner")).toEqual({ status: "refused", reason: "core:key_unavailable" });
      expect(await rm(U.stephen, "member", U.demo, "removed_by_s")).toEqual({ status: "refused", reason: "core:key_unavailable" });
      expect(await count("provider_keys")).toBe(1);   // nothing removed
    });
  });
  it("with a key-encryption key the key function answers the same authority refusals for a removal (the other order)", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      await save(p);
      const rm = (actorId: string) => removeKey(client(), { profileId: p, ownerKind: "organization", ownerUser: null, cause: "removed_by_owner", actorId, requestId: randomUUID() }, KEKS);
      expect(await rm(U.pending)).toEqual({ status: "refused", reason: "core:not_admitted" });
      expect(await rm(U.demo)).toEqual({ status: "refused", reason: "core:not_key_owner" });
      expect(await rm(U.stephen)).toMatchObject({ status: "removed", state: "removed" });
    });
  });
});

describe("the organization's key: save, replace, remove (REQ-KEY-04, REQ-KEY-07)", () => {
  it("S saves: one row holding only ciphertext, an entry with actor, profile, time and source; the answer is state and time", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      const r = await save(p);
      expect(Object.keys(r).sort()).toEqual(["saved_at", "state", "status"]);
      expect(r).toMatchObject({ status: "saved", state: "saved" });
      const row = (await db.query<Record<string, unknown>>(`select * from provider_keys`)).rows[0];
      expect(row).toMatchObject({ profile_id: p, owner_kind: "organization", owner_user: null, provider: "anthropic", state: "saved", kek_version: 1, saved_by: U.stephen });
      expect(JSON.stringify(row)).not.toContain(KEY);
      expect(await events()).toEqual([expect.objectContaining({ profile_id: p, owner_kind: "organization", owner_user: null, actor_id: U.stephen, event: "saved", cause: null })]);
      expect(JSON.stringify((await db.query(`select response from request_log where operation = 'save_provider_key'`)).rows)).not.toMatch(/ciphertext|nonce|sk-test/);
      expect(await decryptForSend(client(), row.id as string, KEKS)).toEqual({ ok: true, key: KEY, provider: "anthropic" });
    });
  });
  it("a replacement leaves one row with a new id, the old one deleted in the same change; the request that chose the old row finds it gone", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      await save(p); const [old] = await rows();
      expect(await save(p, KEY2)).toMatchObject({ status: "replaced", state: "saved" });
      const now = await rows();
      expect(now).toHaveLength(1);
      expect(now[0].id).not.toBe(old.id);
      expect(await decryptForSend(client(), old.id, KEKS)).toEqual({ ok: false, code: "key_unavailable" });
      expect(await decryptForSend(client(), now[0].id, KEKS)).toMatchObject({ ok: true, key: KEY2 });
      expect((await events()).map((e) => e.event)).toEqual(["saved", "replaced"]);
    });
  });
  it("S removes it: no row, an entry with the cause; removing an empty slot answers none and records nothing", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      await save(p);
      const rm = () => removeKey(client(), { profileId: p, ownerKind: "organization", ownerUser: null, cause: "removed_by_owner", actorId: U.stephen, requestId: randomUUID() }, KEKS);
      expect(await rm()).toMatchObject({ status: "removed", state: "removed" });
      expect(await count("provider_keys")).toBe(0);
      expect((await events()).at(-1)).toMatchObject({ event: "removed", cause: "removed_by_owner", actor_id: U.stephen });
      expect(await rm()).toEqual({ status: "none", state: "none" });
      expect(await count("provider_key_events")).toBe(2);
    });
  });
});

describe("refusals name their code and store nothing (REQ-KEY-02, REQ-KEY-03, REQ-KEY-04; AC-KEY-01)", () => {
  it("anyone but S is refused the organization's key (not_owner): a member, an unadmitted user, an unknown actor", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      // the core codes (0147, review round 1, M3): an admitted person not S is core:not_owner; anyone not admitted core:not_admitted
      expect(await save(p, KEY, U.demo)).toEqual({ status: "refused", reason: "core:not_owner" });
      for (const who of [U.pending, randomUUID()]) expect(await save(p, KEY, who)).toEqual({ status: "refused", reason: "core:not_admitted" });
      await save(p);
      // the removal: an actor not admitted answers core:not_admitted (0147, M3); an admitted person not the key's owner is core:not_key_owner (T-GOD02-04c)
      for (const [who, reason] of [[U.demo, "core:not_key_owner"], [U.pending, "core:not_admitted"]]) expect(await removeKey(client(), { profileId: p, ownerKind: "organization", ownerUser: null, cause: "removed_by_owner", actorId: who, requestId: randomUUID() }, KEKS))
        .toEqual({ status: "refused", reason });
      expect([await count("provider_keys"), await count("provider_key_events")]).toEqual([1, 1]);
    });
  });
  it("while member keys are not allowed for a profile, a member's save is refused member_keys_not_allowed and nothing is stored", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      for (const who of [U.demo, U.stephen]) expect(await save(p, KEY, who, "member")).toEqual({ status: "refused", reason: "core:member_keys_not_allowed" });
      expect([await count("provider_keys"), await count("provider_key_events"), await count(`request_log where operation = 'save_provider_key'`)]).toEqual([0, 0, 0]);
    });
  });
  it("nobody removes another person's key as its owner; S's removal of one member's key is its own cause", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      // a member slot written directly (member keys are allowed only from T-KEYS01-02): the removal rules are what is tested here
      await db.query(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by)
                      values ($1, $2, 'member', $3, 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $3)`, [randomUUID(), p, U.demo]);
      const rm = (actorId: string, cause: "removed_by_owner" | "removed_by_s") => removeKey(client(), { profileId: p, ownerKind: "member", ownerUser: U.demo, cause, actorId, requestId: randomUUID() }, KEKS);
      expect(await rm(U.stephen, "removed_by_owner")).toEqual({ status: "refused", reason: "core:not_key_owner" });
      expect(await rm(U.outsider, "removed_by_s")).toEqual({ status: "refused", reason: "core:not_key_owner" });
      expect(await rm(U.stephen, "removed_by_s")).toMatchObject({ status: "removed" });
      expect((await events()).at(-1)).toMatchObject({ owner_kind: "member", owner_user: U.demo, actor_id: U.stephen, event: "removed", cause: "removed_by_s" });
    });
  });
  it("a local profile takes no key, an absent profile is not found, and a malformed removal is refused before anything is read", async () => {
    await withRollback(db, async () => {
      await seed(db); const l = await local();
      await refused(() => save(l), /a key belongs to a cloud profile/);
      await refused(() => save(randomUUID()), /NOT_FOUND/);
      await refused(() => removeKey(client(), { profileId: l, ownerKind: "organization", ownerUser: null, cause: "removed_by_s", actorId: U.stephen, requestId: randomUUID() }, KEKS), /removal names/);
      expect(await count("provider_keys")).toBe(0);
    });
  });
});

describe("invalid marking and reading for a send (REQ-KEY-06, REQ-KEY-07)", () => {
  it("the sender marks the chosen row invalid once, with no actor; a send then reads key_invalid; a row since replaced is not touched", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      await save(p); const [r] = await rows();
      expect(await markKeyInvalid(client(), r.id, randomUUID())).toEqual({ status: "marked", state: "invalid" });
      expect(await markKeyInvalid(client(), r.id, randomUUID())).toEqual({ status: "unchanged", state: "invalid" });
      expect(await decryptForSend(client(), r.id, KEKS)).toEqual({ ok: false, code: "key_invalid" });
      expect((await events()).at(-1)).toMatchObject({ event: "marked_invalid", actor_id: null, cause: null });
      await save(p, KEY2);
      expect(await markKeyInvalid(client(), r.id, randomUUID())).toEqual({ status: "gone" });
      expect((await rows())[0].state).toBe("saved");
    });
  });
  it("a ciphertext moved to another row fails to decrypt; a row under an unconfigured version answers key_unavailable; neither is removed", async () => {
    await withRollback(db, async () => {
      await seed(db); const p1 = await cloud(), p2 = await cloud();
      await save(p1); await save(p2, KEY2);
      const [a, b] = await rows();
      await db.query(`update provider_keys set (ciphertext, nonce) = (select ciphertext, nonce from provider_keys where id = $2) where id = $1`, [a.id, b.id]);
      expect(await decryptForSend(client(), a.id, KEKS)).toEqual({ ok: false, code: "key_unavailable" });
      expect(await decryptForSend(client(), b.id, { current: 2, keys: new Map([[2, Buffer.alloc(32, 2)]]) })).toEqual({ ok: false, code: "key_unavailable" });
      expect(await count("provider_keys")).toBe(2);
      expect(await count(`provider_key_events where event = 'removed'`)).toBe(0);
    });
  });
});

describe("the operator's reset (ADR-010 point 2, REQ-KEY-08)", () => {
  it.each(["kek_unavailable", "restored"])("reset --cause %s deletes every row, each removal recorded with the cause and no actor", async (cause) => {
    await withRollback(db, async () => {
      await seed(db); const p1 = await cloud(), p2 = await cloud();
      await save(p1); await save(p2);
      expect((await db.query<{ r: unknown }>(`select reset_provider_keys($1, $2) as r`, [cause, randomUUID()])).rows[0].r).toEqual({ status: "reset", cause, removed: 2 });
      expect(await count("provider_keys")).toBe(0);
      expect(await count(`provider_key_events where event = 'removed' and cause = $1 and actor_id is null`, [cause])).toBe(2);
      await refused(() => db.query(`select reset_provider_keys('withdrawn', $1)`, [randomUUID()]), /reset cause is kek_unavailable or restored/);
    });
  });
  it("in a maintenance window (AC-107; T-KEYS01-10): the cause restored runs and leaves the window open; the other causes and the end of an admission are refused", async () => {
    await withRollback(db, async () => {
      await seed(db); const p1 = await cloud(); await save(p1);
      await db.query(`select set_maintenance(true, 'A copy of a window.', $1, $2)`, [U.stephen, randomUUID()]);
      const refusals: [string, unknown[]][] = [[`select reset_provider_keys('kek_unavailable', $1)`, [randomUUID()]], [`select reset_provider_keys('withdrawn', $1)`, [randomUUID()]], [`select reset_provider_keys(null, $1)`, [randomUUID()]],
        [`select drop_provider_keys(array(select id from provider_keys), 'admission_ended', $1, $2)`, [U.stephen, randomUUID()]],
        [`select end_admission($1, 'They left.', $2, $3)`, [U.demo, U.stephen, randomUUID()]]];
      for (const [sql, args] of refusals) await refused(() => db.query(sql, args), /ERR_MAINTENANCE/);
      expect(await count("provider_keys")).toBe(1);
      expect((await db.query<{ r: unknown }>(`select reset_provider_keys('restored', $1) as r`, [randomUUID()])).rows[0].r).toEqual({ status: "reset", cause: "restored", removed: 1 });
      expect(await count("provider_keys")).toBe(0);
      expect(await count("maintenance_windows where ended_at is null")).toBe(1);
    });
  });
  it("with the cause restored the reset still takes the table lock and the owner lock, so a start of a window and an owner change wait for it (ADR-015 point 2)", async () => {
    const own = await openLocal(); const n = async (from: string) => (await own.query<{ n: number }>(`select count(*)::int as n from ${from}`)).rows[0].n;
    await own.exec("begin"); await own.query(`select reset_provider_keys('restored', $1)`, [randomUUID()]);
    expect(await n(`pg_locks where relation = 'maintenance_windows'::regclass and mode = 'RowShareLock' and granted`)).toBe(1);
    expect(await n(`pg_locks where locktype = 'advisory' and mode = 'ShareLock' and granted and ((classid::bigint << 32) | objid::bigint) = hashtextextended('owner', 0)`)).toBe(1);
    await own.exec("rollback"); await own.close();
  });
});

describe("custody: no client reads a key, one function returns a ciphertext (ADR-010 point 3; AC-KEY-03 storage part)", () => {
  it("provider_keys grants nothing to PUBLIC, anon, authenticated or service_role, has row-level security on and no policy", async () => {
    const r = (await db.query<{ role: string; any: boolean }>(`select r as role, has_table_privilege(r, 'public.provider_keys', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as any
      from unnest(array['anon', 'authenticated', 'service_role']) r`)).rows;
    expect(r.filter((x) => x.any)).toEqual([]);
    expect((await db.query(`select 1 from pg_class where relname = 'provider_keys' and relrowsecurity`)).rows).toHaveLength(1);
    expect(await count(`pg_policies where tablename in ('provider_keys', 'provider_key_events')`)).toBe(0);
    await withRollback(db, async () => {
      await seed(db); await save(await cloud());
      for (const role of ["authenticated", "service_role"] as const)
        await refused(() => asRole(db, role, () => db.query(`select ciphertext from provider_keys`), { sub: U.stephen }), /permission denied/);
    });
  });
  it("provider_key_secret is executable by service_role only; it is the one function whose answer names the ciphertext column", async () => {
    const r = (await db.query<{ role: string; ok: boolean }>(`select r as role, has_function_privilege(r, 'public.provider_key_secret(uuid)', 'EXECUTE') as ok
      from unnest(array['public', 'anon', 'authenticated', 'service_role']) r`)).rows;
    expect(r).toEqual([{ role: "public", ok: false }, { role: "anon", ok: false }, { role: "authenticated", ok: false }, { role: "service_role", ok: true }]);
    const readers = (await db.query<{ f: string }>(`select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosrc ~ '\\mciphertext\\M' order by 1`)).rows.map((x) => x.f);
    // one reads; two write; god_secret_fields (0247) and god_rule_records (0268) are lists of names: they are immutable and read no table
    expect(readers).toEqual(["god_rule_records", "god_secret_fields", "provider_key_secret", "rotate_provider_key", "save_provider_key"]);
    expect((await db.query(`select provolatile as v, prosrc ~* '\\mfrom\\M\\s+provider_keys' as reads from pg_proc where proname in ('god_secret_fields', 'god_rule_records')`)).rows).toEqual([{ v: "i", reads: false }, { v: "i", reads: false }]);
    expect((await db.query(`select viewname from pg_views where schemaname = 'public' and definition ~ 'provider_key'`)).rows).toEqual([]);
  });
  it("the history cannot be changed or truncated, whatever the role", async () => {
    await withRollback(db, async () => {
      await seed(db); await save(await cloud());
      await refused(() => db.query(`update provider_key_events set event = 'saved'`), /immutable/);
      await refused(() => db.query(`delete from provider_key_events`), /immutable/);
      await refused(() => db.query(`truncate provider_key_events`), /immutable|truncate/i);
      await refused(() => asRole(db, "service_role", () => db.query(`insert into provider_key_events (profile_id, owner_kind, event) select profile_id, 'organization', 'saved' from provider_keys`)), /permission denied/);
    });
  });
});

// Agent review H1 (0119): a save locks the actor's users row and, for a member key, the profile's row before it reads admission and
// permission, so it serializes with end_admission (users for update) and set_member_keys (profiles for update). PGlite runs one
// connection, so the race itself runs only on a hosted database; the locks are pinned on the definition here.
describe("a save serializes with an admission end and a withdrawal (review H1)", () => {
  it("save_provider_key takes both share locks before its first read of admission or permission", async () => {
    const src = (await db.query<{ s: string }>(`select prosrc as s from pg_proc where proname = 'save_provider_key'`)).rows[0].s;
    const at = (x: string) => src.indexOf(x);
    expect(at("from users where id = p_actor for share")).toBeGreaterThan(-1);
    expect(at("from profiles where id = p_profile for share")).toBeGreaterThan(-1);
    expect(at("from users where id = p_actor for share")).toBeLessThan(at("is_admitted(p_actor)"));
    expect(at("from profiles where id = p_profile for share")).toBeLessThan(at("member_keys_allowed(p_profile)"));
    for (const [fn, lock] of [["end_admission", "from users where id = p_user for update"], ["set_member_keys", "from profiles where id = p_profile for update"]])
      expect((await db.query<{ s: string }>(`select prosrc as s from pg_proc where proname = $1`, [fn])).rows[0].s, fn).toContain(lock);
  });
});


// REC-AUDIT-006 DB1-5 (0154): member_keys_allowed reads the latest decision by decided_at. With the default now(), a transaction
// that started first and then waited for the profile lock recorded the older time, so the later commit lost. PGlite runs one
// connection, so the race runs only on a hosted database; here the insert time is pinned against the transaction's start.
describe("a member-key decision carries the time of its insert (REC-AUDIT-006 DB1-5)", () => {
  it("a trigger sets decided_at for the two member-key methods only; the other methods keep the default now()", async () => {
    const t = (await db.query<{ d: string }>(`select pg_get_triggerdef(oid) d from pg_trigger where tgname = 'installation_decisions_member_keys_time'`)).rows[0].d;
    expect(t).toMatch(/BEFORE INSERT ON public\.installation_decisions FOR EACH ROW WHEN \(\(new\.method = ANY \(ARRAY\['member-keys-allowed'::text, 'member-keys-withdrawn'::text\]\)\)\)/);
    const d = (await db.query<{ d: string }>(`select pg_get_expr(adbin, adrelid) d from pg_attrdef a join pg_attribute t on t.attrelid = a.adrelid and t.attnum = a.adnum
      where a.adrelid = 'installation_decisions'::regclass and t.attname = 'decided_at'`)).rows[0].d;
    expect(d).toBe("now()");
  });
  it("a transaction that waited records a time after its wait, and the latest decision is the one member_keys_allowed reads", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      const sha = (await db.query<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).rows[0].s;
      const start = (await db.query<{ t: string }>(`select now() as t`)).rows[0].t;
      await db.query(`select pg_sleep(0.2)`);   // stands for the wait on the profile lock
      const allow = await db.query<{ r: { status: string; decision_id: string } }>(`select set_member_keys($1, true, $2, $3, $4) as r`, [p, sha, U.stephen, randomUUID()]);
      expect(allow.rows[0].r.status).toBe("allowed");
      const withdraw = await db.query<{ r: { status: string; decision_id: string } }>(`select set_member_keys($1, false, null, $2, $3) as r`, [p, U.stephen, randomUUID()]);
      expect(withdraw.rows[0].r.status).toBe("withdrawn");
      const at = (await db.query<{ id: string; ms: number }>(`select id, extract(epoch from (decided_at - $2::timestamptz)) * 1000 as ms from installation_decisions
        where profile_id = $1 order by decided_at, id`, [p, start])).rows;
      expect(at.map((x) => x.id)).toEqual([allow.rows[0].r.decision_id, withdraw.rows[0].r.decision_id]);
      expect(Number(at[0].ms)).toBeGreaterThanOrEqual(200);   // with now() it was 0: the transaction's start
      expect(Number(at[1].ms)).toBeGreaterThan(Number(at[0].ms));
      expect((await db.query<{ a: boolean }>(`select member_keys_allowed($1) as a`, [p])).rows[0].a).toBe(false);
    });
  });
});

// State audit L-6 (0269): "newest" is read from a time. The writer waits for a lock first, so the time is the time of the insert, not
// the start of the transaction. PGlite has one connection, so a sleep stands for the wait.
describe("an event of a key carries the time after the wait (state audit L-6)", () => {
  it("a removal that waited behind a replacement is the newest event, and its answer gives the time of the event", async () => {
    await withRollback(db, async () => {
      await seed(db); const p = await cloud();
      await db.query(`select pg_sleep(0.2)`);   // stands for the wait on the lock of the slot
      const saved = await save(p) as { saved_at: string };
      const removed = await removeKey(client(), { profileId: p, ownerKind: "organization", ownerUser: null, cause: "removed_by_owner", actorId: U.stephen, requestId: randomUUID() }, KEKS) as { removed_at: string };
      const ev = (await db.query<{ event: string; ms: number; at: string }>(`select event, extract(epoch from (at - now())) * 1000 as ms, to_jsonb(at) #>> '{}' as at from provider_key_events where profile_id = $1 order by at`, [p])).rows;
      expect(ev.map((e) => e.event)).toEqual(["saved", "removed"]);
      for (const e of ev) expect(Number(e.ms), e.event).toBeGreaterThanOrEqual(200);
      expect([new Date(saved.saved_at).getTime(), new Date(removed.removed_at).getTime()]).toEqual(ev.map((e) => new Date(e.at).getTime()));
      expect((await db.query<{ s: { state: string } }>(`select provider_key_slot($1, 'organization', null) as s`, [p])).rows[0].s.state).toBe("removed");
    });
  });
  it("each table whose newest row decides something takes the time of the insert", async () => {
    const d = (await db.query<{ c: string; d: string }>(`select a.adrelid::regclass || '.' || t.attname as c, pg_get_expr(adbin, adrelid) as d from pg_attrdef a
      join pg_attribute t on t.attrelid = a.adrelid and t.attnum = a.adnum
      where (a.adrelid::regclass::text, t.attname) in (('provider_key_events', 'at'), ('decisions', 'decided_at'), ('profile_enablements', 'decided_at')) order by 1`)).rows;
    expect(d).toEqual(["decisions.decided_at", "profile_enablements.decided_at", "provider_key_events.at"].map((c) => ({ c, d: "clock_timestamp()" })));
  });
});
