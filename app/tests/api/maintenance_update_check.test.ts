// T-ENT01-04 deciding evidence, plan section 6 row UPD-01 (spec section 29 REQ-UPD-01, REQ-UPD-03, AC-UPD-01; REQ-CH-06, REQ-CH-08;
// ADR-018 point 7; ADR-009 point 5; DEC-248 clauses 1 to 5): the owner's switch of the update check, PUT /api/v1/admin/update-check,
// the daily job, GET /api/v1/cron/update-check, the read of the feed (src/ops/update_check.ts) and the Updates section of the
// Maintenance tab. The feed is a test double: a private registry that speaks the token exchange of the OCI distribution API.
// Real routes and the real page on PGlite.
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
import * as Cron from "@/app/api/v1/cron/update-check/route";
import { askFeed, CHECK_FAILURE_TEXT, compareReleases, newestRelease, openFailure, PAGE_MAX_BYTES, PAGES_MAX, parseRelease, releaseText, updateState, type UpdateCheckView } from "@/ops/update_check";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const SECRET = ["update", "job", "bearer", "value"].join("-"), TOKEN = ["grant", "token", "value"].join("-");   // built at runtime: no key-like literal
const ORIGIN = "https://registry.example.test", FEED = { origin: ORIGIN, repository: "releases/cyberos", token: TOKEN };
const LIST = `${ORIGIN}/v2/releases/cyberos/tags/list`;
const NOW = new Date("2027-02-10T12:00:00Z");
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const run = (auth: string | null = `Bearer ${SECRET}`) => res(Cron.GET(new Request("http://test.local/api/v1/cron/update-check", auth ? { headers: { authorization: auth } } : {})));
const turn = (s: string, id = randomUUID()) => res(Switch.PUT(req("PUT", { state: s, requestId: id }, "http://test.local/api/v1/admin/update-check")));
const switches = async () => q(`select state, set_by from update_check_switches order by seq`);
const result = async () => (await q<{ newest: string | null; failure: string | null }>(`select newest, failure from update_check_results`));
const setFeed = () => { process.env.RELEASE_FEED = `${ORIGIN}/${FEED.repository}`; process.env.RELEASE_FEED_TOKEN = TOKEN; };
const noFeed = () => { delete process.env.RELEASE_FEED; delete process.env.RELEASE_FEED_TOKEN; delete process.env.CYBEROS_RELEASE; };

/** The feed's test double: each call recorded. Without its bearer the list answers 401 with a challenge; `list` answers the list. */
type Call = { url: string; method?: string; headers: Record<string, string>; body: unknown; redirect?: string };
let calls: Call[] = [];
let tags: unknown = [], list: (url: string) => Response | Promise<Response>, realm = `${ORIGIN}/token`;
const challenge = () => new Response("{}", { status: 401, headers: { "www-authenticate": `Bearer realm="${realm}",service="registry",scope="repository:releases/cyberos:pull"` } });
const feed = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
  const url = String(u), headers = init?.headers as Record<string, string>;
  calls.push({ url, method: init?.method, headers, body: init?.body, redirect: init?.redirect });
  if (url.startsWith(`${ORIGIN}/token`)) return headers.authorization === `Basic ${Buffer.from(`token:${TOKEN}`).toString("base64")}` ? Response.json({ token: "pull-access" }) : new Response("", { status: 401 });
  if (headers.authorization !== "Bearer pull-access") return challenge();
  return list(url);
});
const ask = (d: Parameters<typeof askFeed>[1] = {}) => askFeed(FEED, { fetch: feed, now: () => NOW, ...d });
beforeEach(() => { calls = []; tags = ["2027.1.7", "2027.1.8"]; list = () => Response.json({ name: "releases/cyberos", tags }); realm = `${ORIGIN}/token`; });

