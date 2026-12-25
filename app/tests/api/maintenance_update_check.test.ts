// T-ENT01-04 deciding evidence, plan section 6 rows UPD-01 and CH-01 (spec section 29 REQ-UPD-01, REQ-UPD-03, AC-UPD-01; REQ-CH-06;
// ADR-018 point 7; ADR-009 point 2; DEC-248 clauses 1 to 5): the owner's switch of the update check, PUT
// /api/v1/admin/update-check, and the Updates section of the Maintenance tab, which reads only the stored row and CYBEROS_RELEASE. A
// feed that never answers does not delay the tab. The job and its question to the feed: tests/api/cron_update_check.test.ts.
// The real route and the real page on PGlite.
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { as, boot, req, res, serverMock, state } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import { updateCheckSwitched } from "@/app/admin/AdminActions";
import * as Switch from "@/app/api/v1/admin/update-check/route";
import { lastFailure, updateState } from "@/ops/update_check";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const turn = (s: string, id = randomUUID()) => res(Switch.PUT(req("PUT", { state: s, requestId: id }, "http://test.local/api/v1/admin/update-check")));
const switches = async () => q(`select state, set_by from update_check_switches order by seq`);
const record = (newest: string | null, outcome: string) => q(`select record_update_check($1, $2)`, [newest, outcome]);
const ENV = ["RELEASE_FEED", "RELEASE_FEED_TOKEN", "CYBEROS_RELEASE"] as const;
const setFeed = () => { process.env.RELEASE_FEED = "https://registry.example.test/releases/cyberos"; process.env.RELEASE_FEED_TOKEN = ["grant", "token", "value"].join("-"); };

describe("the words of the screen (DEC-248 clause 1)", () => {
  it("updateState compares at the time of the read, and never without the installation's own release", () => {
    const of = (newest_release: string | null, own: string | null) => updateState({ newest_release }, own);
    expect(of(null, "2027.1.7")).toBe("no_result");
    expect(of("2027.1.8", null)).toBe("own_release_unknown");
    for (const own of ["2027.1.7", "2027.1.8-candidate.2", "2026.12.900"]) expect(of("2027.1.8", own), own).toBe("update_available");
    for (const own of ["2027.1.8", "2027.2.1"]) expect(of("2027.1.8", own), own).toBe("up_to_date");
  });
  it("lastFailure is a declared failure of the last try, and nothing else", () => {
    expect(lastFailure({ outcome: "feed_refused" })).toBe("feed_refused");
    for (const outcome of ["ok", null, "toString"]) expect(lastFailure({ outcome }), String(outcome)).toBeNull();
  });
  it("the switch's result names the state that the route answered", () => {
    expect(updateCheckSwitched({ status: "set", state: "on" })).toBe("The update check is now on.");
    expect(updateCheckSwitched({ status: "set", state: "off" })).toBe("The update check is now off. The result of the last check is deleted.");
    expect(updateCheckSwitched({ status: "unchanged", state: "off" })).toBe("The update check was already off; nothing changed.");
    for (const d of [{ status: "set" }, null]) expect(updateCheckSwitched(d)).toBe("The update check: the server did not say its state; the page shows it as stored.");
  });
});

