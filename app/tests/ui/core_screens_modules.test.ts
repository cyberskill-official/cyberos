// T-MOD01-03, the repair of the state audit of SDD-MOD-01 (findings M-1, M-2 and L-1): the core's screens and each SDD screen with
// SDD on, off, and not entitled (spec REQ-MOD-02, REQ-MOD-04, REQ-ENT-04, AC-MOD-03, AC-85; ADR-014 point 3; ADR-018 point 5;
// DEC-248 clauses 2 and 4). Each core page is rendered with approval requests of each act kind that wait for the reader. No core
// page links to a screen of a module that is not on, or to an entry that help does not list. A module that is not entitled shows its
// own statement, code and reason, never the module-off ones. A new core page needs a row in ROWS, or the first test fails.
// The links are checked for the owner, an approver who manages a runner, a member and a signed-out person. The texts are checked for
// the owner only. /runners and /connect have one filled row each: a link in another state of a row is not seen here.
// The entitlement tables are append-only, so this file runs on a database of its own, also in a staging run.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { ReactElement } from "react";
import { as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U, entitleModules, openLocal, seed } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import type { SupabaseClient } from "@supabase/supabase-js";
import { MODULES, hiddenWhy, moduleOf, moduleOffStatement, moduleUnreadStatement, offeredIn, screenStates, type ModuleStates } from "@/domain/modules";
import { ENTITLEMENT_REASON_TEXT, ENTITLEMENT_RULE_CODE, entitlementStatement, type EntitlementReason } from "@/domain/entitlement";
import { ModuleOffStatement } from "@/ui/ModuleStatement";
import { refusalSentence } from "@/ui/refusal";
import { DELETE as endAdmission } from "@/app/api/v1/admin/users/[userId]/admission/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const appDir = join(__dirname, "../../src/app");
const SDD = MODULES.find((m) => m.id === "sdd")!;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
/** Each page file with its served pattern (route groups dropped) and the names of its parameters. */
const PAGES = walk(appDir).filter((f) => /\/page\.tsx$/.test(f)).map((file) => {
  const segs = relative(appDir, file).split(sep).slice(0, -1).filter((s) => !/^\(.*\)$/.test(s));
  return { file, pattern: `/${segs.join("/")}`, names: segs.flatMap((s) => /^\[(\w+)\]$/.exec(s)?.[1] ?? []) };
});
const pagesOf = (id: string) => PAGES.filter((p) => moduleOf(p.pattern, ["screens"])?.id === id);
type Row = { params?: () => Record<string, string>; search?: Record<string, string>; shows: string };
let act = "", emptyRunnersOn = "", emptyRunnersOff = "";
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** How each core page is rendered for the organization owner, and a text that shows that the page itself was rendered, not a gate.
 *  My work with SDD on is not here: tests/ui/my_work.test.ts covers it. */
