// T-TEAM01-01 deciding evidence, plan §6 row TEAM-06's route part (spec REQ-TEAM-07, AC-TEAM-06 authority and history; ADR-013
// point 8; migration 0122): only S turns "Require full separation" on or off through PUT /api/v1/admin/separation; a member, an
// approver, a GOD holder and an unadmitted user are refused 403 with reason team:not_owner and nothing is written; it is off on a new
// installation with no history row; each change is one history row with actor and time; an unchanged value writes nothing.
// Real route on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock, req, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as Separation from "@/app/api/v1/admin/separation/route";
import { refusalSentence } from "@/ui/refusal";
import { TEAM_CODES } from "@/domain/team";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const count = async (sql: string, p: unknown[] = []) => (await q<{ n: number }>(`select count(*)::int as n from ${sql}`, p))[0].n;
const put = (body: unknown) => res(Separation.PUT(req("PUT", body)));
const view = async () => (await q<{ r: { required: boolean; history: Array<{ required: boolean; set_by: string; effective_from: string }> } }>(`select separation_view($1) as r`, [U.stephen]))[0].r;
let approver: string; let god: string;

beforeAll(async () => {
  await boot();
  approver = randomUUID(); god = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, 'approver2@example.test', now()), ($2, 'god@example.test', now())`, [approver, god]);
  const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Second', $1) returning id`, [U.stephen]))[0].id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [p, approver, U.stephen, randomUUID()]);
  await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [god, U.stephen]);
});

describe("Require full separation (REQ-TEAM-07, AC-TEAM-06)", () => {
  it("is off on a new installation, with no history row", async () => {
    expect(await count("separation_settings")).toBe(0);
    expect(await view()).toEqual({ required: false, history: [] });
  });
  it("a member, an approver, a GOD holder and an unadmitted user are refused not_owner, writing nothing", async () => {
    for (const who of [U.demo, approver, god, U.pending, U.outsider]) {
      as(who);
      for (const required of [true, false]) {
        const r = await put({ required, requestId: randomUUID() });
        expect([r.status, r.body.error, r.body.reason], who).toEqual([403, "FORBIDDEN", "team:not_owner"]);
        expect(r.body.message).toMatch(/^\[team:not_owner\] /);
        expect(refusalSentence({ ok: false, status: r.status, data: r.body })).toBe(`${TEAM_CODES.not_owner.sentence} ${TEAM_CODES.not_owner.clears}`);
      }
    }
    as(null);
    expect((await put({ required: true, requestId: randomUUID() })).status).toBe(401);
    expect(await count("separation_settings")).toBe(0);
    expect(await count("request_log where operation = 'set_full_separation'")).toBe(0);
  });
  it("S turns it on and off: each change one history row with actor and time; an unchanged value writes nothing", async () => {
    as(U.stephen);
    const on = await put({ required: true, requestId: randomUUID() });
    expect([on.status, on.body.status, on.body.required]).toEqual([200, "set", true]);
    expect(on.body.reason).toBeUndefined();
    const again = await put({ required: true, requestId: randomUUID() });
    expect([again.status, again.body]).toEqual([200, { status: "unchanged", required: true }]);
    expect(await count("separation_settings")).toBe(1);
    expect(await count("request_log where operation = 'set_full_separation'")).toBe(1);
    const offId = randomUUID();
    const off = await put({ required: false, requestId: offId });
    expect([off.body.status, off.body.required]).toEqual(["set", false]);
    expect((await put({ required: false, requestId: offId })).body).toEqual(off.body);   // a replay answers the same, writing nothing
    expect((await put({ required: false, requestId: randomUUID() })).body.status).toBe("unchanged");
    const rows = await q<{ required: boolean; set_by: string; at: boolean }>(`select required, set_by, effective_from is not null as at from separation_settings order by effective_from`);
    expect(rows).toEqual([{ required: true, set_by: U.stephen, at: true }, { required: false, set_by: U.stephen, at: true }]);
    const v = await view();
    expect([v.required, v.history.map((h) => [h.required, h.set_by])]).toEqual([false, [[false, "approver.synthetic@example.test"], [true, "approver.synthetic@example.test"]]]);
  });
  it("the history is append-only: no update, delete or truncate, even by the table's owner", async () => {
    await expect(q(`update separation_settings set required = true`)).rejects.toThrow();
    await expect(q(`delete from separation_settings`)).rejects.toThrow();
    await expect(q(`truncate separation_settings`)).rejects.toThrow();
    expect(await count("separation_settings")).toBe(2);
  });
  it("a body without a boolean is refused 422; only S reads the setting's view", async () => {
    as(U.stephen);
    expect((await put({ required: "yes", requestId: randomUUID() })).status).toBe(422);
    await expect(q(`select separation_view($1)`, [U.demo])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("no client role holds a privilege on the table or the new functions; row-level security is on with no policy", async () => {
    for (const role of ["anon", "authenticated"]) {
      expect((await q<{ ok: boolean }>(`select has_table_privilege($1, 'public.separation_settings', 'select') as ok`, [role]))[0].ok).toBe(false);
      for (const fn of ["team_case(uuid)", "project_team_case(uuid)", "team_case_of(uuid[])", "set_full_separation(boolean, uuid, uuid, text)", "separation_view(uuid)"])
        expect((await q<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`]))[0].ok, `${role} ${fn}`).toBe(false);
    }
    expect((await q<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where oid = 'public.separation_settings'::regclass`))[0].rls).toBe(true);
    // no permissive policy, so no read path; the module guard's restrictive one (0144) narrows reads and grants none
    expect(await count(`pg_policies where tablename = 'separation_settings' and permissive = 'PERMISSIVE'`)).toBe(0);
  });
});