describe("the names of the feed (REQ-VER-01)", () => {
  it("only YEAR.MONTH.BUILD counts; the order is by number; a candidate is older than its release", () => {
    for (const v of ["2027.1.7", "2026.12.408-candidate.3"]) expect(releaseText(parseRelease(v)!)).toBe(v);
    for (const v of ["", "latest", "v2027.1.7", "2027.01.7", "2027.0.7", "2027.13.7", "2027.1.07", "2027.1", "2027.1.7.1", "2027.1.7-rc.1", " 2027.1.7", "2027.1.7\n", "2027.1.1234567"]) expect(parseRelease(v), v).toBeNull();
    const order = ["2026.12.408-candidate.1", "2026.12.408-candidate.2", "2026.12.408", "2026.12.410", "2027.1.9", "2027.1.10", "2027.2.1"].map((v) => parseRelease(v)!);
    for (let i = 1; i < order.length; i++) { expect(compareReleases(order[i - 1], order[i])).toBeLessThan(0); expect(compareReleases(order[i], order[i - 1])).toBeGreaterThan(0); }
    expect(compareReleases(order[2], order[2])).toBe(0);
  });
  it("the newest release leaves out candidates, other names, values that are no text and a month that did not start", () => {
    expect(newestRelease(["2026.12.408", "2027.1.10", "2027.1.9"], NOW)).toBe("2027.1.10");
    expect(newestRelease(["2027.1.9", "2027.2.11-candidate.1", "<script>", 7, null, { a: 1 }, "2027.3.1", "9999.1.1", `2027.2.1${"0".repeat(60)}`], NOW)).toBe("2027.1.9");
    expect(newestRelease(["2027.3.1"], new Date("2027-02-28T12:00:00Z"))).toBe("2027.3.1");   // one day of tolerance for a clock
    expect(newestRelease(["latest"], NOW)).toBeNull();
  });
});