const ROWS: Record<string, Row[]> = {
  "/": [{ shows: "<h1>My work</h1>" }],
  "/account": [{ shows: "My direction tokens" }],
  "/admin": ["people", "projects", "ai", "maintenance", "modules"].map((tab) => ({ search: { tab }, shows: "data-tab-panel" })),
  "/connect": [{ shows: "<strong>Paired laptop</strong>" }],
  "/connect/cli": [{ shows: "data-app-frame" }],
  "/connect/mcp": [{ shows: "<h1>Connect an MCP client</h1>" }],   // remote MCP is off here; tests/api/mcp_remote.test.ts renders the page while it is on
  "/god": [{ shows: "<h1>Override record</h1>" }],
  "/god/acts/[actId]": [{ params: () => ({ actId: act }), shows: "<h1>Statement of the risks</h1>" }],
  "/help": [{ shows: "<h1>Help</h1>" }],
  "/inbox": [{ shows: "<h1>Approval inbox</h1>" }],
  "/notes": [{ shows: "<h1>Module-improvement notes</h1>" }],
  "/runners": [{ shows: "<strong>Seeded runner</strong>" }],
};
const f = teamFixtures(() => state.db!);
const setSdd = (s: "on" | "off") => f.rpc("set_module_state", ["sdd", s, U.stephen, rid()]);
async function render(p: { file: string }, row: Omit<Row, "shows"> = {}): Promise<string> {
  const Page = (await import(/* @vite-ignore */ p.file)).default as (props: unknown) => Promise<ReactElement>;
  return renderToStaticMarkup(await Page({ params: Promise.resolve(row.params?.() ?? {}), searchParams: Promise.resolve(row.search ?? {}) }));
}
const anySdd = (p: (typeof PAGES)[number]) => render(p, { params: () => Object.fromEntries(p.names.map((n) => [n, randomUUID()])) });
const page = (pattern: string) => PAGES.find((p) => p.pattern === pattern)!;
/** The Modules tab's panel, without React's text separators. */
const modulesTab = async () => (await render(page("/admin"), { search: { tab: "modules" } })).split('aria-label="Modules tab"')[1].replaceAll("<!-- -->", "");
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;");
/** One request's item of the inbox: from its own <li> to the next request's. */
const item = (html: string, kind: string) => {
  const start = html.indexOf(`<li data-request-kind="${kind}"`); const next = html.indexOf("<li data-request-kind=", start + 1);
  return start < 0 ? "" : html.slice(start, next < 0 ? html.indexOf("Raised by you") : next);
};
/** The end of the admission of the project's current approver, and of its evidence reviewer: refused, and an SDD act clears it. */
let approver = "", reviewer = "";
const refusedEnds = async () => Promise.all([[approver, "core:person_is_approver", "That person is the current approver of a project", "appoint a replacement"],
  [reviewer, "core:person_is_evidence_reviewer", "That person is the current evidence reviewer of a project", "designate a replacement"]].map(async ([userId, reason, what, remedy]) => {
  const r = await res(endAdmission(req("DELETE", { reason: "Left the organization", requestId: randomUUID() }), ctx({ userId })));
  expect(r).toMatchObject({ status: 409, body: { status: "refused", error: "CONFLICT", reason } });
  return { message: r.body.message as string, shown: refusalSentence({ ok: false, status: r.status, data: r.body }), what, remedy };
}));
/** The act kinds whose act is on an SDD screen. */
const SDD_ACTS = ["gate1", "gate2", "acceptance"];

