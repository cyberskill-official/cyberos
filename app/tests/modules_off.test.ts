// T-MOD01-03 deciding evidence, the jobs and the shared readers (spec §24 REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 point 3;
// DEC-248 clauses 2 and 4): while SDD is off each of its jobs, called by the scheduler, logs `skipped: module sdd off`, answers 200
// (so the scheduler does not retry) and runs nothing of its own; a caller without the scheduler's secret is still 401 first; the
// core's jobs run whatever SDD's state. One reader decides what is offered (offeredIn) and one reads a module-off code
// (moduleOffIn); an encoded spelling of a declared path is that path (servedPath); the database's refusal reaches the route as the
// reason module:module_off with the module named (DomainError).
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { as, boot, state, serverMock, res } from "./api/_harness";
import { U, asRole, withRollback } from "./db";
import { MODULES, PART_OPERATIONS, moduleOf, moduleOffIn, moduleOffMessage, moduleOffStatement, offeredIn, shownState, type ModuleStates, servedPath } from "@/domain/modules";
import { DomainError, fromPostgres } from "@/domain/errors";
vi.mock("@/db/server", () => serverMock());
import { handle } from "@/app/api/_lib";
import { GET as inferenceJob } from "@/app/api/v1/cron/inference/route";
import { GET as noticesJob } from "@/app/api/v1/cron/notices/route";
import { GET as journalCheckJob } from "@/app/api/v1/ops/journal-check/route";
import { GET as projectsRoute } from "@/app/api/v1/projects/route";
import { transitionClient } from "@/db/server";
import { mailDigest, resumedSince, runNotices, type DigestParams, type NoticeMessage } from "@/domain/notices";

/** SDD's job routes, by the path the declaration names (the first test checks the two lists are the same). */
const JOB_ROUTES: Record<string, (r: Request) => Promise<Response>> = {
  "/api/v1/cron/inference": inferenceJob, "/api/v1/cron/notices": noticesJob, "/api/v1/ops/journal-check": journalCheckJob };

