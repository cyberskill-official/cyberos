// The notice job (T-DAY01-05; spec REQ-DAY-05, REQ-DAY-06, AC-DAY-04, AC-78; ADR-012 points 3 to 7; plan §6 rows DAY-04 and 78),
// against PGlite with every migration and the in-process SMTP sink, on a fake clock. Synthetic, low-entropy values only.
import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mailDigest, noticeMessage, RECORD_RETRY_MS, runNotices, sendNotice, type DigestParams, type NoticeDeps } from "@/domain/notices";
import { alertText, type Alert } from "@/ops/alerts";
import { asRole, entitleModules, open, openLocalAt, seed, U, withRollback, type Db } from "./db";
import { startSink, type Sink, type SinkMessage } from "./support/smtp_sink";
import { teamFixtures } from "./team-fixtures";
import { onlyAsKindMapKey } from "./kind-map";
import { ROW_FUNCTIONS } from "./api/_harness";

const PARAMS: DigestParams = { N: 1024, r: 8, p: 1, keylen: 32 };
const ENV = { NOTICE_SMTP_HOST: "127.0.0.1", NOTICE_SMTP_PORT: "587", NOTICE_SMTP_USER: "notices", NOTICE_SMTP_PASSWORD: "pppppppp",
  NOTICE_FROM: "sdd@example.test", ORGANIZATION_NAME: "Example Organization", APP_ORIGIN: "https://sdd.example.test" };
const mail = (e: Record<string, string>) => ({ host: e.NOTICE_SMTP_HOST, port: e.NOTICE_SMTP_PORT, user: e.NOTICE_SMTP_USER, password: e.NOTICE_SMTP_PASSWORD, from: e.NOTICE_FROM });
const at = (hms: string) => Date.parse(`2026-11-28T${hms}Z`);
const EMAIL = { stephen: "approver.synthetic@example.test", demo: "reviewer.synthetic@example.test", outsider: "outsider@example.test" };

let sink: Sink;
const produced: SinkMessage[] = [];   // every message this file's runs produced, for the content scan
beforeAll(async () => { sink = await startSink(); });
afterAll(async () => { await sink.close(); });

/** A fresh installation, verified (unless `verified` is false), with a job bound to the sink, a fake clock and a recording notifier. */
async function world(o: { verified?: boolean; env?: Record<string, string> } = {}) {
  const db: Db = await open(); await seed(db);
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
  // on a shared database the GOD record keeps the entries of other tests (tests/db.ts openRemote): their approver starts after them,
  // with a row that no run observed
  await q(`insert into notice_observations (user_id, last_count, observed_at, god_seq)
             select $1, 0, null, (select max(seq) from god_record) where exists (select 1 from god_record)`, [U.stephen]);
  let t = at("10:00:12"); let tick = 0;
  const client = { rpc: async (fn: string, args: Record<string, unknown>) => {
    if (fn === "resume_view") t += tick;   // each reached person takes `tick` ms of the run (the deadline cases)
    const k = Object.keys(args);
    if (ROW_FUNCTIONS.has(fn))   // a table, as PostgREST answers it: an array of rows, JSON values
      return { data: (await q<{ r: unknown }>(`select to_jsonb(t) as r from ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) t`, k.map((n) => args[n]))).map((x) => x.r), error: null };
    try { return { data: (await q<{ r: unknown }>(`select ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`, k.map((n) => args[n])))[0].r, error: null }; }
    catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  } } as unknown as SupabaseClient;
  const verify = async () => {
    const salt = randomBytes(16).toString("hex");
    await q(`select record_mail_verification($1, $2, $3, $4, $5, $6, $7)`, [ENV.NOTICE_SMTP_HOST, 587, ENV.NOTICE_SMTP_USER, ENV.NOTICE_FROM, mailDigest(mail(ENV), salt, PARAMS), salt, JSON.stringify(PARAMS)]);
  };
  if (o.verified !== false) await verify();
  const alerts: Alert[] = [];
  const deps = (extra: Partial<NoticeDeps> = {}): NoticeDeps => ({ env: o.env ?? ENV, now: () => new Date(t), notifier: { notify: async (a) => { alerts.push(a); } },
    send: async (m, s) => { const before = sink.messages.length; const r = await sendNotice(m, s, { port: sink.port, ca: sink.ca }); produced.push(...sink.messages.slice(before)); return r; }, ...extra });
  const run = (extra: Partial<NoticeDeps> = {}) => runNotices(client, deps(extra));
  const pending = async () => { await q(`insert into users (id, email, admitted_at) values ($1, $2, null)`, [randomUUID(), `waiting${randomUUID().slice(0, 4)}@example.test`]); };
  const kept = async (user: string) => (await q<{ n: number }>(`select last_count as n from notice_observations where user_id = $1 and observed_at is not null`, [user]))[0]?.n;
  const rows = () => q<{ recipient: string; count: number; outcome: string; sent_at: Date }>(`select recipient, count, outcome, sent_at from sent_notices order by sent_at, recipient`);
  const start = sink.messages.length;   // the sink is shared by the file: count this world's messages only
  const to = (addr: string) => sink.messages.slice(start).filter((m) => m.to.includes(addr)).length;
  return { db, q, client, alerts, run, deps, verify, pending, kept, rows, to, set: (hms: string) => { t = at(hms); }, setTick: (ms: number) => { tick = ms; } };
}

