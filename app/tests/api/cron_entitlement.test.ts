// T-ENT01-03 deciding evidence, plan §6 row ENT-03 (spec §29 REQ-UPD-02, REQ-UPD-03, AC-ENT-03, REQ-CH-06; ADR-018 point 6;
// ADR-017 point 4): S's switch of the entitlement fetch, PUT /api/v1/admin/entitlement/fetch, and the daily job,
// GET /api/v1/cron/entitlement. With the fetch off no request leaves; only S turns it on, in the session only; the request carries
// only the installation id and the serial of the current file; an "unchanged" answer changes nothing; a newer valid file is installed, and switches
// no module on; a refused file or a failed request changes nothing. The endpoint is a test double (a stubbed fetch); the release
// key a throwaway test key in place of the release's (none exists until entitlement-issuer closes). Real routes on a local PGlite:
// the accepted files are append-only, so this test never writes them to the staging database.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { as, req, res, serverMock, state } from "./_harness";
import { openLocal, seed, TEST_INSTALLATION, U } from "../db";
import { makeSigner, sshsig, type Signer } from "../installer/_release";
vi.mock("@/db/server", () => serverMock());
const key = vi.hoisted(() => ({ line: null as string | null }));
// the release key: the test key, through the one verifier (security/entitlement.ts takes it as its second argument)
vi.mock("@/security/entitlement", async (orig) => {
  const actual = await orig<typeof import("@/security/entitlement")>();
  return { ...actual, verifyEntitlementFile: (text: string) => actual.verifyEntitlementFile(text, key.line) };
});
import * as Cron from "@/app/api/v1/cron/entitlement/route";
import * as Switch from "@/app/api/v1/admin/entitlement/fetch/route";
import { canonicalBytes, ENTITLEMENT_FILE_MAX_BYTES, ENTITLEMENT_NAMESPACE, keyFingerprint } from "@/security/entitlement";

const SECRET = ["entitlement", "job", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const ENDPOINT = "https://entitlement.example.test/";
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const count = async (t: string) => (await q<{ n: number }>(`select count(*)::int as n from ${t}`))[0].n;
const run = (auth: string | null = `Bearer ${SECRET}`) => res(Cron.GET(new Request("http://test.local/api/v1/cron/entitlement", auth ? { headers: { authorization: auth } } : {})));
const turn = (s: string) => res(Switch.PUT(req("PUT", { state: s, requestId: randomUUID() }, "http://test.local/api/v1/admin/entitlement/fetch")));
let release: Signer;
const signed = (fields: Record<string, unknown>, signer: Signer = release) => {
  const f = { format: "cyberos-entitlement/1", installation_id: TEST_INSTALLATION, modules: ["sdd", "evolve"], not_after: "2999-01-01T00:00:00Z", serial: 1, issued_at: "2026-12-01T00:00:00Z", ...fields };
  return JSON.stringify({ ...f, signature: sshsig(canonicalBytes(f), signer, { namespace: ENTITLEMENT_NAMESPACE }) });
};
const held = async () => (await q<{ s: number }>(`select (current_entitlement() ->> 'serial')::int as s`))[0].s;

/** The endpoint's test double: each call recorded; it answers `answer`. */
let calls: Array<{ url: string; method?: string; body: unknown; headers: unknown }> = [];
let answer: () => Response | Promise<Response> = () => new Response(null, { status: 204 });
const endpoint = vi.fn(async (url: string | URL, init?: RequestInit) => {
  calls.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body)), headers: init?.headers });
  return answer();
});

beforeAll(async () => {
  state.db = await openLocal(); ({ project: state.project } = await seed(state.db)); state.actor = U.stephen;
  release = makeSigner("entitlement test key"); key.line = release.line;
  // the release migration's row for this key (ADR-018 point 2), then a file for this installation signed with it
  await q(`insert into entitlement_signers (fingerprint, release) values ($1, 'test release')`, [keyFingerprint(release.line)]);
  const f = JSON.parse(signed({ serial: 100 })) as Record<string, unknown>;
  await q(`select install_entitlement($1::jsonb, $2, 'installer')`, [JSON.stringify(f), keyFingerprint(release.line)]);
  process.env.CRON_SECRET = SECRET; process.env.ENTITLEMENT_ENDPOINT = ENDPOINT;
  vi.stubGlobal("fetch", endpoint);
});
afterAll(() => { delete process.env.CRON_SECRET; delete process.env.ENTITLEMENT_ENDPOINT; vi.unstubAllGlobals(); });
beforeEach(() => { calls = []; answer = () => new Response(null, { status: 204 }); as(U.stephen); });