beforeAll(async () => {
  state.db = await openLocal(); ({ project: state.project } = await seed(state.db)); as(U.stephen);
  const member = await f.person("Member");
  const { project, pkg } = await f.project(U.stephen, [member]);
  const raise = (kind: string, projectId: string | null, subject: unknown) => f.rpc("raise_request", [kind, projectId, JSON.stringify(subject), "why", "granted", "declined", member, rid()]);
  const approved = await f.revision(pkg, member); await f.approve(approved, U.stephen);
  const sub = await f.submit(pkg, approved, member);
  const waiting = await f.revision(pkg, member, { predecessor: approved.id });
  await raise("gate1", null, { revision: waiting.id });
  for (const kind of ["gate2", "acceptance"]) await raise(kind, null, { submission: sub.id });
  await raise("spending", project, { amount_usd: 1, what: "a model run" });
  approver = await f.person("Approver"); reviewer = await f.person("Reviewer");
  const other = (await f.project(approver, [reviewer])).project;
  await f.rpc("designate_evidence_reviewer", [other, reviewer, U.stephen, rid()]);
  for (const u of [U.stephen, approver]) await f.q(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, 'Paired laptop', 'cli', $2, now() + interval '1 day')`, [u, sha256(u)]);
  // the empty state of /runners, with SDD on and off: only its form has the link to a term (L-1 of the audit)
  emptyRunnersOn = await render(page("/runners")); await setSdd("off"); emptyRunnersOff = await render(page("/runners")); await setSdd("on");
  const agent = (await f.rpc("register_service_identity", ["Seeded agent", U.stephen, false, "agent", new Date(Date.now() + 86_400_000).toISOString(), sha256("agent"), U.stephen, rid(), "session"])).identity_id;
  await f.q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [other, agent, U.stephen]);
  await f.q(`insert into runners (agent_account, name, created_by) values ($1, 'Seeded runner', $2)`, [agent, U.stephen]);
  // an override act of the owner that waits for its approval
  await f.q(`insert into god_holders (user_id, granted_by) values ($1, $1)`, [U.stephen]);
  const digest = await f.rpc("god_subject_sha256", ["projects", project]);
  act = (await f.rpc("propose_god_act", ["record_override", JSON.stringify(["C-11"]), "projects", project, digest,
    JSON.stringify({ p_rule: "C-11", p_subject_kind: "revision", p_subject_id: waiting.id, p_subject_sha256: waiting.sha, p_rationale: "test" }), null, null, U.stephen, rid()])).act_id;
}, 120_000);

/** The same links for a person who is not the owner, and for a signed-out one. A gate in place of the page counts too. */
async function eachLinkOfOthers(states: ModuleStates) {
  try {
    for (const [who, id] of [["approver", approver], ["member", reviewer], ["signed out", null]] as const) {
      as(id);
      for (const p of pagesOf("core")) for (const row of ROWS[p.pattern] ?? []) {
        const html = await render(p, row).catch((e: unknown) => { if (String((e as { digest?: string }).digest).startsWith("NEXT_")) return ""; throw e; });
        if (who === "approver" && ["/runners", "/connect"].includes(p.pattern)) expect(html).toContain(row.shows);
        for (const h of hrefs(html)) expect(offeredIn(states, h), `${who}: ${p.pattern} links ${h}`).toBe(true);
      }
    }
  } finally { as(U.stephen); }
}
/** Each core page: it rendered itself, each link is offered, and each link into help names an entry that help shows. */
async function eachCorePage(states: ModuleStates, check: (html: string, name: string) => void) {
  const inHelp = await render(page("/help"));
  for (const p of pagesOf("core")) for (const row of ROWS[p.pattern] ?? []) {
    const html = await render(p, row); const name = `${p.pattern} ${row.search?.tab ?? ""}`.trim();
    expect(html, name).toContain(row.shows);
    for (const h of hrefs(html)) {
      expect(offeredIn(states, h), `${name} links ${h}`).toBe(true);
      if (h.startsWith("/help#")) expect(inHelp, `${name} links ${h}`).toContain(`id="${h.slice(6)}"`);
    }
    check(html, name);
  }
}

it("each page that is not of a switchable module has a row here, also a page that no module declares, and no other page has one", () => {
  expect(Object.keys(ROWS).sort()).toEqual(PAGES.filter((p) => !moduleOf(p.pattern, ["screens"])?.switchable).map((p) => p.pattern).sort());
});

describe("one read gives each state, and one component gives its words (DEC-248 clauses 1 and 2)", () => {
  const db = (answers: Record<string, unknown>, asked: string[] = []) => ({ rpc: async (fn: string) => { asked.push(fn);
    if (answers[fn] === "throws") throw new Error("socket closed");
    return fn in answers ? { data: answers[fn], error: null } : { data: null, error: { message: "refused" } }; } }) as unknown as SupabaseClient;
  const said = (states: ModuleStates) => { const h = hiddenWhy(states, SDD); return h ? renderToStaticMarkup(ModuleOffStatement({ hidden: h })) : null; };
  it("a module that is on asks for no entitlement; one that is off is off only while it is entitled", async () => {
    const asked: string[] = [];
    expect(await screenStates(db({ module_state: "on" }, asked), ["sdd"])).toEqual({ sdd: "on" });
    expect(asked).toEqual(["module_state"]);
    const off = await screenStates(db({ module_state: "off", entitlement_state: "entitled" }), ["sdd"]);
    expect(off).toEqual({ sdd: "off" });
    expect(said(off)).toContain("module_off [module:sdd:off]");
  });
  it.each(Object.keys(ENTITLEMENT_REASON_TEXT) as EntitlementReason[])("not entitled, %s: its own words and code", async (reason) => {
    const states = await screenStates(db({ module_state: "off", entitlement_state: reason }), ["sdd"]);
    expect(states).toEqual({ sdd: reason });
    expect(said(states)).toContain(`<p>${esc(entitlementStatement(SDD, reason))}</p>`);
    expect(said(states)).toContain(`[${ENTITLEMENT_RULE_CODE}] Detail: module sdd, reason ${reason}`);
    expect(said(states)).not.toMatch(/module_off|:off\]/);
  });
  it.each([["fails", {}], ["throws", { entitlement_state: "throws" }], ["answers no declared state", { entitlement_state: "maybe" }]])(
    "a read of the entitlement that %s: unread, never off", async (_, more) => {
      const states = await screenStates(db({ module_state: "off", ...more }), ["sdd"]);
      expect(states).toEqual({ sdd: null });
      expect(said(states)).toContain(esc(moduleUnreadStatement(SDD)));
      expect(said(states)).not.toMatch(/module_off|entitlement:/);
      expect(offeredIn(states, "/keys")).toBe(false);
    });
});

describe("SDD is on: the links that the other tests refuse are there", () => {
  it("the inbox links to the screen of each act, and /runners links to the term of help", async () => {
    const html = await render(page("/inbox"));
    for (const kind of SDD_ACTS) expect(item(html, kind), kind).toMatch(/<a href="\/projects\/[^"]+"[^>]*>Open the act&#x27;s own screen<\/a>/);
    expect(emptyRunnersOn).toContain('href="/help#term-organization"');
  });
});

describe("SDD is off (REQ-MOD-04, AC-MOD-03; ADR-014 point 3)", () => {
  beforeAll(() => setSdd("off"));
  it("no core page links to an SDD screen or to an entry that help does not list", async () => {
    await eachCorePage({ sdd: "off", evolve: "off" }, (html, name) => expect(html, name).not.toContain(ENTITLEMENT_RULE_CODE));
    await eachLinkOfOthers({ sdd: "off", evolve: "off" });
  });
  it("/runners with no agent account has no link to a term that help does not list", () => {
    expect(emptyRunnersOff).toContain("No agent account is registered.");
    expect(emptyRunnersOff).not.toContain("/help#");
  });
  it("the Modules tab offers the owner the switch, with no reason", async () => {
    expect(await modulesTab()).toMatch(/<li>SDD \(Spec-Driven Delivery\): <strong>off<\/strong>(?:(?!<\/li>).)*>Switch SDD on<\/button>/);
    expect(await modulesTab()).not.toContain("(not entitled:");
  });
  it("the inbox keeps each request and its decline, and shows the module-off statement in place of the link; the primary action is the first way in that is left", async () => {
    const html = await render(page("/inbox"));
    for (const kind of SDD_ACTS) {
      const one = item(html, kind);
      expect(one, kind).toContain(`<p>${esc(moduleOffStatement(SDD))}</p>`); expect(one, kind).toContain("module_off [module:sdd:off]");
      expect(one, kind).toContain(">Decline this request</button>");
      expect(one, kind).not.toMatch(/data-primary-action|<a /);
    }
    expect(item(html, "spending")).toMatch(/data-primary-action="true"[^>]*>Grant this request/);
    expect(html.match(/data-primary-action="true"/g)).toHaveLength(1);
  });
  it("a refused end of an admission leads with SDD's switch, then the act that clears it", async () => {
    for (const { message, shown, what, remedy } of await refusedEnds()) {
      expect(message).toBe(`${what}; switch SDD on, on the Organization screen's Modules tab, then ${remedy}`);
      expect(shown).toBe(`${message}.`);
    }
  });
  it("My account says that no email notice is sent while SDD is off", async () => {
    expect(await render(page("/account"))).toContain("While SDD is off, no notice is sent. If you turn them off now, none is sent when SDD is on again.");
  });
});

