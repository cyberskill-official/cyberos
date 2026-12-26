// T-OWNER01-02 deciding evidence, route part (REQ-DIST-15, AC-65; plan section 6 row 65; migration 0111). POST
// /api/v1/admin/owner/recovery/cancel runs the real route against PGlite with the real migrations: the current S cancels the pending
// owner recovery, recorded as a decision with the actor and the time; a cancel by anyone else is refused (403) and changes nothing,
// and with nothing pending the route answers 409 with the state as its reason. The administration screen's read shows S the pending
// owner recovery with its expiry and nobody else. No route of the application starts an owner recovery: only the operator's
// installer command calls start_owner_recovery (the source is searched). The lock-out drill (T-GOD03-08): a holder's GOD act cancels
// no pending owner recovery through the cancel route or the routes of a GOD act, whatever code it names.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { boot, as, ctx, req, res, state, serverMock } from "./_harness";
import { AUTH_STAND_IN, U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as cancel } from "@/app/api/v1/admin/owner/recovery/cancel/route";
import { POST as proposeRoute } from "@/app/api/v1/god/acts/route";
import { POST as approvalRoute } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { GET as subjectRoute } from "@/app/api/v1/god/subjects/[kind]/[id]/route";
import { GOD_NEVER_SET_ASIDE, godRuleCodes } from "@/domain/god";
import { OWNER_ACTS_OUTSIDE_RULE } from "@/domain/channels";
import { OWNER_RECOVERY_CANCEL_REFUSALS, OWNER_RECOVERY_DAYS } from "@/domain/membership";

const rid = () => randomUUID();
const q = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => state.db!.query<T>(sql, params);
const NAMED = `named.${randomUUID().slice(0, 8)}@first-owner.example.test`;
const start = async (email = NAMED) => (await q<{ r: Record<string, string> }>(`select start_owner_recovery($1, 'Pat Operator', 'The owner left', $2) as r`, [email, rid()])).rows[0].r;
const view = async (actor: string) => (await q<{ r: Record<string, unknown> }>(`select owner_recovery_view($1) as r`, [actor])).rows[0].r;
/** Every row a cancel may write or must leave alone. */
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
const post = (body: unknown) => res(cancel(req("POST", body)));

// Stephen is S; demo is an admitted member. PGlite: the auth stand-in, which start_owner_recovery reads for the owner's auth email
beforeAll(async () => {
  await boot();
  if (!process.env.STAGING_DATABASE_URL) await state.db!.exec(AUTH_STAND_IN);
  // Stephen is the first owner. The GOD record keeps its entries from run to run on a real database, so without this decision an
  // earlier GOD act on an owner row (tests/api/owner_handover.test.ts) says that he got the role by a GOD act
  await q(`insert into installation_decisions (method, actor_id, email, request_id) select 'first-owner', id, email, $2 from users where id = $1`, [U.stephen, rid()]);
});
/** The decision id of the owner recovery the screen shows S now. */
const shown = async () => String((await view(U.stephen)).decision_id);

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

