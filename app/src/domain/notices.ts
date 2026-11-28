// Email notices (T-DAY01-05; spec v0.15 §21 REQ-DAY-05, REQ-DAY-06, AC-78, AC-DAY-04; ADR-012; plan §19 "Notices"; DEC-314 Q1: SMTP
// only). Declared once here: the outcome codes, the message template, the decision to send, the canonical form of the five mail values
// and its digest compare, and the one sending function. The notice job (runNotices) is the only sender, called by the scheduled route
// GET /api/v1/cron/notices; nothing an act does waits for or calls it (ADR-012 point 7).
// The template takes only the organization's name, the count and the origin, so a notice cannot carry a record (ADR-012 point 4).
// Security: the password is read from the environment only, used to sign in to the provider and to compare the digest; it is never
// stored, logged, returned or put in an alert. TLS is always required (465 implicit, 587 STARTTLS) and certificate verification is
// never turned off; the test-only option of sendNotice adds a trusted CA and a port, it disables nothing.
import { scryptSync, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appOrigin, organizationName } from "@/config/installation";
import { DomainError, fromPostgres } from "@/domain/errors";
import type { Alert, Notifier } from "@/ops/alerts";
import { turnCount, type QueueView } from "@/ui/steps";

type Env = Record<string, string | undefined>;

/** Every outcome a sent-notice row may record (sent_notices.outcome, migration 0135). */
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
/** The fixed template (ADR-012 point 4): the organization's name, the count and the origin, nothing else. */
export function noticeMessage(to: string, x: { organization: string; count: number; origin: string }): NoticeMessage {
  const what = x.count === 1 ? "1 item waits" : `${x.count} items wait`;
  return { to, subject: `${x.count} waiting for you in ${x.organization}`,
    text: `${what} for you in ${x.organization}.\n\nOpen My work: ${x.origin}/\n\nYou can turn these emails off on My work.\n` };
}

export type Decision = "send" | "suppressed" | "no_growth" | "off";
/** The decision for one reached person (ADR-012 point 3): off, no growth over the kept count, a notice sent to the address in the last
 *  60 minutes (suppressed), else send. */
export function decide(x: { on: boolean; count: number; lastCount: number; sentRecently: boolean }): Decision {
  if (!x.on) return "off";
  if (x.count <= x.lastCount) return "no_growth";
  return x.sentRecently ? "suppressed" : "send";
}
/** Whether the kept count advances: on a send, no growth, email off or an invalid address; never on a suppressed or failed notice. */
export const advances = (d: Decision, outcome: Outcome | null) => d === "no_growth" || d === "off" || outcome === "sent" || outcome === "address_invalid";

type SmtpError = { code?: string; responseCode?: number; response?: string; command?: string };
/** A provider's error as one outcome code. */
export function outcomeOf(e: SmtpError): Outcome {
  if (e.code === "EENVELOPE" && (e.responseCode === 550 || e.responseCode === 551 || e.responseCode === 553 || /\b5\.1\.[0-3]\b/.test(e.response ?? ""))) return "address_invalid";
  if (e.code === "ETIMEDOUT") return "smtp_timeout";
  if (["ECONNECTION", "ESOCKET", "EDNS", "ETLS", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENOTFOUND"].includes(e.code ?? "")) return "smtp_unreachable";
  return "smtp_refused";
}

/** Test only: the sink's port and its self-signed CA, added to the trusted roots. Verification stays on. */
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

export type NoticeRun = { state: "not_configured" | "changed_since_verification" | "verified"; reached: number; sent: number;
  failures: Partial<Record<Outcome, number>>; complete: boolean; alerted: boolean };
export type NoticeDeps = {
  env?: Env; notifier: Notifier;
  /** The run's deadline from its start; past it nobody more is reached and the next run continues (ADR-012 point 3). */
  deadlineMs?: number;
  /** Tests: a fake clock, also passed to the database as the run's time. */
  now?: () => Date;
  /** Tests: the sending function in place of sendNotice (e.g. bound to the sink). */
  send?: (m: NoticeMessage, s: MailSettings) => Promise<Outcome>;
};
/** maxDuration 300 s less the longest send (15 + 15 + 30 s) less a margin. */
export const NOTICE_DEADLINE_MS = 210_000;
type Person = { user_id: string; email: string; email_on: boolean; last_count: number; sent_recently: boolean };
type Stored = { digest: string; salt: string; params: DigestParams };

/** One run of the notice job (ADR-012 point 3). */
export async function runNotices(db: SupabaseClient, d: NoticeDeps): Promise<NoticeRun> {
  const env = d.env ?? process.env;
  const clock = d.now ?? (() => new Date());
  const at = () => (d.now ? { p_now: d.now().toISOString() } : {});
  const run: NoticeRun = { state: "not_configured", reached: 0, sent: 0, failures: {}, complete: true, alerted: false };
  const stored = await call<Stored | null>(db, "notice_mail_settings");
  if (!stored) return run;   // never verified: nothing sent, nothing recorded
  const values = mailValues(env);
  const settings = values && mailMatches(values, stored) ? mailSettings(values) : null;
  run.state = settings ? "verified" : "changed_since_verification";
  await call(db, "record_mail_state", { p_state: run.state, ...at() });
  if (!settings) return run;
  const organization = organizationName(env), origin = appOrigin(env);
  const send = d.send ?? sendNotice;
  const deadline = clock().getTime() + (d.deadlineMs ?? NOTICE_DEADLINE_MS);
  for (const p of await call<Person[]>(db, "notice_people", at())) {
    if (clock().getTime() >= deadline) { run.complete = false; break; }
    const count = turnCount(await call<QueueView>(db, "resume_view", { p_actor: p.user_id }));
    const decision = decide({ on: p.email_on, count, lastCount: p.last_count, sentRecently: p.sent_recently });
    const outcome = decision === "send" ? await send(noticeMessage(p.email, { organization, count, origin }), settings) : null;
    await call(db, "record_notice_reach", { p_user: p.user_id, p_count: count, p_advance: advances(decision, outcome),
      p_recipient: outcome ? p.email : null, p_outcome: outcome, ...at() });
    run.reached++;
    if (outcome === "sent") run.sent++;
    else if (outcome) run.failures[outcome] = (run.failures[outcome] ?? 0) + 1;
  }
  const failed = Object.values(run.failures).reduce((n, x) => n + (x ?? 0), 0);
  if (failed) {
    const alert: Alert = { source: "notice-sender", severity: "warning", summary: `${failed} notice${failed === 1 ? "" : "s"} not sent`,
      details: { codes: run.failures, failures: failed }, at: clock().toISOString() };   // codes and a count, never an address
    try { await d.notifier.notify(alert); run.alerted = true; } catch (e) { console.error("notice-sender: the alert failed:", (e as Error).message); }
  }
  return run;
}
