// T-MOD01-02 deciding evidence, plan §6 row MOD-02's route part (spec REQ-MOD-03, AC-MOD-02; ADR-014 point 2; migration 0143):
// only S switches a module through PUT /api/v1/admin/modules/:module; a member, an approver, a GOD holder who is not S and an
// unadmitted user are refused 403 with reason module:not_owner, its code in the message, and nothing is stored; signed out is 401. Each
// change is one history row with actor and time; the answer names the state the server holds after the call; an unchanged state
// answers unchanged and writes nothing; a replay answers the same. The core and an undeclared id are 404; a state other than on or
// off is 422. Real route on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock, req, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as Modules from "@/app/api/v1/admin/modules/[module]/route";
import { MODULE_CODE_TEXT } from "@/domain/modules";
import { TEAM_CODES } from "@/domain/team";
import { refusalDetail, refusalSentence } from "@/ui/refusal";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const count = async (sql: string, p: unknown[] = []) => (await q<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n;
const put = (module: string, body: unknown) => res(Modules.PUT(req("PUT", body), { params: Promise.resolve({ module }) }));
const stateOf = async (m: string) => (await q<{ s: string }>(`select module_state($1) as s`, [m]))[0].s;
let approver: string; let god: string;

beforeAll(async () => {
  await boot();
  approver = randomUUID(); god = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, 'approver4@example.test', now()), ($2, 'god4@example.test', now())`, [approver, god]);
  const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Second', $1) returning id`, [U.stephen]))[0].id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [p, approver, U.stephen, randomUUID()]);
  await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [god, U.stephen]);
});

describe("PUT /api/v1/admin/modules/:module (REQ-MOD-03, AC-MOD-02)", () => {
  it("a fresh installation reads sdd on and evolve off, with no history row", async () => {
    expect(await count("module_switches")).toBe(0);
    expect([await stateOf("sdd"), await stateOf("evolve")]).toEqual(["on", "off"]);
  });
  it("a member, an approver, a GOD holder who is not S and an unadmitted user are refused not_owner, storing nothing", async () => {
    for (const who of [U.demo, approver, god, U.pending, U.outsider]) {
      as(who);
      for (const [m, s] of [["sdd", "off"], ["evolve", "on"]]) {
        const r = await put(m, { state: s, requestId: randomUUID() });
        expect([r.status, r.body.error, r.body.reason], `${who} ${m}`).toEqual([403, "FORBIDDEN", "module:not_owner"]);
        expect(r.body.message).toMatch(/^\[module:not_owner\] /);
        const shown = { ok: false, status: r.status, data: r.body };
        // the module's sentence, never the team setting's of the same code name; the code stays in the detail (DEC-248 clause 4)
        expect(refusalSentence(shown)).toBe(`${MODULE_CODE_TEXT.not_owner.sentence} ${MODULE_CODE_TEXT.not_owner.clears}`);
        expect(refusalSentence(shown)).not.toContain(TEAM_CODES.not_owner.sentence);
        expect(refusalDetail(shown)).toContain("[module:not_owner]");
      }
    }
    as(null);
    expect((await put("sdd", { state: "off", requestId: randomUUID() })).status).toBe(401);
    expect(await count("module_switches")).toBe(0);
    expect(await count("request_log where operation = 'set_module_state'")).toBe(0);
    expect([await stateOf("sdd"), await stateOf("evolve")]).toEqual(["on", "off"]);
  });
  it("S switches: the answer names the state the server holds; each change one history row with actor and time; unchanged writes nothing", async () => {
    as(U.stephen);
    const off = await put("sdd", { state: "off", requestId: randomUUID() });
    expect([off.status, off.body.status, off.body.module, off.body.state]).toEqual([200, "set", "sdd", "off"]);
    expect(off.body.reason).toBeUndefined();
    expect(await stateOf("sdd")).toBe("off");
    const again = await put("sdd", { state: "off", requestId: randomUUID() });
    expect([again.status, again.body]).toEqual([200, { status: "unchanged", module: "sdd", state: "off" }]);
    expect((await put("evolve", { state: "off", requestId: randomUUID() })).body).toEqual({ status: "unchanged", module: "evolve", state: "off" });
    expect(await count("module_switches")).toBe(1);
    const onId = randomUUID();
    const on = await put("sdd", { state: "on", requestId: onId });
    expect([on.body.status, on.body.state]).toEqual(["set", "on"]);
    expect((await put("sdd", { state: "on", requestId: onId })).body).toEqual(on.body);   // a replay answers the same, writing nothing
    const rows = await q<{ module: string; state: string; set_by: string; at: boolean }>(`select module, state, set_by, set_at is not null as at from module_switches order by set_at`);
    expect(rows).toEqual([{ module: "sdd", state: "off", set_by: U.stephen, at: true }, { module: "sdd", state: "on", set_by: U.stephen, at: true }]);
    expect(await count("request_log where operation = 'set_module_state' and actor_id = $1", [U.stephen])).toBe(2);
  });
  it("the core and an undeclared module are 404; a state other than on or off and a missing request id are 422, storing nothing", async () => {
    as(U.stephen);
    const n = await count("module_switches");
    for (const m of ["core", "rehearsal"]) expect((await put(m, { state: "on", requestId: randomUUID() })).status, m).toBe(404);
    for (const s of ["ON", true, null, "paused"]) expect((await put("sdd", { state: s, requestId: randomUUID() })).status, String(s)).toBe(422);
    expect((await put("sdd", { state: "off" })).status).toBe(422);
    expect(await count("module_switches")).toBe(n);
  });
});
