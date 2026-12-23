// T-KEYS01-03 deciding evidence, route part (spec REQ-KEY-03, REQ-KEY-07, REQ-KEY-08, REQ-KEY-10; AC-KEY-01 member part, AC-73;
// plan §6 rows KEY-01 and 73): an admitted person saves, replaces and removes their own key for a cloud profile that allows member
// keys; where member keys are not allowed the save is refused member_keys_not_allowed and nothing is stored; another person's key
// is never touched, whatever the body names; without a key-encryption key a save and a removal answer key_unavailable after the
// authority checks (sm2 C-8, DEC-416); a key in the
// address is refused; an unadmitted person is refused not_owner; each refusal returns its code; each event writes one entry with
// actor, profile, time and source and no key material; no answer carries a key. The real route handler runs on PGlite.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock, req, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as Keys from "@/app/api/v1/keys/route";

const KEY = "sk-test-" + "x".repeat(40), KEY2 = "sk-test-" + "y".repeat(40), OTHER = "sk-test-" + "z".repeat(40);
const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 3).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const n = async (sql: string, p: unknown[] = []) => (await q<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n;
const cloud = async () => (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`, [`c-${randomUUID()}`]))[0].id;
/** S allows member keys for the profile (set_member_keys, 0115, with the statement's current SHA-256). */
const allow = async (p: string) => q(`select set_member_keys($1, true, encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'), $2, gen_random_uuid())`, [p, U.stephen]);
// the route's own address: a key is saved only in a request whose hash left the key out (KEY_ROUTE_FIELDS, migration 0230)
const save = (body: unknown, url = "http://test.local/api/v1/keys") => res(Keys.POST(req("POST", body, url)));
const remove = (body: unknown, url?: string) => res(Keys.DELETE(req("DELETE", body, url)));
const counts = async () => [await n("provider_keys"), await n("provider_key_events")];
const rows = async (p: string) => q(`select id, owner_user, ciphertext, nonce, state from provider_keys where profile_id = $1 order by owner_user`, [p]);

beforeAll(async () => { await boot(); Object.assign(process.env, KEK); });
afterAll(() => { for (const k of Object.keys(KEK)) delete process.env[k]; });

describe("a person's own key (REQ-KEY-03)", () => {
  it("saves, replaces and removes it; each answer is the slot's state and time only, never the key", async () => {
    const p = await cloud(); await allow(p); as(U.demo);
    const saved = await save({ profileId: p, key: KEY, requestId: randomUUID() });
    expect(saved).toMatchObject({ status: 200, body: { status: "saved", state: "saved" } });
    expect(Object.keys(saved.body).sort()).toEqual(["saved_at", "state", "status"]);
    expect(await q(`select owner_kind, owner_user, saved_by, state from provider_keys where profile_id = $1`, [p]))
      .toEqual([{ owner_kind: "member", owner_user: U.demo, saved_by: U.demo, state: "saved" }]);
    const replaced = await save({ profileId: p, key: KEY2, requestId: randomUUID() });
    expect(replaced).toMatchObject({ status: 200, body: { status: "replaced", state: "saved" } });
    expect(await n(`provider_keys where profile_id = $1`, [p])).toBe(1);
    const removed = await remove({ profileId: p, requestId: randomUUID() });
    expect(removed).toMatchObject({ status: 200, body: { status: "removed", state: "removed" } });
    expect(await n(`provider_keys where profile_id = $1`, [p])).toBe(0);
    expect(await remove({ profileId: p, requestId: randomUUID() })).toMatchObject({ status: 200, body: { status: "none", state: "none" } });
    expect(JSON.stringify([saved, replaced, removed])).not.toMatch(/sk-test|ciphertext|nonce/);
  });

  it("each event writes one entry naming actor, profile, time and source (member, its owner), with no key material", async () => {
    const p = await cloud(); await allow(p); as(U.demo);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    await save({ profileId: p, key: KEY, requestId: ids[0] });
    await save({ profileId: p, key: KEY2, requestId: ids[1] });
    await remove({ profileId: p, requestId: ids[2] });
    const events = await q(`select * from provider_key_events where profile_id = $1 order by at, event desc`, [p]);
    expect(events.map((e) => [e.event, e.cause, e.actor_id, e.owner_kind, e.owner_user, e.request_id, e.at instanceof Date]))
      .toEqual([["saved", null, U.demo, "member", U.demo, ids[0], true], ["replaced", null, U.demo, "member", U.demo, ids[1], true],
        ["removed", "removed_by_owner", U.demo, "member", U.demo, ids[2], true]]);
    expect(Object.keys(events[0]).sort()).toEqual(["actor_id", "at", "cause", "event", "id", "owner_kind", "owner_user", "profile_id", "request_id"]);
    const logged = JSON.stringify([events, await q(`select response from request_log where request_id = any($1)`, [ids])]);
    expect(logged).not.toMatch(/sk-test|xxxxxxxx|yyyyyyyy|ciphertext|nonce/);
  });

  it("where member keys are not allowed, saving is refused member_keys_not_allowed (403) and nothing is stored", async () => {
    const p = await cloud(); as(U.demo); const before = await counts();
    expect(await save({ profileId: p, key: KEY, requestId: randomUUID() }))
      .toMatchObject({ status: 403, body: { status: "refused", reason: "core:member_keys_not_allowed", message: expect.stringMatching(/does not allow members' own keys/) } });
    expect(await counts()).toEqual(before);
  });

  it("another person's key is never touched: the owner is always the session's person, whatever the body names", async () => {
    const p = await cloud(); await allow(p);
    as(U.stephen); await save({ profileId: p, key: OTHER, requestId: randomUUID() });
    const theirs = await rows(p);
    as(U.demo);
    await save({ profileId: p, key: KEY, ownerUser: U.stephen, owner: U.stephen, requestId: randomUUID() });
    await save({ profileId: p, key: KEY2, ownerUser: U.stephen, requestId: randomUUID() });
    expect((await rows(p)).find((r) => r.owner_user === U.stephen)).toEqual(theirs[0]);
    expect((await rows(p)).find((r) => r.owner_user === U.demo)).toMatchObject({ state: "saved" });
    await remove({ profileId: p, ownerUser: U.stephen, requestId: randomUUID() });
    expect(await rows(p)).toEqual(theirs);
    expect(await n(`provider_key_events where profile_id = $1 and owner_user = $2`, [p, U.stephen])).toBe(1);
  });

  it("an unadmitted person is refused core:not_admitted (403) and nothing is stored; no session is 401", async () => {
    const p = await cloud(); await allow(p); const before = await counts();
    as(U.pending);
    // the save and the removal answer the core code, as the raised form (0147, review round 1, M3)
    expect(await save({ profileId: p, key: KEY, requestId: randomUUID() })).toMatchObject({ status: 403,
      body: { status: "refused", error: "FORBIDDEN", reason: "core:not_admitted", message: "[core:not_admitted] Only an admitted person does this." } });
    expect(await remove({ profileId: p, requestId: randomUUID() })).toMatchObject({ status: 403,
      body: { status: "refused", error: "FORBIDDEN", reason: "core:not_admitted", message: "[core:not_admitted] Only an admitted person does this." } });
    as(null);
    expect((await save({ profileId: p, key: KEY, requestId: randomUUID() })).status).toBe(401);
    expect((await remove({ profileId: p, requestId: randomUUID() })).status).toBe(401);
    expect(await counts()).toEqual(before);
  });

  it("without a key-encryption key a save and a removal answer core:key_unavailable (503) and nothing changes (REQ-KEY-07, DEC-416)", async () => {
    const p = await cloud(); await allow(p); as(U.demo);
    await save({ profileId: p, key: KEY, requestId: randomUUID() });
    for (const k of Object.keys(KEK)) delete process.env[k];
    try {
      const before = await counts();
      for (const r of [await save({ profileId: p, key: KEY2, requestId: randomUUID() }), await remove({ profileId: p, requestId: randomUUID() })])
        expect(r).toMatchObject({ status: 503, body: { status: "refused", reason: "core:key_unavailable" } });
      expect(await counts()).toEqual(before);
    } finally { Object.assign(process.env, KEK); }
  });
  it("without a key-encryption key a person not admitted gets 403 core:not_admitted, never 503 core:key_unavailable (sm2 C-8)", async () => {
    const p = await cloud(); await allow(p); as(U.pending);
    for (const k of Object.keys(KEK)) delete process.env[k];
    try {
      const before = await counts();
      for (const r of [await save({ profileId: p, key: KEY, requestId: randomUUID() }), await remove({ profileId: p, requestId: randomUUID() })])
        expect(r).toMatchObject({ status: 403, body: { status: "refused", reason: "core:not_admitted" } });
      expect(await counts()).toEqual(before);
    } finally { Object.assign(process.env, KEK); }
  });

  it("a key in the address is refused before anything is read (422); a malformed key or profile is refused without echoing the key", async () => {
    const p = await cloud(); await allow(p); as(U.demo); const before = await counts();
    expect((await save({ profileId: p, key: KEY, requestId: randomUUID() }, `http://test.local/api/v1/keys?key=${KEY}`)).status).toBe(422);
    expect((await remove({ profileId: p, requestId: randomUUID() }, "http://test.local/api/v1/keys?profileId=1")).status).toBe(422);
    const bad = await save({ profileId: p, key: "short key", requestId: randomUUID() });
    expect(bad.status).toBe(422);
    expect(JSON.stringify(bad.body)).not.toContain("short key");
    const noProfile = await save({ profileId: "nope", key: KEY, requestId: randomUUID() });
    expect(noProfile.status).toBe(422);
    expect(JSON.stringify(noProfile.body)).not.toContain("sk-test");
    expect(await counts()).toEqual(before);
  });

  it("a local profile takes no key (422)", async () => {
    const l = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'lmstudio', 'local', 'm', repeat('a', 64)) returning id`, [`l-${randomUUID()}`]))[0].id;
    as(U.demo);
    expect((await save({ profileId: l, key: KEY, requestId: randomUUID() })).status).toBe(422);
  });
});
