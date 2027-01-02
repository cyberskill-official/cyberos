// T-OWNER01-02 deciding evidence, application part (REQ-DIST-15, AC-65; plan section 6 row 65; migrations 0111 and owner_access). The administration screen's read
// shows S the pending owner recovery with its expiry, and nobody else. No route of the application starts or stops an owner recovery: only the operator's
// installer commands call start_owner_recovery and stop_owner_recovery (the source is searched). The lock-out drill (T-GOD03-08): a holder's GOD act does not
// change a pending owner recovery through the routes of a GOD act, whatever code it names.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { AUTH_STAND_IN, U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as proposeRoute } from "@/app/api/v1/god/acts/route";
import { POST as approvalRoute } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { GET as subjectRoute } from "@/app/api/v1/god/subjects/[kind]/[id]/route";
import { GOD_NEVER_SET_ASIDE, godRuleCodes } from "@/domain/god";
import { OWNER_RECOVERY_DAYS } from "@/domain/membership";

const rid = () => randomUUID();
const q = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => state.db!.query<T>(sql, params);
const NAMED = `named.${randomUUID().slice(0, 8)}@first-owner.example.test`;
const start = async (email = NAMED) => (await q<{ r: Record<string, string> }>(`select start_owner_recovery($1, 'Pat Operator', 'The owner left', $2) as r`, [email, rid()])).rows[0].r;
const view = async (actor: string) => (await q<{ r: Record<string, unknown> }>(`select owner_recovery_view($1) as r`, [actor])).rows[0].r;
/** Every row that an owner recovery concerns. */
async function world() {
  const all = async (sql: string) => (await q(sql)).rows;
  return {
    owners: await all(`select * from org_admins order by effective_from, id`),
    decisions: await all(`select * from installation_decisions order by decided_at, id`),
    settings: await all(`select * from installation_settings`),
    users: await all(`select id, email, admitted_at, admitted_by from users order by id`),
    memberships: await all(`select * from memberships order by id`),
    god: await all(`select * from god_holders order by id`),
  };
}

