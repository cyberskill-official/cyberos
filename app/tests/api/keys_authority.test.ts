// T-KEYS01-02 deciding evidence, route part (spec REQ-KEY-02, REQ-KEY-04, REQ-KEY-08; AC-KEY-01 permission part, AC-74 authority
// and withdrawal; plan §6 rows KEY-01 and 74): only S saves, replaces or removes the organization's key and allows or withdraws
// member keys; an approver, a member, a GOD holder and an unadmitted user are refused by direct request with a declared code (core:not_owner, core:not_admitted or not_owner) and
// nothing is stored, except that a current person GOD holder decides on member keys for S, recorded for S with the holder named
// (T-GOD03-10; D-083, REQ-KEY-02 v0.38); allowing is recorded as an installation decision with the profile, actor, time and the SHA-256 of the
// statement shown; withdrawal removes every member key of the profile in the same change; without a key-encryption key a save or a
// removal by S answers key_unavailable, and anyone else gets the authority refusal first (sm2 C-8, DEC-416); a key in an address is refused; no answer carries a key. The real route handlers run on PGlite.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock, req, ctx, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as OrgKey from "@/app/api/v1/admin/profiles/[profileId]/organization-key/route";
import * as MemberKeys from "@/app/api/v1/admin/profiles/[profileId]/member-keys/route";
import { saveKey } from "@/domain/keys";
import { transitionClient } from "@/db/server";

const KEY = "sk-test-" + "o".repeat(40), MKEY = "sk-test-" + "m".repeat(40);
const APPROVER = "00000000-0000-4000-8000-0000000000a1", GOD = "00000000-0000-4000-8000-0000000000a2";
const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 1).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const n = async (sql: string, p: unknown[] = []) => (await q<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n;
const cloud = async () => (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`, [`c-${randomUUID()}`]))[0].id;
const statementSha = async () => (await q<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`))[0].s;
// each request to its route's own address: a key is saved only in a request whose hash left the key out (KEY_ROUTE_FIELDS, 0230)
const orgKey = (p: string, body: unknown, method = "POST", url = `http://test.local/api/v1/admin/profiles/${p}/organization-key`) => res((method === "POST" ? OrgKey.POST : OrgKey.DELETE)(req(method, body, url), ctx({ profileId: p })));
const memberKeys = (p: string, body: unknown) => res(MemberKeys.POST(req("POST", body, "http://test.local/api/v1/keys"), ctx({ profileId: p })));
const counts = async () => [await n("provider_keys"), await n("provider_key_events"), await n(`installation_decisions where profile_id is not null`)];

beforeAll(async () => {
  await boot();
  Object.assign(process.env, KEK);
  await state.db!.exec(`
    insert into users (id, email, admitted_at) values ('${APPROVER}', 'approver2@example.test', now()), ('${GOD}', 'god@example.test', now());
    insert into god_holders (user_id, granted_by) values ('${GOD}', '${U.stephen}');`);
  const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Second', $1) returning id`, [U.stephen]))[0].id;
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, APPROVER, U.stephen]);
  await q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [p, APPROVER, U.stephen]);
});
afterAll(() => { for (const k of Object.keys(KEK)) delete process.env[k]; });

