// Email notices (T-DAY01-05; spec v0.15 §21 REQ-DAY-05, REQ-DAY-06, AC-78, AC-DAY-04; ADR-012; plan §19 "Notices"; DEC-314 Q1: SMTP
// only). Declared once here: the outcome codes, the message template, the decision to send, the canonical form of the five mail values
// and its digest compare, and the one sending function. The notice job (runNotices) is the only sender, called by the scheduled route
// GET /api/v1/cron/notices; nothing an act does waits for or calls it (ADR-012 point 7).
// The template takes only the organization's name, the counts and the origin, so a notice cannot carry a record (ADR-012 point 4).
// The email of the unattended GOD acts (REQ-GOD-09; ADR-012 point 8; T-GOD02-11) is the same job's second message: a count, and the
// address of the override record only for a reader of it.
// The approval inbox's line (REQ-INB-05; T-AGT01-03) is content-free too: the number of requests that wait for the person and the
// inbox's address, never a request's kind, subject or text.
// The entitlement's line (REQ-ENT-04; T-ENT01-03) goes only to the organization owner, from 30 days before the end of the file. It
// is content-free too: it gives the address of the Modules tab, never the end, a module or a serial.
// Security: the password is read from the environment only, used to sign in to the provider and to compare the digest; it is never
// stored, logged, returned or put in an alert. TLS is always required (465 implicit, 587 STARTTLS) and certificate verification is
// never turned off; the test-only option of sendNotice adds a trusted CA and a port, it disables nothing.
import { scryptSync, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appOrigin, organizationName } from "@/config/installation";
import { DomainError, fromPostgres } from "@/domain/errors";
import type { Alert, Notifier } from "@/ops/alerts";
import { moduleStatus } from "@/ops/moduleStatus";
import { turnCount, type QueueView } from "@/ui/steps";

type Env = Record<string, string | undefined>;

/** Every outcome a sent-notice row may record (sent_notices.outcome, migration 0137). */
export const OUTCOMES = ["sent", "smtp_refused", "smtp_unreachable", "smtp_timeout", "address_invalid"] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** The five values, all or none, no default (REQ-DIST-05). */
export const NOTICE_ENV = ["NOTICE_SMTP_HOST", "NOTICE_SMTP_PORT", "NOTICE_SMTP_USER", "NOTICE_SMTP_PASSWORD", "NOTICE_FROM"] as const;
export type MailValues = { host: string; port: string | number; user: string; password: string; from: string };
export type MailSettings = { host: string; port: 465 | 587; user: string; password: string; from: string };

/** The five values from the environment as configured (the password untrimmed), or null when any is missing. */
export function mailValues(env: Env = process.env): MailValues | null {
  const [host, port, user, password, from] = NOTICE_ENV.map((n) => env[n]);
  if (![host, port, user, password, from].every((v) => v !== undefined && v.trim() !== "")) return null;
  return { host: host!, port: port!, user: user!, password: password!, from: from! };
}

/** The one canonical form (ADR-012 point 5): host, user and sender trimmed, the port as a number, the password exactly as configured,
 *  in this fixed order. The same function as installer/notices.mjs (tests/installer/notices.test.ts keeps the two in step). */
export const canonicalMail = (v: MailValues): string =>
  JSON.stringify([v.host.trim(), Number(String(v.port).trim()), v.user.trim(), v.password, v.from.trim()]);

export type DigestParams = { N: number; r: number; p: number; keylen: number };
/** The salted scrypt digest of the canonical form, hex; the parameters are checked to a bounded range before use. */
export function mailDigest(v: MailValues, saltHex: string, params: DigestParams): string {
  const { N, r, p, keylen } = params;
  if (![N, r, p, keylen].every(Number.isInteger) || N < 2 || N > 2 ** 20 || (N & (N - 1)) !== 0 || r < 1 || r > 32 || p < 1 || p > 16 || keylen !== 32)
    throw new Error("notices: digest parameters out of range");
  return scryptSync(Buffer.from(canonicalMail(v), "utf8"), Buffer.from(saltHex, "hex"), keylen, { N, r, p, maxmem: 256 * N * r + 1024 * 1024 }).toString("hex");
}
/** Whether the configured values are the verified ones: same canonical form, digest compared in constant time. */
export function mailMatches(v: MailValues, stored: { digest: string; salt: string; params: DigestParams }): boolean {
  let mine: Buffer;
  try { mine = Buffer.from(mailDigest(v, stored.salt, stored.params), "hex"); } catch { return false; }
  const theirs = Buffer.from(stored.digest, "hex");
  return mine.length === theirs.length && timingSafeEqual(mine, theirs);
}