describe("S's switch of the entitlement fetch (REQ-UPD-02, REQ-CH-06)", () => {
  it("is off by default, and while it is off the job sends no request", async () => {
    expect((await q<{ s: string }>(`select entitlement_fetch_state() as s`))[0].s).toBe("off");
    const r = await run();
    expect([r.status, r.body]).toEqual([200, { outcome: "skipped", reason: "the entitlement fetch is off" }]);
    expect(calls).toEqual([]);
  });
  it("anyone but S is refused core:not_owner and nothing is stored; signed out is 401", async () => {
    for (const who of [U.demo, U.pending, U.outsider]) {
      as(who);
      const r = await turn("on");
      expect([r.status, r.body.error], who).toEqual([403, "FORBIDDEN"]);
      expect(r.body.message).toMatch(/^\[core:not_owner\] /);
    }
    as(null);
    expect((await turn("on")).status).toBe(401);
    expect(await count("entitlement_fetch_switches")).toBe(0);
  });
  it("its function refuses every channel but the session (approval_needs_session), and a state other than on or off", async () => {
    await expect(q(`select set_entitlement_fetch('on', $1, $2, 'agent')`, [U.stephen, randomUUID()])).rejects.toThrow(/\[channel:approval_needs_session\]/);
    const r = await turn("sometimes");
    expect([r.status, r.body.message]).toEqual([422, expect.stringMatching(/^\[core:input_shape\]/)]);
    expect(await count("entitlement_fetch_switches")).toBe(0);
  });
  it("S turns it on: one history row with actor and time; the same state again answers unchanged and writes nothing", async () => {
    expect((await turn("on")).body).toMatchObject({ status: "set", state: "on" });
    expect((await turn("on")).body).toEqual({ status: "unchanged", state: "on" });
    expect(await q(`select state, set_by from entitlement_fetch_switches`)).toEqual([{ state: "on", set_by: U.stephen }]);
  });
});

describe("GET /api/v1/cron/entitlement (REQ-UPD-02, AC-ENT-03)", () => {
  it("without the scheduler's secret answers 401 and sends nothing", async () => {
    for (const auth of [null, "Bearer wrong", SECRET]) expect((await run(auth)).status, String(auth)).toBe(401);
    expect(calls).toEqual([]);
  });
  it("sends one POST to {endpoint}/v1/entitlement carrying only the installation id and the serial of the current file; 204 changes nothing", async () => {
    const files = await count("entitlement_files");
    const r = await run();
    expect([r.status, r.body]).toEqual([200, { outcome: "unchanged", held_serial: 100 }]);
    expect(calls).toEqual([{ url: "https://entitlement.example.test/v1/entitlement", method: "POST", body: { installation_id: TEST_INSTALLATION, serial: 100 },
      headers: { "content-type": "application/json" } }]);
    expect(Object.keys(calls[0].body as object).sort()).toEqual(["installation_id", "serial"]);
    expect(await count("entitlement_files")).toBe(files);
  });
  it("an answer of status unchanged changes nothing", async () => {
    answer = () => Response.json({ status: "unchanged" });
    const files = await count("entitlement_files");
    expect((await run()).body).toEqual({ outcome: "unchanged", held_serial: 100 });
    expect(await count("entitlement_files")).toBe(files);
  });
  it("a refused file, a failed answer or a failed request changes nothing; the current file stays", async () => {
    const files = await count("entitlement_files");
    answer = () => new Response(signed({ serial: 101 }, makeSigner("not the release key")));
    expect((await run()).body).toEqual({ outcome: "failed", reason: "entitlement:signature_invalid", held_serial: 100 });
    answer = () => new Response(signed({ serial: 100 }));
    expect((await run()).body).toEqual({ outcome: "failed", reason: "entitlement:serial_not_newer", held_serial: 100 });
    answer = () => new Response(signed({ serial: 102, installation_id: "00000000-0000-4000-8000-00000000beef" }));
    expect((await run()).body).toEqual({ outcome: "failed", reason: "entitlement:wrong_installation", held_serial: 100 });
    answer = () => new Response("not a file");
    expect((await run()).body).toEqual({ outcome: "failed", reason: "entitlement:file_malformed", held_serial: 100 });
    answer = () => new Response("unavailable", { status: 503 });
    expect((await run()).body).toEqual({ outcome: "failed", reason: "the endpoint answered 503", held_serial: 100 });
    answer = () => { throw new TypeError("fetch failed"); };
    expect((await run()).body).toEqual({ outcome: "failed", reason: "the request failed", held_serial: 100 });
    // an answer over the file's size limit: refused by its declared length, or by the bytes read (at most the limit and one)
    answer = () => new Response("x", { headers: { "content-length": String(ENTITLEMENT_FILE_MAX_BYTES + 1) } });
    expect((await run()).body).toEqual({ outcome: "failed", reason: "the answer is too large", held_serial: 100 });
    let pulled = 0;
    answer = () => new Response(new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(4096).fill(32)); } }));
    expect((await run()).body).toEqual({ outcome: "failed", reason: "the answer is too large", held_serial: 100 });
    expect(pulled * 4096).toBeLessThanOrEqual(ENTITLEMENT_FILE_MAX_BYTES + 2 * 4096);   // the read stopped near the limit
    expect(await count("entitlement_files")).toBe(files);
    expect(await held()).toBe(100);
  });
  it("a newer valid file is installed as the fetch's; it switches no module on and writes no switch row; the log holds no body", async () => {
    await q(`select set_module_state('evolve', 'off', $1, $2)`, [U.stephen, randomUUID()]);
    const switches = await count("module_switches");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    answer = () => new Response(signed({ serial: 105, modules: ["sdd", "evolve"] }));
    const r = await run();
    expect([r.status, r.body]).toEqual([200, { outcome: "installed", held_serial: 100, serial: 105 }]);
    expect(await held()).toBe(105);
    expect((await q(`select source from entitlement_files order by seq desc limit 1`))[0]).toEqual({ source: "fetch" });
    expect(await count("module_switches")).toBe(switches);
    expect((await q<{ s: string }>(`select module_state('evolve') as s`))[0].s).toBe("off");
    const lines = log.mock.calls.map((c) => String(c[0])).join("\n");
    log.mockRestore();
    expect(lines).toContain('"outcome":"installed"');
    expect(lines).not.toMatch(/signature|BEGIN SSH/);
  });
  it("without a configured https endpoint, or with S's switch off again, no request leaves", async () => {
    process.env.ENTITLEMENT_ENDPOINT = "";
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "ENTITLEMENT_ENDPOINT is not set" });
    process.env.ENTITLEMENT_ENDPOINT = "http://entitlement.example.test/";
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "ENTITLEMENT_ENDPOINT is not an https address" });
    process.env.ENTITLEMENT_ENDPOINT = ENDPOINT;
    expect((await turn("off")).body).toMatchObject({ status: "set", state: "off" });
    expect((await run()).body).toEqual({ outcome: "skipped", reason: "the entitlement fetch is off" });
    expect(calls).toEqual([]);
  });
});