describe("cadence (plan §6 row DAY-04, on a fake clock)", () => {
  it("the first run after verification sends one notice to each person with something waiting; a run with no growth sends none", async () => {
    const w = await world();   // the seed's person waiting for admission: one item in the owner's (S's) turn; the others have none
    const r = await w.run();
    expect(r).toMatchObject({ state: "verified", reached: 3, sent: 1, complete: true });
    expect(w.to(EMAIL.stephen)).toBe(1);
    expect(await w.kept(U.stephen)).toBe(1);
    w.set("10:15:12");
    expect((await w.run()).sent).toBe(0);
    expect(w.to(EMAIL.stephen)).toBe(1);
  });
  it("a waiting approval request counts and adds the inbox's content-free line (REQ-INB-05; T-AGT01-03)", async () => {
    const w = await world();
    const secret = "the-request-text-that-stays-out-of-the-email";
    const subject = JSON.stringify({ amount_usd: 9, what: secret });
    await w.q(`insert into approval_requests (kind, subject, subject_sha256, reason, if_granted, if_declined, raised_by)
               values ('spending', $1::jsonb, request_subject_sha256('spending', $1::jsonb), $2, 'Goes on.', 'Stops.', $3)`, [subject, secret, U.demo]);
    const r = await w.run();
    expect(r.sent).toBe(1);
    expect(await w.kept(U.stephen)).toBe(2);   // the seed's waiting person and the request
    const mail = sink.messages.filter((m) => m.to.includes(EMAIL.stephen)).at(-1)!.data.replace(/=\r\n/g, "");   // quoted-printable soft breaks
    expect(mail).toContain("Subject: 2 waiting for you in Example Organization");
    expect(mail).toContain("1 item waits for you in Example Organization.");
    expect(mail).toMatch(/1 approval request waits for you in Example Organization\. Open the approval inbox: \S+\/inbox/);
    expect(mail).not.toContain(secret);
  });
  it("the entitlement's 30-day notice counts one and adds one content-free line, for the organization owner only (REQ-ENT-04; T-ENT01-03)", async () => {
    const w = await world();
    await withRollback(w.db, async () => {   // the accepted files are kept for ever, so a stored test file would stay in the staging database
      const end = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
      const file = (serial: number, notAfter: string, id = "(select id::text from installation)") => w.q(`insert into entitlement_files (serial, body, key_fingerprint, source)
        select $1::int, jsonb_build_object('format', 'cyberos-entitlement/1', 'installation_id', ${id}, 'modules', '["sdd", "evolve"]'::jsonb, 'serial', $1::int,
          'issued_at', '2026-01-01T00:00:00Z', 'not_after', $2::text, 'signature', 'test'), (select fingerprint from entitlement_signers order by added_at desc limit 1), 'installer'`, [serial, notAfter]);
      await w.pending();   // the owner's two waiting people: the notice must not hide in the count of My work
      await file(901, end(31)); await w.run();
      expect([w.to(EMAIL.stephen), await w.kept(U.stephen)]).toEqual([1, 2]);   // 31 days before the end: no notice
      // 29 days before the end: one more email to the owner, and none to the others
      await file(902, end(29)); w.set("11:00:12");
      expect(await w.run()).toMatchObject({ sent: 1, complete: true });
      expect([w.to(EMAIL.stephen), w.to(EMAIL.demo), w.to(EMAIL.outsider), await w.kept(U.stephen), await w.kept(U.demo)]).toEqual([2, 0, 0, 3, 0]);
      const mail = sink.messages.filter((m) => m.to.includes(EMAIL.stephen)).at(-1)!.data.replace(/=\r\n/g, "").replace(/=3D/g, "=");
      expect(mail).toContain("Subject: 3 waiting for you in Example Organization");
      expect(mail).toContain("2 items wait for you in Example Organization.");
      expect(mail).toContain("1 notice about your entitlement waits for you in Example Organization. Open the Modules tab: https://sdd.example.test/admin?tab=modules");
      // no end, module or serial. Only the subject and the text are read: a random Message-ID can hold "902"
      expect(mail).toMatch(/^Subject: 3 waiting for you in Example Organization\r?$/m);
      const text = mail.slice(mail.search(/\r?\n\r?\n/)); expect(text).toContain("You can turn these emails off");
      expect(text).not.toMatch(/902|evolve|not_after/i);
      expect(text).not.toContain(end(29).slice(0, 10));
      // the notice goes one time: no email for it in the next runs
      w.set("12:30:12"); expect((await w.run()).sent).toBe(0);
      // a new file takes the notice away: the count goes down and nothing is sent
      await file(903, end(300)); w.set("14:00:12"); expect((await w.run()).sent).toBe(0);
      expect(await w.kept(U.stephen)).toBe(2);
      // the last day has the notice, the time after the end does not; a file of another installation never has it
      const notice = async (who: string | null) => (await w.q<{ n: boolean }>(`select entitlement_notice($1) as n`, [who]))[0].n;
      await file(904, end(0.01)); expect(await notice(U.stephen)).toBe(true);
      for (const who of [U.demo, U.pending, U.outsider, null]) expect(await notice(who), String(who)).toBe(false);
      await file(905, end(-0.01)); expect(await notice(U.stephen)).toBe(false);
      await file(906, "not a time"); expect(await notice(U.stephen)).toBe(false);
      await file(907, end(5), "'00000000-0000-4000-8000-00000000a0a0'"); expect(await notice(U.stephen)).toBe(false);
    });
  });
  it("the email of the entitlement's notice alone says nothing about items or requests", () => {
    const m = noticeMessage("owner@example.test", { organization: "Example Organization", count: 0, origin: "https://sdd.example.test", entitlement: true });
    expect(m.subject).toBe("1 waiting for you in Example Organization");
    expect(m.text).toBe("1 notice about your entitlement waits for you in Example Organization. Open the Modules tab: https://sdd.example.test/admin?tab=modules\n\nYou can turn these emails off on My work.\n");
  });
  it("sent at 10:00:12, grown at 10:05: the next goes at the first run at or after 11:00:12, none earlier", async () => {
    const w = await world();
    await w.run();
    expect(w.to(EMAIL.stephen)).toBe(1);
    w.set("10:05:00"); await w.pending();
    for (const hms of ["10:15:00", "10:30:00", "10:45:00", "11:00:00", "11:00:11"]) {
      w.set(hms); await w.run();
      expect(w.to(EMAIL.stephen), hms).toBe(1);
      expect(await w.kept(U.stephen), hms).toBe(1);   // a suppressed notice keeps the growth
    }
    w.set("11:00:12"); await w.run();
    expect(w.to(EMAIL.stephen)).toBe(2);
    expect(await w.kept(U.stephen)).toBe(2);
    expect(sink.messages.filter((m) => m.to.includes(EMAIL.stephen)).at(-1)!.data).toContain("Subject: 2 waiting for you in Example Organization");
  });
  it("a failed send keeps the count, records the failure and raises one alert; the next run that may send does", async () => {
    const w = await world();
    sink.refuse = true;
    try { await w.run(); } finally { sink.refuse = false; }
    expect((await w.rows()).map((r) => [r.recipient, r.count, r.outcome])).toEqual([[EMAIL.stephen, 1, "smtp_refused"]]);
    expect(await w.kept(U.stephen)).toBe(0);
    expect(w.alerts).toHaveLength(1);
    expect(w.alerts[0]).toMatchObject({ source: "notice-sender", details: { codes: { smtp_refused: 1 }, failures: 1 } });
    w.set("10:15:12"); await w.run();
    expect(w.to(EMAIL.stephen)).toBe(1);
    expect(await w.kept(U.stephen)).toBe(1);
    expect(w.alerts).toHaveLength(1);
  });
  it("a sender refused with 550 (domain not verified) is no invalid address: the count stays and the next run tries again (review H-1)", async () => {
    const w = await world();
    sink.refuse = "550 5.7.1 sender domain not verified";
    try { await w.run(); } finally { sink.refuse = false; }
    expect((await w.rows()).map((r) => r.outcome)).toEqual(["smtp_refused"]);
    expect(await w.kept(U.stephen)).toBe(0);
    w.set("10:15:12"); await w.run();
    expect(w.to(EMAIL.stephen)).toBe(1);
  });
  it("a read failing for one person ends neither the run nor its alert; that person still counts as reached (review M-1)", async () => {
    const w = await world();
    await w.q(`insert into memberships (project_id, user_id, created_by) select project_id, $1, $2 from memberships where user_id = $2 limit 1 on conflict do nothing`, [U.demo, U.stephen]).catch(() => undefined);
    let failFor: string | null = U.stephen;
    const flaky = { rpc: async (fn: string, args: Record<string, unknown>) => fn === "resume_view" && args.p_actor === failFor
      ? { data: null, error: { message: "boom" } } : (w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> }).rpc(fn, args) } as unknown as SupabaseClient;
    sink.refuse = true;   // the others' sends fail too, so the alert must carry them
    let r;
    try { r = await runNotices(flaky, w.deps()); } finally { sink.refuse = false; }
    expect(r.complete).toBe(true);
    expect(r.reached).toBeGreaterThan(1);   // the run went on past the failing person
    expect(w.alerts).toHaveLength(1);
    expect(w.alerts[0].details).toMatchObject({ errors: 1 });
    const seen = await w.q<{ n: number }>(`select count(*)::int as n from notice_observations where user_id = $1`, [U.stephen]);
    expect(seen[0].n).toBe(1);   // reached: their time advanced, their count kept
    expect(await w.kept(U.stephen)).toBe(0);
    failFor = null;
  });
  it("a notice sent but not recorded stops the run: no more mail goes out unrecorded (review R2-L-1)", async () => {
    const w = await world();
    const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> };
    const failing = { rpc: async (fn: string, args: Record<string, unknown>) => fn === "record_notice_reach" && args.p_outcome === "sent"
      ? { data: null, error: { message: "ERR_MAINTENANCE" } } : base.rpc(fn, args) } as unknown as SupabaseClient;
    await w.pending();   // something waits for the owner
    const waits: number[] = [];
    const r = await runNotices(failing, w.deps({ wait: async (ms) => { waits.push(ms); } }));
    expect(r).toMatchObject({ sent: 1, complete: false });
    expect(waits).toEqual([...RECORD_RETRY_MS]);   // each new try failed too
    expect(w.alerts).toHaveLength(1);
  });
  it("a sent notice whose record fails one time is recorded by the next try: one row, no alert, and the next run sends none (day01 R3-L-1)", async () => {
    // `lost`: the database made the record and its answer was lost; else the record itself failed
    for (const lost of [false, true]) {
      const w = await world();
      const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> };
      let failed = 0; const waits: number[] = [];
      const flaky = { rpc: async (fn: string, args: Record<string, unknown>) => {
        if (fn !== "record_notice_reach" || args.p_outcome !== "sent" || failed++ > 0) return base.rpc(fn, args);
        if (lost) await base.rpc(fn, args);
        return { data: null, error: { message: "fetch failed" } };
      } } as unknown as SupabaseClient;
      const r = await runNotices(flaky, w.deps({ wait: async (ms) => { waits.push(ms); } }));
      expect(r, `lost ${lost}`).toMatchObject({ sent: 1, complete: true, alerted: false });
      expect(waits).toEqual([RECORD_RETRY_MS[0]]);
      expect((await w.rows()).map((x) => [x.recipient, x.count, x.outcome])).toEqual([[EMAIL.stephen, 1, "sent"]]);
      expect(await w.kept(U.stephen)).toBe(1);
      w.set("10:15:12");
      expect((await w.run()).sent).toBe(0);
      expect(w.to(EMAIL.stephen)).toBe(1);
    }
  });
  it("when the database takes no write, no notice goes out: the write before the send is refused first (day01 R3-L-1)", async () => {
    const w = await world();
    const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> };
    const refusing = { rpc: async (fn: string, args: Record<string, unknown>) => fn === "record_notice_reach"
      ? { data: null, error: { message: "ERR_MAINTENANCE: [core:maintenance] recovery in progress" } } : base.rpc(fn, args) } as unknown as SupabaseClient;
    expect(await runNotices(refusing, w.deps())).toMatchObject({ sent: 0 });
    expect(w.to(EMAIL.stephen)).toBe(0);
    expect(w.alerts).toHaveLength(1);
    w.set("10:15:12"); await w.run();
    expect(w.to(EMAIL.stephen)).toBe(1);   // it goes out one time, when it can be recorded
  });
  it("address_invalid advances the count and raises one alert; the next growth tries again", async () => {
    const w = await world();
    sink.invalid.add(EMAIL.stephen);
    try {
      await w.run();
      expect((await w.rows()).map((r) => r.outcome)).toEqual(["address_invalid"]);
      expect(await w.kept(U.stephen)).toBe(1);
      expect(w.alerts.map((a) => a.details)).toEqual([{ codes: { address_invalid: 1 }, failures: 1 }]);
      w.set("10:15:12"); await w.run();
      expect(await w.rows()).toHaveLength(1);   // no growth: not tried again
      w.set("10:30:12"); await w.pending(); await w.run();
      expect((await w.rows()).map((r) => r.outcome)).toEqual(["address_invalid", "address_invalid"]);
      expect(w.alerts).toHaveLength(2);
    } finally { sink.invalid.delete(EMAIL.stephen); }
  });
  it("a person with email off gets none, and their count is kept", async () => {
    const w = await world();
    await w.q(`select set_notice_setting(false, $1, $2)`, [U.stephen, randomUUID()]);
    await w.run();
    expect(w.to(EMAIL.stephen)).toBe(0);
    expect(await w.rows()).toEqual([]);
    expect(await w.kept(U.stephen)).toBe(1);
  });
});