/** The values as the sending function takes them, or null when the port is not 465 or 587. */
export function mailSettings(v: MailValues): MailSettings | null {
  const port = Number(String(v.port).trim());
  return port === 465 || port === 587 ? { host: v.host.trim(), port, user: v.user.trim(), password: v.password, from: v.from.trim() } : null;
}

export type NoticeMessage = { to: string; subject: string; text: string };
/** The fixed template (ADR-012 point 4): the organization's name, the counts and the origin, nothing else. `count`: the items of
 *  My work. `requests`: the approval requests that wait for the person (REQ-INB-05). `entitlement`: the 30-day notice of the
 *  entitlement is on and the person is the organization owner (REQ-ENT-04). Each count has its own line and its own address, so
 *  each line matches the screen that it opens. The subject gives the sum. */
export function noticeMessage(to: string, x: { organization: string; count: number; origin: string; requests?: number; entitlement?: boolean }): NoticeMessage {
  const requests = x.requests ?? 0, entitlement = x.entitlement ? 1 : 0;
  const work = x.count > 0 || requests + entitlement === 0
    ? `${x.count === 1 ? "1 item waits" : `${x.count} items wait`} for you in ${x.organization}.\n\nOpen My work: ${x.origin}/\n\n` : "";
  const inbox = requests > 0
    ? `${requests === 1 ? "1 approval request waits" : `${requests} approval requests wait`} for you in ${x.organization}. Open the approval inbox: ${x.origin}/inbox\n\n` : "";
  const module = entitlement ? `1 notice about your entitlement waits for you in ${x.organization}. Open the Modules tab: ${x.origin}/admin?tab=modules\n\n` : "";
  return { to, subject: `${x.count + requests + entitlement} waiting for you in ${x.organization}`,
    text: `${work}${inbox}${module}You can turn these emails off on My work.\n` };
}

/** The fixed template of the email of the unattended GOD acts (REQ-GOD-09; ADR-012 point 8; revision v0.44, T-GOD02-11): the
 *  organization's name and the count. `readsRecord`: the receiver opens the override record (the organization owner or a holder), so
 *  the address is there; each other receiver gets the sentence that names who can show the entries. */
export function godNoticeMessage(to: string, x: { organization: string; count: number; origin: string; readsRecord: boolean }): NoticeMessage {
  const acts = x.count === 1 ? "1 override act was" : `${x.count} override acts were`;
  return { to, subject: `${acts} applied with no approval at the time in ${x.organization}`,
    text: `${acts} applied in ${x.organization} by an agent that runs unattended. No person approved ${x.count === 1 ? "it" : "them"} at the time: the standing statement of the agent did.\n\n`
      + (x.readsRecord ? `Open the override record: ${x.origin}/god\n\n` : "The organization owner and the holders of the override right can show you the entries.\n\n")
      + "You can turn these emails off on My work.\n" };
}

export type Decision = "send" | "suppressed" | "no_growth" | "off";
/** The decision for one reached person (ADR-012 point 3): off, no growth over the kept count, a notice sent to the address in the last
 *  60 minutes (suppressed), else send. `resumed`: the person's first reach since SDD was switched on, decided as a run with no
 *  growth, so the kept count advances to the current count and nothing is sent for growth from before (REQ-MOD-06; ADR-014 point 5). */