describe("the Modules tab's read and a current file of another installation (REQ-ENT-02, REQ-ENT-04; review M-2, M-5)", () => {
  // a database of this describe's own: its current file changes in each case
  let main: typeof state.db;
  const view = async (actor = U.stephen) => (await q<{ v: { ending_soon: boolean; file_other_installation: boolean; file: { serial: number } | null } }>(
    `select entitlement_view('["sdd"]'::jsonb, $1) as v`, [actor]))[0].v;
  /** A current file of this installation that ends at `end`, inside a transaction the case rolls back. */
  const endingAt = async (end: string, body: () => Promise<void>) => {
    await q("begin");
    try {
      await q(`insert into entitlement_files (serial, body, key_fingerprint, source) values (900, $1::jsonb, (select key_fingerprint from entitlement_files order by seq desc limit 1), 'installer')`,
        [JSON.stringify({ format: "cyberos-entitlement/1", installation_id: TEST_INSTALLATION, modules: ["sdd"], serial: 900, issued_at: "2026-01-01T00:00:00Z", not_after: end, signature: "test" })]);
      await body();
    } finally { await q("rollback"); }
  };
  const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  beforeAll(async () => { main = state.db; state.db = await openLocal(); await seed(state.db); });
  afterAll(() => { state.db = main; });

  it("ending_soon: true 29 days before the end, false 31 days before it, false after it", async () => {
    await endingAt(days(29), async () => expect(await view()).toMatchObject({ ending_soon: true, file_other_installation: false, file: { serial: 900 } }));
    await endingAt(days(31), async () => expect((await view()).ending_soon).toBe(false));
    await endingAt(days(-1), async () => expect((await view()).ending_soon).toBe(false));
  });
  it("ending_soon is false when the release has another key: the file entitles nothing, so nothing ends (the audit of SDD-ENT-01, EN-8)", async () => {
    await endingAt(days(29), async () => {
      await q(`insert into entitlement_signers (fingerprint, release) values (repeat('a', 64), 'a later release')`);
      expect(await view()).toMatchObject({ ending_soon: false, file_other_installation: false, file: { serial: 900, key_current: false } });
      expect((await q<{ n: boolean }>(`select entitlement_notice($1) as n`, [U.stephen]))[0].n).toBe(false);
    });
  });
  it("anyone but S is refused core:not_owner", async () => {
    for (const who of [U.demo, U.pending, U.outsider]) await expect(view(who), who).rejects.toThrow(/\[core:not_owner\]/);
  });
  it("after a restore into a new project the current file names the old id: the view says so with no notice, and the fetch sends serial null", async () => {
    // a restore's outcome (installer/restore-export.mjs): the new project's own id, the export's files naming the old one. The
    // installation row is replaced here by the tables' owner with triggers off, as no route can do
    const other = "00000000-0000-4000-8000-00000000a002";
    await q("begin"); await q("set local session_replication_role = replica");
    await q("delete from installation"); await q("insert into installation (id) values ($1)", [other]); await q("commit");
    await endingAt(days(29), async () => {
      expect(await view()).toMatchObject({ file_other_installation: true, ending_soon: false });
    });
    await q(`select set_entitlement_fetch('on', $1, $2)`, [U.stephen, randomUUID()]);
    expect((await run()).body).toEqual({ outcome: "unchanged", held_serial: null });
    expect(calls).toEqual([expect.objectContaining({ body: { installation_id: other, serial: null } })]);
  });
});
