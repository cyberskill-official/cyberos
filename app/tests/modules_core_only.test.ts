// T-MOD01-04 deciding evidence, the core alone (spec §24 REQ-MOD-05, AC-MOD-04; ADR-014 point 6; plan §6 row MOD-04): with `sdd`
// off and `evolve` on, and with both off, the core works: a person signs in (the real callback, its users row and first-owner step
// against the test database), S admits a person and ends an admission (end_admission, the declared core writer, ends the SDD memberships), the
// Organization screen shows its core tabs (People, AI, Maintenance, Modules) with their content and no module-off statement, S adds
// enables and disables an AI profile (set_profile_enabled skips expire_jobs, which writes SDD's inference_jobs, while SDD is off),
// starts and ends recovery, and switches the modules through the Modules tab's route. EVOLVE's own screens are checked by revision
// v0.27's tasks (it declares none until then).
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { AUTH_COOKIE, FakeAuth, as, authEnv, boot, cookieHeader, ctx, makeSession, req, res, serverMock, state } from "./api/_harness";
import { asRole, U } from "./db";
import { refusalSentence } from "@/ui/refusal";

// the routes and pages read the harness client against the test database; the sign-in callback alone (global flag) gets the real service client, whose
// requests the stubbed fetch below answers against the same database, as tests/api/first_owner.test.ts does
vi.mock("@/db/server", async (orig) => {
  const real = await orig<typeof import("@/db/server")>(); const fake = serverMock();
  return { ...real, ...fake, authClient: real.authClient,
    transitionClient: () => ((globalThis as { __coreOnlyRealClient?: boolean }).__coreOnlyRealClient ? real.transitionClient() : fake.transitionClient()) };
});
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import { GET as callback } from "@/app/auth/callback/route";
import { GET as signin } from "@/app/auth/signin/route";
import { POST as admit } from "@/app/api/v1/admin/users/route";
import { DELETE as endAdmission } from "@/app/api/v1/admin/users/[userId]/admission/route";
import { POST as addProfile } from "@/app/api/v1/admin/profiles/route";
import { POST as enablement } from "@/app/api/v1/admin/profiles/[profileId]/enablement/route";
import { POST as maintenance } from "@/app/api/v1/admin/maintenance/route";
import { PUT as switchModule } from "@/app/api/v1/admin/modules/[module]/route";
import { GET as projects } from "@/app/api/v1/projects/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const ORIGIN = "https://sdd.example.test";
/** The sign-in identities' domain, used by this file alone: remotely its auth accounts are the ones afterAll deletes and the
 *  next run's beforeAll sweeps (as tests/api/first_owner.test.ts does with its own; LSN-029). */
const DOMAIN = "core-only.example.test";
const REMOTE = !!process.env.STAGING_DATABASE_URL;
/** Remote mode: auth accounts a run cut short left behind (its afterAll never ran), on this file's domain only. */
const LEFTOVER_AUTH = `delete from auth.users where email ilike '%@${DOMAIN}'`;
/** The auth accounts this run made, deleted remotely in afterAll. */
const ids: string[] = [];
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const setState = (m: string, s: "on" | "off") => q(`select set_module_state($1, $2, $3, $4)`, [m, s, U.stephen, randomUUID()]);
const states = async () => (await q<{ sdd: string; evolve: string }>(`select module_state('sdd') as sdd, module_state('evolve') as evolve`))[0];
const admin = async (tab?: string) => renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab }) }));
/** One tab's panel of the Organization screen's markup. */
const panel = (html: string, label: string) => html.split(`aria-label="${label} tab"`)[1]?.split("data-tab-panel")[0] ?? "";