describe("S switches SDD off during a run (mod01-audit-journey L-4; REQ-MOD-04, AC-MOD-03)", () => {
  /** A client whose calls run as service_role, as a request's do (the test's own role owns the tables, which the module guard lets
   *  through), and that switches SDD off when `when` says so, just before that call. */
  const switching = (w: Awaited<ReturnType<typeof world>>, when: (fn: string, args: Record<string, unknown>) => boolean) => {
    const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> };
    let done = false;
    return { rpc: async (fn: string, args: Record<string, unknown>) => {
      if (!done && when(fn, args)) { done = true; await w.q(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]); }
      return asRole(w.db, "service_role", () => base.rpc(fn, args));
    } } as unknown as SupabaseClient;
  };
  /** Runs fn with the console caught; gives what it logged and what it wrote as errors. */
  const caught = async (fn: () => Promise<void>) => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined), err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try { await fn(); return { log: log.mock.calls, err: err.mock.calls }; } finally { log.mockRestore(); err.mockRestore(); }
  };
  const setSdd = (w: Awaited<ReturnType<typeof world>>, state: "on" | "off") => w.q(`select set_module_state('sdd', $1, $2, $3)`, [state, U.stephen, randomUUID()]);
  /** A run `hours` from now. A switch has the time of the database's clock, which is after each time of the fake clock. */
  const later = (w: Awaited<ReturnType<typeof world>>, hours: number) => w.run({ now: () => new Date(Date.now() + hours * 3_600_000) });
  /** SDD on again, and the next run, one hour later. */
  const onAgain = async (w: Awaited<ReturnType<typeof world>>) => { await setSdd(w, "on"); return later(w, 1); };
  /** The owner in no project: the job lists and reaches them as it does a member. */
  const inNoProject = (w: Awaited<ReturnType<typeof world>>) => w.q(`update memberships set effective_to = now() where user_id = $1`, [U.stephen]);
  it("between the route's guard and the run's own read of the state: nothing is sent, the log says why, and the run is not complete", async () => {
    const w = await world();
    const c = await caught(async () => {
      expect(await runNotices(switching(w, (fn) => fn === "module_status"), w.deps())).toEqual({ state: "verified", reached: 0, sent: 0, failures: {}, complete: false, alerted: false });
    });
    expect(c).toEqual({ log: [["skipped: module sdd off"]], err: [] });
    expect(w.to(EMAIL.stephen)).toBe(0);
  });
  it("SDD loses its entitlement at the same point: nothing is sent, the log gives that reason, and the run is not complete", async () => {
    const w = await world();
    await withRollback(w.db, async () => {   // the entitlement's records are kept, so the change is rolled back
      const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> };
      const lapsing = { rpc: async (fn: string, args: Record<string, unknown>) => {
        if (fn === "module_status") await entitleModules(w.db, ["evolve"]);
        return base.rpc(fn, args);
      } } as unknown as SupabaseClient;
      const c = await caught(async () => {
        expect(await runNotices(lapsing, w.deps())).toEqual({ state: "verified", reached: 0, sent: 0, failures: {}, complete: false, alerted: false });
      });
      expect(c).toEqual({ log: [["skipped: module sdd not entitled (not_named)"]], err: [] });
    });
    expect(w.to(EMAIL.stephen)).toBe(0);
    expect(w.alerts).toEqual([]);
  });
  it("during a send that fails: the failure is counted and raises the alert, and the log says that it has no record", async () => {
    const w = await world();
    sink.refuse = true;
    try {
      const c = await caught(async () => {
        const r = await runNotices(switching(w, (fn, args) => fn === "record_notice_reach" && args.p_outcome === "smtp_refused"), w.deps());
        expect(r).toMatchObject({ sent: 0, reached: 1, failures: { smtp_refused: 1 }, complete: false, alerted: true });
      });
      expect(c).toEqual({ log: [["skipped: module sdd off"]], err: [["notice-sender: SDD stopped during a send: one notice (smtp_refused) has no record"]] });
    } finally { sink.refuse = false; }
    expect(w.alerts).toHaveLength(1);
    expect(w.alerts[0]).toMatchObject({ source: "notice-sender", details: { codes: { smtp_refused: 1 }, failures: 1 } });
  });
  it("SDD loses its entitlement after the run started its loop: the log gives that reason, before a send and during one", async () => {
    // [the call before which it is lost, the notices sent, the error line]
    for (const [lostAt, sent, err] of [["requests_waiting", 0, []],
      ["sent", 1, [["notice-sender: SDD stopped during a send: one notice (sent) has no record"]]]] as const) {
      const w = await world();
      await withRollback(w.db, async () => {   // the entitlement's records are kept, so the change is rolled back
        const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ error: unknown }> };
        let lost = false;
        // each call runs as service_role, so that the module guard applies, and in a savepoint: a refusal does not end the transaction
        const lapsing = { rpc: async (fn: string, args: Record<string, unknown>) => {
          if (!lost && (fn === lostAt || args.p_outcome === lostAt)) { lost = true; await entitleModules(w.db, ["evolve"]); }
          return asRole(w.db, "service_role", async () => {
            await w.db.exec("savepoint one_call");
            const r = await base.rpc(fn, args);
            await w.db.exec(r.error ? "rollback to savepoint one_call" : "release savepoint one_call");
            return r;
          });
        } } as unknown as SupabaseClient;
        const c = await caught(async () => {
          expect(await runNotices(lapsing, w.deps()), lostAt).toMatchObject({ sent, reached: sent, failures: {}, complete: false, alerted: false });
        });
        expect(c, lostAt).toEqual({ log: [["skipped: module sdd not entitled (not_named)"]], err });
      });
      expect(w.to(EMAIL.stephen), lostAt).toBe(sent);
      expect(w.alerts).toEqual([]);
    }
  });
  it("a person never reached and in no project: nothing for the time before the switch on, and one notice for what comes after it", async () => {
    const w = await world(); await inNoProject(w);
    await caught(async () => { await runNotices(switching(w, (fn) => fn === "requests_waiting"), w.deps()); });
    expect(w.to(EMAIL.stephen)).toBe(0);
    expect(await onAgain(w)).toMatchObject({ sent: 0, reached: 3, complete: true });
    expect(w.to(EMAIL.stephen)).toBe(0);
    await w.pending();
    expect((await later(w, 2)).sent).toBe(1);
    expect(w.to(EMAIL.stephen)).toBe(1);
  });
  it("the mail is verified after the switch on: the first run sends one notice to each person with something waiting (ADR-012 point 3)", async () => {
    for (const member of [true, false]) {
      const w = await world({ verified: false });
      if (!member) await inNoProject(w);
      await setSdd(w, "off"); await setSdd(w, "on");
      expect((await later(w, 1)).state).toBe("not_configured");
      await w.pending(); await w.verify();
      expect((await later(w, 24)).sent, `member ${member}`).toBe(1);
      expect(w.to(EMAIL.stephen)).toBe(1);
      expect((await later(w, 26)).sent).toBe(0);
    }
  });
  /** The mail values changed after their verification: a run sends nothing. */
  const mismatch = { env: { ...ENV, NOTICE_SMTP_PASSWORD: "changed-and-not-verified" } };
  const laterWith = (w: Awaited<ReturnType<typeof world>>, hours: number, extra: Partial<NoticeDeps>) => w.run({ now: () => new Date(Date.now() + hours * 3_600_000), ...extra });
  it("the settings do not match at the first reach after the switch on: the count is kept, nothing is sent, and growth after it is sent when they match (revision v0.43, item H)", async () => {
    const w = await world();
    expect((await w.run()).sent).toBe(1);
    const kept = (await w.kept(U.stephen))!;
    await setSdd(w, "off"); await w.pending(); await setSdd(w, "on");
    const first = await laterWith(w, 1, mismatch);
    expect(first).toMatchObject({ state: "changed_since_verification", sent: 0, reached: 3, complete: true, alerted: false });
    expect(await w.kept(U.stephen)).toBe(kept + 1);   // the growth of the time off
    expect(await w.rows()).toHaveLength(1);           // no sent notice is recorded
    // one time for each person: the next run with the same settings reaches nobody
    await w.pending();
    expect(await laterWith(w, 2, mismatch)).toMatchObject({ sent: 0, reached: 0 });
    expect(await w.kept(U.stephen)).toBe(kept + 1);
    expect((await later(w, 3)).sent).toBe(1);         // the growth after that reach
    expect(w.to(EMAIL.stephen)).toBe(2);
  });
  it("a run with no switch, or a switch on that recorded no verification, reaches nobody while the settings do not match", async () => {
    const w = await world();
    expect(await laterWith(w, 1, mismatch)).toMatchObject({ state: "changed_since_verification", reached: 0, sent: 0 });
    const v = await world({ verified: false });
    await setSdd(v, "off"); await setSdd(v, "on"); await v.pending(); await v.verify();
    expect(await laterWith(v, 1, mismatch)).toMatchObject({ reached: 0, sent: 0 });
    expect((await later(v, 2)).sent).toBe(1);         // the first run with matching settings sends as ADR-012 point 3 says
  });
  it("verified before the switch on and again after it, a person never reached: no notice for the time off (item H, residual 2)", async () => {
    const w = await world();
    await setSdd(w, "off"); await setSdd(w, "on"); await w.pending();
    await w.verify();
    expect(await later(w, 1)).toMatchObject({ sent: 0, reached: 3 });
    await w.pending();
    expect((await later(w, 2)).sent).toBe(1);
  });
  it("a person whom a run leaves at its deadline gets the advance at the next run", async () => {
    const w = await world();
    await setSdd(w, "off"); await setSdd(w, "on");
    let t = Date.now() + 3_600_000;
    const clock = () => new Date(t++);   // each read of the clock is one millisecond later: a deadline of 2 reaches one person
    const one = await w.run({ ...mismatch, now: clock, deadlineMs: 2 });
    expect(one).toMatchObject({ complete: false, reached: 1 });
    t += 3_600_000;
    const two = await w.run({ ...mismatch, now: clock });
    expect(two).toMatchObject({ complete: true, reached: 2 });
    expect(await w.q(`select count(*)::int as n from notice_observations`)).toEqual([{ n: 3 }]);
  });
  it("a failed read at the first reach after the switch on records no reach: the next run makes the advance", async () => {
    const w = await world();
    await setSdd(w, "off"); await setSdd(w, "on");
    const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> };
    const failing = { rpc: async (fn: string, a: Record<string, unknown>) =>
      fn === "resume_view" && a.p_actor === U.stephen ? { data: null, error: { message: "ERR_NOT_FOUND: test" } } : base.rpc(fn, a) } as unknown as SupabaseClient;
    await caught(async () => { expect(await runNotices(failing, w.deps({ now: () => new Date(Date.now() + 3_600_000) }))).toMatchObject({ sent: 0, reached: 2, alerted: true }); });
    expect(await w.kept(U.stephen)).toBeUndefined();
    expect(await later(w, 2)).toMatchObject({ sent: 0, reached: 3 });
    expect(w.to(EMAIL.stephen)).toBe(0);
    expect(await w.kept(U.stephen)).toBeGreaterThan(0);
  });
  it("the switch on writes the record; a switch off, and a switch of another module, write none", async () => {
    for (const verified of [true, false]) {
      const w = await world({ verified });
      if (!verified) await w.q(`insert into installation_settings (id, first_owner_email) values (1, 'x@first-owner.example.test')`);   // the row exists without a verification
      await setSdd(w, "off"); await setSdd(w, "on"); await w.q(`select set_module_state('evolve', 'on', $1, $2)`, [U.stephen, randomUUID()]);
      expect(await w.q(`select module, state, mail_verified from module_switches order by seq`)).toEqual([
        { module: "sdd", state: "off", mail_verified: null }, { module: "sdd", state: "on", mail_verified: verified }, { module: "evolve", state: "on", mail_verified: null }]);
      expect(await w.q(`select mail_verified from module_status('sdd')`)).toEqual([{ mail_verified: verified }]);
    }
  });
  it.each([
    // the stored verification and the last reach against the switch on, and the record that the migration writes
    ["before", null, true], ["after", null, false], [null, null, false], ["after", "before", true], ["after", "after", false],
  ] as const)("the migration's record of an earlier switch on: verified %s, reached %s: %s", async (verified, reached, expected) => {
    const dir = join(__dirname, "..", "supabase", "migrations");
    const file = readdirSync(dir).find((x) => x.endsWith("_notice_switch_on.sql"))!;
    const old = await openLocalAt(String(Number(file.slice(0, 4)) - 1).padStart(4, "0")); const db = old as unknown as Db;
    try {
      await seed(db);
      for (const s of ["off", "on"]) await db.query(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
      const time = { before: "now() - interval '1 hour'", after: "clock_timestamp() + interval '1 hour'" };
      if (verified) {
        await db.query(`select record_mail_verification('h', 587, 'u', 'sender@example.test', $1, $2, $3)`, ["a".repeat(64), "b".repeat(32), JSON.stringify(PARAMS)]);
        await db.query(`update installation_settings set mail_verified_at = ${time[verified]}`);
      }
      if (reached) await db.query(`insert into notice_observations (user_id, last_count, observed_at) values ($1, 0, ${time[reached]})`, [U.stephen]);
      await db.exec(readFileSync(join(dir, file), "utf8"));
      expect((await db.query(`select state, mail_verified from module_switches order by seq`)).rows).toEqual([{ state: "off", mail_verified: null }, { state: "on", mail_verified: expected }]);
      await expect(db.query(`update module_switches set mail_verified = false`)).rejects.toThrow();   // the history is append-only again
    } finally { await old.close(); }
  });
  it("a person reached before the switch and admitted again after it gets a notice when their count grew", async () => {
    const w = await world();
    expect((await w.run()).sent).toBe(1);
    await setSdd(w, "off"); await setSdd(w, "on");
    await w.q(`update users set admitted_at = clock_timestamp() where id = $1`, [U.stephen]);
    await w.pending();
    expect((await later(w, 1)).sent).toBe(1);
    expect(w.to(EMAIL.stephen)).toBe(2);
  });
  it("a new person in no project gets their first notice: SDD was never off, or they were admitted after the switch on", async () => {
    for (const switched of [false, true]) {
      const w = await world(); await inNoProject(w);
      if (switched) {
        await setSdd(w, "off"); await setSdd(w, "on");
        await w.q(`update users set admitted_at = clock_timestamp() where id = $1`, [U.stephen]);
      }
      expect((await later(w, 1)).sent, `switched ${switched}`).toBe(1);
      expect(w.to(EMAIL.stephen)).toBe(1);
    }
  });
  it("before the send: nothing is sent or recorded, the log says why, no alert is raised, and after the switch on nothing goes out for that time", async () => {
    const w = await world();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined), err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const r = await runNotices(switching(w, (fn) => fn === "requests_waiting"), w.deps());
      expect(r).toMatchObject({ sent: 0, reached: 0, complete: false, alerted: false });
      expect(log.mock.calls).toEqual([["skipped: module sdd off"]]);
      expect(err.mock.calls).toEqual([]);
    } finally { log.mockRestore(); err.mockRestore(); }
    expect(w.to(EMAIL.stephen)).toBe(0);
    expect(w.alerts).toEqual([]);
    expect(await w.rows()).toEqual([]);
    expect(await w.q(`select 1 from notice_observations where observed_at is not null`)).toEqual([]);
    expect(await onAgain(w)).toMatchObject({ sent: 0, reached: 3, complete: true });
    expect(w.to(EMAIL.stephen)).toBe(0);
  });
  it("during a send: that one notice is out, the run ends without an alert, the log says that it has no record, and after the switch on no second one goes out", async () => {
    const w = await world();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined), err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const waits: number[] = [];
      const r = await runNotices(switching(w, (fn, args) => fn === "record_notice_reach" && args.p_outcome === "sent"), w.deps({ wait: async (ms) => { waits.push(ms); } }));
      expect(r).toMatchObject({ sent: 1, reached: 1, complete: false, alerted: false });
      expect(waits).toEqual([]);   // the refusal of an off module is not tried again
      expect(log.mock.calls).toEqual([["skipped: module sdd off"]]);
      expect(err.mock.calls).toEqual([["notice-sender: SDD stopped during a send: one notice (sent) has no record"]]);
    } finally { log.mockRestore(); err.mockRestore(); }
    expect(w.to(EMAIL.stephen)).toBe(1);
    expect(w.alerts).toEqual([]);
    expect(await w.kept(U.stephen)).toBe(0);   // the write before the send is there: they were reached, with their count as it was
    expect(await onAgain(w)).toMatchObject({ sent: 0, reached: 3, complete: true });
    expect(w.to(EMAIL.stephen)).toBe(1);
  });
});

