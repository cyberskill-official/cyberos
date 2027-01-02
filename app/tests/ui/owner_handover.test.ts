// T-OWNER01-01 (AC-64, REQ-DIST-14; REQ-UI-01, REQ-UI-02; DEC-248 (5)): the administration screen's "Hand over the organization
// owner role" section. S chooses an admitted person and types that person's address to confirm; the button names the person and
// stays disabled until the typed address is theirs; the people who may record rule overrides are listed beside it, in plain words
// (no bare GOD, no rule identifier on screen); every control has an accessible name; the action goes through the shared action
// hook. After a handover the former owner's administration page shows no owner control.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createElement, type ReactElement } from "react";
import { boot, as, req, res, state, serverMock } from "../api/_harness";
import { AUTH_STAND_IN, U } from "../db";
import { when } from "@/ui/ItemList";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  forbidden: () => { throw new Error("403 forbidden page"); }, notFound: () => { throw new Error("404 page"); } }));
import { OwnerHandover, confirmsName, type AdminIdentity, type AdminUser } from "@/app/admin/AdminActions";
import AdminPage from "@/app/admin/page";
import { POST as handover } from "@/app/api/v1/admin/owner/handover/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const user = (n: number, o: Partial<AdminUser> = {}): AdminUser => ({ user_id: `u${n}`, email: `person${n}@example.test`, admitted_at: "2026-11-01T00:00:00Z", is_god: false, is_org_admin: false, ...o });
/** What a sighted person reads: <details> bodies folded away (their <summary> stays), tags removed. */
const onScreen = (html: string) => html.replace(/<details[^>]*>\s*(?:<summary[^>]*>([\s\S]*?)<\/summary>)?[\s\S]*?<\/details>/g, " $1 ").replace(/<[^>]+>/g, " ");
const RULE_IDS = /\b(?:C|DEC|AC|U|D|F|J|T|PRG|ADR|LSN|SPEC|REV)-\d[\w-]*|\bREQ-[A-Z0-9][\w-]*|\bREC-[A-Z][\w-]*/;

describe("the handover control (AC-64)", () => {
  const users = [user(1, { is_org_admin: true, is_god: true }), user(2), user(3, { is_god: true })];
  const html = renderToStaticMarkup(createElement(OwnerHandover, { users }));

  it("offers the admitted people other than S, asks for their address, and names them on a button that starts disabled", () => {
    expect(html).toMatch(/<label>New organization owner <select>/);
    expect(html).not.toContain(">person1@example.test</option>");   // S is not offered
    expect(html).toContain('<option value="u2" selected="">person2@example.test</option><option value="u3">person3@example.test</option>');
    expect(html).toMatch(/<label>To confirm, type person2@example\.test <input [^>]*value=""/);
    expect(html).toContain('<button disabled="">Hand over the organization owner role to person2@example.test</button>');
    expect(html).toMatch(/<div role="status"[^>]*><\/div><div role="alert"/);   // the result's live regions are on the page first
  });

  it("the confirmation names the person: only their address, ignoring case and surrounding spaces", () => {
    expect(confirmsName("person2@example.test", " Person2@Example.TEST ")).toBe(true);
    for (const typed of ["", "person3@example.test", "person2", "yes", "person2@example.test.evil"]) expect(confirmsName("person2@example.test", typed), typed).toBe(false);
  });

  it("lists the current override-right holders beside it, in plain words", () => {
    expect(onScreen(html)).toContain("People who may record rule overrides now: person1@example.test, person3@example.test.");
    expect(onScreen(renderToStaticMarkup(createElement(OwnerHandover, { users: [user(1, { is_org_admin: true }), user(2)] })))).toContain("rule overrides now: nobody.");
    expect(onScreen(html)).not.toMatch(/\bGOD\b/);
    expect(onScreen(html)).not.toMatch(RULE_IDS);
  });
  it("names every current holder, each agent account and service identity among them marked as what it is (REQ-DIST-14, REQ-GOD-01; review round 1, M2; AGT-2)", () => {
    const identity = (n: number, is_god: boolean, retired_at: string | null = null, purpose: string | null = "job"): AdminIdentity => ({ user_id: `s${n}`, name: `nightly agent ${n}`, kind: "agent", purpose,
      answerable_email: "person1@example.test", unattended: true, created_at: "2026-11-01T00:00:00Z", retired_at, credential_expires_at: null, is_god,
      standing_statement_sha256: is_god ? "a".repeat(64) : null });
    const withAgents = onScreen(renderToStaticMarkup(createElement(OwnerHandover, { users, identities: [identity(1, true), identity(2, false), identity(3, false, "2026-11-02T00:00:00Z")] })));
    expect(withAgents).toContain("People who may record rule overrides now: person1@example.test, person3@example.test, nightly agent 1 (a job identity).");
    expect(withAgents).not.toContain("nightly agent 2");
    // only an agent holding it: it is named, so the list never reads "nobody" while an agent holds the right
    expect(onScreen(renderToStaticMarkup(createElement(OwnerHandover, { users: [user(1, { is_org_admin: true }), user(2)], identities: [identity(1, true)] }))))
      .toContain("rule overrides now: nightly agent 1 (a job identity).");
    // an agent account is named as one, and a purpose that the application does not know is said as unknown
    expect(onScreen(renderToStaticMarkup(createElement(OwnerHandover, { users, identities: [identity(4, true, null, "agent"), identity(5, true, null, "other")] }))))
      .toContain("nightly agent 4 (an agent account), nightly agent 5 (an identity of unknown purpose).");
  });

  it("with nobody to take the role it says so and offers no button", () => {
    const none = renderToStaticMarkup(createElement(OwnerHandover, { users: [user(1, { is_org_admin: true })] }));
    expect(none).toContain("No other admitted person can take the role; admit them first.");
    expect(none).not.toContain("<button");
  });

  it("goes through the shared action hook: one request id per intent, busy until settled", () => {
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "admin", "AdminActions.tsx"), "utf8");
    const fn = src.slice(src.indexOf("export function OwnerHandover("), src.indexOf("\n}\n", src.indexOf("export function OwnerHandover(")));
    expect(fn).toContain("useAdminAction()");
    expect(fn).toMatch(/run\(\{ url: "\/api\/v1\/admin\/owner\/handover", key: "owner-handover", body: \{ userId: to\.user_id \} \}/);   // the hook's intent ids, not a fresh id per click
    expect(fn).toMatch(/<button disabled=\{busy \|\| !confirmed\}/);
  });
});