describe("the question to the feed: what leaves, and each kind of answer (REQ-CH-08, REQ-UPD-01)", () => {
  it("asks the list, gives the grant token to the feed's own token address, and asks again; nothing names the installation", async () => {
    expect(await ask()).toEqual({ newest: "2027.1.8", failure: null });
    expect(calls).toEqual([
      { url: LIST, method: "GET", headers: { accept: "application/json" }, body: undefined, redirect: "error" },
      { url: `${ORIGIN}/token?service=registry&scope=repository%3Areleases%2Fcyberos%3Apull`, method: "GET", headers: { accept: "application/json", authorization: `Basic ${Buffer.from(`token:${TOKEN}`).toString("base64")}` }, body: undefined, redirect: "error" },
      { url: LIST, method: "GET", headers: { accept: "application/json", authorization: "Bearer pull-access" }, body: undefined, redirect: "error" },
    ]);
  });
  it("a token address, or a next page, on another origin gets nothing: no request goes there", async () => {
    for (const r of ["https://elsewhere.example.test/token", "http://registry.example.test/token", "https://user:word@registry.example.test/token"]) {
      calls = []; realm = r;
      expect(await ask(), r).toEqual({ newest: null, failure: "malformed" });
      expect(calls.map((c) => c.url)).toEqual([LIST]);
    }
    realm = `${ORIGIN}/token`; calls = [];
    list = () => Response.json({ tags: ["2027.1.8"] }, { headers: { link: '<https://elsewhere.example.test/v2/x>; rel="next"' } });
    expect(await ask()).toEqual({ newest: null, failure: "malformed" });
    expect(calls.every((c) => c.url.startsWith(`${ORIGIN}/`))).toBe(true);
  });
  it("reads the next pages of the same origin, at most PAGES_MAX", async () => {
    list = (u) => (u === LIST ? Response.json({ tags: ["2027.1.8"] }, { headers: { link: '</v2/releases/cyberos/tags/list?last=2027.1.8>; rel="next"' } }) : Response.json({ tags: ["2027.1.12"] }));
    expect(await ask()).toEqual({ newest: "2027.1.12", failure: null });
    calls = []; list = () => Response.json({ tags: ["2027.1.8"] }, { headers: { link: `<${LIST}?again>; rel="next"` } });
    expect(await ask()).toEqual({ newest: null, failure: "too_large" });
    expect(calls).toHaveLength(PAGES_MAX + 2);   // the first question, the token, then the pages
  });
  it("a wrong answer is a failure with its reason", async () => {
    const of = async (r: () => Response) => { list = r; return (await ask()).failure; };
    expect(await of(() => new Response("", { status: 500 }))).toBe("feed_error");
    expect(await of(() => new Response("", { status: 404 }))).toBe("feed_error");
    expect(await of(() => new Response("", { status: 403 }))).toBe("access_refused");
    expect(await of(challenge)).toBe("access_refused");
    expect(await of(() => new Response("<html>"))).toBe("malformed");
    for (const body of [{ tags: "2027.1.8" }, {}, [], null]) expect(await of(() => Response.json(body)), JSON.stringify(body)).toBe("malformed");
    expect(await of(() => Response.json({ tags: null }))).toBe("no_release");
    expect(await of(() => Response.json({ tags: ["latest", "2027.1.8-candidate.1"] }))).toBe("no_release");
    expect((await askFeed({ ...FEED, token: "another-grant-token" }, { fetch: feed, now: () => NOW })).failure).toBe("access_refused");
  });
  it("a challenge with no bearer realm, and a token answer with no token, get no second question", async () => {
    const other = async (first: Response, token?: Response) => { let n = 0; const seen: string[] = [];
      const r = await askFeed(FEED, { now: () => NOW, fetch: (async (u: URL) => { seen.push(String(u)); return n++ === 0 ? first : token!; }) as unknown as typeof fetch }); return [r.failure, seen.length]; };
    expect(await other(new Response("", { status: 401, headers: { "www-authenticate": 'Basic realm="x"' } }))).toEqual(["access_refused", 1]);
    expect(await other(new Response("", { status: 401 }))).toEqual(["access_refused", 1]);
    expect(await other(challenge(), Response.json({ token: "two words" }))).toEqual(["malformed", 2]);
    expect(await other(challenge(), Response.json({}))).toEqual(["malformed", 2]);
  });
  it("a large answer ends near the limit, by its declared length or by the bytes that were read", async () => {
    list = () => new Response("{}", { headers: { "content-length": String(PAGE_MAX_BYTES + 1) } });
    expect((await ask()).failure).toBe("too_large");
    let pulled = 0;
    list = () => new Response(new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(8192).fill(32)); } }));
    expect((await ask()).failure).toBe("too_large");
    list = () => new Response(`{"tags":[${"0,".repeat(PAGE_MAX_BYTES / 2 - 20)}"2027.1.8"]}`);   // a page of many entries is read, not a failure
    expect(await ask()).toEqual({ newest: "2027.1.8", failure: null });
    expect(pulled * 8192).toBeLessThanOrEqual(PAGE_MAX_BYTES + 3 * 8192);
  });
  it("a slow answer ends at the time limit, also in the middle of the body; a failed connection and a redirect are unreachable", async () => {
    const slow = (part?: string) => (async (_u: URL, init: RequestInit) => {
      const stop = (fail: (e: unknown) => void) => init.signal!.addEventListener("abort", () => fail(init.signal!.reason));
      if (part === undefined) return new Promise<Response>((_, no) => stop(no));
      return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(part)); stop((e) => c.error(e)); } }));
    }) as unknown as typeof fetch;
    expect((await ask({ fetch: slow(), timeoutMs: 40 })).failure).toBe("timed_out");
    expect((await ask({ fetch: slow('{"tags":['), timeoutMs: 40 })).failure).toBe("timed_out");
    expect((await ask({ fetch: async () => { throw new TypeError("fetch failed"); } })).failure).toBe("unreachable");
  });
});

