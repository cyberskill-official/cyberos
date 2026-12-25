// T-ENT01-04 deciding evidence, plan section 6 row UPD-01 (spec section 29 REQ-UPD-01, REQ-UPD-03, AC-UPD-01; REQ-CH-08; ADR-018
// point 7; ADR-009 point 5; DEC-248 clauses 1 to 3): the daily job, GET /api/v1/cron/update-check, its question to the release feed
// (src/ops/update_check.ts), and the one row of the result after a success, a failure and the switch off, also a switch off while a
// check waits on the feed. The feed is a test double: a private registry that speaks the token exchange of the OCI distribution API.
// The real routes on PGlite.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { as, boot, req, res, serverMock, state } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as Switch from "@/app/api/v1/admin/update-check/route";
import * as Cron from "@/app/api/v1/cron/update-check/route";
import { askFeed, CHECK_FAILURE_TEXT, compareReleases, newestRelease, PAGE_MAX_BYTES, PAGES_MAX, parseRelease, releaseText } from "@/ops/update_check";

const SECRET = ["update", "job", "bearer", "value"].join("-"), TOKEN = ["grant", "token", "value"].join("-");   // built at runtime: no key-like literal
const ORIGIN = "https://registry.example.test", FEED = { origin: ORIGIN, repository: "releases/cyberos", token: TOKEN };
const LIST = `${ORIGIN}/v2/releases/cyberos/tags/list`;
const NOW = new Date("2027-02-10T12:00:00Z");
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const run = (auth: string | null = `Bearer ${SECRET}`) => res(Cron.GET(new Request("http://test.local/api/v1/cron/update-check", auth ? { headers: { authorization: auth } } : {})));
const turn = (s: string) => res(Switch.PUT(req("PUT", { state: s, requestId: randomUUID() }, "http://test.local/api/v1/admin/update-check")));
type Row = { newest_release: string | null; checked_at: Date | null; tried_at: Date | null; outcome: string | null };
const rows = () => q<Row>(`select newest_release, checked_at, tried_at, outcome from update_check_state`);
const EMPTY: Row = { newest_release: null, checked_at: null, tried_at: null, outcome: null };
const setFeed = () => { process.env.RELEASE_FEED = `${ORIGIN}/${FEED.repository}`; process.env.RELEASE_FEED_TOKEN = TOKEN; };
const noFeed = () => { delete process.env.RELEASE_FEED; delete process.env.RELEASE_FEED_TOKEN; };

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
    expect(await ask()).toEqual({ newest: "2027.1.8", outcome: "ok" });
    expect(calls).toEqual([
      { url: LIST, method: "GET", headers: { accept: "application/json" }, body: undefined, redirect: "manual" },
      { url: `${ORIGIN}/token?service=registry&scope=repository%3Areleases%2Fcyberos%3Apull`, method: "GET", headers: { accept: "application/json", authorization: `Basic ${Buffer.from(`token:${TOKEN}`).toString("base64")}` }, body: undefined, redirect: "manual" },
      { url: LIST, method: "GET", headers: { accept: "application/json", authorization: "Bearer pull-access" }, body: undefined, redirect: "manual" },
    ]);
  });
  it("a token address, or a next page, on another origin gets nothing: no request goes there", async () => {
    for (const r of ["https://elsewhere.example.test/token", "http://registry.example.test/token", "https://user:word@registry.example.test/token"]) {
      calls = []; realm = r;
      expect(await ask(), r).toEqual({ newest: null, outcome: "feed_invalid" });
      expect(calls.map((c) => c.url)).toEqual([LIST]);
    }
    realm = `${ORIGIN}/token`; calls = [];
    list = () => Response.json({ tags: ["2027.1.8"] }, { headers: { link: '<https://elsewhere.example.test/v2/x>; rel="next"' } });
    expect(await ask()).toEqual({ newest: null, outcome: "feed_invalid" });
    expect(calls.every((c) => c.url.startsWith(`${ORIGIN}/`))).toBe(true);
  });
  it("reads the next pages of the same origin, at most PAGES_MAX", async () => {
    list = (u) => (u === LIST ? Response.json({ tags: ["2027.1.8"] }, { headers: { link: '</v2/releases/cyberos/tags/list?last=2027.1.8>; rel="next"' } }) : Response.json({ tags: ["2027.1.12"] }));
    expect(await ask()).toEqual({ newest: "2027.1.12", outcome: "ok" });
    calls = []; list = () => Response.json({ tags: ["2027.1.8"] }, { headers: { link: `<${LIST}?again>; rel="next"` } });
    expect(await ask()).toEqual({ newest: null, outcome: "feed_invalid" });
    expect(calls).toHaveLength(PAGES_MAX + 2);   // the first question, the token, then the pages
  });
  it("a wrong answer is a failure with its reason", async () => {
    const of = async (r: () => Response) => { list = r; return (await ask()).outcome; };
    expect(await of(() => new Response("", { status: 500 }))).toBe("feed_invalid");
    expect(await of(() => new Response("", { status: 404 }))).toBe("feed_invalid");
    expect(await of(() => new Response("", { status: 403 }))).toBe("feed_refused");
    expect(await of(challenge)).toBe("feed_refused");
    expect(await of(() => new Response("<html>"))).toBe("feed_invalid");
    for (const body of [{ tags: "2027.1.8" }, {}, [], null]) expect(await of(() => Response.json(body)), JSON.stringify(body)).toBe("feed_invalid");
    expect(await of(() => Response.json({ tags: null }))).toBe("feed_invalid");
    expect(await of(() => Response.json({ tags: ["latest", "2027.1.8-candidate.1"] }))).toBe("feed_invalid");
    expect((await askFeed({ ...FEED, token: "another-grant-token" }, { fetch: feed, now: () => NOW })).outcome).toBe("feed_refused");
  });
  it("a challenge with no bearer realm, and a token answer with no token, get no second question", async () => {
    const other = async (first: Response, token?: Response) => { let n = 0; const seen: string[] = [];
      const r = await askFeed(FEED, { now: () => NOW, fetch: (async (u: URL) => { seen.push(String(u)); return n++ === 0 ? first : token!; }) as unknown as typeof fetch }); return [r.outcome, seen.length]; };
    expect(await other(new Response("", { status: 401, headers: { "www-authenticate": 'Basic realm="x"' } }))).toEqual(["feed_refused", 1]);
    expect(await other(new Response("", { status: 401 }))).toEqual(["feed_refused", 1]);
    expect(await other(challenge(), Response.json({ token: "two words" }))).toEqual(["feed_invalid", 2]);
    expect(await other(challenge(), Response.json({}))).toEqual(["feed_invalid", 2]);
  });
  it("a large answer ends near the limit, by its declared length or by the bytes that were read", async () => {
    list = () => Response.json({ tags: ["2027.1.8"] }, { headers: { "content-length": String(PAGE_MAX_BYTES + 1) } });
    expect((await ask()).outcome).toBe("feed_invalid");
    let pulled = 0;
    list = () => new Response(new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(8192).fill(32)); } }));
    expect((await ask()).outcome).toBe("feed_invalid");
    list = () => new Response(`{"tags":[${"0,".repeat(PAGE_MAX_BYTES / 2 - 20)}"2027.1.8"]}`);   // a page of many entries is read, not a failure
    expect(await ask()).toEqual({ newest: "2027.1.8", outcome: "ok" });
    expect(pulled * 8192).toBeLessThanOrEqual(PAGE_MAX_BYTES + 3 * 8192);
  });
  it("a redirect of the list and of the token address is not followed, and it is not a list of releases (feed_invalid)", async () => {
    for (const status of [301, 307]) {
      const to = () => new Response(null, { status, headers: { location: "https://other.example.test/v2/x" } });
      const seen: string[] = [];
      const via = (answers: Array<() => Response>) => ask({ fetch: (async (u: URL, init: RequestInit) => { seen.push(String(u)); expect(init.redirect).toBe("manual"); return answers.shift()!(); }) as unknown as typeof fetch });
      expect(await via([to])).toEqual({ newest: null, outcome: "feed_invalid" }); expect(seen).toHaveLength(1);
      expect(await via([challenge, to])).toEqual({ newest: null, outcome: "feed_invalid" }); expect(seen).toHaveLength(3);
      expect(seen.every((u) => u.startsWith(ORIGIN))).toBe(true);
    }
  });
  it("a slow answer ends at the time limit, also in the middle of the body; a failed connection is unreachable", async () => {
    const slow = (part?: string) => (async (_u: URL, init: RequestInit) => {
      const stop = (fail: (e: unknown) => void) => init.signal!.addEventListener("abort", () => fail(init.signal!.reason));
      if (part === undefined) return new Promise<Response>((_, no) => stop(no));
      return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(part)); stop((e) => c.error(e)); } }));
    }) as unknown as typeof fetch;
    expect((await ask({ fetch: slow(), timeoutMs: 40 })).outcome).toBe("feed_unreachable");
    expect((await ask({ fetch: slow('{"tags":['), timeoutMs: 40 })).outcome).toBe("feed_unreachable");
    expect((await ask({ fetch: async () => { throw new TypeError("fetch failed"); } })).outcome).toBe("feed_unreachable");
  });
});

