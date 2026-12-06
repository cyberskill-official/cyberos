// T-KEYS01-06 deciding evidence (spec REQ-KEY-09, REQ-KEY-10; AC-KEY-03 admission part, AC-03, AC-74 S's removal; plan §6 rows
// KEY-03, 03 and 74; DEC-300; migration 0116): S ends a person's admission in one transaction — the decision recorded with actor,
// person, time and reason; out of the admitted state (listed as waiting again, admitted again only by S's admit act); memberships
// ended, a GOD holding revoked as S's revocation, paired devices revoked, queued and handed-out requests ended refused
// requester_not_member with their reservations released, key slots deleted with the cause admission_ended — and attribution is
// untouched. Refused, one case each and changing nothing, for the owner, a current approver, a current evidence reviewer, the only
// GOD holder, and anyone but S. S removes one member's key with the cause removed_by_s; nobody else can. Real routes on PGlite.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock, req, ctx, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as Admission from "@/app/api/v1/admin/users/[userId]/admission/route";
import * as MemberKey from "@/app/api/v1/admin/profiles/[profileId]/member-keys/[userId]/route";
import { saveKey } from "@/domain/keys";
import { transitionClient } from "@/db/server";

const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 1).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const MKEY = "sk-test-" + "e".repeat(40);
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const n = async (sql: string, p: unknown[] = []) => (await q<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n;
const rpc = async (fn: string, args: unknown[]) => (await one<{ r: Record<string, unknown> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).r;
const end = (user: string, reason: unknown = "Left the organization on 2026-11-26") => res(Admission.DELETE(req("DELETE", { reason, requestId: randomUUID() }), ctx({ userId: user })));
let seq = 0;
/** An admitted person with a membership of the seed project. */
async function person(): Promise<string> {
  const id = randomUUID();
  await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [id, `person${++seq}@example.test`, U.stephen]);
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
  return id;
}
const cloud = async () => (await one<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`, [`c-${randomUUID()}`])).id;
async function allow(p: string) {
  const sha = (await one<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).s;
  await rpc("set_member_keys", [p, true, sha, U.stephen, randomUUID()]);
}
/** Everything the person's admission governs, as a snapshot to compare before and after a refusal. */
const footprint = async (u: string) => ({
  user: await one(`select admitted_at, admitted_by from users where id = $1`, [u]),
  memberships: await n(`memberships where user_id = $1 and effective_to is null`, [u]), god: await n(`god_holders where user_id = $1 and effective_to is null`, [u]),
  devices: await n(`devices where user_id = $1 and revoked_at is null`, [u]), keys: await n(`provider_keys where owner_user = $1`, [u]),
  decisions: await n(`installation_decisions where subject_user = $1`, [u]),
});

beforeAll(async () => { await boot(); Object.assign(process.env, KEK); });
afterAll(() => { for (const k of Object.keys(KEK)) delete process.env[k]; });

describe("S ends a person's admission in one change (REQ-KEY-09, AC-KEY-03)", () => {
  it("records the decision; takes them out of the admitted state; ends memberships, GOD, devices, requests and keys; attribution untouched", async () => {
    as(U.stephen);
    const u = await person(), p = await cloud();
    await allow(p);
    await q(`insert into god_holders (user_id, granted_by) values ($1, $3), ($2, $3)`, [u, U.demo, U.stephen]);   // not the only holder
    await q(`insert into devices (user_id, name, token_hash) values ($1, 'laptop', $2)`, [u, `h-${randomUUID()}`]);
    expect(await saveKey(transitionClient(), { profileId: p, ownerKind: "member", key: MKEY, actorId: u, requestId: randomUUID() })).toMatchObject({ status: "saved" });
    const draft = (await rpc("create_draft", [state.project, "Before the end", u, randomUUID()])).draft_id as string;
    const conv = (await one<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [state.project, draft, u])).id;
    const job = (await one<{ id: string }>(`insert into inference_jobs (project_id, conversation_id, profile_id, status, request, request_sha256, expires_at, request_id, created_by)
      values ($1, $2, $3, 'queued', '{}', repeat('0', 64), now() + interval '10 minutes', $4, $5) returning id`, [state.project, conv, p, randomUUID(), u])).id;
    await q(`insert into allowance_reservations (job_id, period, amount_usd, status, request_id, created_by) values ($1, current_period(), 0, 'reserved', $2, $3)`, [job, randomUUID(), u]);

    const r = await end(u);
    expect(r).toMatchObject({ status: 200, body: { status: "ended", user_id: u, memberships_ended: 1, god_revoked: true, devices_revoked: 1, requests_ended: 1, keys_removed: 1 } });
    expect(await one(`select method, actor_id, subject_user, email, reason, decided_at is not null as at from installation_decisions where id = $1`, [r.body.decision_id]))
      .toMatchObject({ method: "admission-ended", actor_id: U.stephen, subject_user: u, reason: "Left the organization on 2026-11-26", at: true });
    expect(await footprint(u)).toMatchObject({ user: { admitted_at: null, admitted_by: null }, memberships: 0, god: 0, devices: 0, keys: 0 });
    expect(await one(`select revoked_by from god_holders where user_id = $1`, [u])).toEqual({ revoked_by: U.stephen });
    expect(await one(`select status, refusal_reason from inference_jobs where id = $1`, [job])).toEqual({ status: "refused", refusal_reason: "requester_not_member" });
    expect(await one(`select status from allowance_reservations where job_id = $1`, [job])).toEqual({ status: "released" });
    expect(await n(`provider_key_events where owner_user = $1 and event = 'removed' and cause = 'admission_ended' and actor_id = $2`, [u, U.stephen])).toBe(1);
    expect(await one(`select created_by from drafts where id = $1`, [draft])).toEqual({ created_by: u });   // attribution untouched (AC-03)
    // listed again among the people waiting; admitted again only by S's ordinary admit act
    expect(((await rpc("org_admin_view", [U.stephen])).pending as Array<{ user_id: string }>).map((x) => x.user_id)).toContain(u);
    await rpc("admit_user", [u, `person${seq}@example.test`, U.stephen, randomUUID()]);
    expect(await one(`select admitted_at is not null as a, admitted_by from users where id = $1`, [u])).toEqual({ a: true, admitted_by: U.stephen });
    expect(await n(`memberships where user_id = $1 and effective_to is null`, [u])).toBe(0);   // memberships are not restored by admission
  });
  it("refused for the organization owner: 403 god:not_owner, never set aside (DEC-370 B1; T-GOD02-04a review round 1, H3), changing nothing", async () => {
    as(U.stephen);
    const before = await footprint(U.stephen);
    expect(await end(U.stephen)).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "not_owner",
      message: "[god:not_owner] The organization owner's own admission is not ended, also not by a GOD act." } });
    expect(await footprint(U.stephen)).toEqual(before);
  });
  it.each([
    ["a current approver", "core:person_is_approver", async () => { const u = await person(); await q(`update approver_assignments set effective_to = now() where project_id = $1 and effective_to is null`, [state.project]);
      await q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, u, U.stephen]); return u; }],
    ["a current evidence reviewer", "core:person_is_evidence_reviewer", async () => { const u = await person();
      await q(`insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values ($1, $2, $3, $4)`, [state.project, u, U.stephen, randomUUID()]); return u; }],
  ])("refused for %s (%s), changing nothing", async (_, reason, make) => {
    as(U.stephen);
    const u = await make(); const before = await footprint(u);
    expect(await end(u)).toMatchObject({ status: 409, body: { status: "refused", reason } });
    expect(await footprint(u)).toEqual(before);
    // restore the seed's approver for the next case
    if (reason === "core:person_is_approver") {
      await q(`update approver_assignments set effective_to = now() where project_id = $1 and effective_to is null`, [state.project]);
      await q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, U.stephen, U.stephen]);
    }
    if (reason === "core:person_is_evidence_reviewer") await q(`update evidence_reviewer_designations set effective_to = now(), ended_by = $1 where user_id = $2 and effective_to is null`, [U.stephen, u]);
  });
  it("anyone but S is refused (403 core:not_owner) and nothing changes; a missing reason is 422; an unadmitted person is core:admission_not_current", async () => {
    as(U.stephen); const u = await person(); const before = await footprint(u);
    for (const who of [U.demo, u, U.pending]) { as(who); expect(await end(u)).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "core:not_owner", message: "[core:not_owner] Only the organization owner does this." } }); }
    as(U.stephen);
    for (const bad of ["", "  ", null, "x".repeat(1001)]) expect((await end(u, bad)).status).toBe(422);
    expect(await footprint(u)).toEqual(before);
    expect(await end(U.pending)).toMatchObject({ status: 409, body: { reason: "core:admission_not_current" } });
  });
});

describe("S removes one member's key (REQ-KEY-10, AC-74)", () => {
  it("recorded with the cause removed_by_s; anyone else is refused (not_owner, or core:not_admitted when not admitted) and nothing changes", async () => {
    as(U.stephen); const u = await person(), p = await cloud();
    await allow(p);
    await saveKey(transitionClient(), { profileId: p, ownerKind: "member", key: MKEY, actorId: u, requestId: randomUUID() });
    const del = () => res(MemberKey.DELETE(req("DELETE", { requestId: randomUUID() }), ctx({ profileId: p, userId: u })));
    // an actor not admitted answers core:not_admitted (0147, review round 1, M3); an admitted person not S keeps not_owner
    for (const who of [U.demo, u, U.pending]) { as(who); expect(await del()).toMatchObject({ status: 403, body: { reason: who === U.pending ? "core:not_admitted" : "core:not_key_owner" } }); }
    expect(await n(`provider_keys where owner_user = $1`, [u])).toBe(1);
    as(U.stephen);
    expect(await del()).toMatchObject({ status: 200, body: { status: "removed", state: "removed" } });
    expect(await n(`provider_key_events where owner_user = $1 and cause = 'removed_by_s' and actor_id = $2`, [u, U.stephen])).toBe(1);
    expect(await del()).toMatchObject({ status: 200, body: { status: "none" } });
  });
});