describe("order, deadline and starvation", () => {
  it("a run stopped at its deadline is continued by the next from the people not yet reached; a person who keeps failing keeps nobody waiting", async () => {
    const w = await world();
    w.setTick(60_000);   // each reached person takes a minute; a 90-second deadline reaches two
    const observed = () => w.q<{ user_id: string }>(`select user_id from notice_observations where observed_at is not null order by observed_at, user_id`);
    sink.refuse = true;   // the owner's notice fails every time
    try {
      const r1 = await w.run({ deadlineMs: 90_000 });
      expect(r1).toMatchObject({ reached: 2, complete: false });
      expect((await observed()).map((r) => r.user_id)).toEqual([U.stephen, U.demo]);
      w.set("10:15:12");
      const r2 = await w.run({ deadlineMs: 90_000 });
      expect(r2).toMatchObject({ reached: 2, complete: false });
      // the one never reached first, then the longest unreached: the failing owner did not hold the others back
      // (the people one run reaches share its time, review L-2, so ties read by identifier)
      expect((await observed()).map((r) => r.user_id)).toEqual([U.demo, U.stephen, U.outsider]);
      w.set("10:30:12");
      await w.run({ deadlineMs: 90_000 });
      expect((await observed()).map((r) => r.user_id)).toEqual([U.outsider, U.stephen, U.demo]);   // the longest unreached went first
    } finally { sink.refuse = false; }
    expect(await w.kept(U.stephen)).toBe(0);
  });
});

