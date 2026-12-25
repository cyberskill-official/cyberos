// T-MOD01-03 deciding evidence, the screens (spec §13 "Module off", §24 REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 point 3;
// DEC-248 clauses 2, 4 and 5): every page's first step is the page loader's gate with its own path; while SDD is off each of its
// screens shows, to a signed-in person, the frame and the module-off statement (the module, that it is off, that the organization
// owner switches it on; the code in the detail) and nothing of its content, and a signed-out person still gets the sign-in; the
// core's screens (My work, the Organization screen, help) show no link, tab, section or frame entry of SDD, the Projects tab's own
// address shows the statement in its panel, My work says why its projects are gone; while SDD is on they show them as before; a
// route's module_off refusal reads as the statement, its code in the detail. Real pages on PGlite.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import Home from "@/app/page";
import AdminPage from "@/app/admin/page";
import Help from "@/app/help/page";
import { MODULES, moduleOf, moduleOffMessage, moduleOffStatement, offeredIn, type ModuleState } from "@/domain/modules";
import { FRAME_ENTRIES, screenOff } from "@/ui/load";
import { Frame } from "@/ui/Shell";
import { createElement } from "react";
import { plain, refusalDetail, refusalSentence } from "@/ui/refusal";
import { entitlementMessage, entitlementStatement } from "@/domain/entitlement";
import { generateMetadata } from "@/app/layout";
import { STAGES, TITLE } from "@/ui/steps";
import { ROLES } from "@/ui/roles";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const APP = join(__dirname, "../..");
const appDir = join(APP, "src/app");
const SDD = MODULES.find((m) => m.id === "sdd")!;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
/** Each page file with its served pattern (route groups dropped), a concrete set of params and its source. */
const PAGES = walk(appDir).filter((f) => /\/page\.tsx$/.test(f)).map((file) => {
  const segs = relative(appDir, file).split(sep).slice(0, -1).filter((s) => !/^\(.*\)$/.test(s));
  const params: Record<string, string> = {};
  for (const s of segs) { const m = /^\[(\w+)\]$/.exec(s); if (m) params[m[1]] = randomUUID(); }
  return { file, pattern: `/${segs.join("/")}`, params, src: readFileSync(file, "utf8") };
});
const sddPages = PAGES.filter((p) => moduleOf(p.pattern, ["screens"])?.id === "sdd");
const OFF: Record<string, ModuleState> = { sdd: "off", evolve: "off" };
const setSdd = (s: "on" | "off") => state.db!.query(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const render = async (el: Promise<ReactElement> | ReactElement) => renderToStaticMarkup(await el);
const statement = moduleOffStatement(SDD).replace(/'/g, "&#x27;");
const admin = (tab?: string) => render(AdminPage({ searchParams: Promise.resolve({ tab }) }));
const help = () => render(Help({ searchParams: Promise.resolve({}) }));
const home = () => render(Home({ searchParams: Promise.resolve({}) }));

beforeAll(async () => { await boot(); as(U.stephen); });
afterAll(async () => { await setSdd("on"); });

describe("every page passes the page loader's gate first, with its own path (ADR-014 point 3)", () => {
  it("each page file's default export starts with offScreen(<its own served path>) and returns its answer", () => {
    expect(PAGES.length).toBeGreaterThan(10);
    for (const p of PAGES) {
      const body = p.src.slice(p.src.indexOf("export default async function"));
      const first = body.slice(body.indexOf("{", body.indexOf(")")) + 1).trim().split("\n")[0];
      expect(first, p.pattern).toMatch(new RegExp(`^const moduleOff = await offScreen\\("${p.pattern.replace(/[[\]]/g, "\\$&")}"\\); if \\(moduleOff\\) return moduleOff;`));
    }
  });
  it("every page belongs to the core or SDD, and the core's are My work, My account, the Organization screen, help, the GOD record, the statement of a GOD act, the approval inbox, Connected devices with the approvals of the CLI and of an MCP client, the module-improvement notes and the runner screens (REQ-MOD-05; T-GOD02-03, T-GOD02-06, T-GOD02-09, T-AGT01-03, T-CH01-02, T-RUN01-02)", () => {
    for (const p of PAGES) expect(moduleOf(p.pattern, ["screens"]), p.pattern).not.toBeNull();
    expect(PAGES.filter((p) => moduleOf(p.pattern, ["screens"])?.id === "core").map((p) => p.pattern).sort()).toEqual(["/", "/account", "/admin", "/connect", "/connect/cli", "/connect/mcp", "/god", "/god/acts/[actId]", "/help", "/inbox", "/notes", "/runners"]);
  });
});

describe("while SDD is off (REQ-MOD-04, AC-MOD-03, AC-85)", () => {
  beforeAll(async () => { await setSdd("off"); as(U.stephen); });

  it("each SDD screen shows the frame and the statement with its code in the detail, and nothing of its own", async () => {
    expect(sddPages.length).toBeGreaterThan(5);
    for (const p of sddPages) {
      const Page = (await import(/* @vite-ignore */ p.file)).default as (props: unknown) => Promise<ReactElement>;
      const html = await render(Page({ params: Promise.resolve(p.params), searchParams: Promise.resolve({}) }));
      expect(html, p.pattern).toContain("<h1>SDD (Spec-Driven Delivery)</h1>");
      expect(html, p.pattern).toContain(`<div role="status" data-module-off="sdd"><p>${statement}</p><details><summary>Details</summary><code>module_off [module:sdd:off]</code></details></div>`);
      expect(html, p.pattern).toContain("data-app-frame");
      expect(html.split("</h1>")[1].replace(/<div role="status"[\s\S]*?<\/div>/, "").replace(/<\/?(main|div|footer)[^>]*>/g, "").trim(), p.pattern).toBe("");
      for (const h of hrefs(html)) expect(offeredIn(OFF, h), `${p.pattern} links ${h}`).toBe(true);
    }
  });
  it("a signed-out person on an SDD screen still gets the page's own sign-in: the gate comes after sign-in", async () => {
    as(null);
    try { for (const p of sddPages) expect(await screenOff(p.pattern), p.pattern).toBeNull(); }
    finally { as(U.stephen); }
  });
  it("the core's screens are never gated", async () => {
    for (const s of ["/", "/admin", "/help"]) expect(await screenOff(s), s).toBeNull();
  });
  it("My work: the statement says why the projects are gone; no project, queue item, SDD frame entry or notice setting", async () => {
    const html = await home();
    expect(html).toContain(`data-module-off="sdd"`);
    expect(html).not.toContain("Your projects");
    expect(html).not.toMatch(/listed below/);
    expect(html).not.toContain("data-first-run=\"" + state.project);
    for (const h of hrefs(html)) expect(offeredIn(OFF, h), `My work links ${h}`).toBe(true);
    for (const h of FRAME_ENTRIES) expect(html, h).not.toContain(`href="${h}"`);
    expect(html).not.toMatch(/data-turn-count|aria-label="Waiting for you/);
  });
  // fail closed (T-MOD01-08 audit, L-6): a frame built without the states' hidden list shows no entry of a switchable module
  it("a frame given no hidden list hides every module entry, as for a state not read; given the list, it shows what is offered", () => {
    const bare = renderToStaticMarkup(createElement(Frame, { account: "m@example.test", keys: true, count: 3 }));
    for (const h of FRAME_ENTRIES) expect(bare, h).not.toContain(`href="${h}"`);
    expect(bare).not.toContain("data-turn-count");
    expect(bare).toContain('href="/">My work</a>');
    const on = renderToStaticMarkup(createElement(Frame, { account: "m@example.test", keys: true, count: 3, hidden: [] }));
    expect(on).toContain('href="/devices"'); expect(on).toContain('href="/keys"'); expect(on).toContain('data-turn-count="3"');
  });
  it("the Organization screen: no Projects tab, no attestation or recovery-import section; the tab's address shows the statement in its panel", async () => {
    const html = await admin();
    expect(html).not.toContain('href="/admin?tab=projects"');
    expect(html).not.toContain('id="attestations"'); expect(html).not.toContain('id="recovery-import"');
    for (const h of hrefs(html)) expect(offeredIn(OFF, h), `Organization links ${h}`).toBe(true);
    const projects = (await admin("projects")).split('aria-label="Projects tab"')[1].split('data-tab-panel')[0];
    expect(projects).toContain(`data-module-off="sdd"`); expect(projects).toContain(statement);
    expect(projects).not.toMatch(/Create a project|CreateProject|<form/);
    expect(await admin("modules")).toContain(">Switch SDD on</button>");   // the core's Modules tab is still there to switch it back
  });
  it("help: no link to the example", async () => {
    const html = await help();
    expect(html).not.toContain("/help/example");
    for (const h of hrefs(html)) expect(offeredIn(OFF, h), `help links ${h}`).toBe(true);
  });
  // review round 1, L1: what the core's screens derive from SDD's records or declarations is not shown while SDD is off
  it("the tab's title is the product name alone, with no waiting count (the frame hides its number too)", async () => {
    expect(await generateMetadata()).toEqual({ title: TITLE });
  });
  it("the Organization screen's Maintenance tab shows no seed load panel (bootstrap_loads is SDD's)", async () => {
    const html = await admin("maintenance");
    expect(html).not.toContain("Seed load");
    expect(html).toContain("Owner recovery");   // the tab's own core sections stay
  });
  it("help: the journey shows the statement in place of SDD's stages, waiting items and main actions; only the core's roles, the organization owner's and the rule-override right's (GOD), are described (review round 5, Low-3)", async () => {
    const html = await help();
    const journey = html.split('id="help-journey"')[1].split('aria-labelledby="help-roles"')[0];
    expect(journey).toContain(`data-module-off="sdd"`); expect(journey).toContain(statement);
    for (const s of Object.values(STAGES)) expect(journey).not.toContain(s.title);
    expect(journey).not.toContain("What waits on My work"); expect(journey).not.toContain("Main action per screen");
    const roles = html.split('id="help-roles"')[1];
    for (const r of ROLES) expect(roles.includes(`id="role-${r.id}"`), r.id).toBe(r.id === "organization-owner" || r.id === "rule-override");
    expect(html).not.toContain('id="term-');   // the owner's term is SDD's; its role is the core's (review round 4, M-1)
    expect(roles).not.toContain("No role is described while the modules that give the roles are off.");
    // the purpose line names only what the page shows: no word and no stage while SDD is off (review round 4, L-3)
    expect(/<p data-purpose(?:="[^"]*")?>(.*?)<\/p>/.exec(html)?.[1]).toBe("What each role does.");
  });
  it("the waiting statement names only the part help shows, the roles (review round 5, Low-2)", async () => {
    as(U.pending);
    try {
      const waiting = await home();
      expect(waiting).toContain('once you are admitted. <a href="/help">Help</a> explains the roles.</p>');
      expect(waiting).not.toMatch(/the terms|the journey/);
    } finally { as(U.stephen); }
  });
  it("help lists no term, and no core screen links a term to an entry help does not list (REQ-MOD-02, AC-MOD-01; review round 4, M-1)", async () => {
    const x = await help();
    const glossary = x.split('id="help-glossary"')[1].split('aria-labelledby="help-journey"')[0];
    expect(glossary).not.toContain("<dt>");
    expect(glossary).toContain("<p>No term is listed while the modules that give the terms are off.</p>");
    for (const [name, html] of [["help", x], ["My work", await home()], ...await Promise.all(["people", "ai", "maintenance", "modules"]
      .map(async (t) => [`Organization ${t}`, await admin(t === "people" ? undefined : t)] as const))]) {
      expect(html, name).not.toMatch(/href="\/help#term-/);
      expect(html, name).not.toMatch(/title="The organization owner&#x27;s administration/);
    }
  });
});

describe("while SDD is on the same screens offer it (the checks above are not empty)", () => {
  beforeAll(async () => { await setSdd("on"); as(U.stephen); });
  // My work is not rendered here: the harness's rpc answers a set-returning function (my_projects) with one row, not a list, so My
  // work with projects cannot render on it (tests/ui/my_work.test.ts covers that screen with its own stub)
  it("the Organization screen and help link SDD's screens and tabs, and the frame's SDD entries are back", async () => {
    const a = await admin(); const x = await help();
    expect(a).not.toContain('data-module-off="sdd"');
    expect(hrefs(a)).toContain("/devices");
    expect(hrefs(a)).toContain("/admin?tab=projects");
    expect(a).toContain('id="attestations"'); expect(a).toContain('id="recovery-import"');
    expect(hrefs(x).some((u) => u.startsWith("/help/example"))).toBe(true);
    expect(await screenOff("/projects/[projectId]")).toBeNull();
    // the purpose line in its full form while the Projects tab is offered (review round 3, L-A)
    expect(/<p data-purpose(?:="[^"]*")?>(.*?)<\/p>/.exec(a)?.[1]).toBe("The organization owner&#x27;s administration: people, projects, AI, maintenance and modules. It shows no project content: names, roles and members only.");
  });
  it("the title carries the waiting count, the Maintenance tab the seed load, help the journey and every role", async () => {
    expect((await generateMetadata()).title).toMatch(/^\((\d+|not known)\) /);
    expect(await admin("maintenance")).toContain("The seed holds the records of this product.</p>");
    const x = await help();
    for (const s of Object.values(STAGES)) expect(x).toContain(s.title);
    expect(x).toContain("What waits on My work");
    for (const r of ROLES) expect(x, r.id).toContain(`id="role-${r.id}"`);
    expect(x.split('id="role-organization-owner"').length - 1).toBe(1);   // the core's role, listed once with SDD on
    expect(x.split('id="term-organization-owner"').length - 1).toBe(1);
    expect(/<p data-purpose(?:="[^"]*")?>(.*?)<\/p>/.exec(x)?.[1]).toBe("The words the screens use, the stages a package goes through with who acts at each, and what each role does.");
    expect(x).not.toContain('data-module-off="sdd"');
  });
  it("the waiting statement names the parts help shows: the terms, the journey and the roles (review round 5, Low-2)", async () => {
    as(U.pending);
    try { expect(await home()).toContain('<a href="/help">Help</a> explains the terms, the journey, and the roles.</p>'); } finally { as(U.stephen); }
  });
});

describe("a route's module_off refusal on a screen (DEC-248 clause 4)", () => {
  it("reads as the statement; the code, the status and the message as written stay in the detail", () => {
    const r = { ok: false, status: 422, data: { error: "UNPROCESSABLE", message: moduleOffMessage(SDD), reason: "module_off", module: "sdd", state: "off" } };
    expect(refusalSentence(r)).toBe(moduleOffStatement(SDD));
    expect(refusalDetail(r)).toBe(`UNPROCESSABLE (422): ${moduleOffMessage(SDD)}`);
    const db = { ok: false, status: 422, data: { error: "UNPROCESSABLE", message: "[module:sdd:off] this module is off on this installation; the organization owner switches it on, on the Organization screen's Modules tab", reason: "module_off", module: "sdd", state: "off" } };
    expect(refusalSentence(db)).toBe(moduleOffStatement(SDD));
  });
  it("a module that is not entitled reads as its statement; the code and the reason stay in the detail (REQ-ENT-04; T-ENT01-03)", () => {
    const r = { ok: false, status: 422, data: { error: "UNPROCESSABLE", message: entitlementMessage(SDD, "not_named"), reason: "entitlement:entitlement_missing", module: "sdd", state: "off", entitlement: "not_named" } };
    expect(refusalSentence(r)).toBe(entitlementStatement(SDD, "not_named"));
    expect(refusalSentence(r)).not.toMatch(/\[entitlement:|Detail:/);
    expect(refusalDetail(r)).toBe(`UNPROCESSABLE (422): ${entitlementMessage(SDD, "not_named")}`);
    expect(plain("[entitlement:entitlement_missing] x")).toEqual({ text: "x", refs: ["entitlement:entitlement_missing"] });
  });
});