// PGlite only: it makes its own auth stand-in and moves the role in the shared database; tests/api/owner_handover runs in both modes
describe.skipIf(!!process.env.STAGING_DATABASE_URL)("the administration screen (AC-64)", () => {
  let heir: string;
  beforeAll(async () => {
    await boot();
    await state.db!.exec(`
      create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
        is_anonymous boolean not null default false, role text default 'authenticated', encrypted_password text);
      create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
        user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`);
    heir = randomUUID(); const email = `heir.${heir.slice(0, 8)}@first-owner.example.test`;
    await state.db!.query(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [heir, email]);
    await state.db!.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${heir}`, heir, JSON.stringify({ email, email_verified: true })]);
    await state.db!.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [heir, email]);
    await state.db!.query(`select grant_god($1, $1, $2)`, [U.stephen, randomUUID()]);
  });
  const admin = async () => renderToStaticMarkup(await AdminPage());

  it("shows S the section with the override-right holders; after the handover the former owner sees no owner control", async () => {
    as(U.stephen);
    // an identity holding the right is named among the holders on the page as well (review round 1, M2)
    const agent = (await state.db!.query<{ r: { identity_id: string } }>(`select register_service_identity('handover agent', $1, true, now() + interval '30 days', $2, $1, $3) as r`,
      [U.stephen, "c".repeat(64), randomUUID()])).rows[0].r.identity_id;
    await state.db!.query(`select grant_god($1, 'The risks of acting unattended (R-54).', $2, $3, 'session')`, [agent, U.stephen, randomUUID()]);
    const before = await admin();
    expect(before).toContain('<section id="owner-handover">');
    expect(onScreen(before)).toContain("People who may record rule overrides now: approver.synthetic@example.test, handover agent (a job identity).");
    // the role list and the list of identities name each identity as what it is, from the purpose the server gives (AGT-2)
    const account = (await state.db!.query<{ r: { identity_id: string } }>(`select register_service_identity('handover account', $1, false, 'agent', now() + interval '30 days', $2, $1, $3, 'session') as r`,
      [U.stephen, "d".repeat(64), randomUUID()])).rows[0].r.identity_id;
    await state.db!.query(`select grant_god($1, 'The risks of acting for the owner (R-54).', $2, $3, 'session')`, [account, U.stephen, randomUUID()]);
    const named = onScreen(await admin()).replace(/\s+/g, " ");
    for (const who of ["handover agent (a job identity)", "handover account (an agent account)"])
      for (const place of [`${who} \u2014 may record overrides`, `${who} \u2014 answered for by `]) expect(named).toContain(place);
    expect(before).toContain(`Hand over the organization owner role to `);
    expect(onScreen(before)).not.toMatch(RULE_IDS);
    expect((await res(handover(req("POST", { userId: heir, requestId: randomUUID() })))).status).toBe(200);
    // the former owner's administration page is the role's 403 page: no owner control is rendered
    await expect(admin()).rejects.toThrow("403 forbidden page");
    as(heir);
    expect(await admin()).toContain('<section id="owner-handover">');   // the new owner has the owner's screen
  });
});

// T-OWNER01-02 (REQ-DIST-15, AC-65; REQ-UI-01, REQ-UI-02; DEC-248 (5)): the administration screen's "Owner recovery" section shows S a
// pending owner recovery with the person it names, its start and its expiry, and says that only a command on the server stops it. While it waits the screen has
// no handover control, because the handover is refused. With none pending it says so in plain words.
// PGlite only, as the block above: its own installation, an owner recovery recorded as the installer's command records it
describe.skipIf(!!process.env.STAGING_DATABASE_URL)("the administration screen's owner recovery section (AC-65)", () => {
  const named = `named.${randomUUID().slice(0, 8)}@first-owner.example.test`;
  beforeAll(async () => { await boot(); await state.db!.exec(AUTH_STAND_IN); });
  const admin = async () => renderToStaticMarkup(await AdminPage());
  const stop = async () => expect((await state.db!.query<{ r: { status: string } }>(`select stop_owner_recovery('Pat Operator', 'Not needed', $1) as r`, [randomUUID()])).rows[0].r.status).toBe("stopped");
  it("none pending: says so; pending: the person, its start and expiry, who can stop it, and no handover control; after the operator's stop: none pending again", async () => {
    as(U.stephen);
    const none = onScreen(await admin());
    expect(none).toContain("No owner recovery is pending.");
    expect(none).toContain("Hand over the organization owner role"); expect(none).not.toContain("An owner recovery is pending");
    const r = (await state.db!.query<{ r: { started_at: string; expires_at: string } }>(`select start_owner_recovery($1, 'Pat Operator', 'The owner left', $2) as r`, [named, randomUUID()])).rows[0].r;
    const page = await admin();
    expect(page).toContain('<section id="owner-recovery">');
    const text = onScreen(page).replace(/\s+/g, " ");
    expect(text).toContain(`An owner recovery is pending since ${when(r.started_at)}: ${named} becomes the organization owner at their next verified sign-in, which ends your role. It lapses on ${when(r.expires_at)}.`);
    expect(text).toContain("ask your operator to stop it: only a command on the server does that."); expect(text).toContain("An owner recovery is pending, so you cannot hand the role over now."); expect(text).not.toContain("Hand over the organization owner role");
    expect(onScreen(page)).not.toMatch(RULE_IDS);
    expect(onScreen(page)).not.toMatch(/\bGOD\b/);
    expect(text).toContain("Started by the operator Pat Operator, who gave this reason: The owner left");
    await stop();
    expect(onScreen(await admin())).toContain("No owner recovery is pending.");
  });
  it("the operator and reason are the operator's text: shown as text, never as markup", async () => {
    as(U.stephen);
    await state.db!.query(`select start_owner_recovery($1, '<b>Op</b>', '<img src=x onerror=alert(1)> gone', $2)`, [named, randomUUID()]);
    const page = await admin();
    expect(page).toContain("Started by the operator &lt;b&gt;Op&lt;/b&gt;, who gave this reason: &lt;img src=x onerror=alert(1)&gt; gone");
    expect(page).not.toContain("<b>Op</b>");
    expect(page).not.toContain("<img src=x");
    await stop();
  });
  it("the screen is the role's 403 page for a member", async () => {
    as(U.demo); await expect(admin()).rejects.toThrow("403 forbidden page");
  });
  it("the owner whose admission ended sees what to do, and an admitted owner does not", async () => {
    as(U.stephen); expect(onScreen(await admin())).not.toContain("Your access ended.");
    await state.db!.query(`update users set admitted_at = null, admitted_by = null where id = $1`, [U.stephen]);
    const text = onScreen(await admin()).replace(/\s+/g, " "); expect(text).toContain("Your access ended. You are still the organization owner, and you can read this screen. Your other acts wait, and so does the final export of the projects."); expect(text).toContain("Admit this person"); expect(text).toContain("admit yourself again, or hand the role over.");
    // while a recovery waits, the line offers no handover
    await state.db!.query(`select start_owner_recovery('waits.synthetic@example.test', 'Op', 'The owner left', $1)`, [randomUUID()]); const waits = onScreen(await admin()).replace(/\s+/g, " "); await stop();
    expect(waits).toMatch(/Admit yourself again on the People tab ?\. This works during recovery mode too\. You cannot hand the role over now, because an owner recovery is pending\./); expect(waits).not.toContain("or hand the role over.");
    expect(text).not.toMatch(RULE_IDS); expect(text).not.toMatch(/\bGOD\b/); await state.db!.query(`update users set admitted_at = now(), admitted_by = $1 where id = $1`, [U.stephen]);
  });
});