// Stephen is S; demo is an admitted member. PGlite: the auth stand-in, which start_owner_recovery reads for the owner's auth email
beforeAll(async () => {
  await boot();
  if (!process.env.STAGING_DATABASE_URL) await state.db!.exec(AUTH_STAND_IN);
  // Stephen is the first owner. The GOD record keeps its entries from run to run on a real database, so without this decision an
  // earlier GOD act on an owner row (tests/api/owner_handover.test.ts) says that he got the role by a GOD act
  await q(`insert into installation_decisions (method, actor_id, email, request_id) select 'first-owner', id, email, $2 from users where id = $1`, [U.stephen, rid()]);
});
describe("AC-65 the administration screen's read of the pending owner recovery", () => {
  it("shows S the pending owner recovery with its decision, email, start and expiry, and the operator and reason recorded; refuses anyone else", async () => {
    expect(await view(U.stephen)).toEqual({ pending: false });
    const r = await start();
    expect(await view(U.stephen)).toEqual({ pending: true, decision_id: r.decision_id, email: NAMED, started_at: r.started_at, expires_at: r.expires_at,
      operator: "Pat Operator", reason: "The owner left" });
    expect(new Date(r.expires_at).getTime() - new Date(r.started_at).getTime()).toBe(OWNER_RECOVERY_DAYS * 86_400_000);
    for (const who of [U.demo, U.pending, randomUUID()]) await expect(view(who)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("AC-65 no route of the GUI or API starts or stops an owner recovery", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
  const SRC = join(__dirname, "..", "..", "src");
  it("nothing in the application calls start_owner_recovery or stop_owner_recovery; the only route that touches an owner recovery is the sign-in callback", () => {
    const all = files(SRC);
    expect(all.length).toBeGreaterThan(50);
    expect(all.filter((f) => /start_owner_recovery|stop_owner_recovery/.test(readFileSync(f, "utf8")))).toEqual([]);
    const routes = all.filter((f) => /route\.tsx?$/.test(f)).filter((f) => /owner_recovery|OwnerRecovery|recoverOwner/.test(readFileSync(f, "utf8")));
    expect(routes.map((f) => f.slice(SRC.length + 1)).sort()).toEqual([join("app", "auth", "callback", "route.ts")]);
    // the callback only uses one: recover_owner moves the role to the person a pending owner recovery already names
    expect(readFileSync(join(SRC, "app", "auth", "callback", "route.ts"), "utf8")).not.toMatch(/(start|stop|cancel)_owner_recovery/);
  });
});

// T-GOD03-08, the lock-out drill's direct requests (AC-65, AC-GOD-06; DEC-429): a holder who is not S cannot end a pending owner
// recovery through any route, whatever code an act names. PGlite only, as tests/api/god_acts.test.ts: this case grants GOD to a
// seeded member, and on the staging branch that grant stays after the run.
describe.skipIf(!!process.env.STAGING_DATABASE_URL)("AC-65 the lock-out drill: no holder's GOD act ends a pending owner recovery (T-GOD03-08)", () => {
  const acts = (path: string, body: unknown) => new Request(`http://test.local/api/v1/god/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  it("the act route refuses an act that stops it, and an act that clears the pending recovery is refused when approved", async () => {
    await q(`select grant_god($1, $2, $3)`, [U.demo, U.stephen, rid()]);
    const started = await start();
    const before = await world();
    as(U.demo);
    const settable = Object.keys(godRuleCodes()).filter((c) => !(GOD_NEVER_SET_ASIDE as readonly string[]).includes(c));
    // the settings row is a row of who is S, so each act names god:not_owner too (0187, the review of fc59262e5, H-2). The change ends a
    // pending recovery, so it names the session-only rule too (revision v0.47)
    for (const ruleCodes of [["core:record_immutable", "god:not_owner", "channel:approval_needs_session"], settable]) {
      const label = ruleCodes === settable ? "every settable code" : ruleCodes.join();
      // a stop is no operation of an act: 422, and no act is written
      const p = await res(proposeRoute(acts("acts", { operation: "stop_owner_recovery", ruleCodes, subjectKind: "installation",
        subjectId: "00000000-0000-0000-0000-000000000000", subjectSha256: "0".repeat(64), args: { p_operator: "Op", p_reason: "r" }, requestId: rid() })));
      expect(p.status, label).toBe(422);
      expect(p.body.message, label).toContain("the operation stop_owner_recovery is not one a GOD act runs");
      // a GOD change that clears the pending recovery's columns is proposed, and its approval is refused with the code of a pending recovery
      const subjectSha256 = (await res(subjectRoute(new Request("http://test.local/api/v1/god/subjects/installation_settings/1"), ctx({ kind: "installation_settings", id: "1" })))).body.subject_sha256;
      const change = await res(proposeRoute(acts("acts", { operation: "god_change", ruleCodes, subjectKind: "installation_settings", subjectId: "1", subjectSha256,
        args: { p_fields: { owner_recovery_email: null, owner_recovery_started_at: null, owner_recovery_decision_id: null } }, requestId: rid() })));
      expect(change.status, label).toBe(201);
      const approved = await res(approvalRoute(acts(`acts/${change.body.act_id}/approval`, { statementSha256: change.body.statement_sha256, requestId: rid() }), ctx({ actId: change.body.act_id })));
      expect(approved, label).toEqual({ status: 403, body: { error: "FORBIDDEN", reason: "god:recovery_cancel_not_owner", message: expect.stringMatching(/^\[god:recovery_cancel_not_owner\] /) } });
    }
    expect(await world()).toEqual(before);
    as(U.stephen);
    expect(await view(U.stephen)).toMatchObject({ pending: true, decision_id: started.decision_id });
  });
});