describe("the words of the screen (DEC-248 clause 1)", () => {
  const v = (x: Partial<UpdateCheckView>): UpdateCheckView => ({ state: "on", newest: null, succeeded_at: null, failure: null, failed_at: null, ...x });
  it("updateState compares at the time of the read, and never without the installation's own release", () => {
    expect(updateState(v({}), "2027.1.7")).toBe("no_result");
    expect(updateState(v({ newest: "2027.1.8" }), null)).toBe("own_release_unknown");
    expect(updateState(v({ newest: "2027.1.8" }), "2027.1.7")).toBe("update_available");
    expect(updateState(v({ newest: "2027.1.8" }), "2027.1.8-candidate.2")).toBe("update_available");
    for (const own of ["2027.1.8", "2027.2.1"]) expect(updateState(v({ newest: "2027.1.8" }), own), own).toBe("up_to_date");
  });
  it("openFailure is the last failure only when no good result came after it", () => {
    const early = "2027-02-09T02:50:00Z", late = "2027-02-10T02:50:00Z";
    expect(openFailure(v({ failure: "timed_out", failed_at: late, newest: "2027.1.8", succeeded_at: early }))).toBe("timed_out");
    expect(openFailure(v({ failure: "timed_out", failed_at: early, newest: "2027.1.8", succeeded_at: late }))).toBeNull();
    expect(openFailure(v({ failure: "timed_out", failed_at: early }))).toBe("timed_out");
    expect(openFailure(v({ failure: "toString", failed_at: early }))).toBeNull();
  });
  it("the switch's result names the state that the route answered", () => {
    expect(updateCheckSwitched({ status: "set", state: "on" })).toBe("The update check is now on.");
    expect(updateCheckSwitched({ status: "unchanged", state: "off" })).toBe("The update check was already off; nothing changed.");
    for (const d of [{ status: "set" }, null]) expect(updateCheckSwitched(d)).toBe("The update check: the server did not say its state; the page shows it as stored.");
  });
});