describe("the job and its row (PGlite; ADR-018 point 7)", () => {
  beforeAll(async () => { await boot(); process.env.CRON_SECRET = SECRET; vi.stubGlobal("fetch", feed); });
  afterAll(() => { delete process.env.CRON_SECRET; noFeed(); vi.unstubAllGlobals(); });
  beforeEach(() => { as(U.stephen); setFeed(); });

  it("only the scheduler starts it, and while the switch is off it sends nothing and writes nothing", async () => {
    for (const auth of [null, "Bearer wrong", SECRET]) expect((await run(auth)).status, String(auth)).toBe(401);
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "the update check is off" });
    expect(await q(`select record_update_check('2026.12.1', 'ok') as r`)).toEqual([{ r: { status: "off" } }]);
    expect([calls, await rows()]).toEqual([[], []]);
  });
  it("without a usable feed it asks nothing and writes nothing", async () => {
    await turn("on"); noFeed();
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "RELEASE_FEED is not set" });
    process.env.RELEASE_FEED = "http://registry.example.test/releases"; process.env.RELEASE_FEED_TOKEN = TOKEN;
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "RELEASE_FEED is malformed" });
    expect([calls, await rows()]).toEqual([[], [EMPTY]]);
  });
  it("a success writes all four values; the log holds the outcome and no token, address or text of the feed", async () => {
    tags = ["2026.12.408", "2026.12.409", "<b>9999.1.1</b>"];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect((await run()).body).toEqual({ outcome: "checked", newest: "2026.12.409" });
    const lines = log.mock.calls.map((c) => String(c[0])).join("\n"); log.mockRestore();
    expect(lines).toContain('"outcome":"checked"'); expect(lines).not.toMatch(/grant-token|pull-access|registry\.example|9999/);
    const [r] = await rows();
    expect(r).toEqual({ newest_release: "2026.12.409", checked_at: expect.any(Date), tried_at: r.checked_at, outcome: "ok" });
  });
  it("a failure writes only the time of the try and the outcome; the next success writes all four again", async () => {
    const [before] = await rows();
    for (const [answer, outcome] of [[() => new Response("", { status: 403 }), "feed_refused"], [() => new Response("no list"), "feed_invalid"], [() => { throw new TypeError("fetch failed"); }, "feed_unreachable"]] as const) {
      list = answer;
      expect((await run()).body).toEqual({ outcome: "failed", reason: outcome });
      const [r] = await rows();
      expect(r).toEqual({ ...before, tried_at: expect.any(Date), outcome });
      expect(r.tried_at!.getTime()).toBeGreaterThan(before.checked_at!.getTime());
    }
    tags = ["2026.12.410"]; list = () => Response.json({ tags });
    expect((await run()).body).toEqual({ outcome: "checked", newest: "2026.12.410" });
    const [r] = await rows(); expect(r).toMatchObject({ newest_release: "2026.12.410", outcome: "ok" }); expect(r.checked_at).toEqual(r.tried_at);
  });
  it("during recovery it answers 503 and asks nothing", async () => {
    await q(`select set_maintenance(true, 'a restore', $1, $2)`, [U.stephen, randomUUID()]);
    try { expect(await run()).toMatchObject({ status: 503, body: { reason: "core:maintenance" } }); expect(calls).toEqual([]); }
    finally { await q(`select set_maintenance(false, 'done', $1, $2)`, [U.stephen, randomUUID()]); }
  });
  it("the switch off empties the row; a check that waits on the feed at that time writes nothing", async () => {
    list = async () => { expect(await rows()).toMatchObject([{ newest_release: "2026.12.410" }]); await turn("off"); return Response.json({ tags: ["2026.12.411"] }); };
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "the update check was turned off during the run" });
    expect(await rows()).toEqual([EMPTY]);
    calls = []; expect((await run()).body).toEqual({ outcome: "skipped", reason: "the update check is off" }); expect(calls).toEqual([]);
  });
  it("both writers take the row's lock before they read the switch", async () => {
    for (const fn of ["set_update_check", "record_update_check"]) {
      const [{ src }] = await q<{ src: string }>(`select prosrc as src from pg_proc where proname = $1`, [fn]);
      const lock = src.indexOf("from update_check_state where id = 1 for update"); expect(lock, fn).toBeGreaterThan(0);
      expect(src.indexOf("update_check_switch()", lock), fn).toBeGreaterThan(lock);
    }
  });
  it("the row takes only a release name and a declared outcome; the writer takes a name with ok and only then", async () => {
    await turn("on");
    for (const v of ["latest", "2027.1.8-candidate.1", "2027.01.8", "<b>", "2027.1.8\n"]) await expect(q(`select record_update_check($1, 'ok')`, [v]), v).rejects.toThrow(/update_check_state_newest_release_check/);
    await expect(q(`select record_update_check(null, 'the feed said no')`)).rejects.toThrow(/update_check_state_outcome_check/);
    for (const p of [[null, null], [null, "ok"], ["2027.1.8", "feed_refused"], ["2027.1.8", null]]) await expect(q(`select record_update_check($1, $2)`, p)).rejects.toThrow(/\[core:input_shape\]/);
    const [{ d }] = await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'update_check_state_outcome_check'`);
    expect([...d.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort()).toEqual(["ok", ...Object.keys(CHECK_FAILURE_TEXT)].sort());
  });
});