// ---------- sign-in: the real callback (tests/api/first_owner.test.ts's network stand-in, compact) ----------
let next: { id: string; email: string };
function stubNetwork() {
  const auth = new FakeAuth();
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce") {
      const s = makeSession(next.id, randomUUID());
      s.user = { ...s.user, email: next.email, email_confirmed_at: "2026-12-01T00:00:00Z", is_anonymous: false };
      return json(s);
    }
    if (url.pathname === "/rest/v1/users" && init?.method === "POST") {
      for (const r of Array.isArray(body) ? body : [body])
        await q(`insert into users (id, email, display_name) values ($1, $2, $3) on conflict (id) do nothing`, [r.id, r.email, r.display_name]);
      return new Response(null, { status: 201 });
    }
    const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname);
    if (rpc) {
      const keys = Object.keys(body);
      try {
        const r = await asRole(state.db!, "service_role", () => state.db!.query<{ r: unknown }>(`select ${rpc[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, keys.map((k) => body[k])));
        return json(r.rows[0].r);
      } catch (e) { return json({ code: "P0001", message: (e as Error).message, details: null, hint: null }, 400); }
    }
    return auth.fetch(input, init);
  });
}
async function identity(email: string) {
  const id = randomUUID(); ids.push(id);
  await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ($1, $2, now(), false)`, [id, email]);
  await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
  return { id, email };
}
/** The browser's round trip through the real sign-in and callback routes; the landing address. */
async function signIn(who: { id: string; email: string }) {
  next = who; stubNetwork();
  (globalThis as { __coreOnlyRealClient?: boolean }).__coreOnlyRealClient = true;
  try {
    const start = await signin(new Request(`${ORIGIN}/auth/signin`));
    const verifier = start.headers.getSetCookie().map((l) => l.split(";")[0])
      .map((p) => ({ name: p.slice(0, p.indexOf("=")), value: decodeURIComponent(p.slice(p.indexOf("=") + 1)) }))
      .filter((c) => c.name.startsWith(AUTH_COOKIE) && c.value);
    expect(verifier.length).toBeGreaterThan(0);
    const r = await callback(new Request(`${ORIGIN}/auth/callback?code=test-code`, { headers: { cookie: cookieHeader(verifier) } }));
    expect(r.status).toBe(307);
    return r.headers.get("location");
  } finally { (globalThis as { __coreOnlyRealClient?: boolean }).__coreOnlyRealClient = false; vi.unstubAllGlobals(); }
}

const SAVED = { domain: process.env.GOOGLE_WORKSPACE_DOMAIN };
beforeAll(async () => {
  authEnv(); await boot(); as(U.stephen);
  process.env.GOOGLE_WORKSPACE_DOMAIN = DOMAIN;
  // hosted Supabase has the auth tables and grants no CREATE in its auth schema: the stand-ins are PGlite's alone
  if (REMOTE) await q(LEFTOVER_AUTH);
  else await state.db!.exec(`create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
    is_anonymous boolean not null default false, role text default 'authenticated');
    create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
      user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`);
});
afterEach(() => { vi.restoreAllMocks(); as(U.stephen); });
afterAll(async () => {
  if (SAVED.domain === undefined) delete process.env.GOOGLE_WORKSPACE_DOMAIN; else process.env.GOOGLE_WORKSPACE_DOMAIN = SAVED.domain;
  // the remote auth accounts go first: a setState that throws must not leave them behind
  try { if (REMOTE && ids.length) await q(`delete from auth.users where id = any($1::uuid[])`, [ids]); }
  finally { await setState("sdd", "on"); await setState("evolve", "off"); }
});

describe.each([
  { label: "sdd off and evolve on", evolve: "on" as const },
  { label: "both off", evolve: "off" as const },
])("the core with $label (REQ-MOD-05, AC-MOD-04)", ({ evolve }) => {
  beforeAll(async () => {
    await setState("sdd", "off"); await setState("evolve", evolve); as(U.stephen);
    expect(await states()).toEqual({ sdd: "off", evolve });
  });

  it("SDD is really off: its routes answer module_off (the checks below are not passing by an SDD that is on)", async () => {
    const r = await res(projects(req("GET", undefined, "http://test.local/api/v1/projects")));
    expect(r).toMatchObject({ status: 422, body: { reason: "module:module_off", module: "sdd", state: "off" } });
  });

  it("sign-in: a new person's sign-in completes unadmitted, with their users row; S's own sign-in completes as before", async () => {
    const who = await identity(`new.${randomUUID().slice(0, 6)}@${DOMAIN}`);
    expect(await signIn(who)).toBe(`${ORIGIN}/`);
    expect(await q(`select email, admitted_at from users where id = $1`, [who.id])).toEqual([{ email: who.email, admitted_at: null }]);
    // S's own account: a users row already there, the first-owner step closed (an S exists)
    const s = await identity(`s.${randomUUID().slice(0, 6)}@${DOMAIN}`);
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [s.id, s.email, U.stephen]);
    expect(await signIn(s)).toBe(`${ORIGIN}/`);
  });

  it("admission and its end: S admits a waiting person, and ends an admitted member's admission, their SDD memberships ended", async () => {
    const waiting = randomUUID(); const email = `waiting.${waiting.slice(0, 6)}@${DOMAIN}`;
    await q(`insert into users (id, email) values ($1, $2)`, [waiting, email]);
    const a = await res(admit(req("POST", { userId: waiting, email, requestId: randomUUID() })));
    expect(a.status).toBe(200);
    expect((await q<{ admitted: boolean }>(`select admitted_at is not null as admitted from users where id = $1`, [waiting]))[0].admitted).toBe(true);
    // a member admitted while SDD was on: the membership is SDD's record, ended by the declared core writer while SDD is off
    const member = randomUUID();
    await setState("sdd", "on");
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [member, `member.${member.slice(0, 6)}@${DOMAIN}`, U.stephen]);
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, member, U.stephen]);
    await setState("sdd", "off");
    const e = await res(endAdmission(req("DELETE", { reason: "Left the organization", requestId: randomUUID() }), ctx({ userId: member })));
    expect(e.status).toBe(200); expect(e.body.status).toBe("ended");
    expect(await q(`select admitted_at from users where id = $1`, [member])).toEqual([{ admitted_at: null }]);
    expect(await q(`select count(*)::int as n from memberships where user_id = $1 and effective_to is null`, [member])).toEqual([{ n: 0 }]);
  });

  it("end of admission refused for a current approver: one sentence with one remedy, which while SDD is off leads with switching SDD on (review round 3, L-D; review round 4, L-1)", async () => {
    const approver = randomUUID();
    await setState("sdd", "on");
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [approver, `approver.${approver.slice(0, 6)}@${DOMAIN}`, U.stephen]);
    await q(`select create_project($1, $2, $3, $4)`, [`core-only-${approver.slice(0, 8)}`, approver, U.stephen, randomUUID()]);
    const end = () => res(endAdmission(req("DELETE", { reason: "Left the organization", requestId: randomUUID() }), ctx({ userId: approver })));
    const shown = (r: { status: number; body: unknown }) => refusalSentence({ ok: false, status: r.status, data: r.body });
    const kept = "That person is the current approver of a project; appoint a replacement first, so no project is left without one.";
    const on = await end();
    expect(on).toMatchObject({ status: 409, body: { status: "refused", reason: "core:person_is_approver" } });
    expect(shown(on)).toBe(kept);
    await setState("sdd", "off");
    const off = await end();
    expect(off).toMatchObject({ status: 409, body: { status: "refused", reason: "core:person_is_approver" } });
    expect(off.body.message).toBe("That person is the current approver of a project; switch SDD on, on the Organization screen's Modules tab, then appoint a replacement");
    expect(shown(off)).toBe(`${off.body.message}.`);
    // SDD's state unread by the route (its module_state read fails): not on (shownState, the declared fallback; T-MOD01-08 audit,
    // L-3), so the remedy leads with SDD's switch, since appointing a replacement alone could be refused; said as unread, never as
    // off (review round 10, L2)
    const db = state.db!; const query = db.query.bind(db);
    db.query = (async (sql: string, p?: unknown[]) => /^with h as materialized \(select set_config\('request\.headers', \$2, true\) as s\) select module_state\(p_module => \$1\) as r from h$/.test(sql) ? Promise.reject(new Error("connection terminated unexpectedly")) : query(sql, p)) as typeof db.query;
    try {
      const unread = await end();
      expect(unread).toMatchObject({ status: 409, body: { status: "refused", reason: "core:person_is_approver" } });
      expect(unread.body.message).toBe("That person is the current approver of a project; whether SDD is on could not be read; check the Organization screen's Modules tab, then appoint a replacement");
      expect(shown(unread)).toBe(`${unread.body.message}.`);
    } finally { db.query = query; }
    for (const r of [on, off]) expect(shown(r).split(/[.;] /).length, shown(r)).toBe(2);   // what happened; one remedy, no generic one
    expect(await q(`select admitted_at is not null as admitted from users where id = $1`, [approver])).toEqual([{ admitted: true }]);
  });

  it("the Organization screen: the People, AI, Maintenance and Modules tabs show their content, none the module-off statement; Projects is not offered", async () => {
    for (const [tab, label, shows] of [[undefined, "People", /admission|Admit/i], ["ai", "AI", /profile/i], ["maintenance", "Maintenance", /recovery/i],
      ["modules", "Modules", /<ul aria-label="Modules">/]] as const) {
      const html = await admin(tab);
      const p = panel(html, label);
      expect(p, label).not.toBe("");
      expect(p, label).not.toContain("data-module-off");
      expect(p, label).toMatch(shows);
      expect(html, label).not.toContain('href="/admin?tab=projects"');
      for (const core of ["/admin", "/admin?tab=ai", "/admin?tab=maintenance", "/admin?tab=modules"]) expect(html, `${label}: ${core}`).toContain(`href="${core}"`);
    }
    // the Modules tab reads the states from the server: SDD off, EVOLVE as set
    const modules = panel(await admin("modules"), "Modules");
    expect(modules).toContain(">Switch SDD on</button>");
    expect(modules).toContain(evolve === "on" ? ">Switch EVOLVE off</button>" : ">Switch EVOLVE on</button>");
  });

  it("the Organization screen's purpose line names no project, and the AI tab's Organization is plain text, not a link to an entry help does not list (review round 3, L-A; review round 4, M-1)", async () => {
    const html = (await admin("ai")).replace(/&#x27;/g, "'");
    const purpose = /<p data-purpose(?:="[^"]*")?>(.*?)<\/p>/.exec(html)?.[1] ?? "";
    expect(purpose).toBe("The organization owner's administration: people, AI, maintenance and modules. It shows no project content: names, roles and members only.");
    expect(html).not.toContain('href="/help#term-');   // every glossary term is SDD's, so help lists none while SDD is off
    if (html.includes(" key: ")) expect(html).toMatch(/<p>Organization key: /);
  });

  it("the AI tab: S adds a profile, enables it and disables it (set_profile_enabled skips expire_jobs while SDD is off)", async () => {
    const add = await res(addProfile(req("POST", { name: `core-only-${randomUUID().slice(0, 8)}`, runtime: "ollama", routeClass: "local", modelId: "m", tier: "T2",
      evaluationRef: "sdd/records/evidence/eval/x.json", evaluationSha256: "c".repeat(64), evaluatedAt: "2026-11-20T00:00:00Z", requestId: randomUUID() })));
    expect(add.status, JSON.stringify(add.body)).toBe(201);
    const id = add.body.profile_id as string;
    const sha = (await q<{ r: { conditions_sha256: string } }>(`select profile_catalog_view($1) as r`, [U.stephen]))[0].r.conditions_sha256;
    const on = await res(enablement(req("POST", { enabled: true, conditionsSha256: sha, requestId: randomUUID() }), ctx({ profileId: id })));
    expect(on).toMatchObject({ status: 200, body: { status: "enabled", enabled: true } });
    const off = await res(enablement(req("POST", { enabled: false, requestId: randomUUID() }), ctx({ profileId: id })));
    expect(off).toMatchObject({ status: 200, body: { status: "disabled", enabled: false } });
    expect(await q(`select enabled from profiles where id = $1`, [id])).toEqual([{ enabled: false }]);
    // a cloud profile puts a key slot on the AI tab: its Organization is plain text with the states the page read, never a link to
    // an entry help does not list (review round 5, Low-1: the page must pass its states to Term)
    const cloud = await res(addProfile(req("POST", { name: `core-only-cloud-${randomUUID().slice(0, 8)}`, routeClass: "cloud", adapter: "anthropic",
      endpoint: "https://api.anthropic.com/v1/messages", modelId: "claude-model-for-tests", tier: "T2", estCostUsd: 0.05,
      evaluationRef: "sdd/records/evidence/eval/x.json", evaluationSha256: "c".repeat(64), evaluatedAt: "2026-11-20T00:00:00Z", requestId: randomUUID() })));
    expect(cloud.status, JSON.stringify(cloud.body)).toBe(201);
    const ai = panel(await admin("ai"), "AI");
    expect(ai).toContain("<p>Organization key: ");
    expect(ai).not.toContain('href="/help#term-organization"');
  });

  it("the Maintenance tab: S starts recovery and ends it", async () => {
    const start = await res(maintenance(req("POST", { active: true, reason: "core-only check", requestId: randomUUID() })));
    expect(start).toMatchObject({ status: 200, body: { status: "set" } });
    const end = await res(maintenance(req("POST", { active: false, reason: "done", requestId: randomUUID() })));
    expect(end).toMatchObject({ status: 200, body: { status: "cleared" } });
    expect(await q(`select count(*)::int as n from maintenance_windows where ended_at is null`)).toEqual([{ n: 0 }]);
  });

  it("the switch: through the Modules tab's route S switches EVOLVE and then SDD, each answer the state the server holds", async () => {
    const put = (m: string, s: string) => res(switchModule(req("PUT", { state: s, requestId: randomUUID() }, `http://test.local/api/v1/admin/modules/${m}`), ctx({ module: m })));
    const other = evolve === "on" ? "off" : "on";
    expect(await put("evolve", other)).toMatchObject({ status: 200, body: { status: "set", module: "evolve", state: other } });
    expect(await put("evolve", evolve)).toMatchObject({ status: 200, body: { status: "set", module: "evolve", state: evolve } });
    expect(await put("sdd", "on")).toMatchObject({ status: 200, body: { status: "set", module: "sdd", state: "on" } });
    expect((await res(projects(req("GET", undefined, "http://test.local/api/v1/projects")))).status).toBe(200);
    expect(await put("sdd", "off")).toMatchObject({ status: 200, body: { status: "set", module: "sdd", state: "off" } });
    expect(await states()).toEqual({ sdd: "off", evolve });
  });
});