export function decide(x: { on: boolean; count: number; lastCount: number; sentRecently: boolean; resumed?: boolean }): Decision {
  if (!x.on) return "off";
  if (x.resumed || x.count <= x.lastCount) return "no_growth";
  return x.sentRecently ? "suppressed" : "send";
}
/** Whether the kept count advances: on a send, no growth, email off or an invalid address; never on a suppressed or failed notice. */
export const advances = (d: Decision, outcome: Outcome | null) => d === "no_growth" || d === "off" || outcome === "sent" || outcome === "address_invalid";

type SmtpError = { code?: string; responseCode?: number; response?: string; command?: string };
/** A provider's error as one outcome code. */
export function outcomeOf(e: SmtpError): Outcome {
  // only the provider's refusal of the recipient (RCPT TO): a refused sender or message (MAIL FROM, DATA) is no invalid address (review H-1)
  if (e.code === "EENVELOPE" && e.command === "RCPT TO" && (e.responseCode === 550 || e.responseCode === 551 || e.responseCode === 553 || /\b5\.1\.[0-3]\b/.test(e.response ?? ""))) return "address_invalid";
  if (e.code === "ETIMEDOUT") return "smtp_timeout";
  if (["ECONNECTION", "ESOCKET", "EDNS", "ETLS", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENOTFOUND"].includes(e.code ?? "")) return "smtp_unreachable";
  return "smtp_refused";
}

/** Test only: the sink's port and its self-signed CA, which then is the only trusted root (Node's `ca` replaces the defaults). Verification stays on. */
export type TestTransport = { port?: number; ca?: string };
/** The one sending function (ADR-012 point 5): SMTP with TLS through nodemailer, 465 implicit TLS or 587 with STARTTLS required,
 *  certificates verified. Answers one outcome; it never throws for a provider's answer. */
export async function sendNotice(message: NoticeMessage, settings: MailSettings, testOnly: TestTransport = {}): Promise<Outcome> {
  const transport = nodemailer.createTransport({
    host: settings.host, port: testOnly.port ?? settings.port, secure: settings.port === 465, requireTLS: settings.port === 587,
    auth: { user: settings.user, pass: settings.password },
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2", ...(testOnly.ca ? { ca: [testOnly.ca] } : {}) },
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000, disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const info = await transport.sendMail({ from: settings.from, to: message.to, subject: message.subject, text: message.text,
      envelope: { from: settings.from, to: [message.to] } });
    return info.rejected?.length ? "address_invalid" : "sent";
  } catch (e) {
    return outcomeOf(e as SmtpError);
  } finally {
    transport.close();
  }
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

/** A person's own setting (REQ-DAY-05): no person identifier is taken; the actor is the signed-in person. */
export async function setNoticeSetting(db: SupabaseClient, a: { on: unknown; actorId: string; requestId: string }) {
  if (typeof a.on !== "boolean") throw new DomainError("UNPROCESSABLE", "on must be a boolean");
  return call<{ status: "set" | "unchanged"; email_on: boolean }>(db, "set_notice_setting", { p_on: a.on, p_actor: a.actorId, p_request_id: a.requestId });
}

/** Turns the actor's own notices off, also while SDD is off (REQ-MOD-02; T-STATE02-05). turn_notices_off is a declared core writer that
 *  writes only this value. No person identifier and no value is taken. */
export const turnNoticesOff = (db: SupabaseClient, a: { actorId: string; requestId: string }) =>
  call<{ status: "set" | "unchanged"; email_on: false }>(db, "turn_notices_off", { p_actor: a.actorId, p_request_id: a.requestId });

/** The mail state of a notice run (DEC-248 clause 1; sm2 C-6): not_configured (no verified settings are stored, so nothing is
 *  recorded), changed_since_verification and verified. The database stores the last two (installation_settings_mail_state_check,
 *  null for not_configured); tests/notices.test.ts pins them. */
export const NOTICE_RUN_STATES = ["not_configured", "changed_since_verification", "verified"] as const;
export type NoticeRunState = (typeof NOTICE_RUN_STATES)[number];
export type NoticeRun = { state: NoticeRunState; reached: number; sent: number;
  failures: Partial<Record<Outcome, number>>; complete: boolean; alerted: boolean };
export type NoticeDeps = {
  env?: Env; notifier: Notifier;
  /** The run's deadline from its start; past it nobody more is reached and the next run continues (ADR-012 point 3). */
  deadlineMs?: number;
  /** Tests: a fake clock, also passed to the database as the run's time. */
  now?: () => Date;
  /** Tests: the sending function in place of sendNotice (e.g. bound to the sink). */
  send?: (m: NoticeMessage, s: MailSettings) => Promise<Outcome>;
  /** Tests: the wait before a new try to record a sent notice. */
  wait?: (ms: number) => Promise<void>;
};
/** The waits before each new try to record a sent notice. When the notice has no record, the next run sends it again (day01 R3-L-1). */
export const RECORD_RETRY_MS = [500, 2_000] as const;
/** The refusal of a write because SDD was switched off, or lost its entitlement, during the run; else null. */
const sddOff = (e: unknown): DomainError | null => (e instanceof DomainError && e.module === "sdd" ? e : null);
/** The log line of a run that ends because SDD is off, with the words of the route's guard (REQ-MOD-04). `reason`: why SDD is not
 *  entitled, or null when it is switched off. */
const logSkipped = (reason: string | null) => console.log(`skipped: module sdd ${reason ? `not entitled (${reason})` : "off"}`);
/** maxDuration 300 s less the longest send (15 + 15 + 30 s) less a margin. */
export const NOTICE_DEADLINE_MS = 210_000;
type Person = { user_id: string; email: string; email_on: boolean; last_count: number; observed_at: string | null; admitted_at: string;
  sent_recently: boolean };
/** Whether this reach is the person's first since the module was switched on, so that it sends nothing for the time before (REQ-MOD-06).
 *  ADR-012 point 3 names the people (revision v0.43). `since`: the switch, or null when there was none. `mailVerified`: the record of
 *  that switch, true when the mail settings had been verified before it. Without a verification no notice could go out, and the first
 *  run after one sends a notice to each person with something waiting.
 *  - The person was admitted before the switch. A person admitted after it gets a notice when their count is above the kept one: 0 for
 *    a new person, the old count for a person admitted again.
 *  - The job did not reach the person after the switch: it last reached them before it, or never. */
export function resumedSince(p: { observed_at: string | null; admitted_at: string | null }, x: { since: Date | null; mailVerified: boolean }): boolean {
  const since = x.since;
  if (since === null || !x.mailVerified) return false;
  const before = (t: string) => new Date(t).getTime() < since.getTime();
  return p.admitted_at !== null && before(p.admitted_at) && (p.observed_at === null || before(p.observed_at));
}
/** One receiver of the email of the unattended GOD acts (god_notice_people). god_seq null: not a receiver before; `start` is then the
 *  entry that the kept number starts at. */
type GodReceiver = { user_id: string; email: string; email_on: boolean; god_seq: number | null; start: number | null; count: number; highest: number | null;
  reads_record: boolean; sent_recently: boolean };
/** What one person's step of a run does: the message, if one goes out, the write that must succeed before it, and the record after it. */
type Step = { message: NoticeMessage | null; before: () => Promise<unknown>; after: (outcome: Outcome | null) => Promise<unknown> };
type Stored = { digest: string; salt: string; params: DigestParams; verified_at: string };

/** One run of the notice job (ADR-012 point 3). */
export async function runNotices(db: SupabaseClient, d: NoticeDeps): Promise<NoticeRun> {
  const env = d.env ?? process.env;
  const clock = d.now ?? (() => new Date());
  // the run's own time, for every record it writes: the 60-minute check of the next run compares with it (review L-2)
  const start = clock();
  const at = () => ({ p_now: start.toISOString() });
  const run: NoticeRun = { state: "not_configured", reached: 0, sent: 0, failures: {}, complete: true, alerted: false };
  const stored = await call<Stored | null>(db, "notice_mail_settings");
  if (!stored) return run;   // never verified: nothing sent, nothing recorded
  // SDD's state and since when (the job is SDD's; the route's guard has skipped it while off): a failed read stops the run, unsent
  const sdd = await moduleStatus(db, "sdd");
  const values = mailValues(env);
  const settings = values && mailMatches(values, stored) ? mailSettings(values) : null;
  run.state = settings ? "verified" : "changed_since_verification";
  // switched off, or not entitled any more, after the route's guard read the state: the run ends with the reason in its log, and it is not complete
  if (sdd.state !== "on") {
    const entitlement = await call<string>(db, "entitlement_state", { p_module: "sdd" });
    logSkipped(entitlement === "entitled" ? null : entitlement);
    run.complete = false; return run;
  }
  await call(db, "record_mail_state", { p_state: run.state, ...at() });
  // the settings do not match their verification: nothing is sent. When the switch on recorded a verification before it, the run
  // still makes each person's first reach after the switch, so growth from after that reach is sent later (ADR-012 point 3)
  if (!settings && !(sdd.since && sdd.mailVerified)) return run;
  const organization = organizationName(env), origin = appOrigin(env);
  const send = d.send ?? sendNotice;
  const deadline = clock().getTime() + (d.deadlineMs ?? NOTICE_DEADLINE_MS);
  const wait = d.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const reach = (p: Pick<Person, "user_id" | "email">, x: { count: number; advance: boolean; outcome: Outcome | null }) => call(db, "record_notice_reach",
    { p_user: p.user_id, p_count: x.count, p_advance: x.advance, p_recipient: x.outcome ? p.email : null, p_outcome: x.outcome, ...at() });
  // the record of a sent notice is tried again after a failure; the database adds no second row for the same notice of a run (0238)
  const record = async (write: () => Promise<unknown>, outcome: Outcome | null) => {
    for (const ms of outcome === "sent" ? RECORD_RETRY_MS : []) {
      try { return await write(); } catch (e) { if (sddOff(e)) throw e; await wait(ms); }
    }
    return write();
  };
  // a read or write that fails for one person is that person's failure, not the run's: their time still advances (when the database
  // takes it), the others are still reached, and the alert below is raised whatever happened (review M-1)
  let errors = 0;
  /** One step for each person, until the deadline or the end of SDD. `counts`: the person counts as reached by the turn notice.
   *  `failed`: what a failure before a send still writes. With null it writes nothing, and the person does not count as reached. */
  const each = async <P>(people: P[], counts: boolean, plan: (p: P) => Promise<Step>, failed: (p: P) => Promise<unknown> | null) => {
    const reached = counts ? 1 : 0;
    for (const p of people) {
      if (clock().getTime() >= deadline) { run.complete = false; break; }
      let outcome: Outcome | null = null;
      try {
        const step = await plan(p);
        if (step.message && settings) {
          // a write before the send. When the database takes no write now (SDD was switched off or lost its entitlement, a
          // maintenance window), this stops here and no notice goes out that cannot be recorded (day01 R3-L-1, mod01 L-4)
          await step.before();
          outcome = await send(step.message, settings);
        }
        await record(() => step.after(outcome), outcome);
      } catch (e) {
        // SDD was switched off, or lost its entitlement, during the run: the run ends as the job of an off module does, with the reason in the log and no
        // alert for it (REQ-MOD-04; mod01 L-4). A send that failed is a failure of its own, so it is counted and raises the alert
        // (REQ-DAY-06). The first run after the switch on sends nothing for the time before (resumedSince; REQ-MOD-06)
        const off = sddOff(e);
        if (off) {
          logSkipped(off.entitlement ?? null);
          if (outcome) {
            console.error(`notice-sender: SDD stopped during a send: one notice (${outcome}) has no record`);
            run.reached += reached;
            if (outcome === "sent") run.sent++; else run.failures[outcome] = (run.failures[outcome] ?? 0) + 1;
          }
          run.complete = false; break;
        }
        errors++; console.error("notice-sender: a person's run failed:", (e as Error).message);
        // a notice sent but not recorded: stop, so no more mail goes out unrecorded and the hourly limit holds (review R2-L-1)
        if (outcome === "sent") { run.reached += reached; run.sent++; run.complete = false; break; }
        if (outcome === null) {
          const write = failed(p); if (!write) continue;
          await write.catch(() => undefined);   // the person still counts as reached when the database takes it
        }
      }
      run.reached += reached;
      if (outcome === "sent") run.sent++;
      else if (outcome) run.failures[outcome] = (run.failures[outcome] ?? 0) + 1;
    }
  };
  try {
    const people = await call<Person[]>(db, "notice_people", at());
    await each(people.filter((p) => settings || resumedSince(p, sdd)), true, async (p) => {
      // the approval inbox's waiting requests count too, so a new request is noticed (REQ-INB-05); the email names each count
      const work = turnCount(await call<QueueView>(db, "resume_view", { p_actor: p.user_id }));
      const requests = (await call<number | null>(db, "requests_waiting", { p_actor: p.user_id })) ?? 0;
      // the entitlement's 30-day notice counts as one for the organization owner, so its start sends one email (REQ-ENT-04). The
      // database decides it, for the Modules tab and for this line; a person who is not the owner always gets false
      const entitlement = (await call<boolean | null>(db, "entitlement_notice", { p_actor: p.user_id })) === true;
      const count = work + requests + (entitlement ? 1 : 0);
      const decision = decide({ on: p.email_on, count, lastCount: p.last_count, sentRecently: p.sent_recently,
        resumed: resumedSince(p, sdd) });
      return { message: decision === "send" ? noticeMessage(p.email, { organization, count: work, origin, requests, entitlement }) : null,
        before: () => reach(p, { count: p.last_count, advance: false, outcome: null }),   // their time, with their count as it was
        after: (outcome) => reach(p, { count, advance: advances(decision, outcome), outcome }) };
      // the first reach after the switch on is not recorded without its count: the next run makes it, or growth of the time off
      // would be sent later (REQ-MOD-06)
    }, (p) => (resumedSince(p, sdd) ? null : reach(p, { count: p.last_count, advance: false, outcome: null })));
    // the email of the unattended GOD acts, after the turn notices, so it delays none of them (ADR-012 point 8; T-GOD02-11)
    if (run.complete && settings) await each(await call<GodReceiver[]>(db, "god_notice_people", at()), false, async (p) => {
      const keep = (seq: number, outcome: Outcome | null = null) => call(db, "record_god_notice", { p_user: p.user_id, p_seq: seq,
        ...(outcome ? { p_recipient: p.email, p_outcome: outcome, p_count: p.count } : {}), ...at() });
      const kept = p.god_seq;
      // a new receiver: the kept number starts, and nothing is sent for the time before
      if (kept === null) return { message: null, before: async () => undefined, after: () => keep(p.start ?? 0) };
      if (!p.email_on || p.count === 0 || p.sent_recently) return { message: null, before: async () => undefined, after: async () => undefined };
      return { message: godNoticeMessage(p.email, { organization, count: p.count, origin, readsRecord: p.reads_record }), before: () => keep(kept),
        after: (outcome) => keep(outcome === "sent" || outcome === "address_invalid" ? p.highest ?? kept : kept, outcome) };
    }, async () => undefined);
  } catch (e) { errors++; run.complete = false; console.error("notice-sender: the run stopped:", (e as Error).message); }
  finally { await alertFailures(run, errors, d.notifier, clock); }
  return run;
}

/** The operators' alert of one run (REQ-DAY-06; ADR-012 point 6): the outcome codes and the number of failures, never an address. */
async function alertFailures(run: NoticeRun, errors: number, notifier: Notifier, clock: () => Date) {
  const failed = Object.values(run.failures).reduce((n, x) => n + (x ?? 0), 0) + errors;
  if (failed) {
    const alert: Alert = { source: "notice-sender", severity: "warning", summary: `${failed} notice${failed === 1 ? "" : "s"} not sent or not recorded`,
      details: { codes: run.failures, failures: failed, ...(errors ? { errors } : {}) }, at: clock().toISOString() };   // codes and counts, never an address
    try { await notifier.notify(alert); run.alerted = true; } catch (e) { console.error("notice-sender: the alert failed:", (e as Error).message); }
  }
}