describe("the organization's key: S only (REQ-KEY-04, AC-74)", () => {
  it("S saves, replaces and removes it; each answer is the slot's state and time only, never the key", async () => {
    as(U.stephen); const p = await cloud();
    const saved = await orgKey(p, { key: KEY, requestId: randomUUID() });
    expect(saved).toMatchObject({ status: 200, body: { status: "saved", state: "saved" } });
    expect(Object.keys(saved.body).sort()).toEqual(["saved_at", "state", "status"]);
    expect((await orgKey(p, { key: KEY.replace("o", "p"), requestId: randomUUID() })).body).toMatchObject({ status: "replaced" });
    const removed = await orgKey(p, { requestId: randomUUID() }, "DELETE");
    expect(removed).toMatchObject({ status: 200, body: { status: "removed", state: "removed" } });
    expect(JSON.stringify([saved, removed])).not.toMatch(/sk-test|ciphertext|nonce/);
    expect(await n(`provider_keys where profile_id = $1`, [p])).toBe(0);
  });
  it.each([["an approver", APPROVER], ["a member", U.demo], ["a GOD holder", GOD], ["an unadmitted user", U.pending]])(
    "%s is refused (403: core:not_admitted if not admitted, else core:not_owner to save and not_owner to remove) to save or remove it, and nothing is stored", async (_, who) => {
      as(U.stephen); const p = await cloud();
      await orgKey(p, { key: KEY, requestId: randomUUID() });
      const before = await counts();
      as(who);
      // the save answers the core code (0147, review round 1, M3): not admitted first, else not S; the removal keeps not_owner
      expect(await orgKey(p, { key: MKEY, requestId: randomUUID() })).toMatchObject({ status: 403,
        body: { status: "refused", error: "FORBIDDEN", reason: who === U.pending ? "core:not_admitted" : "core:not_owner" } });
      expect(await orgKey(p, { requestId: randomUUID() }, "DELETE")).toMatchObject({ status: 403, body: { status: "refused", reason: who === U.pending ? "core:not_admitted" : "core:not_key_owner" } });
      expect(await counts()).toEqual(before);
    });
  it("no session is 401; a key in the address is refused before anything is read; a malformed key is refused without echoing it", async () => {
    as(U.stephen); const p = await cloud();
    as(null);
    expect((await orgKey(p, { key: KEY, requestId: randomUUID() })).status).toBe(401);
    as(U.stephen);
    const inUrl = await orgKey(p, { key: KEY, requestId: randomUUID() }, "POST", `http://test.local/api/v1/admin/profiles/p/organization-key?key=${KEY}`);
    expect(inUrl.status).toBe(422);
    const bad = await orgKey(p, { key: "short key", requestId: randomUUID() });
    expect(bad.status).toBe(422);
    expect(JSON.stringify(bad.body)).not.toContain("short key");
    expect(await n(`provider_keys where profile_id = $1`, [p])).toBe(0);
  });
  it("a key that is not of the profile's provider is refused 422 with the rule, never the value, and nothing is stored (ADR-010 point 3)", async () => {
    as(U.stephen); const p = await cloud(); const wrong = "not-a-provider-key-" + "w".repeat(30);
    await q(`update profiles set adapter = 'anthropic', endpoint = 'https://api.anthropic.com/v1/messages', paid = true, est_cost_usd = 0.05 where id = $1`, [p]);
    const r = await orgKey(p, { key: wrong, requestId: randomUUID() });
    expect(r).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "core:input_shape", message: expect.stringMatching(/a key of this profile's provider: it starts with sk-/) } });
    expect(JSON.stringify(r.body).includes(wrong)).toBe(false);
    as(U.pending);   // the authority's refusal stays the answer to a person who is not admitted
    expect(await orgKey(p, { key: wrong, requestId: randomUUID() })).toMatchObject({ status: 403, body: { reason: "core:not_admitted" } });
    expect(await n(`provider_keys where profile_id = $1`, [p])).toBe(0);
    as(U.stephen);
    expect((await orgKey(p, { key: KEY, requestId: randomUUID() })).status).toBe(200);
  });
  it("without a key-encryption key S's save and removal answer core:key_unavailable (503) and store nothing; the rest serves", async () => {
    as(U.stephen); const p = await cloud();
    for (const k of Object.keys(KEK)) delete process.env[k];
    try {
      const before = await counts();
      expect(await orgKey(p, { key: KEY, requestId: randomUUID() })).toMatchObject({ status: 503, body: { status: "refused", reason: "core:key_unavailable" } });
      expect(await orgKey(p, { requestId: randomUUID() }, "DELETE")).toMatchObject({ status: 503, body: { status: "refused", reason: "core:key_unavailable" } });   // REQ-KEY-07 (review round 3, M-3)
      expect(await counts()).toEqual(before);
      // authority before availability (sm2 C-8): a member gets core:not_owner and a person not admitted core:not_admitted, never 503
      as(U.demo); expect(await orgKey(p, { key: KEY, requestId: randomUUID() })).toMatchObject({ status: 403, body: { reason: "core:not_owner" } });
      as(U.pending); expect(await orgKey(p, { key: KEY, requestId: randomUUID() })).toMatchObject({ status: 403, body: { reason: "core:not_admitted" } });
      // the removal too: authority first, then core:key_unavailable
      as(U.demo); expect(await orgKey(p, { requestId: randomUUID() }, "DELETE")).toMatchObject({ status: 403, body: { reason: "core:not_key_owner" } });
      as(U.pending); expect(await orgKey(p, { requestId: randomUUID() }, "DELETE")).toMatchObject({ status: 403, body: { reason: "core:not_admitted" } });
      as(U.stephen);
      expect((await memberKeys(p, { allowed: true, statementSha256: await statementSha(), requestId: randomUUID() })).status).toBe(200);
      // the member-key permission needs no key-encryption key: S allows and withdraws member keys (review of N2b, M-2)
      expect((await memberKeys(p, { allowed: false, requestId: randomUUID() })).status).toBe(200);
    } finally { Object.assign(process.env, KEK); }
  });
});

describe("member keys: S allows and withdraws them per profile (REQ-KEY-02, AC-KEY-01, AC-74)", () => {
  it("allowing without the statement's current SHA-256 is refused 422 and records nothing", async () => {
    as(U.stephen); const p = await cloud(); const before = await counts();
    for (const sha of [undefined, null, "0".repeat(64)]) expect((await memberKeys(p, { allowed: true, statementSha256: sha, requestId: randomUUID() })).status).toBe(422);
    expect(await counts()).toEqual(before);
  });
  it("allowing is S's installation decision naming the profile, actor, time and the statement's SHA-256; a member may then save", async () => {
    as(U.stephen); const p = await cloud(); const sha = await statementSha();
    const r = await memberKeys(p, { allowed: true, statementSha256: sha, requestId: randomUUID() });
    expect(r).toMatchObject({ status: 200, body: { status: "allowed", allowed: true, statement_sha256: sha } });
    expect(await q(`select method, actor_id, email, profile_id, statement_sha256, decided_at is not null as at from installation_decisions where id = $1`, [r.body.decision_id]))
      .toEqual([{ method: "member-keys-allowed", actor_id: U.stephen, email: "approver.synthetic@example.test", profile_id: p, statement_sha256: sha, at: true }]);
    expect(await saveKey(transitionClient(), { profileId: p, ownerKind: "member", key: MKEY, actorId: U.demo, requestId: randomUUID() })).toMatchObject({ status: "saved" });
    expect((await memberKeys(p, { allowed: true, statementSha256: sha, requestId: randomUUID() })).body).toMatchObject({ status: "unchanged" });
  });
  it.each([["an approver", APPROVER], ["a member", U.demo], ["an unadmitted user", U.pending]])(
    "%s is refused core:not_owner (403) to allow or withdraw, and nothing is recorded", async (_, who) => {
      as(U.stephen); const p = await cloud(); const sha = await statementSha();
      await memberKeys(p, { allowed: true, statementSha256: sha, requestId: randomUUID() });
      await saveKey(transitionClient(), { profileId: p, ownerKind: "member", key: MKEY, actorId: U.demo, requestId: randomUUID() });
      const before = await counts();
      as(who);
      for (const allowed of [true, false]) expect(await memberKeys(p, { allowed, statementSha256: sha, requestId: randomUUID() }))
        .toMatchObject({ status: 403, body: { status: "refused", error: "FORBIDDEN", reason: "core:not_owner", message: "[core:not_owner] Only the organization owner does this." } });
      expect(await counts()).toEqual(before);
    });
  it("a current person GOD holder allows and withdraws for S: each decision names S as actor and the holder (T-GOD03-10; D-083)", async () => {
    as(GOD); const p = await cloud(); const sha = await statementSha();
    const a = await memberKeys(p, { allowed: true, statementSha256: sha, requestId: randomUUID() });
    expect(a).toMatchObject({ status: 200, body: { status: "allowed", allowed: true } });
    const w = await memberKeys(p, { allowed: false, requestId: randomUUID() });
    expect(w).toMatchObject({ status: 200, body: { status: "withdrawn", allowed: false } });
    expect(await q(`select method, actor_id, email, holder_id from installation_decisions where id = any($1) order by decided_at, id`, [[a.body.decision_id, w.body.decision_id]]))
      .toEqual([{ method: "member-keys-allowed", actor_id: U.stephen, email: "approver.synthetic@example.test", holder_id: GOD },
                { method: "member-keys-withdrawn", actor_id: U.stephen, email: "approver.synthetic@example.test", holder_id: GOD }]);
    // the holder's GOD ends: the holder is refused again (only a current holder acts for S)
    await q(`update god_holders set effective_to = now(), revoked_by = $2 where user_id = $1 and effective_to is null`, [GOD, U.stephen]);
    try {
      expect(await memberKeys(p, { allowed: true, statementSha256: sha, requestId: randomUUID() })).toMatchObject({ status: 403, body: { reason: "core:not_owner" } });
    } finally {
      await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [GOD, U.stephen]);
    }
  });
  it("withdrawal is recorded and removes every member key of that profile in the same change, each with the cause withdrawn; other profiles keep theirs", async () => {
    as(U.stephen); const p = await cloud(), other = await cloud(); const sha = await statementSha();
    for (const x of [p, other]) await memberKeys(x, { allowed: true, statementSha256: sha, requestId: randomUUID() });
    for (const who of [U.demo, U.stephen]) for (const x of [p, other]) await saveKey(transitionClient(), { profileId: x, ownerKind: "member", key: MKEY, actorId: who, requestId: randomUUID() });
    await orgKey(p, { key: KEY, requestId: randomUUID() });
    const rq = randomUUID();
    const r = await memberKeys(p, { allowed: false, requestId: rq });
    expect(r).toMatchObject({ status: 200, body: { status: "withdrawn", allowed: false, removed: 2 } });
    expect(await n(`provider_keys where profile_id = $1 and owner_kind = 'member'`, [p])).toBe(0);
    expect(await n(`provider_keys where profile_id = $1 and owner_kind = 'organization'`, [p])).toBe(1);
    expect(await n(`provider_keys where profile_id = $1`, [other])).toBe(2);
    expect(await n(`provider_key_events where profile_id = $1 and event = 'removed' and cause = 'withdrawn' and actor_id = $2 and request_id = $3`, [p, U.stephen, rq])).toBe(2);
    expect(await q(`select method from installation_decisions where profile_id = $1 order by decided_at desc limit 1`, [p])).toEqual([{ method: "member-keys-withdrawn" }]);
    expect(await saveKey(transitionClient(), { profileId: p, ownerKind: "member", key: MKEY, actorId: U.demo, requestId: randomUUID() })).toEqual({ status: "refused", reason: "core:member_keys_not_allowed" });
  });
  it("a local profile takes no member keys (422)", async () => {
    as(U.stephen);
    const l = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'lmstudio', 'local', 'm', repeat('a', 64)) returning id`, [`l-${randomUUID()}`]))[0].id;
    expect((await memberKeys(l, { allowed: true, statementSha256: await statementSha(), requestId: randomUUID() })).status).toBe(422);
  });
});