describe("hosts, content and record", () => {
  it("the job's outbound connections go only to the configured mail host (AC-DIST-07's clause)", async () => {
    const w = await world();
    const hosts: string[] = [];
    const real = net.Socket.prototype.connect;
    const spy = vi.spyOn(net.Socket.prototype, "connect").mockImplementation(function (this: net.Socket, ...args: unknown[]) {
      // net.connect hands the socket its normalized arguments ([options, callback]); a direct call passes options, or port and host
      const first = Array.isArray(args[0]) ? args[0][0] : args[0];
      const o = typeof first === "object" && first !== null ? first as { host?: string; path?: string } : { host: typeof args[1] === "string" ? args[1] : "localhost" };
      hosts.push(String(o.host ?? o.path ?? "localhost"));
      return (real as (...x: unknown[]) => net.Socket).apply(this, args);
    });
    try { await w.run(); } finally { spy.mockRestore(); }
    expect(w.to(EMAIL.stephen)).toBe(1);
    expect(hosts.length).toBeGreaterThan(0);
    expect([...new Set(hosts)]).toEqual([ENV.NOTICE_SMTP_HOST]);
  });
  it("with the sink refusing, a gate, a draft save and a submission succeed; the failure is recorded and one alert raised", async () => {
    const w = await world();
    const f = teamFixtures(() => w.db);
    const approver = await f.person("Notice Approver"), member = await f.person("Notice Member");
    const { project, pkg } = await f.project(approver, [member]);
    const rev = await f.revision(pkg, member);
    sink.refuse = true;
    try {
      await w.run();   // the approver has a plan to decide: refused
      expect((await f.approve(rev, approver)).status).toBe("approved");
      const draft = (await f.rpc("create_draft", [project, "Notice draft", member, randomUUID()])).draft_id;
      expect((await f.rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), member, randomUUID()])).status).toBe("saved");
      const sub = await f.submit(pkg, rev, member);
      expect(sub.id).toBeTruthy();
    } finally { sink.refuse = false; }
    expect((await w.rows()).filter((r) => r.outcome === "smtp_refused").length).toBeGreaterThan(0);
    expect(w.alerts).toHaveLength(1);
    w.set("11:30:00"); await w.run();   // the content scan below reads these messages too
  });
  it("no message names a seeded project, package, draft, delivery or person; the alert holds codes and a count, never an address", async () => {
    expect(produced.length).toBeGreaterThan(0);
    const names = ["First project", "Team package", "Notice draft", "Delivery ", "Notice Approver", "Notice Member", "Team", "revision", "pending", "synthetic"];
    for (const m of produced) {
      // every line but the envelope headers (To, From, Message-ID): no record name, and no address at all, so no person
      const body = m.data.split("\r\n").filter((l) => !/^(To|From|Message-ID):/i.test(l)).join("\n");
      for (const n of names) expect(body, `${n} in a notice`).not.toContain(n);
      expect(body).not.toContain("@");
      expect(m.to).toHaveLength(1);
    }
    const msg = noticeMessage("x@example.test", { organization: "Example Organization", count: 3, origin: "https://sdd.example.test" });
    expect(Object.keys(msg)).toEqual(["to", "subject", "text"]);
    expect(alertText({ source: "notice-sender", severity: "warning", summary: "2 notices not sent", details: { codes: { smtp_refused: 2 }, failures: 2 }, at: "2026-11-28T10:00:00Z" })).not.toMatch(/@/);
  });
  it("the sent-notice table has exactly recipient, time, count, outcome, kind and its technical key; no client role holds a privilege on it", async () => {
    const w = await world({ verified: false });
    const cols = await w.q<{ c: string }>(`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = 'sent_notices' order by ordinal_position`);
    expect(cols.map((r) => r.c)).toEqual(["id", "recipient", "count", "outcome", "sent_at", "kind"]);
    for (const role of ["anon", "authenticated"]) for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"])
      expect((await w.q<{ ok: boolean }>(`select has_table_privilege($1, 'public.sent_notices', $2) as ok`, [role, p]))[0].ok, `${role} ${p}`).toBe(false);
    // no archive, bundle, handoff or projection builder reads it: only the job's four functions name it. A function that names it
    // only as a key of its literal map of record kinds names the kind and does not read the table (god_kind_names, 0148;
    // tests/kind-map.ts)
    const named = await w.q<{ f: string; src: string }>(`select p.proname as f, p.prosrc as src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosrc ~ 'sent_notices' order by 1`);
    expect(named.filter((r) => !onlyAsKindMapKey(r.src, "sent_notices")).map((r) => r.f)).toEqual(["god_notice_people", "notice_people", "record_god_notice", "record_notice_reach"]);
    expect(onlyAsKindMapKey(named.find((r) => r.f === "god_kind_names")!.src, "sent_notices")).toBe(true);
    await w.q(`select record_notice_reach($1, 1, true, $2, 'sent')`, [U.stephen, EMAIL.stephen]);
    await expect(w.q(`update sent_notices set count = 2`)).rejects.toThrow();
    await expect(w.q(`delete from sent_notices`)).rejects.toThrow();
  });
});

