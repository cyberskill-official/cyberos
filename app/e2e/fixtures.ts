// Smoke fixtures (T-QUAL01-04): synthetic users and their sessions, seeding through the Supabase APIs with the
// service role (the same calls in local and staging mode — no test-only route in the app), screenshots stored as
// evidence, and the CSP guard every spec runs under (AC-38: a reported CSP violation fails the spec; the guard itself is
// e2e/csp-guard.ts of T-SEC01-02, installed here on every page of the test's browser context), and the accessibility checks
// of T-QUAL01-06 (AC-45; e2e/a11y.ts): a scan of every screenshot state, stored beside it, and focus after each refreshing action.
import { test as base, expect, type BrowserContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { E2E } from "./support/env";
import { journeyFolder } from "./support/steps";
import { act, announced, focusAfter, focusKept, problems, scan, type FocusCheck } from "./a11y";
import { consoleViolation, installCspGuardOnContext, isCspConsoleReport, pageViolations, type CspViolation } from "./csp-guard";

// ---- synthetic users ----------------------------------------------------------------------------------------------
// the person waiting for admission is new on every run: J-01 admits them, so a fixed one would already be admitted next run
const RUN = Date.now().toString(36);
export const PEOPLE = {
  approver: { email: "e2e-approver@cyberos.test", admitted: true, orgAdmin: true },    // S and designated approver
  reviewer: { email: "e2e-reviewer@cyberos.test", admitted: true, orgAdmin: false },   // evidence reviewer / second reviewer
  developer: { email: "e2e-developer@cyberos.test", admitted: true, orgAdmin: false }, // member who submits deliveries
  pending: { email: `e2e-pending-${RUN}@cyberos.test`, admitted: false, orgAdmin: false },   // signed in, not yet admitted
  newcomer: { email: `e2e-newcomer-${RUN}@cyberos.test`, admitted: false, orgAdmin: false },   // first arrival (T-UX01-03), admitted in its walk
  waiting: { email: `e2e-waiting-${RUN}@cyberos.test`, admitted: false, orgAdmin: false },   // the queue walk's admission item, admitted at its end
  // the first-day walk's own waiting person: the owner admits them there, so the queue walk's stays waiting (e2e-base-failures)
  firstday: { email: `e2e-firstday-${RUN}@cyberos.test`, admitted: false, orgAdmin: false },
  // the example and help smokes' own waiting people: J-01 admits `pending`, so those smokes no longer depend on running before it
  // (e2e-base-failures annex, open low 8)
  example: { email: `e2e-example-${RUN}@cyberos.test`, admitted: false, orgAdmin: false },
  helpreader: { email: `e2e-helpreader-${RUN}@cyberos.test`, admitted: false, orgAdmin: false },
} as const;
export type Person = keyof typeof PEOPLE;
type Session = { access_token: string; refresh_token: string; expires_at?: number; expires_in: number; token_type: string; user: { id: string } };

const service: SupabaseClient = createClient(E2E.supabaseURL, E2E.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const ids = new Map<Person, string>();

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

/** Create (or reuse) the auth user, its public.users row and its admission; returns a fresh session for it. */
async function ensureUser(who: Person): Promise<Session> {
  const p = PEOPLE[who];
  if (who !== "approver" && !ids.has("approver")) await ensureUser("approver");   // S admits everyone else
  const created = await service.auth.admin.createUser({ email: p.email, password: E2E.syntheticPassword, email_confirm: true });
  if (created.error && !/already/i.test(created.error.message)) throw new Error(`create ${p.email}: ${created.error.message}`);
  const anon = createClient(E2E.supabaseURL, E2E.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await anon.auth.signInWithPassword({ email: p.email, password: E2E.syntheticPassword });
  if (signed.error || !signed.data.session) throw new Error(`sign-in ${p.email}: ${signed.error?.message ?? "no session"}`);
  const id = signed.data.session.user.id; ids.set(who, id);
  // the row the auth callback writes on first sign-in (admitted_at stays null until S admits — REQ-ACC-01)
  await must(service.from("users").upsert({ id, email: p.email }, { onConflict: "id", ignoreDuplicates: true }), `users row ${p.email}`);
  const row = await must(service.from("users").select("admitted_at").eq("id", id).maybeSingle(), `read ${p.email}`) as { admitted_at: string | null } | null;
  if (p.orgAdmin) {   // the S bootstrap, as app/scripts/bootstrap-s.sql does it
    if (!row?.admitted_at) await must(service.from("users").update({ admitted_at: new Date().toISOString(), admitted_by: id }).eq("id", id), `bootstrap ${p.email}`);
    const admins = await must(service.from("org_admins").select("user_id").eq("user_id", id).is("effective_to", null), "org admins") as unknown[];
    if (!admins.length) await must(service.from("org_admins").insert({ user_id: id, created_by: id }), `org admin ${p.email}`);
  } else if (p.admitted && !row?.admitted_at) {
    await must(service.rpc("admit_user", { p_user: id, p_email: p.email, p_actor: ids.get("approver"), p_request_id: randomUUID() }), `admit ${p.email}`);
  }
  return signed.data.session as Session;
}

/** The @supabase/ssr session cookie for this Supabase URL (base64url value, chunked above 3180 characters). */
function sessionCookies(s: Session, url: string) {
  const name = `sb-${new URL(E2E.supabaseURL).hostname.split(".")[0]}-auth-token`;
  const value = "base64-" + Buffer.from(JSON.stringify(s)).toString("base64url");
  const parts = value.length <= 3180 ? [[name, value]] : value.match(/.{1,3180}/g)!.map((v, i) => [`${name}.${i}`, v]);
  return parts.map(([n, v]) => ({ name: n, value: v, url, httpOnly: true, sameSite: "Lax" as const }));
}

/** The app's server-signed last-use marker for this session (T-SEC01-01, DEC-072: the middleware refuses a session cookie
 *  without one), written as the auth callback writes it at sign-in — the same derivation as signLastUse() in
 *  src/db/server.ts: HMAC-SHA256 keyed by HMAC-SHA256(service-role key, "cyberos/session-last-use/v1"), over
 *  v1.<session id>.<ms>. The harness holds the service-role key already (it seeds with it). */
const LAST_USE_COOKIE = "cyberos-last-use";
function lastUseCookie(s: Session, url: string) {
  const claims = JSON.parse(Buffer.from(s.access_token.split(".")[1] ?? "", "base64url").toString("utf8")) as { session_id?: string; sub?: string };
  const binding = claims.session_id ?? claims.sub ?? s.user.id;
  const key = createHmac("sha256", E2E.serviceKey).update("cyberos/session-last-use/v1").digest();
  const payload = `v1.${binding}.${Date.now()}`;
  return { name: LAST_USE_COOKIE, value: `${payload}.${createHmac("sha256", key).update(payload).digest("base64url")}`, url, httpOnly: true, sameSite: "Lax" as const };
}

// ---- the harness ----------------------------------------------------------------------------------------------------
export class Harness {
  private n = 0;
  // focus and announcement checks made since the last screenshot, stored in that state's accessibility report
  private focus: FocusCheck[] = []; private messages: Array<{ text: string; inLiveRegion: boolean }> = [];
  /** Accessibility totals of the test, for its annotation. */
  readonly a11y = { states: 0, problems: 0, focusChecks: 0, focusFailures: 0, messages: 0, unannounced: 0 };
  constructor(private context: BrowserContext, private info: TestInfo, private baseURL: string) {}

  id(who: Person) { const v = ids.get(who); if (!v) throw new Error(`${who} has not signed in yet`); return v; }

  /** Replace the browser's session with a fresh one for `who` (the harness, not the app, creates it). */
  async signInAs(who: Person) {
    // a response still in flight (a link prefetch after load) would set the previous session's last-use marker over the new one,
    // and the middleware would then end the new session: every open page settles first
    for (const p of this.context.pages()) await p.waitForLoadState("networkidle").catch(() => undefined);
    const s = await ensureUser(who);
    await this.signOut();
    await this.context.addCookies([...sessionCookies(s, this.baseURL), lastUseCookie(s, this.baseURL)]);
  }
  async signOut() {
    const keep = (await this.context.cookies()).filter((c) => !c.name.startsWith("sb-") && c.name !== LAST_USE_COOKIE);
    await this.context.clearCookies(); if (keep.length) await this.context.addCookies(keep);
  }
  /** Make sure these people exist (users rows, admission) without signing in as them. */
  async people(...who: Person[]) { for (const w of who) await ensureUser(w); }
  /** Admit `who` when the person exists and still waits: a walk that admits its own person calls it after a failure, so the
   *  person does not stay in the admission queue of the next run (e2e-base-failures annex, open low 7). */
  async admitIfWaiting(who: Person) { await admitIfWaiting(who); }

  /** A new project created by the approver and appointed to them (create_project), with `members` added by them (add_member). */
  async project(name: string, members: Person[] = []) {
    await this.people("approver", ...members);
    const s = this.id("approver");
    const p = await this.rpc<{ project_id: string }>("create_project", { p_name: `${name} ${new Date().toISOString().slice(0, 19)}`, p_approver: s, p_actor: s, p_request_id: randomUUID() });
    for (const m of members) await this.rpc("add_member", { p_project: p.project_id, p_user: this.id(m), p_actor: s, p_request_id: randomUUID() });
    return p.project_id;
  }
  /** A domain transition through the service role, named arguments as the app sends them. */
  async rpc<T = Record<string, string>>(fn: string, args: Record<string, unknown>): Promise<T> {
    return must(service.rpc(fn, args), fn) as Promise<T>;
  }
  /** Package with an approved revision (Gate 1 by the approver), authored by `author`. */
  async approvedRevision(project: string, author: Person, content: Record<string, unknown>) {
    const s = this.id("approver"); const a = this.id(author);
    const pkg = await this.rpc<{ package_id: string }>("create_package", { p_project: project, p_title: "Smoke package", p_actor: s, p_request_id: randomUUID() });
    const rev = await this.rpc<{ revision_id: string; content_sha256: string }>("create_revision", { p_package: pkg.package_id, p_predecessor: null, p_content: content, p_actor: a, p_request_id: randomUUID() });
    await this.rpc("declare_contribution", { p_revision: rev.revision_id, p_human: a, p_kind: "authored", p_agent_label: null, p_actor: a, p_request_id: randomUUID() });
    await this.rpc("mark_ready", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: a, p_request_id: randomUUID() });
    await this.rpc("gate1_approve", { p_revision: rev.revision_id, p_subject_sha256: rev.content_sha256, p_actor: s, p_request_id: randomUUID(), p_override: null });
    return { packageId: pkg.package_id, revisionId: rev.revision_id, sha: rev.content_sha256 };
  }

  /** Screenshot of the current screen state, stored as evidence (plan §3.1a) and attached to the report, with its accessibility
   *  report beside it (AC-45): the scan of this state and the focus and announcement checks made since the previous state. */
  async shot(page: Page, state: string) {
    await page.waitForLoadState("networkidle");
    const journey = journeyFolder(this.info.titlePath[1]);
    const file = `${String(++this.n).padStart(2, "0")}-${state}.png`;
    const dir = E2E.evidence ? join(E2E.evidenceDir, journey) : this.info.outputPath();
    mkdirSync(dir, { recursive: true });
    const body = await page.screenshot({ path: join(dir, file), fullPage: true, animations: "disabled", caret: "hide" });
    await this.info.attach(`${journey}/${file}`, { body, contentType: "image/png" });

    const report = { task: "T-QUAL01-06", state, screenshot: file, ...(await scan(page)), focus: this.focus, announcements: this.messages };
    this.focus = []; this.messages = [];
    const json = JSON.stringify(report, null, 2) + "\n"; const name = file.replace(/\.png$/, ".a11y.json");
    writeFileSync(join(dir, name), json);
    await this.info.attach(`${journey}/${name}`, { body: Buffer.from(json), contentType: "application/json" });
    const found = problems(report); this.a11y.states++; this.a11y.problems += found.length;
    expect.soft(found, `accessibility scan of ${journey}/${state}: controls without a name, status messages outside a live region`).toEqual([]);
  }

  /** Click the control of a refreshing action, remembered as its trigger; pass the result to focusReturned once the outcome shows. */
  act(page: Page, control: Locator) { return act(page, control); }
  /** DEC-146: focus is on the triggering control or, when it is gone, on the message announcing the result; never the body. With
   *  `message`, also that the result is announced through a live region. */
  async focusReturned(page: Page, a: Awaited<ReturnType<typeof act>>, action: string, message?: string | RegExp) {
    const c = await focusAfter(page, a, action);
    this.focus.push(c); this.a11y.focusChecks++; if (!c.ok) this.a11y.focusFailures++;
    expect.soft(c, c.settled ? `focus after "${action}": expected the ${c.expected === "trigger" ? "triggering control" : "message announcing the result"}`
      : `"${action}" never settled: no result was announced`).toMatchObject({ ok: true });
    if (message !== undefined) await this.announced(page, message);
  }
  /** The person moved focus to `where` during a slow action: once it settled, focus is still there (DEC-146 restores lost focus only). */
  async focusKept(page: Page, a: Awaited<ReturnType<typeof act>>, action: string, where: Locator, message?: string | RegExp) {
    const c = await focusKept(page, a, action, where);
    this.focus.push(c); this.a11y.focusChecks++; if (!c.ok) this.a11y.focusFailures++;
    expect.soft(c, c.settled ? `focus after "${action}": expected it to stay where the person moved it` : `"${action}" never settled: no result was announced`).toMatchObject({ ok: true });
    if (message !== undefined) await this.announced(page, message);
  }
  /** The message an action produced is on the screen inside a live region (REQ-UI-01). */
  async announced(page: Page, text: string | RegExp) {
    const ok = await announced(page, text);
    this.messages.push({ text: String(text), inLiveRegion: ok }); this.a11y.messages++; if (!ok) this.a11y.unannounced++;
    expect.soft(ok, `"${String(text)}" is announced through a live region`).toBe(true);
  }
}

// ---- CSP guard (e2e/csp-guard.ts) -----------------------------------------------------------------------------------
/** Admit each person of this run who was created and still waits (PR #350 review L-7): at the end of the worker, so a failed
 *  smoke leaves no synthetic person in the admission queue of the next run on staging. A smoke admits its own person first. */
async function admitWaiting() { for (const who of Object.keys(PEOPLE) as Person[]) if (!PEOPLE[who].admitted) await admitIfWaiting(who); }
/** Admit `who` when this run created the person and the person still waits; the approver (S) admits, as in ensureUser. */
async function admitIfWaiting(who: Person) {
  const id = ids.get(who), approver = ids.get("approver"); if (!id || !approver) return;
  const row = await must(service.from("users").select("admitted_at").eq("id", id).maybeSingle(), `read ${PEOPLE[who].email}`) as { admitted_at: string | null } | null;
  if (row && !row.admitted_at) await must(service.rpc("admit_user", { p_user: id, p_email: PEOPLE[who].email, p_actor: approver, p_request_id: randomUUID() }), `admit ${PEOPLE[who].email}`);
}

export const test = base.extend<{ harness: Harness; cspGuard: { console: CspViolation[]; documents: Array<{ url: string; csp: string | null }> } }, { teardown: void }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern; the teardown has none
  teardown: [async ({}, use) => { await use(); await admitWaiting(); }, { scope: "worker", auto: true }],
  cspGuard: [async ({ context }, use, info) => {
    await installCspGuardOnContext(context);   // every page of the context, before any page script
    const consoleCsp: CspViolation[] = []; const documents: Array<{ url: string; csp: string | null }> = [];
    const watch = (p: Page) => {
      p.on("console", (m) => { if (isCspConsoleReport(m.text())) consoleCsp.push(consoleViolation(m.text(), p.url())); });
      p.on("response", (r) => { if (r.request().isNavigationRequest() && r.request().frame() === p.mainFrame()) documents.push({ url: r.url(), csp: r.headers()["content-security-policy"] ?? null }); });
    };
    context.pages().forEach(watch); context.on("page", watch);
    const state = { console: consoleCsp, documents };
    await use(state);
    const dom = (await Promise.all(context.pages().map(pageViolations))).flat();
    const enforced = documents.length > 0 && documents.every((d) => d.csp);
    info.annotations.push({ type: "csp", description: enforced ? "enforced on every document" : documents.some((d) => d.csp) ? "enforced on some documents" : "no CSP header on the documents" });
    expect.soft(dom, "CSP violations reported by the page (securitypolicyviolation)").toEqual([]);
    expect(consoleCsp, "CSP violations reported on the console").toEqual([]);
  }, { auto: true }],
  harness: async ({ context, baseURL }, use, info) => {
    const h = new Harness(context, info, baseURL ?? E2E.baseURL);
    await use(h);
    const a = h.a11y;   // the run's summary (evidence-reporter.ts) reads this annotation
    info.annotations.push({ type: "a11y", description: `${a.states} states scanned, ${a.problems} problem(s); focus ${a.focusChecks - a.focusFailures}/${a.focusChecks}; announced ${a.messages - a.unannounced}/${a.messages}` });
  },
});
export { expect };

/** Revision content that passes every readiness check (criteria with deciding checks, bounded tasks, policy version). */
export const content = (title: string) => ({
  spec_set: { title, text: "Synthetic smoke specification (SYNTHETIC)." },
  policy_version: "CONST-SDD-001 v0.4",
  adr_refs: ["ADR-007"],
  criteria: [{ id: "AC-1", text: "The smoke screen renders.", check: "Playwright smoke" }, { id: "AC-2", text: "The record persists.", check: "Vitest" }],
  plan: { text: "Synthetic plan." },
  tasks: [{ id: "T-1", title: "Synthetic task", criteria: ["AC-1", "AC-2"] }],
  open_inputs: [], attachments: [],
});

/** A tab of a screen by its name, through "More" when the viewer's roles keep it there (REQ-DAY-02; T-DAY01-03): one click further. */
export async function openTab(page: Page, nav: string, name: string) {
  const n = page.getByRole("navigation", { name: nav }); const link = n.getByRole("link", { name, exact: true });
  if (!(await link.isVisible())) await n.locator("details[data-more] > summary").click();
  await link.click();
}