describe("the switch and the Updates section (PGlite)", () => {
  const asked = vi.fn(() => new Promise<Response>(() => {}));   // a feed that never answers
  const section = async () => { as(U.stephen); const html = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab: "maintenance" }) }));
    return html.split('<section id="updates">')[1].split("</section>")[0]; };
  beforeAll(async () => { await boot(); vi.stubGlobal("fetch", asked); });
  afterAll(() => { for (const k of ENV) delete process.env[k]; vi.unstubAllGlobals(); });
  beforeEach(() => { as(U.stephen); for (const k of ENV) delete process.env[k]; setFeed(); });

  it("is off by default: the section says off, that no check has run yet, and what the check sends", async () => {
    const html = await section();
    expect(html).toContain("No check has run yet.");
    expect(html).toContain("The update check is <strong>off</strong>.");
    expect(html).toContain("and nothing about this installation: no name, no id, no installed release, no usage and no record.");
    expect(html).toContain(">Turn the update check on</button>");
  });
  it("another person is refused core:not_owner, signed out is 401, and another state or channel is refused; nothing is stored", async () => {
    for (const who of [U.demo, U.pending, U.outsider]) {
      as(who); const r = await turn("on");
      expect([r.status, r.body.reason], who).toEqual([403, "core:not_owner"]);
      await expect(q(`select update_check_view($1)`, [who])).rejects.toThrow(/\[core:not_owner\]/);
    }
    as(null); expect((await turn("on")).status).toBe(401); as(U.stephen);
    expect(await turn("sometimes")).toMatchObject({ status: 422, body: { reason: "core:input_shape" } });
    await expect(q(`select set_update_check('on', $1, $2, 'agent')`, [U.stephen, randomUUID()])).rejects.toThrow(/\[channel:approval_needs_session\]/);
    expect(await switches()).toEqual([]);
  });
  it("the owner turns it on: one history row; a repeated request gets the first answer; the same state writes nothing", async () => {
    const id = randomUUID(); const first = await turn("on", id);
    expect(first).toMatchObject({ status: 200, body: { status: "set", state: "on" } });
    expect((await turn("on", id)).body).toEqual(first.body);
    expect((await turn("on")).body).toEqual({ status: "unchanged", state: "on" });
    expect(await switches()).toEqual([{ state: "on", set_by: U.stephen }]);
    await expect(q(`update update_check_switches set state = 'off'`)).rejects.toThrow();
    await expect(q(`delete from update_check_switches`)).rejects.toThrow();
  });
  it("without a usable feed the section says that nothing is asked, with no value of the configuration", async () => {
    delete process.env.RELEASE_FEED; delete process.env.RELEASE_FEED_TOKEN;
    expect(await section()).toContain("No release feed is set on this installation. While that is so, the check asks nothing and sends nothing, also when it is on.");
    setFeed(); process.env.RELEASE_FEED = "http://registry.example.test/releases";
    const html = await section(); expect(html).toContain("is not one that the check can use."); expect(html).not.toMatch(/registry\.example|grant-token/);
    setFeed(); expect(await section()).not.toMatch(/No release feed is set|not one that the check can use/);
  });
  it("a first try that fails: no newest release, and the failure with its time", async () => {
    await record(null, "feed_refused"); const html = await section();
    expect(html).toContain("No check has succeeded yet.");
    expect(html).toMatch(/The check of [^<]*\d{4}[^<]* failed: the release feed did not accept the grant token of this installation\. The next check is within one day\./);
    expect(html).not.toContain("Last successful check");
  });
  it("a success shows the newest release: not known, later, equal, and older than the installation's own", async () => {
    await record("2026.12.409", "ok");
    const unknown = await section();
    expect(unknown).toContain("The newest release in the feed is <strong>2026.12.409</strong>. This installation does not know its own release");
    expect(unknown).toMatch(/Last successful check: [^<]*\d{4}/);
    expect(unknown).not.toMatch(/Update available|Up to date|failed:/);
    process.env.CYBEROS_RELEASE = "2026.12.408"; expect(await section()).toContain("<strong>Update available: release 2026.12.409.</strong> This installation runs release 2026.12.408.");
    for (const own of ["2026.12.409", "2027.1.1"]) { process.env.CYBEROS_RELEASE = own; expect(await section()).toContain(`Up to date: this installation runs release ${own}, and the newest release in the feed is 2026.12.409`); }
  });
  it("a failure after a success: the newest release and the time of the last success stay beside it, and the tab never asks the feed", async () => {
    await record(null, "feed_unreachable"); const html = await section();
    expect(html).toContain("<strong>2026.12.409</strong>"); expect(html).toMatch(/Last successful check: /);
    expect(html).toMatch(/The check of [^<]+ failed: the release feed did not answer\./);
    expect(asked).not.toHaveBeenCalled();
  });
  it("the switch off empties the kept result in the same change", async () => {
    expect((await turn("off")).body).toMatchObject({ status: "set", state: "off" });
    expect(await q(`select newest_release, checked_at, tried_at, outcome from update_check_state`)).toEqual([{ newest_release: null, checked_at: null, tried_at: null, outcome: null }]);
    const html = await section(); expect(html).toContain("No check has run yet."); expect(html).not.toContain("2026.12.409");
    expect(asked).not.toHaveBeenCalled();
  });
});
