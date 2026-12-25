// T-DAY01-06 deciding evidence, installer part (ADR-012 point 5; spec REQ-DAY-06, AC-DAY-04, AC-78; plan §6 rows DAY-04 and 78):
// `cli.mjs notices verify --to ADDRESS` sends one test message through the configured provider (the in-process SMTP sink) and only when
// it is accepted records the non-secret settings, a salted scrypt digest of the five values and the time; the stored row holds no
// password and a new salt each time; the report carries no secret. The application compares its own values by the same canonical
// form, salt and parameters: a value written in another form still matches, a wrong password or any changed value makes the job send
// nothing and record changed_since_verification. PGlite with every migration applied stands in for the database.
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { DIGEST_PARAMS, canonicalMail as installerCanonical, mailDigest as installerDigest, mailStatusText, parseNoticesArgs } from "../../installer/notices.mjs";
import { canonicalMail, mailDigest, runNotices, sendNotice, type NoticeDeps } from "@/domain/notices";
import { seed } from "../db";
import { ROW_FUNCTIONS } from "../api/_harness";
import { startSink, type Sink } from "../support/smtp_sink";
import { installed } from "./_installed";
import { secretsIn as configured } from "./_secrets";
import { configFile, hideAlso, tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const PASSWORD = "pppppppp";
const MAIL = { NOTICE_SMTP_HOST: "127.0.0.1", NOTICE_SMTP_PORT: "587", NOTICE_SMTP_USER: "notices", NOTICE_SMTP_PASSWORD: PASSWORD, NOTICE_FROM: `sdd@${FIXTURE_DOMAIN}` };
const TO = `operator@${FIXTURE_DOMAIN}`;

let sink: Sink;
beforeAll(async () => { sink = await startSink(); });
afterAll(async () => { await sink.close(); });

async function pglite() {
  const db = await installed();
  await seed(db);
  const w = world();
  w.io.connect = () => {
    w.calls.connect++;
    return { connect: async () => {}, query: (sql: string, params?: unknown[]) => { w.calls.queries.push(sql); return db.query(sql, params) as never; }, end: async () => {} };
  };
  w.io.smtp = { port: sink.port, ca: sink.ca };   // tests only: the sink's port and its CA
  const row = async () => (await db.query<Record<string, unknown>>(`select * from installation_settings where id = 1`)).rows[0];
  const client = { rpc: async (fn: string, args: Record<string, unknown>) => {
    const k = Object.keys(args);
    if (ROW_FUNCTIONS.has(fn))   // a table, as PostgREST answers it: an array of rows, JSON values
      return { data: (await db.query<{ r: unknown }>(`select to_jsonb(t) as r from ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) t`, k.map((n) => args[n]))).rows.map((x) => x.r), error: null };
    try { return { data: (await db.query<{ r: unknown }>(`select ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`, k.map((n) => args[n]))).rows[0].r, error: null }; }
    catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  } } as unknown as SupabaseClient;
  /** One run of the application's notice job with these hosting values; the sink receives what it sends. */
  const job = (env: Record<string, string>) => runNotices(client, { env: { ...env, ORGANIZATION_NAME: "Example Organization", APP_ORIGIN: `https://sdd.${FIXTURE_DOMAIN}` },
    notifier: { notify: async () => {} }, send: (m, s) => sendNotice(m, s, { port: sink.port, ca: sink.ca }) } satisfies NoticeDeps);
  const sent = async () => (await db.query(`select * from sent_notices`)).rows;
  return { db, w, row, job, sent };
}
const verify = (w: ReturnType<typeof world>, extra: Record<string, string> = {}) =>
  main(["notices", "verify", "--to", TO, "--config", configFile(tmp(), { ...values(), ...MAIL, ...extra })], w.io);
hideAlso({ "mail password": PASSWORD });
const secretsIn = (text: string) => configured(text, { "mail password": PASSWORD });

describe("notices verify: the command line (exit 2)", () => {
  it("takes verify --to ADDRESS and --config; nothing else", async () => {
    expect(parseNoticesArgs(["notices", "verify", "--to", TO, "--config", "c.env"])).toEqual({ command: "verify", to: TO, config: "c.env" });
    const w = world();
    for (const argv of [["notices"], ["notices", "verify"], ["notices", "verify", "--to", "not-an-address"], ["notices", "send", "--to", TO], ["notices", "verify", "--to", TO, "--report", "r.json"]])
      expect(await main(argv, w.io), argv.join(" ")).toBe(2);
    expect(w.calls.connect).toBe(0);
  });
  it("refuses a test message to a reserved example name before it reads the configuration (installer-example-values)", async () => {
    const w = world();
    for (const to of ["you@example.org", "you@Mail.Example.COM", "you@corp.test", "you@x.invalid", "you@host.localhost"]) {
      expect(await main(["notices", "verify", "--to", to, "--config", "missing.env"], w.io), to).toBe(2);
      expect(w.output()).toContain("[installer:example_value] --to is an address at a reserved example name");
    }
    expect(w.calls.connect).toBe(0); expect(w.calls.fetch).toEqual([]);
  });
});

describe("notices verify", () => {
  it("records the settings only when the provider accepts the test message; the row holds no password; the report no secret", async () => {
    const { w, row } = await pglite();
    const before = sink.messages.length;
    expect(await verify(w)).toBe(0);
    expect(sink.messages.length).toBe(before + 1);
    expect(sink.messages.at(-1)!.pass === PASSWORD).toBe(true);
    const { to, user, tls } = sink.messages.at(-1)!;
    expect({ to, user, tls }).toEqual({ to: [TO], user: "notices", tls: true });
    const r = await row();
    expect(secretsIn(JSON.stringify(r))).toEqual([]);
    expect(secretsIn(w.output())).toEqual([]);
    expect(r).toMatchObject({ mail_host: "127.0.0.1", mail_port: 587, mail_user: "notices", mail_sender: `sdd@${FIXTURE_DOMAIN}`, mail_digest_params: DIGEST_PARAMS, mail_state: null });
    expect(r.mail_verified_at).toBeTruthy();
    const digest = installerDigest({ host: "127.0.0.1", port: "587", user: "notices", password: PASSWORD, from: `sdd@${FIXTURE_DOMAIN}` }, r.mail_salt as string);
    expect(r.mail_digest).toBe(digest);
    expect(w.output()).toMatch(/"notices": "verified"/);
  });
  it("refuses to record anything when the provider refuses the test message", async () => {
    const { w, row } = await pglite();
    sink.refuse = true;
    try { expect(await verify(w)).toBe(1); } finally { sink.refuse = false; }
    expect(secretsIn(w.output())).toEqual([]);
    expect(w.output()).toMatch(/refused: the provider did not accept the test message .*nothing was recorded/);
    expect((await row()).mail_verified_at).toBeNull();
  });
  it("a configuration without the five values is refused, and so is one with only some", async () => {
    const { w } = await pglite();
    expect(await main(["notices", "verify", "--to", TO, "--config", configFile(tmp(), values())], w.io)).toBe(1);
    expect(w.output()).toMatch(/NOTICE_SMTP_HOST, NOTICE_SMTP_PORT, .* are not set/);
    const { NOTICE_FROM: _omitted, ...four } = MAIL;
    expect(await main(["notices", "verify", "--to", TO, "--config", configFile(tmp(), { ...values(), ...four })], w.io)).toBe(1);
    expect(secretsIn(w.output())).toEqual([]);
    expect(w.output()).toMatch(/NOTICE_FROM is not set \(the five NOTICE_ values are set together or not at all/);
  });
  it("two verifications store two different salts (and digests)", async () => {
    const { w, row } = await pglite();
    await verify(w); const a = await row();
    await verify(w); const b = await row();
    expect(a.mail_salt).not.toBe(b.mail_salt);
    expect(a.mail_digest).not.toBe(b.mail_digest);
  });
});

describe("the application compares by the same form, salt and parameters", () => {
  it("the canonical form and the digest are byte-identical between the installer and the application", () => {
    const salt = randomBytes(16).toString("hex");
    for (const v of [{ host: ` smtp.${FIXTURE_DOMAIN} `, port: " 587 ", user: " resend ", password: "  p p  ", from: ` sdd@${FIXTURE_DOMAIN} ` },
      { host: "h", port: 465, user: "u", password: "pppppppp", from: `f@${FIXTURE_DOMAIN}` }]) {
      expect(installerCanonical(v) === canonicalMail(v)).toBe(true);   // the form holds the password
      expect(installerDigest(v, salt, DIGEST_PARAMS)).toBe(mailDigest(v, salt, DIGEST_PARAMS));
    }
  });
  it("after verification the job sends; values written in another form still match", async () => {
    const { w, job } = await pglite();
    expect(await verify(w)).toBe(0);
    expect((await job(MAIL)).state).toBe("verified");
    expect((await job({ ...MAIL, NOTICE_SMTP_PORT: " 587 ", NOTICE_SMTP_HOST: " 127.0.0.1 ", NOTICE_SMTP_USER: " notices ", NOTICE_FROM: ` sdd@${FIXTURE_DOMAIN} ` })).state).toBe("verified");
  });
  it.each([
    ["a wrong password", { NOTICE_SMTP_PASSWORD: "qqqqqqqq" }], ["the password with surrounding spaces", { NOTICE_SMTP_PASSWORD: ` ${PASSWORD} ` }],
    ["another host", { NOTICE_SMTP_HOST: "127.0.0.2" }], ["another port", { NOTICE_SMTP_PORT: "465" }], ["another user", { NOTICE_SMTP_USER: "other" }],
    ["another sender", { NOTICE_FROM: `other@${FIXTURE_DOMAIN}` }],
  ])("%s: the job sends nothing, records no notice and records changed_since_verification", async (_name, change) => {
    const { w, db, job, sent } = await pglite();
    expect(await verify(w)).toBe(0);
    const before = sink.messages.length;
    expect(await job({ ...MAIL, ...change })).toMatchObject({ state: "changed_since_verification", reached: 0, sent: 0 });
    expect(sink.messages.length).toBe(before);
    expect(await sent()).toEqual([]);
    expect((await db.query<{ s: { state: string; state_at: string } }>(`select mail_status() as s`)).rows[0].s.state).toBe("changed_since_verification");
  });
});

// day01-review-lows, nit of rounds 2 and 3: the installer names the mail states by hand, so its words are held to the database's list
describe("diagnostics say each mail state the database can hold", () => {
  it("mailStatusText has words of its own for each state of the check on installation_settings.mail_state", async () => {
    const { db } = await pglite();
    const [{ def }] = (await db.query<{ def: string }>(`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'installation_settings_mail_state_check'`)).rows;
    const states = [...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]);
    const at = "2026-11-28T10:30:00.000Z", seen = "2026-11-29T10:30:00.000Z";
    expect(Object.fromEntries(states.map((state) => [state, mailStatusText({ verified_at: at, state, state_at: seen })])))
      .toEqual({ verified: `verified at ${at}`, changed_since_verification: `changed since verification (seen ${seen})` });
    expect(mailStatusText({ verified_at: null, state: null, state_at: null })).toBe("not configured");
  });
});