describe("configuration (AC-DAY-04, AC-78)", () => {
  it("with no provider configured nothing is sent and nothing recorded", async () => {
    const w = await world({ verified: false, env: { ORGANIZATION_NAME: "Example Organization", APP_ORIGIN: "https://sdd.example.test" } });
    await w.pending();
    const before = sink.messages.length;
    expect(await w.run()).toMatchObject({ state: "not_configured", reached: 0, sent: 0 });
    expect(sink.messages.length).toBe(before);
    expect(await w.rows()).toEqual([]);
    expect(await w.q(`select * from notice_observations where observed_at is not null`)).toEqual([]);
    expect((await w.q<{ s: unknown }>(`select mail_status() as s`))[0].s).toEqual({ verified_at: null, state: null, state_at: null });
  });
  it("a value written differently (a port with spaces, a padded host) still matches; a changed password sends nothing and records changed_since_verification", async () => {
    const ok = await world({ env: { ...ENV, NOTICE_SMTP_PORT: " 587 ", NOTICE_SMTP_HOST: " 127.0.0.1 " } });
    await ok.pending();
    expect((await ok.run()).state).toBe("verified");
    const w = await world({ env: { ...ENV, NOTICE_SMTP_PASSWORD: "qqqqqqqq" } });
    await w.pending();
    const before = sink.messages.length;
    expect(await w.run()).toMatchObject({ state: "changed_since_verification", reached: 0, sent: 0 });
    expect(sink.messages.length).toBe(before);
    expect(await w.rows()).toEqual([]);
    const s = (await w.q<{ s: { state: string; state_at: string } }>(`select mail_status() as s`))[0].s;
    expect(s.state).toBe("changed_since_verification");
    expect(Date.parse(s.state_at)).toBe(at("10:00:12"));
    expect((await w.q<{ v: { mail_verified: boolean } }>(`select notice_setting_view($1) as v`, [U.stephen]))[0].v.mail_verified).toBe(false);
  });
});