describe("AC-65 the cancel route", () => {
  it("refused and nothing changed: signed out, a bad body, anyone but the current S", async () => {
    const before = await world();
    as(null); expect((await post({ decisionId: rid(), requestId: rid() })).status).toBe(401);
    as(U.stephen); expect((await post({ decisionId: await shown(), requestId: "nope" })).status).toBe(422);
    expect((await post({ requestId: rid() })).status).toBe(422);   // which owner recovery is meant is required
    const decisionId = await shown();
    for (const who of [U.demo, U.pending, U.outsider]) {
      as(who);
      const r = await post({ decisionId, requestId: rid() });
      // the cancel's own code, which no GOD act sets aside (DEC-429; T-GOD03-01)
      expect(r, who).toEqual({ status: 403, body: { error: "FORBIDDEN", reason: "god:recovery_cancel_not_owner", message: "[god:recovery_cancel_not_owner] Only the organization owner who did not get the role by a GOD act cancels a pending owner recovery, also not by a GOD act." } });
    }
    expect(await world()).toEqual(before);
  });

  it("the current S cancels it: recorded as a decision with actor and time, nothing pending after; a retry replays; then 409 none", async () => {
    as(U.stephen);
    const before = await world();
    const requestId = rid(); const decisionId = await shown();
    const r = await post({ decisionId, requestId });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "cancelled", method: "owner-recovery-cancelled" });
    const after = await world();
    const added = after.decisions.filter((d) => !before.decisions.some((b) => b.id === d.id));
    expect(added).toEqual([expect.objectContaining({ id: r.body.decision_id, method: "owner-recovery-cancelled", actor_id: U.stephen, email: NAMED, request_id: requestId })]);
    expect(new Date(String(added[0].decided_at instanceof Date ? added[0].decided_at.toISOString() : added[0].decided_at)).toISOString()).toBe(new Date(r.body.decided_at).toISOString());
    expect(after.settings[0]).toMatchObject({ owner_recovery_email: null, owner_recovery_started_at: null, owner_recovery_decision_id: null });
    for (const k of ["owners", "users", "memberships", "god"] as const) expect(after[k], k).toEqual(before[k]);
    expect(await view(U.stephen)).toEqual({ pending: false });
    expect(await post({ decisionId, requestId })).toEqual(r);
    expect(await post({ decisionId, requestId: rid() })).toEqual({ status: 409, body: { error: "CONFLICT", reason: "core:record_missing", message: OWNER_RECOVERY_CANCEL_REFUSALS["core:record_missing"] } });
    expect(await world()).toEqual(after);
  });

  it("the one shown was replaced by the operator meanwhile: 409 replaced, in plain words, nothing cancelled; the one pending now is cancelled when named", async () => {
    as(U.stephen);
    await start(); const seen = await shown();
    const now = await start(`other.${randomUUID().slice(0, 8)}@first-owner.example.test`);
    const before = await world();
    const r = await post({ decisionId: seen, requestId: rid() });
    expect(r).toEqual({ status: 409, body: { error: "CONFLICT", reason: "core:recovery_replaced", message: OWNER_RECOVERY_CANCEL_REFUSALS["core:recovery_replaced"] } });
    expect(r.body.message).toMatch(/^The operator replaced that owner recovery with a new one/);
    expect(await world()).toEqual(before);
    expect(await shown()).toBe(now.decision_id);
    expect((await post({ decisionId: now.decision_id, requestId: rid() })).status).toBe(200);
  });

  it("a lapsed one: 409 lapsed, nothing changed", async () => {
    await start();
    await q(`update installation_settings set owner_recovery_started_at = owner_recovery_started_at - interval '${OWNER_RECOVERY_DAYS} days'`);
    as(U.stephen);
    const before = await world();
    expect(await post({ decisionId: rid(), requestId: rid() })).toEqual({ status: 409, body: { error: "CONFLICT", reason: "core:recovery_lapsed", message: OWNER_RECOVERY_CANCEL_REFUSALS["core:recovery_lapsed"] } });
    expect(await world()).toEqual(before);
  });
});

