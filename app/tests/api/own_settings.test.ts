// T-STATE02-05 deciding evidence (revision v0.26.8, R10; spec REQ-MOD-02, REQ-MOD-09, REQ-DAY-05, REQ-KEY-03, REQ-GOD-05; AC-100;
// REC-AUDIT-006 C-10). While SDD is off, a member removes their own provider key and turns their own email notices off. Each act has
// its own core route, and My account shows a control for each. The other SDD operations stay refused. Neither route touches another
// person's key or setting. With SDD on, My account shows neither control. The tests use the real routes, the real page and the real
// functions on PGlite. Each call of the server runs as service_role, so the record-kind trigger decides as for a request.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock, req, res } from "./_harness";
import { asRole, entitleModules, U } from "../db";
/** The functions whose call fails, as an outage of the database answers it. */
const failing = vi.hoisted(() => new Set<string>());
vi.mock("@/db/server", () => {
  const real = serverMock();
  return { ...real, transitionClient: () => new Proxy(real.transitionClient(), { get: (c, prop, self) => prop !== "rpc" ? Reflect.get(c, prop, self)
    : (fn: string, args: Record<string, unknown>) => failing.has(fn) ? Promise.resolve({ data: null, error: { message: "database error: boom" } }) : c.rpc(fn, args) }) };
});
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import * as Keys from "@/app/api/v1/keys/route";
import * as OwnKeys from "@/app/api/v1/account/keys/route";
import * as NoticesOff from "@/app/api/v1/account/notices-off/route";
import * as Notices from "@/app/api/v1/me/notices/route";
import AccountPage from "@/app/account/page";
import { MODULES, moduleOf, moduleOffMessage, moduleUnreadStatement } from "@/domain/modules";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 3).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const KEY = "sk-test-" + "x".repeat(40);
const OFF_BODY = { error: "UNPROCESSABLE", message: moduleOffMessage(MODULES.find((m) => m.id === "sdd")!), reason: "module:module_off", module: "sdd", state: "off" };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const setSdd = (s: "on" | "off") => q(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
const URLS = { keys: "http://test.local/api/v1/keys", ownKeys: "http://test.local/api/v1/account/keys", off: "http://test.local/api/v1/account/notices-off", me: "http://test.local/api/v1/me/notices" };
const removeOwn = (body: unknown, url = URLS.ownKeys) => res(OwnKeys.DELETE(req("DELETE", body, url)));
const noticesOff = (body: unknown) => res(NoticesOff.POST(req("POST", body, URLS.off)));
const setting = async (u: string) => (await q<{ on: boolean }>(`select email_on as on from person_notice_settings where user_id = $1`, [u]))[0]?.on ?? null;
const owners = async (p: string) => (await q<{ u: string }>(`select owner_user as u from provider_keys where profile_id = $1`, [p])).map((r) => r.u).sort();
const page = async () => renderToStaticMarkup(await AccountPage());

/** A cloud profile that allows member keys, with a saved key of each person given. SDD is on while the keys are saved. */
async function profileWithKeys(...people: string[]): Promise<{ id: string; name: string }> {
  const name = `own-${randomUUID()}`;
  const [{ id }] = await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`, [name]);
  await q(`select set_member_keys($1, true, encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'), $2, gen_random_uuid())`, [id, U.stephen]);
  for (const u of people) { as(u); expect((await res(Keys.POST(req("POST", { profileId: id, key: KEY, requestId: randomUUID() }, URLS.keys)))).status).toBe(200); }
  return { id, name };
}
/** Runs with SDD off, and switches it on again. */
async function whileOff(fn: () => Promise<void>) { await setSdd("off"); try { await fn(); } finally { await setSdd("on"); } }

beforeAll(async () => { await boot(); Object.assign(process.env, KEK); });
afterAll(() => { for (const k of Object.keys(KEK)) delete process.env[k]; });

describe("while SDD is off (AC-100)", () => {
  it("a member removes their own key through the core's route; SDD's own route stays refused; another person's key stays", async () => {
    const p = await profileWithKeys(U.demo, U.stephen);
    await whileOff(async () => {
      as(U.demo);
      expect(await res(Keys.DELETE(req("DELETE", { profileId: p.id, requestId: randomUUID() }, URLS.keys)))).toEqual({ status: 422, body: OFF_BODY });
      expect(await owners(p.id)).toEqual([U.demo, U.stephen].sort());
      const id = randomUUID();
      // no field of the body names another person: the owner is the signed-in person
      const body = { profileId: p.id, requestId: id, ownerUser: U.stephen, ownerKind: "organization", cause: "removed_by_s" };
      const first = await removeOwn(body);
      expect(first).toMatchObject({ status: 200, body: { status: "removed", state: "removed" } });
      expect(await owners(p.id)).toEqual([U.stephen]);
      expect(await removeOwn(body)).toEqual(first);   // the same request again gets the first answer
      expect(await removeOwn({ profileId: p.id, requestId: randomUUID() })).toMatchObject({ status: 200, body: { status: "none" } });
      expect(await q(`select event, cause, actor_id from provider_key_events where profile_id = $1 and owner_user = $2 and event = 'removed'`, [p.id, U.demo]))
        .toEqual([{ event: "removed", cause: "removed_by_owner", actor_id: U.demo }]);
    });
  });
  it("a member turns their own notices off through the core's route; SDD's own route stays refused, for off too", async () => {
    await whileOff(async () => {
      as(U.demo);
      for (const on of [true, false]) expect(await res(Notices.PUT(req("PUT", { on, requestId: randomUUID() }, URLS.me)))).toEqual({ status: 422, body: OFF_BODY });
      expect(await setting(U.demo)).toBeNull();
      const id = randomUUID();
      // neither a value nor a person of the body counts
      const body = { requestId: id, on: true, userId: U.stephen, actorId: U.stephen, p_actor: U.stephen };
      const first = await noticesOff(body);
      expect(first).toEqual({ status: 200, body: { status: "set", email_on: false } });
      expect(await setting(U.demo)).toBe(false);
      expect(await setting(U.stephen)).toBeNull();
      expect(await noticesOff(body)).toEqual(first);
      expect(await noticesOff({ requestId: randomUUID() })).toEqual({ status: 200, body: { status: "unchanged", email_on: false } });
      expect(await q(`select user_id, request_id from person_notice_settings`)).toEqual([{ user_id: U.demo, request_id: id }]);
    });
  });
  it("SDD not entitled: a member turns their own notices off in the same way (the audit of SDD-ENT-01, EN-3)", async () => {
    await q("begin");
    try {
      await q(`delete from person_notice_settings`);
      await entitleModules(state.db!, ["evolve"]);
      expect((await q(`select state, entitlement from module_status('sdd')`))[0]).toEqual({ state: "off", entitlement: "not_named" });
      as(U.demo);
      expect(await res(Notices.PUT(req("PUT", { on: false, requestId: randomUUID() }, URLS.me)))).toMatchObject({ status: 422, body: { reason: "entitlement:entitlement_missing" } });
      expect(await noticesOff({ requestId: randomUUID() })).toEqual({ status: 200, body: { status: "set", email_on: false } });
      expect(await setting(U.demo)).toBe(false);
    } finally { await q("rollback"); }
  });
  it("signed out: 401; not admitted: 403 core:not_admitted; a missing id: 422; a query string on the key route: 422; nothing changes", async () => {
    const p = await profileWithKeys(U.demo);
    await whileOff(async () => {
      const before = await q(`select * from person_notice_settings`);
      as(null);
      expect((await noticesOff({ requestId: randomUUID() })).status).toBe(401);
      expect((await removeOwn({ profileId: p.id, requestId: randomUUID() })).status).toBe(401);
      as(U.pending);
      expect(await noticesOff({ requestId: randomUUID() })).toMatchObject({ status: 403, body: { reason: "core:not_admitted" } });
      expect(await removeOwn({ profileId: p.id, requestId: randomUUID() })).toMatchObject({ status: 403, body: { reason: "core:not_admitted" } });
      as(U.demo);
      expect((await noticesOff({})).status).toBe(422);
      expect((await removeOwn({ requestId: randomUUID() })).status).toBe(422);
      expect((await removeOwn({ profileId: p.id })).status).toBe(422);
      expect((await removeOwn({ profileId: p.id, requestId: randomUUID() }, `${URLS.ownKeys}?profileId=${p.id}`)).status).toBe(422);
      expect(await q(`select * from person_notice_settings`)).toEqual(before);
      expect(await owners(p.id)).toEqual([U.demo]);
    });
  });
  it("in the database only the core writer passes: set_notice_setting is refused, and the mark does not outlive turn_notices_off", async () => {
    await whileOff(async () => {
      const call = (sql: string, p: unknown[]) => asRole(state.db!, "service_role", () => q(sql, p));
      await expect(call(`select set_notice_setting(false, $1, $2)`, [U.outsider, randomUUID()])).rejects.toThrow(/\[module:sdd:off\]/);
      // in one transaction: after the core writer, a write by another function is refused again
      await expect(call(`with a as materialized (select turn_notices_off($1, $2) as r) select set_notice_setting(true, $1, $3) from a where a.r is not null`,
        [U.outsider, randomUUID(), randomUUID()])).rejects.toThrow(/\[module:sdd:off\]/);
      expect(await setting(U.outsider)).toBeNull();
      await call(`select turn_notices_off($1, $2)`, [U.outsider, randomUUID()]);
      expect(await setting(U.outsider)).toBe(false);
    });
  });
  it("one request id for another operation is a conflict and changes nothing", async () => {
    await whileOff(async () => {
      as(U.stephen); const id = randomUUID();
      const p = randomUUID();
      expect((await removeOwn({ profileId: p, requestId: id })).body).toMatchObject({ status: "none" });
      expect(await noticesOff({ requestId: id })).toMatchObject({ status: 409, body: { reason: "core:invariant", conflict: "request_id_reused" } });
      expect(await setting(U.stephen)).toBeNull();
    });
  });
});

describe("the core's two routes with SDD on", () => {
  it("they are declared to the core, outside /api/v1/me/*, and work the same", async () => {
    for (const path of ["/api/v1/account/keys", "/api/v1/account/notices-off"]) expect(moduleOf(path, ["operations"])?.id, path).toBe("core");
    expect(Object.keys(OwnKeys)).toEqual(["DELETE"]);
    expect(Object.keys(NoticesOff)).toEqual(["POST"]);
    const p = await profileWithKeys(U.demo);
    as(U.demo);
    expect((await removeOwn({ profileId: p.id, requestId: randomUUID() })).body).toMatchObject({ status: "removed" });
    await res(Notices.PUT(req("PUT", { on: true, requestId: randomUUID() }, URLS.me)));
    expect((await noticesOff({ requestId: randomUUID() })).body).toEqual({ status: "set", email_on: false });
  });
});

describe("My account (/account) offers the two controls while SDD is off", () => {
  const removal = (name: string) => `>Remove your key for ${name}</button>`, turnOff = ">Turn email notices off</button>";
  it("off: a removal for each saved key of the person and none for another's, and the notices' off control; both go when done", async () => {
    const mine = await profileWithKeys(U.demo), theirs = await profileWithKeys(U.stephen);
    as(U.demo); await res(Notices.PUT(req("PUT", { on: true, requestId: randomUUID() }, URLS.me)));
    expect(await page()).not.toMatch(/Remove your key|Turn email notices off|<h2[^>]*>(My AI keys|Email notices)/);   // SDD on: My AI keys and My work offer them
    await whileOff(async () => {
      as(U.demo);
      const html = (await page()).replace(/<!-- -->/g, "");
      expect(html).toContain(removal(mine.name)); expect(html).not.toContain(theirs.name);
      expect(html).toContain(turnOff);
      expect(html).not.toMatch(/href="\/keys"|type="password"/);
      for (const { p } of await q<{ p: string }>(`select profile_id as p from provider_keys where owner_user = $1`, [U.demo])) await removeOwn({ profileId: p, requestId: randomUUID() });
      await noticesOff({ requestId: randomUUID() });
      const after = (await page()).replace(/<!-- -->/g, "");
      expect(after).not.toContain(removal(mine.name)); expect(after).toContain("You have no saved AI key.");
      expect(after).not.toContain(turnOff); expect(after).toContain("Email notices are off.");
    });
  });
  /** The page while the call of one function fails. */
  const pageWithout = async (fn: string) => {
    failing.add(fn); const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try { return (await page()).replace(/<!-- -->/g, ""); } finally { failing.delete(fn); err.mockRestore(); }
  };
  it("the module state is unread, with SDD on: both controls are shown, and the text says that the state is unread, never that SDD is off", async () => {
    const mine = await profileWithKeys(U.demo);
    as(U.demo); await res(Notices.PUT(req("PUT", { on: true, requestId: randomUUID() }, URLS.me)));
    const html = await pageWithout("module_state");
    expect(html).toContain(removal(mine.name)); expect(html).toContain(turnOff);
    expect(html).toContain(moduleUnreadStatement(MODULES.find((m) => m.id === "sdd")!));
    expect(html).not.toMatch(/SDD is off|SDD is on again/);
  });
  it("a failed read of the keys or of the notice setting is said as unread, never as no key or as notices off", async () => {
    await profileWithKeys(U.demo);
    await whileOff(async () => {
      as(U.demo);
      const keys = await pageWithout("my_provider_keys_view");
      expect(keys).toContain("Your AI keys could not be read just now; try again shortly."); expect(keys).not.toContain("You have no saved AI key.");
      const notices = await pageWithout("notice_setting_view");
      expect(notices).toContain("Your email notice setting could not be read just now; try again shortly."); expect(notices).not.toContain("Email notices are off.");
    });
  });
  it("a key that the provider does not accept is named so and has its removal", async () => {
    const mine = await profileWithKeys(U.demo);
    await q(`select mark_provider_key_invalid(id, gen_random_uuid()) from provider_keys where profile_id = $1 and owner_user = $2`, [mine.id, U.demo]);
    await whileOff(async () => {
      as(U.demo);
      const html = (await page()).replace(/<!-- -->/g, "");
      expect(/<li data-key-state="invalid">[^]*?<\/li>/.exec(html)?.[0]).toMatch(new RegExp(`${mine.name}[^]*not accepted by the provider[^]*Remove your key for ${mine.name}`));
    });
  });
});