// review L-3 (DEC-248 clause 1): the outcome codes and the mail states are declared once; the database's check lists equal them
import { NOTICE_RUN_STATES, OUTCOMES } from "@/domain/notices";
describe("the declared codes equal the database's lists (DEC-248)", () => {
  it("sent_notices.outcome and installation_settings.mail_state", () => {
    const sql = readFileSync(new URL("../supabase/migrations/0137_notices.sql", import.meta.url), "utf8");
    const list = (re: RegExp) => [...re.exec(sql)![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(list(/outcome\s+text not null check \(outcome in \(([^)]*)\)\)/)).toEqual([...OUTCOMES]);
    expect(list(/mail_state is null or mail_state in \(([^)]*)\)/)).toEqual(["verified", "changed_since_verification"]);
  });
  // sm2 C-6: the run's states are one const list; the current schema stores every state but not_configured, which is null
  it("NOTICE_RUN_STATES equals the current schema's mail_state check plus not_configured (null)", () => {
    const snap = readFileSync(new URL("../supabase/schema.snapshot.sql", import.meta.url), "utf8");
    const stored = (text: string) => {
      const m = /CONSTRAINT installation_settings_mail_state_check CHECK \(\(\(mail_state IS NULL\) OR \(mail_state = ANY \(ARRAY\[([^\]]+)\]\)\)\)\)/.exec(text);
      if (!m) throw new Error("the schema snapshot declares no installation_settings_mail_state_check of this form");
      return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
    };
    expect(stored(snap)).toEqual(NOTICE_RUN_STATES.filter((x) => x !== "not_configured").sort());
    // a seeded drift is seen, and a changed form is an error, not a pass
    expect(stored(snap.replace("'verified'::text, ", "'verified'::text, 'paused'::text, "))).toContain("paused");
    expect(() => stored("")).toThrow(/declares no/);
  });
});