const APP = join(__dirname, "..");
const SDD = MODULES.find((m) => m.id === "sdd")!;
const CORE = MODULES.find((m) => m.id === "core")!;
const SECRET = "cron-secret-for-module-tests-0123456789";
const cron = (path: string, auth: string | null = `Bearer ${SECRET}`) => new Request(`https://cyberos.test${path}`, { method: "GET", headers: auth ? { authorization: auth } : {} });
const setSdd = async (s: "on" | "off") => state.db!.query(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
const counts = async () => (await state.db!.query(`select (select count(*)::int from request_log) as l, (select count(*)::int from journal) as j, (select count(*)::int from sent_notices) as n`)).rows[0];
let saved: string | undefined;

beforeAll(async () => { await boot(); saved = process.env.CRON_SECRET; process.env.CRON_SECRET = SECRET; });
afterAll(() => { if (saved === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = saved; });
afterEach(async () => { vi.restoreAllMocks(); await setSdd("on"); });

describe("SDD's jobs while SDD is off (REQ-MOD-04: a job logs `skipped: module <id> off` and returns success)", () => {
  it("SDD declares the inference sender, the notice job and the journal check", () => {
    expect([...SDD.jobs].sort()).toEqual(Object.keys(JOB_ROUTES).sort());
  });
  it.each(SDD.jobs)("%s: 200, the skip logged, nothing of the job run or stored", async (path) => {
    const GET = JOB_ROUTES[path];
    await setSdd("off");
    const before = await counts();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const r = await res(GET(cron(path)));
    expect(r).toEqual({ status: 200, body: { skipped: "module sdd off", module: "sdd", state: "off" } });
    expect(log.mock.calls).toEqual([["skipped: module sdd off"]]);
    expect(await counts()).toEqual(before);
  });
  it.each(SDD.jobs)("%s: without the scheduler's secret still 401 first, the module's state not told", async (path) => {
    const GET = JOB_ROUTES[path];
    await setSdd("off");
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const auth of [null, "Bearer wrong-secret-0123456789"]) {
      const r = await res(GET(cron(path, auth)));
      expect(r.status).toBe(401); expect(JSON.stringify(r.body)).not.toMatch(/module|skipped/);
    }
    expect(log).not.toHaveBeenCalled();
  });
  it("every job's route runs inside handle(req, …), the guard first: no job reads its own state of the module", () => {
    for (const path of MODULES.flatMap((m) => m.jobs)) {
      const src = readFileSync(join(APP, `src/app${path}/route.ts`), "utf8");
      expect(src, path).toMatch(/export const GET = \(req: Request\) => handle\(req, async \(\) => \{/);
      expect(src, path).not.toMatch(/module_state|moduleStates/);
    }
  });
});

describe("the guard at the jobs, on its own (ADR-014 point 3, point 6)", () => {
  const ran = () => { const f = vi.fn(async () => NextResponse.json({ ran: true })); return f; };
  it("SDD on: SDD's jobs run their own code", async () => {
    for (const path of SDD.jobs) { const f = ran(); expect(await res(handle(cron(path), f))).toEqual({ status: 200, body: { ran: true } }); expect(f).toHaveBeenCalledOnce(); }
  });
  it("SDD off: the core's jobs run all the same, SDD's never", async () => {
    await setSdd("off");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const path of CORE.jobs) { const f = ran(); expect((await res(handle(cron(path), f))).body, path).toEqual({ ran: true }); expect(f).toHaveBeenCalledOnce(); }
    for (const path of SDD.jobs) { const f = ran(); expect((await res(handle(cron(path), f))).body.skipped, path).toBe("module sdd off"); expect(f).not.toHaveBeenCalled(); }
  });
  it("a state that cannot be read: 500 and the job does not run (never a guess)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const db = state.db!; const f = ran();
    await withRollback(db, async () => {   // the rollback undoes the rename, on one connection
      await db.query(`alter function module_state(text) rename to module_state_hidden`);
      expect(await res(handle(cron(SDD.jobs[0]), f))).toEqual({ status: 500, body: { error: "INTERNAL" } });
    });
    expect(f).not.toHaveBeenCalled();
  });
  // fail closed (T-MOD01-08 audit, L-6): a path no declaration entry names runs nothing
  it("a path no entry declares: 500 and nothing runs, signed in or not (never treated as the core's)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const path of ["/api/v1/not-declared", "/api/v2/projects", "/x"]) {
      expect(moduleOf(path, ["operations", "jobs"]), path).toBeNull();
      const f = ran();
      expect(await res(handle(cron(path), f)), path).toEqual({ status: 500, body: { error: "INTERNAL" } });
      expect(f, path).not.toHaveBeenCalled();
    }
  });
});

