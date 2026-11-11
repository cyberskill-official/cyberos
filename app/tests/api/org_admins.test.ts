// REC-AUDIT-005 db-gates-1#11 (REQ-DIST-07 "later owners are appointed only through the GUI by S"; migration 0109): the only way
// to S was the first-owner step, which closes for good, so losing the one S left nobody to admit users, create projects or end a
// recovery window. S now appoints an admitted user as S and ends a current S's role; the last current S is never ended.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, req, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { POST as appoint } from "@/app/api/v1/admin/org-admins/appointments/route";
import { POST as end } from "@/app/api/v1/admin/org-admins/endings/route";
import AdminPage from "@/app/admin/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const rid = () => randomUUID();
const post = (fn: typeof appoint, userId: string) => res(fn(req("POST", { userId, requestId: rid() })));
const isS = async (u: string) => (await state.db!.query<{ r: boolean }>(`select is_org_admin($1) as r`, [u])).rows[0].r;
const current = async () => (await state.db!.query<{ n: number }>(`select count(*)::int as n from org_admins where effective_to is null`)).rows[0].n;
beforeAll(boot);

describe("S appoints and ends organization admins (db-gates-1#11)", () => {
  it("201 appointed · 200 unchanged · 403 non-S · 422 not admitted or bad body · 401 signed out", async () => {
    as(U.demo); expect((await post(appoint, U.demo)).status).toBe(403);
    as(null); expect((await post(appoint, U.demo)).status).toBe(401);
    as(U.stephen);
    expect((await post(appoint, "nope")).status).toBe(422);
    expect((await post(appoint, U.pending)).status).toBe(422);          // not admitted
    const a = await post(appoint, U.demo);
    expect(a.status).toBe(201); expect(a.body).toMatchObject({ status: "appointed", user_id: U.demo });
    expect(await isS(U.demo)).toBe(true);
    expect((await post(appoint, U.demo)).body.status).toBe("unchanged");
    expect(await current()).toBe(2);
  });

  it("a current S ends another's role; the last current S is never ended; one who is no longer S is refused", async () => {
    as(U.outsider); expect((await post(end, U.stephen)).status).toBe(403);
    as(U.demo);
    const e = await post(end, U.stephen);
    expect(e.status).toBe(200); expect(e.body).toMatchObject({ status: "ended", user_id: U.stephen });
    expect(await isS(U.stephen)).toBe(false);
    expect((await post(end, U.stephen)).body.status).toBe("unchanged");
    const last = await post(end, U.demo);
    expect(last.status).toBe(422); expect(last.body.message).toMatch(/last organization admin/);
    expect(await isS(U.demo)).toBe(true);
    as(U.stephen); expect((await post(appoint, U.stephen)).status).toBe(403);
    as(U.demo); expect((await post(appoint, U.stephen)).status).toBe(201);   // appointed again: a new range, the ended one kept
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from org_admins where user_id = $1`, [U.stephen])).rows[0].n).toBe(2);
  });

  it("one person holds at most one current S row, whatever the writer", async () => {
    await expect(state.db!.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.demo])).rejects.toThrow(/unique|duplicate/i);
  });

  it("the administration page offers both controls, and none to end the last S", async () => {
    as(U.stephen);
    let html = renderToStaticMarkup(await AdminPage());
    expect(html).toContain(`aria-label="End organization admin role: reviewer.synthetic@example.test"`);
    expect(html).toContain(`aria-label="Appoint as organization admin: outsider@example.test"`);
    as(U.demo); expect((await post(end, U.demo)).status).toBe(200);         // stephen is S again, so demo may go
    as(U.stephen); html = renderToStaticMarkup(await AdminPage());
    expect(html).toMatch(/<button aria-label="End organization admin role: approver\.synthetic@example\.test" disabled=""/);
  });
});
