// T-DAY01-05 deciding evidence, plan §6 row 78's setting part (spec REQ-DAY-05, AC-78; ADR-012 point 2; migration 0137): a person
// turns only their own email notices off and on through PUT /api/v1/me/notices; the route takes no person identifier, and another
// person's setting is unchanged by every request; My work shows the setting, and says email is not set up while the mail settings are
// not verified. Real route on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { boot, as, state, serverMock, req, res } from "./_harness";
import { U } from "../db";
// the harness answers a set-returning function with its first row; My work's project list (my_projects) reads as none here
vi.mock("@/db/server", () => {
  const m = serverMock();
  return { ...m, transitionClient: () => {
    const c = m.transitionClient();
    return { ...c, rpc: (fn: string, args: Record<string, unknown>) => (fn === "my_projects" ? Promise.resolve({ data: [], error: null }) : c.rpc(fn, args)) };
  } };
});
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import * as Notices from "@/app/api/v1/me/notices/route";
import Home from "@/app/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const setting = async (user: string) => (await q<{ on: boolean }>(`select email_on as on from person_notice_settings where user_id = $1`, [user]))[0]?.on ?? null;
const put = (body: unknown) => res(Notices.PUT(req("PUT", body)));

beforeAll(boot);

describe("PUT /api/v1/me/notices (REQ-DAY-05, AC-78)", () => {
  it("the route has no person segment and declares PUT only", () => {
    const dir = "src/app/api/v1/me/notices";
    expect(readdirSync(dir)).toEqual(["route.ts"]);
    expect(existsSync("src/app/api/v1/me/[userId]")).toBe(false);
    expect(Object.keys(Notices).sort()).toEqual(["PUT"]);
  });
  it("on by default; the person turns their own off and on; unchanged writes nothing new", async () => {
    as(U.stephen);
    expect(await setting(U.stephen)).toBeNull();
    expect(await put({ on: false, requestId: randomUUID() })).toEqual({ status: 200, body: { status: "set", email_on: false } });
    expect(await setting(U.stephen)).toBe(false);
    expect((await put({ on: false, requestId: randomUUID() })).body).toEqual({ status: "unchanged", email_on: false });
    expect((await put({ on: true, requestId: randomUUID() })).body).toEqual({ status: "set", email_on: true });
    expect(await setting(U.stephen)).toBe(true);
  });
  it("a person identifier in the body is ignored: another person's setting is unchanged by every request", async () => {
    as(U.demo);
    await put({ on: false, requestId: randomUUID() });
    expect(await setting(U.demo)).toBe(false);
    as(U.stephen);
    for (const body of [{ userId: U.demo }, { user_id: U.demo }, { p_actor: U.demo }, { actorId: U.demo }, { person: U.demo }]) {
      for (const on of [true, false]) await put({ ...body, on, requestId: randomUUID() });
      expect(await setting(U.demo), JSON.stringify(body)).toBe(false);
    }
  });
  it("a retry of the same request id answers the same; signed out 401; not admitted 403; a non-boolean 422", async () => {
    as(U.outsider);
    const id = randomUUID();
    const first = await put({ on: false, requestId: id });
    expect(await put({ on: false, requestId: id })).toEqual(first);
    as(null);
    expect((await put({ on: false, requestId: randomUUID() })).status).toBe(401);
    as(U.pending);
    expect((await put({ on: false, requestId: randomUUID() })).status).toBe(403);
    expect(await setting(U.pending)).toBeNull();
    as(U.stephen);
    expect((await put({ on: "no", requestId: randomUUID() })).status).toBe(422);
    expect((await put({ on: false })).status).toBe(422);
  });
});

describe("My work shows the setting", () => {
  it("says email is not set up while the mail settings are not verified, with the control to turn it off or on", async () => {
    as(U.stephen);
    await put({ on: true, requestId: randomUUID() });
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toContain("Email notices");
    expect(html).toContain("Email is not set up for this organization.");
    expect(html).toMatch(/<button[^>]*>Turn email notices off<\/button>/);
  });
  it("once verified the sentence is gone; a person whose email is off sees the control to turn it on", async () => {
    await q(`select record_mail_verification('smtp.example.test', 587, 'notices', 'sdd@example.test', repeat('a', 64), repeat('b', 32), '{"N":1024,"r":8,"p":1,"keylen":32}')`);
    as(U.demo);
    const html = renderToStaticMarkup(await Home({}));
    expect(html).not.toContain("Email is not set up");
    expect(html).toContain("Email notices are off.");
    expect(html).toMatch(/<button[^>]*>Turn email notices on<\/button>/);
  });
  it("a person not admitted sees no setting", async () => {
    as(U.pending);
    expect(renderToStaticMarkup(await Home({}))).not.toContain("Email notices");
  });
});