describe("SDD is switched on, and the entitlement file does not name it (REQ-ENT-04; ADR-018 point 5)", () => {
  beforeAll(async () => { await setSdd("on"); await entitleModules(state.db!, ["evolve"]); });
  const words = `<p>${esc(entitlementStatement(SDD, "not_named"))}</p>`;
  const code = `<code>[${ENTITLEMENT_RULE_CODE}] Detail: module sdd, reason not_named</code>`;
  const noOff = (html: string, name: string) => { expect(html, name).not.toContain("module_off"); expect(html, name).not.toContain("[module:sdd:off]"); expect(html, name).not.toContain("SDD (Spec-Driven Delivery) is off on this installation"); };
  it("each SDD screen shows the entitlement's statement with its code and reason, never the module-off ones", async () => {
    expect(pagesOf("sdd").length).toBeGreaterThan(5);
    for (const p of pagesOf("sdd")) {
      const html = await anySdd(p);
      expect(html, p.pattern).toContain("<h1>SDD (Spec-Driven Delivery)</h1>");
      expect(html, p.pattern).toContain(words); expect(html, p.pattern).toContain(code);
      noOff(html, p.pattern);
      for (const h of hrefs(html)) expect(offeredIn({ sdd: "off", evolve: "off" }, h), `${p.pattern} links ${h}`).toBe(true);
    }
  });
  it("no core page links to an SDD screen, and none shows the module-off statement or code", async () => {
    await eachCorePage({ sdd: "off", evolve: "off" }, noOff);
    await eachLinkOfOthers({ sdd: "off", evolve: "off" });
  });
  it("the Modules tab gives the reason and no switch, also when the entitlement's own view cannot be read", async () => {
    const check = async (view: string) => { const html = await modulesTab();
      expect(html, view).toContain(`<li>SDD (Spec-Driven Delivery): <strong>off</strong> (not entitled: ${ENTITLEMENT_REASON_TEXT.not_named})</li>`);
      expect(html.includes("The entitlement is unavailable right now; try again shortly."), view).toBe(view === "failed"); };
    await check("read");
    const db = state.db!; const query = db.query.bind(db);
    db.query = (async (sql: string, p?: unknown[]) => /\bentitlement_view\(/.test(sql) ? Promise.reject(new Error("connection terminated")) : query(sql, p)) as typeof db.query;
    try { await check("failed"); } finally { db.query = query; }
  });
  it("My work, help's journey, the Projects tab and each act in the inbox show the same statement, code and reason", async () => {
    const inbox = await render(page("/inbox"));
    for (const [name, html] of [["My work", await render(page("/"))], ["help", await render(page("/help"))],
      ["the Projects tab", await render(page("/admin"), { search: { tab: "projects" } })], ...SDD_ACTS.map((k) => [k, item(inbox, k)])]) {
      expect(html, name).toContain(words); expect(html, name).toContain(code);
    }
  });
  it("a refused end of an admission gives the entitlement's statement and the act that clears it, never only the switch", async () => {
    for (const { message, shown, what, remedy } of await refusedEnds()) {
      expect(message).toBe(`${what}. ${entitlementStatement(SDD, "not_named").slice(0, -1)}; ${remedy} after that`);
      expect(shown).toBe(`${message}.`);   // no second remedy
      expect(shown).not.toMatch(/switch SDD on/);
    }
  });
  it("My account gives the entitlement's statement for the email notices, and never says that SDD is off", async () => {
    const html = await render(page("/account"));
    expect(html).toContain(`Email notices are on. ${esc(entitlementStatement(SDD, "not_named"))} If you turn your notices off here, none is sent to you.`);
    expect(html).not.toContain("SDD is off");
  });
  it("help lists no term of SDD, and the Maintenance tab shows no seed load, as while SDD is off", async () => {
    expect(await render(page("/help"))).not.toContain('id="term-');
    expect(await render(page("/admin"), { search: { tab: "maintenance" } })).not.toContain("Seed load");
  });
});