describe("the switch, the job and the Updates section (PGlite)", () => {
  const section = async () => { as(U.stephen); const html = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab: "maintenance" }) }));
    return html.split('<section id="updates">')[1].split("</section>")[0]; };
  beforeAll(async () => { await boot(); process.env.CRON_SECRET = SECRET; vi.stubGlobal("fetch", feed); });
  afterAll(() => { delete process.env.CRON_SECRET; noFeed(); vi.unstubAllGlobals(); });
  beforeEach(() => { as(U.stephen); setFeed(); });

  it("is off by default: the job asks nothing, and the section says off and that no check has a result", async () => {
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "the update check is off" });
    expect([calls, await result()]).toEqual([[], []]);
    const html = await section();
    expect(html).toContain("No check has a result yet.");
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
  it("without a usable feed the job asks nothing, and the section says so, with no value of the configuration", async () => {
    noFeed();
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "RELEASE_FEED is not set" });
    expect(await section()).toContain("No release feed is set on this installation. While that is so, the check asks nothing and sends nothing, also when it is on.");
    process.env.RELEASE_FEED = "http://registry.example.test/releases"; process.env.RELEASE_FEED_TOKEN = TOKEN;
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "RELEASE_FEED is malformed" });
    const html = await section();
    expect(html).toContain("is not one that the check can use."); expect(html).not.toMatch(/registry\.example|grant-token/);
    setFeed(); expect(await section()).not.toMatch(/No release feed is set|not one that the check can use/);
    expect([calls, await result()]).toEqual([[], []]);
  });
  it("only the scheduler starts the job", async () => {
    for (const auth of [null, "Bearer wrong", SECRET]) expect((await run(auth)).status, String(auth)).toBe(401);
    expect(calls).toEqual([]);
  });
  it("a check that answers is stored with its time; the log holds the outcome and no token or address", async () => {
    tags = ["2026.12.408", "2026.12.409", "<b>9999.1.1</b>"];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect((await run()).body).toEqual({ outcome: "checked", newest: "2026.12.409" });
    const lines = log.mock.calls.map((c) => String(c[0])).join("\n"); log.mockRestore();
    expect(lines).toContain('"outcome":"checked"'); expect(lines).not.toMatch(/grant-token|pull-access|registry\.example|9999/);
    expect(await result()).toEqual([{ newest: "2026.12.409", failure: null }]);
    const unknown = await section();
    expect(unknown).toContain("The newest release in the feed is <strong>2026.12.409</strong>. This installation does not know its own release");
    expect(unknown).toMatch(/Result of the check of [^<]*\d{4}/);
    expect(unknown).not.toMatch(/Update available|No newer release/);
    process.env.CYBEROS_RELEASE = "2026.12.408"; expect(await section()).toContain("<strong>Update available: release 2026.12.409.</strong> This installation runs release 2026.12.408.");
    process.env.CYBEROS_RELEASE = "2026.12.409"; expect(await section()).toContain("No newer release: this installation runs release 2026.12.409");
    delete process.env.CYBEROS_RELEASE;
  });
  it("a failed check stands beside the older good result, both with their times; a later good result ends it", async () => {
    list = () => new Response("", { status: 503 });
    expect((await run()).body).toEqual({ outcome: "failed", reason: "feed_error" });
    expect(await result()).toEqual([{ newest: "2026.12.409", failure: "feed_error" }]);
    const html = await section();
    expect(html).toContain("<strong>2026.12.409</strong>");
    expect(html).toMatch(/The check of [^<]+ failed: the release feed answered with an error\. The next check is within one day\./);
    tags = ["2026.12.410"]; list = () => Response.json({ tags });
    expect((await run()).body).toEqual({ outcome: "checked", newest: "2026.12.410" });
    expect(await section()).not.toContain("failed:");
  });
  it("during recovery the job answers 503 and asks nothing", async () => {
    await q(`select set_maintenance(true, 'a restore', $1, $2)`, [U.stephen, randomUUID()]);
    try { expect(await run()).toMatchObject({ status: 503, body: { reason: "core:maintenance" } }); expect(calls).toEqual([]); }
    finally { await q(`select set_maintenance(false, 'done', $1, $2)`, [U.stephen, randomUUID()]); }
  });
  it("a check that the switch overtakes stores nothing, and turned off the last result stays with its time", async () => {
    tags = ["2026.12.411"]; list = async () => { await turn("off"); return Response.json({ tags }); };
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "the update check was turned off during the run" });
    expect(await result()).toEqual([{ newest: "2026.12.410", failure: "feed_error" }]);
    const html = await section();
    expect(html).toContain("<strong>2026.12.410</strong>"); expect(html).toContain("The check is off, so this result does not change.");
    calls = []; expect((await run()).body).toEqual({ outcome: "skipped", reason: "the update check is off" }); expect(calls).toEqual([]);
  });
  it("the table takes no value but a release name and a declared reason, one row, and the job gives one of the two", async () => {
    await turn("on");
    for (const v of ["latest", "2027.1.8-candidate.1", "2027.01.8", "<b>", "2027.1.8\n"]) await expect(q(`select record_update_check($1, null)`, [v]), v).rejects.toThrow(/update_check_results_newest_check/);
    await expect(q(`select record_update_check(null, 'the feed said no')`)).rejects.toThrow(/update_check_results_failure_check/);
    for (const p of [[null, null], ["2027.1.8", "timed_out"]]) await expect(q(`select record_update_check($1, $2)`, p)).rejects.toThrow(/\[core:input_shape\]/);
    const [{ d }] = await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'update_check_results_failure_check'`);
    expect([...d.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort()).toEqual(Object.keys(CHECK_FAILURE_TEXT).sort());
  });
});