describe("the email of the unattended GOD acts (REQ-GOD-09, AC-105; ADR-012 point 8; T-GOD02-11)", () => {
  type W = Awaited<ReturnType<typeof world>>;
  /** Two people who granted an agent the override right, and an entry for each act of that agent. */
  const people = async (w: W) => {
    const add = async (name: string) => { const id = randomUUID(); await w.q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, $3, now())`, [id, `${name}@example.test`, name]); return id; };
    const agent = (await w.q<{ r: { identity_id: string } }>(`select register_service_identity('Night agent', $1, true, now() + interval '1 day', repeat('a', 64), $1, gen_random_uuid()) as r`, [U.stephen]))[0].r.identity_id;
    const grant = async (by: string) => Number((await w.q<{ s: string }>(`select append_god_entry('grant', jsonb_build_object('operation', 'grant_god', 'holder_id', $1::text, 'holder_kind', 'service',
      'granter_id', $2::text, 'approver_id', $2::text, 'subject_kind', 'god_holders', 'subject_id', gen_random_uuid()::text)) as s`, [agent, by]))[0].s);
    const act = async (by: string, grantSeq: number) => Number((await w.q<{ s: string }>(`select append_god_entry('act', jsonb_build_object('act_id', gen_random_uuid()::text, 'operation', 'grant_god',
      'holder_id', $1::text, 'holder_kind', 'service', 'approver_id', $2::text, 'subject_kind', 'users', 'subject_id', $1::text, 'cites_seq', $3::int)) as s`, [agent, by, grantSeq]))[0].s);
    return { add, grant, act };
  };
  const seqOf = async (w: W, id: string) => { const r = await w.q<{ s: string | null }>(`select god_seq as s from notice_observations where user_id = $1`, [id]); return r[0]?.s == null ? null : Number(r[0].s); };
  const god = (w: W) => w.q<{ recipient: string; count: number; outcome: string }>(`select recipient, count, outcome from sent_notices where kind = 'god' order by sent_at, recipient`);
  const last = () => decoded(sink.messages.at(-1)!.data);
  /** The body of a message, its soft line breaks and quoted signs undone. */
  const decoded = (data: string) => data.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

  it("the owner and the approver of record: the first run starts each number and sends nothing; then one email each, an hour apart, that tells only the count", async () => {
    const w = await world(); const p = await people(w); const granter = await p.add("granter");
    const g = await p.grant(granter); await w.run();
    expect(await seqOf(w, U.stephen)).not.toBeNull(); expect(await seqOf(w, granter)).toBeNull();   // no unattended act yet: not a receiver
    const first = await p.act(granter, g); await p.act(granter, g);
    const before = w.to(EMAIL.stephen);
    w.set("10:05:12"); expect(await w.run()).toMatchObject({ complete: true, sent: 1 });
    expect(await god(w)).toEqual([{ recipient: EMAIL.stephen, count: 2, outcome: "sent" }]); expect(w.to(EMAIL.stephen)).toBe(before + 1);
    expect(await seqOf(w, granter)).toBe(g);                             // the grant that made the person a receiver
    expect(last()).toContain("2 override acts were applied in Example Organization"); expect(last()).toContain("https://sdd.example.test/god");
    w.set("10:10:12"); await w.run();                                    // the granter holds no override right: no link
    expect((await god(w)).at(-1)).toEqual({ recipient: "granter@example.test", count: 2, outcome: "sent" });
    expect(last()).not.toContain("https://"); expect(last()).toContain("can show you the entries");
    await p.act(granter, g); w.set("11:05:11"); await w.run(); expect(await god(w)).toHaveLength(2);   // 59 minutes and 59 seconds after
    w.set("11:05:13"); await w.run(); expect(await god(w)).toHaveLength(3);
    expect(await seqOf(w, U.stephen)).toBe(first + 2);
    w.set("12:30:12"); await w.run(); await w.run(); expect(await god(w)).toHaveLength(4);   // the granter's third act, and then nothing new
  });
  it("only a send, or an address that the provider refuses, advances the number; a failure keeps it and the next run sends the same count", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run(); const start = await seqOf(w, U.stephen);
    const top = await p.act(U.stephen, g);
    for (const [hms, outcome, kept] of [["10:05:12", "smtp_timeout", start], ["10:10:12", "smtp_refused", start], ["10:15:12", "address_invalid", top]] as const) {
      w.set(hms); await w.run({ send: async () => outcome });
      expect((await god(w)).at(-1), outcome).toEqual({ recipient: EMAIL.stephen, count: 1, outcome });
      expect(await seqOf(w, U.stephen), outcome).toBe(kept);
    }
    expect(w.alerts.at(-1)!.source).toBe("notice-sender");
  });
  it("email off, SDD off, or mail not verified: nothing is sent and the number stays, so the count is sent after", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run(); const start = await seqOf(w, U.stephen); await p.act(U.stephen, g);
    const email = (on: boolean) => w.q(`select set_notice_setting($1, $2, gen_random_uuid())`, [on, U.stephen]);
    await email(false);
    w.set("10:05:12"); await w.run(); expect(await god(w)).toEqual([]);
    await email(true);
    await w.q(`select set_module_state('sdd', 'off', $1, gen_random_uuid())`, [U.stephen]);
    w.set("10:10:12"); await w.run(); expect(await god(w)).toEqual([]); expect(await seqOf(w, U.stephen)).toBe(start);
    await w.q(`select set_module_state('sdd', 'on', $1, gen_random_uuid())`, [U.stephen]);
    w.set("10:15:12"); await w.run(); expect(await god(w)).toEqual([{ recipient: EMAIL.stephen, count: 1, outcome: "sent" }]);
  });
  it("the turn notice is not delayed: it goes first, its hour does not read this email, and this email's hour does not read it", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run();   // a turn notice goes out: the person who waits for admission
    await p.act(U.stephen, g); w.set("10:55:12"); await w.run(); expect(await god(w)).toHaveLength(1);   // 55 minutes after it
    await w.pending(); const n = sink.messages.length; await p.act(U.stephen, g); w.set("11:01:12"); await w.run();
    expect(sink.messages.length).toBe(n + 1);                            // the turn notice, 6 minutes after the other email
    expect((await w.q(`select kind from sent_notices order by sent_at desc limit 1`))[0]).toEqual({ kind: "turn" });
    await w.pending(); w.set("12:02:12"); const m = sink.messages.length; await w.run();
    const kinds = sink.messages.slice(m).filter((x) => x.to.includes(EMAIL.stephen)).map((x) => (/override act/.test(decoded(x.data)) ? "god" : "turn"));
    expect(kinds).toEqual(["turn", "god"]);
  });
  it("a run that reaches its deadline in the turn notices sends no such email; the next run does", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run(); await p.act(U.stephen, g);
    w.setTick(60_000); w.set("10:05:12"); expect(await w.run({ deadlineMs: 90_000 })).toMatchObject({ complete: false }); expect(await god(w)).toEqual([]);
    w.setTick(0); w.set("10:20:12"); await w.run(); expect(await god(w)).toHaveLength(1);
  });
  it("a new owner starts at the last entry before their term: an act of the earlier term is not told, an act of the term is", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run();
    await p.act(U.stephen, g); const heir = await p.add("heir");
    await w.q(`update org_admins set effective_to = now() where user_id = $1 and effective_to is null`, [U.stephen]);
    await w.q(`insert into org_admins (user_id, created_by) values ($1, $2)`, [heir, U.stephen]);
    const term = Number((await w.q<{ s: string }>(`select god_holding_entry('grant', 'handover', $1, null, $2, 'installation_decisions', gen_random_uuid()) as s`, [heir, U.stephen]))[0].s ?? 0)
      || Number((await w.q<{ s: string }>(`select max(seq) as s from god_record`))[0].s);
    await p.act(U.stephen, g);
    w.set("10:05:12"); await w.run(); expect(await seqOf(w, heir)).toBe(term - 1);
    expect(await god(w)).toEqual([{ recipient: EMAIL.stephen, count: 2, outcome: "sent" }]);   // still the approver of record of both acts
    w.set("10:10:12"); await w.run();
    expect((await god(w)).at(-1)).toEqual({ recipient: "heir@example.test", count: 1, outcome: "sent" });
  });
  it("a person who has a number from before and becomes the owner is told the acts of their term only", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run(); const heir = await p.add("heir");
    await w.q(`insert into notice_observations (user_id, last_count, observed_at, god_seq) values ($1, 0, null, 0)`, [heir]);   // once an approver of record
    await p.act(U.stephen, g); await p.act(U.stephen, g);
    await w.q(`update org_admins set effective_to = now() where user_id = $1 and effective_to is null`, [U.stephen]);
    await w.q(`insert into org_admins (user_id, created_by) values ($1, $2)`, [heir, U.stephen]);
    await w.q(`select god_holding_entry('grant', 'handover', $1, null, $2, 'installation_decisions', gen_random_uuid())`, [heir, U.stephen]);
    await p.act(U.stephen, g); w.set("10:05:12"); await w.run();
    expect(await god(w)).toContainEqual({ recipient: "heir@example.test", count: 1, outcome: "sent" });
  });
  it("a person who was the owner before and is the owner again: the term starts at the last entry before the return", async () => {
    const w = await world(); const p = await people(w); const heir = await p.add("heir");
    const own = async (kind: string, who: string) => {
      await w.q(`select god_holding_entry($1, 'handover', $2, null, $3, 'installation_decisions', gen_random_uuid())`, [kind, who, U.stephen]);
      return Number((await w.q<{ s: string }>(`select max(seq) as s from god_record`))[0].s);
    };
    await own("grant", U.stephen); await own("grant", heir); const again = await own("grant", U.stephen);
    expect(Number((await w.q<{ s: string }>(`select god_owner_term_start() as s`))[0].s)).toBe(again - 1);
  });
  it("an approver of record who is not admitted gets no email and no number; the owner whose own holding a GOD act revoked gets the link", async () => {
    const w = await world(); const p = await people(w); const left = await p.add("left"); const g = await p.grant(left); await w.run();
    await w.q(`update users set admitted_at = null where id = $1`, [left]);
    await w.q(`update god_holders set effective_to = now() where user_id = $1 and effective_to is null`, [U.stephen]);
    await w.q(`update org_admins set god_revoked_at = now() where user_id = $1`, [U.stephen]);
    await p.act(left, g); w.set("10:05:12"); await w.run(); w.set("10:10:12"); await w.run();
    expect(await god(w)).toEqual([{ recipient: EMAIL.stephen, count: 1, outcome: "sent" }]); expect(await seqOf(w, left)).toBeNull();
    expect(last()).toContain("https://sdd.example.test/god");
  });
  it("when the database takes no write, no such email goes out: the write before the send is refused first", async () => {
    const w = await world(); const p = await people(w); const g = await p.grant(U.stephen); await w.run(); await p.act(U.stephen, g);
    const base = w.client as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> }; const n = sink.messages.length;
    const refusing = { rpc: async (fn: string, args: Record<string, unknown>) => fn === "record_god_notice"
      ? { data: null, error: { message: "ERR_MAINTENANCE: [core:maintenance] recovery in progress" } } : base.rpc(fn, args) } as unknown as SupabaseClient;
    w.set("10:05:12"); await runNotices(refusing, w.deps()); expect(sink.messages.length).toBe(n); expect(w.alerts).toHaveLength(1);
    w.set("10:10:12"); await w.run(); expect(await god(w)).toEqual([{ recipient: EMAIL.stephen, count: 1, outcome: "sent" }]);
  });
  it("the migration starts the receivers of that time at the last entry, and gives the rows of before the kind turn, also with SDD off", async () => {
    const db = await openLocalAt("0242"); await seed(db as unknown as Db);
    await db.query(`insert into sent_notices (recipient, count, outcome) values ($1, 1, 'sent')`, [EMAIL.stephen]);
    await db.query(`select god_holding_entry('grant', 'grant_god', $1, $1, $1, 'god_holders', gen_random_uuid())`, [U.demo]);
    await db.query(`select set_module_state('sdd', 'off', $1, gen_random_uuid())`, [U.stephen]);
    await db.exec(readFileSync(new URL("../supabase/migrations/0243_god_notice.sql", import.meta.url), "utf8"));
    const [{ top }] = (await db.query<{ top: string }>(`select max(seq) as top from god_record`)).rows;
    expect((await db.query(`select user_id, god_seq::text as s from notice_observations where god_seq is not null`)).rows).toEqual([{ user_id: U.stephen, s: String(top) }]);
    expect((await db.query(`select kind from sent_notices`)).rows).toEqual([{ kind: "turn" }]);
    await db.close();
  });
  it("record_god_notice: a wrong shape is refused, the number never goes back, and the same notice of a run gives one row", async () => {
    const w = await world({ verified: false }); const reader = await (await people(w)).add("reader");
    for (const a of ["null, 1", `'${U.stephen}', -1`, `'${U.stephen}', 1, 'x@example.test'`, `'${U.stephen}', 1, 'x@example.test', 'sent'`])
      await expect(w.q(`select record_god_notice(${a})`), a).rejects.toThrow(/\[sdd:input_shape\]/);
    for (const s of [7, 7, 3]) await w.q(`select record_god_notice($1, $2, 'A@Example.test ', 'sent', 2, '2026-11-28T10:00:00Z')`, [reader, s]);
    expect(await seqOf(w, reader)).toBe(7); expect(await god(w)).toEqual([{ recipient: "a@example.test", count: 2, outcome: "sent" }]);
  });
});