describe("the shared readers (DEC-248 clauses 2 and 4)", () => {
  it("servedPath decodes each segment, so an encoded spelling of a declared path is that path; an encoded slash stays in its segment", () => {
    expect(servedPath("https://x.test/api/v1/%70rojects/a")).toBe("/api/v1/projects/a");
    expect(moduleOf(servedPath("https://x.test/api/v1/%70rojects"), ["operations"])?.id).toBe("sdd");
    expect(servedPath("https://x.test/api/v1/projects/a%2Fb")).toBe("/api/v1/projects/a%2Fb");
    expect(servedPath("https://x.test/api//v1/./projects/../projects")).toBe("/api/v1/projects");
    expect(servedPath("https://x.test/api/v1/%E0%A4%A")).toBe("/api/v1/%E0%A4%A");   // undecodable: kept as written
  });
  it("each screen part that sends a module's requests names a declared operation of that module, SDD's today", () => {
    for (const [part, op] of Object.entries(PART_OPERATIONS)) {
      expect(moduleOf(op, ["operations"])?.id, part).toBe("sdd");
      expect(offeredIn({ sdd: "off", evolve: "off" }, op), part).toBe(false);
    }
  });
  it("offeredIn: an off module's screens, tabs and operations are not offered, nor an unread one's (the one fallback); the core's always are", () => {
    for (const href of ["/projects/x", "/admin?tab=projects", "/devices", "/api/v1/me/notices", "/help/example?stage=spec"]) {
      expect(offeredIn({ sdd: "on", evolve: "off" }, href), href).toBe(true);
      expect(offeredIn({ sdd: "off", evolve: "off" }, href), href).toBe(false);
      // a state that could not be read is treated as off for what is shown and offered (review round 2, L4)
      expect(offeredIn({ sdd: null, evolve: "off" }, href), href).toBe(false);
      expect(offeredIn({}, href), href).toBe(false);
      expect(offeredIn({ sdd: "on", evolve: null }, href), href).toBe(true);   // another module's failed read changes nothing here
    }
    for (const href of ["/", "/admin", "/admin?tab=people", "/admin?tab=modules", "/admin#admission", "/help", "/api/v1/health", "/nowhere"])
      for (const states of [{ sdd: "off", evolve: "off" }, { sdd: null, evolve: null }, {}] as ModuleStates[]) expect(offeredIn(states, href), href).toBe(true);
  });
  it("shownState: the state read, or off when it could not be read", () => {
    expect([shownState({ sdd: "on" }, "sdd"), shownState({ sdd: "off" }, "sdd"), shownState({ sdd: null }, "sdd"), shownState({}, "sdd")])
      .toEqual(["on", "off", "off", "off"]);
  });
  it("moduleOffIn reads `[module:<id>:off]` first in a message, for a switchable module only", () => {
    expect(moduleOffIn(moduleOffMessage(SDD))).toBe(SDD);
    expect(moduleOffIn("[module:core:off] x")).toBeNull();
    expect(moduleOffIn("[module:rehearsal:off] x")).toBeNull();
    expect(moduleOffIn("refused: [module:sdd:off]")).toBeNull();
    expect(moduleOffIn("[module:not_owner] Only the organization owner switches a module on or off.")).toBeNull();
    expect(moduleOffIn(undefined)).toBeNull();
  });
  it("the statement names the module, that it is off, and that the organization owner switches it on; the message leads with the code", () => {
    expect(moduleOffStatement(SDD)).toBe("SDD (Spec-Driven Delivery) is off on this installation. The organization owner switches it on, on the Organization screen's Modules tab.");
    expect(moduleOffMessage(SDD)).toBe(`[module:sdd:off] ${moduleOffStatement(SDD)}`);
  });
  it("the route's and the database's refusals both carry the reason module:module_off and the module", () => {
    for (const e of [new DomainError("UNPROCESSABLE", moduleOffMessage(SDD)),
      fromPostgres({ message: "ERR_UNPROCESSABLE: [module:sdd:off] this module is off on this installation; the organization owner switches it on" })])
      expect(e).toMatchObject({ code: "UNPROCESSABLE", status: 422, reason: "module:module_off", module: "sdd" });
    expect(new DomainError("FORBIDDEN", "[module:not_owner] Only the organization owner switches a module on or off.")).toMatchObject({ reason: "module:not_owner" });
    expect(new DomainError("FORBIDDEN", "[module:not_owner] x").module).toBeUndefined();
  });
  it("one module-off sentence: the database's refusal reaches the person worded as the route's guard words it (review round 1, L3)", () => {
    // the trigger's text as migration 0144 raises it, read from the migration itself
    const raised = /raise exception '(ERR_UNPROCESSABLE: \[module:%:off\][^']*(?:''[^']*)*)'/.exec(readFileSync(join(__dirname, "../supabase/migrations/0144_module_record_guards.sql"), "utf8"))![1]
      .replace("%", "sdd").replace(/''/g, "'");
    const e = fromPostgres({ message: `${raised}\nCONTEXT: PL/pgSQL function module_record_guard() line 12 at RAISE` });
    expect(e).toMatchObject({ code: "UNPROCESSABLE", reason: "module:module_off", module: "sdd", message: moduleOffMessage(SDD) });
    // any other refusal keeps its own text
    expect(fromPostgres({ message: "ERR_UNPROCESSABLE: body must be a JSON object" })).toMatchObject({ message: "body must be a JSON object" });
    expect(fromPostgres({ message: "ERR_UNPROCESSABLE: [module:core:off] x" })).toMatchObject({ message: "[module:core:off] x" });   // not a switchable module
  });
});

// T-MOD01-04 deciding evidence, switching on (spec §24 REQ-MOD-06, AC-MOD-03 switching-on part; ADR-014 point 5; plan §6 row MOD-03):
// nothing is replayed. Every SDD table reads the same before S switches SDD off and after S switches it on, and its routes answer
// as before; an inference job whose expiry or lease passed while SDD was off is left as stored by the skipped job and then ends by
// its stored times, no deadline recomputed; the notice job's run after switching on sends nothing when nothing grew.
// The notice job tells its first run after switching on by module_status's `since` (migration 0143, src/ops/moduleStatus.ts): a person
// whose kept observation is older than the switch is decided as a run with no growth, the kept count advanced to the current count,
// nothing sent, whether the growth came before the switch off or through the core while SDD was off (a person waiting for admission).
// A person never reached is decided so too when they were admitted before the switch, in a project or not (the job could reach them
// then); a person admitted after the switch gets their first notice as usual (review round 2, M1; T-STATE02-05).
describe("switching SDD on replays nothing (REQ-MOD-06, AC-MOD-03; ADR-014 point 5)", () => {
  const SDD_KINDS = [...SDD.recordKinds].sort();
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
  /** Every SDD table's row count and the digest of its rows, read in one order. */
  const digests = async () => {
    const out: Record<string, [number, string]> = {};
    for (const t of SDD_KINDS) {
      const r = (await q<{ n: number; h: string }>(`select count(*)::int as n, md5(coalesce(string_agg(x::text, E'\\n' order by x::text collate "C"), '')) as h from public."${t}" x`))[0];
      out[t] = [r.n, r.h];
    }
    return out;
  };
  const projectsRead = async () => res(projectsRoute(new Request("http://test.local/api/v1/projects")));

  it("every SDD table is equal before switching off and after switching on; the switch adds two history rows; routes answer as before", async () => {
    as(U.stephen);
    const before = await digests(); const read = await projectsRead();
    expect(read.status).toBe(200);
    expect(before.projects[0]).toBeGreaterThan(0); expect(before.memberships[0]).toBeGreaterThan(0);
    const switches = (await q<{ n: number }>(`select count(*)::int as n from module_switches`))[0].n;
    await setSdd("off");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const path of SDD.jobs) expect((await res(JOB_ROUTES[path](cron(path)))).body.skipped, path).toBe("module sdd off");   // the runs skipped while off
    expect((await projectsRead()).body.reason).toBe("module:module_off");
    await setSdd("on");
    expect(await digests()).toEqual(before);
    expect((await q<{ n: number }>(`select count(*)::int as n from module_switches`))[0].n).toBe(switches + 2);
    expect(await projectsRead()).toEqual(read);
  });

  it("an inference job whose expiry or lease passed while SDD was off stays as stored while off, then ends by its stored times", async () => {
    const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`, [`c-${randomUUID()}`]))[0].id;
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, profile, U.stephen]);   // selected: no refusal ends the jobs
    const draft = (await q<{ r: { draft_id: string } }>(`select create_draft($1, 'Switching on', $2, $3) as r`, [state.project, U.stephen, randomUUID()]))[0].r.draft_id;
    const conv = (await q<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [state.project, draft, U.stephen]))[0].id;
    const job = async (status: string, expires: string, lease: string | null) => (await q<{ id: string }>(`insert into inference_jobs (project_id, conversation_id, profile_id, status,
      request, request_sha256, expires_at, lease_until, claim_id, request_id, created_by) values ($1, $2, $3, $4, '{}', repeat('0', 64), now() + $5::interval,
      now() + $6::interval, case when $4 = 'claimed' then gen_random_uuid() end, $7, $8) returning id`, [state.project, conv, profile, status, expires, lease, randomUUID(), U.stephen]))[0].id;
    // the times as they will have passed while SDD is off: one job's expiry, another's lease with its expiry still ahead
    const expired = await job("queued", "-1 minute", null), lapsed = await job("claimed", "10 minutes", "-1 minute");
    const stored = async () => q<{ id: string; status: string; expires_at: string }>(`select id, status, expires_at::text from inference_jobs where id = any($1) order by id`, [[expired, lapsed]]);
    const asStored = await stored();
    await setSdd("off");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect((await res(inferenceJob(cron("/api/v1/cron/inference")))).body.skipped).toBe("module sdd off");
    // nothing ends them while off: under service_role, as the job's request runs (the login role here is the tables' owner, an
    // owner session the guard accepts; ADR-014 point 4, revision v0.26.1)
    await expect(asRole(state.db!, "service_role", () => state.db!.query(`select expire_jobs()`))).rejects.toThrow(/\[module:sdd:off\]/);
    expect(await stored()).toEqual(asStored);
    await setSdd("on");
    // the first sweep after the switch: the expired job is never sent; the server's lapsed send is in the sweep's list (0153,
    // REC-AUDIT-006 DB1-2), so its claim runs expire_jobs, which ends the one and requeues the other by their stored times
    expect((await res(inferenceJob(cron("/api/v1/cron/inference")))).body).toMatchObject({ attempted: 1 });
    await q(`select expire_jobs()`);   // as every reader of a job runs it first (inference_job_view, the connector's claim)
    const after = await stored();
    const by = (id: string) => after.find((x) => x.id === id)!, was = (id: string) => asStored.find((x) => x.id === id)!;
    expect(by(expired)).toEqual({ ...was(expired), status: "expired" });
    // the lease lapsed: requeued with its stored expiry, then claimed as the next send; this profile has no key, so the send ends refused
    const lapsedRow = (await q<{ status: string; refusal_reason: string; availability: { event: string }[] }>(`select status, refusal_reason, availability from inference_jobs where id = $1`, [lapsed]))[0];
    expect(lapsedRow.availability.map((x) => x.event)).toContain("lease_lapsed");
    expect(lapsedRow).toMatchObject({ status: "refused", refusal_reason: "key_unavailable" });
  });

  describe("the notice job", () => {
    const PARAMS: DigestParams = { N: 1024, r: 8, p: 1, keylen: 32 };
    const ENV = { NOTICE_SMTP_HOST: "127.0.0.1", NOTICE_SMTP_PORT: "587", NOTICE_SMTP_USER: "notices", NOTICE_SMTP_PASSWORD: "pppppppp",
      NOTICE_FROM: "sdd@example.test", ORGANIZATION_NAME: "Example Organization", APP_ORIGIN: "https://sdd.example.test" };
    const S_EMAIL = "approver.synthetic@example.test";
    const sent: NoticeMessage[] = [];
    /** One run of the notice job at the time now (as in service: the switch's time is the database clock's), or `hours` later;
     *  what it sends is recorded, nothing goes out. */
    const run = async (hours = 0) => {
      const at = Date.now() + hours * 60 * 60 * 1000;
      const before = sent.length;
      const r = await runNotices(transitionClient(), { env: ENV, now: () => new Date(at), notifier: { notify: async () => undefined },
        send: async (m) => { sent.push(m); return "sent"; } });
      expect(r.state).toBe("verified");
      return sent.slice(before).map((m) => m.to);
    };
    const waiting = () => q(`insert into users (id, email) values ($1, $2)`, [randomUUID(), `waiting.${randomUUID().slice(0, 6)}@example.test`]);
    const kept = () => q(`select user_id, last_count from notice_observations order by user_id`);
    const keptOfS = async () => (await q<{ n: number }>(`select last_count as n from notice_observations where user_id = $1`, [U.stephen]))[0].n;
    beforeAll(async () => {
      const salt = "ab".repeat(16);
      await q(`select record_mail_verification($1, $2, $3, $4, $5, $6, $7)`, [ENV.NOTICE_SMTP_HOST, 587, ENV.NOTICE_SMTP_USER, ENV.NOTICE_FROM,
        mailDigest({ host: ENV.NOTICE_SMTP_HOST, port: ENV.NOTICE_SMTP_PORT, user: ENV.NOTICE_SMTP_USER, password: ENV.NOTICE_SMTP_PASSWORD, from: ENV.NOTICE_FROM }, salt, PARAMS),
        salt, JSON.stringify(PARAMS)]);
      await run();   // the kept counts as they are now
      await run();   // and the email of the unattended override acts that other test files left in the database, if there are any
    });

    it("with nothing grown, the first run after switching on sends nothing and keeps the counts", async () => {
      const before = await kept();
      await setSdd("off"); await setSdd("on");
      expect(await run()).toEqual([]);
      expect(await kept()).toEqual(before);
    });

    it("growth before the switch off, with no run in between: the first run after switching on sends nothing and advances the count", async () => {
      const before = await keptOfS();
      await waiting();   // one more person waiting for admission: S's turn grows
      await setSdd("off"); await setSdd("on");
      expect(await run()).toEqual([]);
      expect(await keptOfS()).toBe(before + 1);   // advanced as with no growth (a suppressed notice would keep the count)
    });

    it("growth through the core while SDD was off (a person waiting for admission): nothing sent after switching on, the count advanced", async () => {
      const before = await keptOfS();
      await setSdd("off");
      await waiting();   // the core's write: users is not an SDD record kind
      await setSdd("on");
      expect(await run()).toEqual([]);
      expect(await keptOfS()).toBe(before + 1);
    });

    it("module_status answers the state and since when (the newest switch's time); module_state reads its state from it", async () => {
      const [row] = await q<{ state: string; since: Date; newest: Date; one: string }>(`select s.state, s.since, module_state('sdd') as one,
        (select max(set_at) from module_switches where module = 'sdd') as newest from module_status('sdd') s`);
      expect(row).toMatchObject({ state: "on", one: "on" }); expect(row.since).toEqual(row.newest);
      expect(await q(`select state, since from module_status('evolve')`)).toEqual([{ state: "off", since: null }]);   // never switched: the default
    });

    it("after that first run, growth is notified as before (two hours on, outside the hourly limit)", async () => {
      await waiting();
      expect(await run(2)).toEqual([S_EMAIL]);
    });

    /** One item of the person's own turn: an open question of a conversation they started. */
    const ownItem = async (id: string, title: string) => {
      const draft = (await q<{ r: { draft_id: string } }>(`select create_draft($1, $2, $3, $4) as r`, [state.project, title, id, randomUUID()]))[0].r.draft_id;
      const conv = (await q<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [state.project, draft, id]))[0].id;
      await q(`insert into questions (conversation_id, project_id, seq, text, created_by) values ($1, $2, 1, 'Which users?', $3)`, [conv, state.project, id]);
    };
    /** An admitted person, never reached by a run, in the project, with one item of their own turn,
     *  so their count is 1 and their kept count 0. `between` runs after the admission, before the joining. */
    const newMember = async (tag: string, between: () => Promise<void> = async () => undefined) => {
      const id = randomUUID(), email = `${tag}.${id.slice(0, 6)}@example.test`;
      await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, email]);
      await between();
      await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
      await ownItem(id, `Draft of ${tag}`);
      expect(await q(`select count(*)::int as n from notice_observations where user_id = $1`, [id])).toEqual([{ n: 0 }]);
      return { id, email };
    };
    const keptOf = async (id: string) => (await q<{ n: number }>(`select last_count as n from notice_observations where user_id = $1`, [id]))[0]?.n;

    it("a person never reached who was admitted before the switch: nothing sent after switching on, the count advanced (M1)", async () => {
      const a = await newMember("before");   // reachable before the switch, never reached: no run between
      await setSdd("off"); await setSdd("on");
      const [p] = (await q<{ r: Array<{ user_id: string; observed_at: string | null; admitted_at: string }> }>(`select notice_people() as r`))[0].r.filter((x) => x.user_id === a.id);
      expect(p.observed_at).toBeNull(); expect(new Date(p.admitted_at).getTime()).toBeGreaterThan(0);
      expect(await run(4)).not.toContain(a.email);
      expect(await keptOf(a.id)).toBe(1);
    });

    it("a person admitted before the switch who joins a project after it, never reached: nothing sent for the time before, and the next growth is notified", async () => {
      const a = await newMember("joined", async () => { await setSdd("off"); await setSdd("on"); });
      expect(await run(4)).not.toContain(a.email);
      expect(await keptOf(a.id)).toBe(1);
      await ownItem(a.id, "A second draft");
      expect(await run(6)).toContain(a.email);
    });

    // Each combination of the three times: before the switch, after it, or null. The job takes no person without an admission and does
    // not start without a verification, so a null of these two cannot come from the database; it silences nobody by itself.
    const NEW = "REQ-DAY-06: a new admission, so the count since the last notice decides";
    const NOT_LISTED = "REQ-DAY-06: the job is for each admitted person, so it lists nobody else";
    const REACHED = "ADR-014 point 5: only the first run after the switch on sends nothing, and that run is over";
    const RESUMED = "REQ-MOD-06: a notice that would have been sent then is not sent later";
    const NO_MAIL = "ADR-012 point 3: the first run after verification sends one notice to each person with something waiting";
    it.each([
      // admitted, observed, verified, no notice for the time before, the approved text
      ["before", "before", "before", true, RESUMED],
      ["before", "before", "after", true, RESUMED],   // the observation shows that the mail was verified before the switch, too
      ["before", "before", null, true, RESUMED],      // the observation decides, not the null
      ["before", "after", "before", false, REACHED],
      ["before", "after", "after", false, REACHED],
      ["before", "after", null, false, REACHED],
      ["before", null, "before", true, RESUMED],
      ["before", null, "after", false, NO_MAIL],
      ["before", null, null, false, NO_MAIL],
      ["after", "before", "before", false, NEW],
      ["after", "before", "after", false, NEW],
      ["after", "before", null, false, NEW],
      ["after", "after", "before", false, NEW],
      ["after", "after", "after", false, NEW],
      ["after", "after", null, false, NEW],
      ["after", null, "before", false, NEW],
      ["after", null, "after", false, NEW],
      ["after", null, null, false, NEW],
      [null, "before", "before", false, NOT_LISTED],
      [null, "before", "after", false, NOT_LISTED],
      [null, "before", null, false, NOT_LISTED],
      [null, "after", "before", false, NOT_LISTED],
      [null, "after", "after", false, NOT_LISTED],
      [null, "after", null, false, NOT_LISTED],
      [null, null, "before", false, NOT_LISTED],
      [null, null, "after", false, NOT_LISTED],
      [null, null, null, false, NOT_LISTED],
    ] as const)("resumedSince: admitted %s, observed %s, verified %s: %s (%s)", (admitted, observed, verified, expected, source) => {
      const time = { before: "2026-12-01T09:00:00Z", after: "2026-12-01T11:00:00Z" };
      const at = (x: "before" | "after" | null) => x && time[x];
      const p = { admitted_at: at(admitted), observed_at: at(observed) };
      expect(resumedSince(p, new Date("2026-12-01T10:00:00Z"), at(verified)), source).toBe(expected);
      expect(resumedSince(p, null, at(verified)), "never switched: nothing to resume").toBe(false);
    });

    it("a person admitted after the switch on, never reached, gets their first notice (M1)", async () => {
      await setSdd("off"); await setSdd("on");
      const b = await newMember("after");
      expect(await run(6)).toContain(b.email);
      expect(await keptOf(b.id)).toBe(1);
    });
  });
});