describe("AC-65 no route of the GUI or API starts an owner recovery", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
  const SRC = join(__dirname, "..", "..", "src");
  it("nothing in the application calls start_owner_recovery; the only routes that touch an owner recovery are the cancel and the sign-in callback", () => {
    const all = files(SRC);
    expect(all.length).toBeGreaterThan(50);
    // one file names it and calls nothing: the declaration of the acts outside the browser-only rule (OWNER_ACTS_OUTSIDE_RULE, T-CH01-07)
    expect(all.filter((f) => /start_owner_recovery/.test(readFileSync(f, "utf8"))).map((f) => f.slice(SRC.length + 1))).toEqual([join("domain", "channels.ts")]);
    expect(readFileSync(join(SRC, "domain", "channels.ts"), "utf8").split("\n").filter((l) => l.includes("start_owner_recovery")))
      .toEqual([`  start_owner_recovery: "${OWNER_ACTS_OUTSIDE_RULE.start_owner_recovery}",`]);
    const routes = all.filter((f) => /route\.tsx?$/.test(f)).filter((f) => /owner_recovery|OwnerRecovery|recoverOwner/.test(readFileSync(f, "utf8")));
    expect(routes.map((f) => f.slice(SRC.length + 1)).sort()).toEqual([join("app", "api", "v1", "admin", "owner", "recovery", "cancel", "route.ts"), join("app", "auth", "callback", "route.ts")]);
    // the callback only uses one: recover_owner moves the role to the person a pending owner recovery already names
    expect(readFileSync(join(SRC, "app", "auth", "callback", "route.ts"), "utf8")).not.toMatch(/start_owner_recovery|cancel_owner_recovery|cancelOwnerRecovery/);
  });
  it("a request to the cancel route with an email or an operator starts nothing", async () => {
    as(U.stephen);
    const before = await world();
    const r = await post({ decisionId: rid(), requestId: rid(), email: `someone.${randomUUID().slice(0, 8)}@first-owner.example.test`, operator: "Op", reason: "x" });
    expect(r.status).toBe(409);
    expect(await world()).toEqual(before);
  });
});

// T-GOD03-08, the lock-out drill's direct requests (AC-65, AC-GOD-06; DEC-429): a holder who is not S cannot cancel a pending owner
// recovery through any route, whatever code an act names. PGlite only, as tests/api/god_acts.test.ts: this case grants GOD to a
// seeded member, and on the staging branch that grant stays after the run.
describe.skipIf(!!process.env.STAGING_DATABASE_URL)("AC-65 the lock-out drill: no holder's GOD act cancels a pending owner recovery (T-GOD03-08)", () => {
  const acts = (path: string, body: unknown) => new Request(`http://test.local/api/v1/god/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const REFUSED = { error: "FORBIDDEN", reason: "god:recovery_cancel_not_owner", message: "[god:recovery_cancel_not_owner] Only the organization owner who did not get the role by a GOD act cancels a pending owner recovery, also not by a GOD act." };
  it("the cancel route refuses the holder; the act route refuses an act of the cancel, and an act that clears the pending recovery is refused when approved", async () => {
    await q(`select grant_god($1, $2, $3)`, [U.demo, U.stephen, rid()]);
    const started = await start();
    const before = await world();
    as(U.demo);
    expect(await post({ decisionId: started.decision_id, requestId: rid() })).toEqual({ status: 403, body: REFUSED });
    const settable = Object.keys(godRuleCodes()).filter((c) => !(GOD_NEVER_SET_ASIDE as readonly string[]).includes(c));
    // the settings row is a row of who is S, so each act names god:not_owner too (0187, the review of fc59262e5, H-2). The change ends a
    // pending recovery, so it names the session-only rule too (revision v0.47)
    for (const ruleCodes of [["core:record_immutable", "god:not_owner", "channel:approval_needs_session"], settable]) {
      const label = ruleCodes === settable ? "every settable code" : ruleCodes.join();
      // the cancel is no operation of an act: 422, and no act is written
      const p = await res(proposeRoute(acts("acts", { operation: "cancel_owner_recovery", ruleCodes, subjectKind: "installation",
        subjectId: "00000000-0000-0000-0000-000000000000", subjectSha256: "0".repeat(64), args: { p_decision_id: started.decision_id }, requestId: rid() })));
      expect(p.status, label).toBe(422);
      expect(p.body.message, label).toContain("the operation cancel_owner_recovery is not one a GOD act runs");
      // a GOD change that clears the pending recovery's columns is proposed, and its approval is refused with the cancel's code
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
