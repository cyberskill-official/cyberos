// T-MOD01-02 deciding evidence, plan §6 rows MOD-02 and 85, the screen part (spec REQ-MOD-03, REQ-MOD-09, REQ-UI-04, AC-MOD-02,
// AC-85; ADR-014 point 2; DEC-248 clauses 2, 4 and 5): the Organization screen has a Modules tab after Maintenance that shows each
// switchable module of the declaration with its state as module_state answers it (sdd on and evolve off with no history row), also
// while SDD is off; the states come from the server, never from a default the page computes; the switch control goes through the
// shared action hook (busy until settled, one request id per intent, failure announced); the result names the state the route
// answered, and a refusal the code it carried. Real page and route on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock, req, res } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import { fetchSwitched, moduleSwitched } from "@/app/admin/AdminActions";
import * as Modules from "@/app/api/v1/admin/modules/[module]/route";
import { MODULES, MODULE_CODE_TEXT } from "@/domain/modules";
import { refusal } from "@/ui/refusal";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const page = async (tab?: string) => renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab }) }));
const shown = (html: string, t: string) => !new RegExp(`aria-label="${t} tab" hidden=""`).test(html);
const modulesPanel = (html: string) => html.split('aria-label="Modules tab"')[1] ?? "";
const listed = (html: string) => [...modulesPanel(html).matchAll(/<li>([^<]*): <strong>([a-z]+)<\/strong>/g)].map((m) => [m[1], m[2]]);
const switchBy = (who: string, module: string, s: string) => { as(who); return res(Modules.PUT(req("PUT", { state: s, requestId: randomUUID() }), { params: Promise.resolve({ module }) })); };
const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");

describe("the Modules tab of the Organization screen (PGlite)", () => {
  beforeAll(async () => { await boot(); as(U.stephen); });

  it("comes after Maintenance, at its own address, behind More for the organization owner; its panel hidden on the other tabs", async () => {
    const html = await page();
    expect(html).toMatch(/>Maintenance<\/a>[\s\S]*>Modules<\/a>/);
    expect(html).toMatch(/<details[^>]*data-more="true"[^>]*>[\s\S]*href="\/admin\?tab=modules">Modules<\/a>/);
    expect(shown(html, "Modules")).toBe(false);
    const m = await page("modules");
    expect([shown(m, "Modules"), shown(m, "People")]).toEqual([true, false]);
    expect(m).toMatch(/aria-current="page" href="\/admin\?tab=modules">Modules<\/a>/);
    expect(m).toContain("<h2>Modules</h2>");
  });

  it("lists each switchable module of the declaration with the state the server holds: with no history row, sdd on and evolve off", async () => {
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from module_switches`)).rows[0].n).toBe(0);
    const html = await page("modules");
    expect(listed(html)).toEqual([["SDD (Spec-Driven Delivery)", "on"], ["EVOLVE", "off"]]);
    expect(listed(html).length).toBe(MODULES.filter((m) => m.switchable).length);
    expect(modulesPanel(html)).toContain(">Switch SDD off</button>");
    expect(modulesPanel(html)).toContain(">Switch EVOLVE on</button>");
  });

  it("after a switch the tab reads the new state from the server, and shows both modules also while SDD is off", async () => {
    const r = await switchBy(U.stephen, "sdd", "off");
    expect(r.body.state).toBe("off");
    const html = await page("modules");
    expect(listed(html)).toEqual([["SDD (Spec-Driven Delivery)", "off"], ["EVOLVE", "off"]]);
    expect(modulesPanel(html)).toContain(">Switch SDD on</button>");
    await switchBy(U.stephen, "sdd", "on"); as(U.stephen);
    expect(listed(await page("modules"))).toEqual([["SDD (Spec-Driven Delivery)", "on"], ["EVOLVE", "off"]]);
  });

  it("the entitlement panel says that the fetch asks nothing while no usable address is set, and only then (DEC-572)", async () => {
    const before = process.env.ENTITLEMENT_ENDPOINT;
    const said = async (v?: string) => { if (v === undefined) delete process.env.ENTITLEMENT_ENDPOINT; else process.env.ENTITLEMENT_ENDPOINT = v; return modulesPanel(await page("modules")); };
    const NOT_SET = "No address of the issuer&#x27;s endpoint is set on this installation. While that is so, the fetch asks nothing and sends nothing, also when it is on.";
    const MALFORMED = "The address of the issuer&#x27;s endpoint on this installation is not one that the fetch can use.";
    try {
      const none = await said(); expect(none).toContain(NOT_SET); expect(none).not.toContain(MALFORMED);
      const bad = await said("http://entitlement.example.test/"); expect(bad).toContain(MALFORMED); expect(bad).not.toContain(NOT_SET); expect(bad).not.toContain("entitlement.example.test");
      const good = await said("https://entitlement.example.test/"); expect(good).not.toContain(NOT_SET); expect(good).not.toContain(MALFORMED);
      for (const html of [none, bad, good]) expect(html).toContain(">Turn the entitlement fetch on</button>");
    } finally { if (before === undefined) delete process.env.ENTITLEMENT_ENDPOINT; else process.env.ENTITLEMENT_ENDPOINT = before; }
  });

  it("the page computes no state: it reads module_state once through moduleStatesNow, and says so per module when one cannot be read", () => {
    const p = src("app/admin/page.tsx");
    expect(p.match(/moduleStatesNow\(\)/g)).toHaveLength(1);   // one read for the whole page (review round 2, L4)
    expect(p).not.toMatch(/moduleStates\(|transitionClient/);
    expect(p).not.toMatch(/["']on["']\s*:\s*["']off["']|=== "sdd"|=== "evolve"/);   // no default or module id of its own
    expect(p).toContain("{name}: its state is unavailable right now; try again shortly.");
  });
});

describe("the switch control (DEC-248 clauses 4 and 5)", () => {
  const actions = src("app/admin/AdminActions.tsx");
  const control = actions.slice(actions.indexOf("export function ModuleSwitch"), actions.indexOf("/** The words of a role change"));
  it("goes through the shared action hook: the { url, body } form (one request id per intent), its button disabled while busy", () => {
    expect(control).toContain("useAdminAction()");
    expect(actions).toMatch(/const useAdminAction = \(\) => useAction\(/);
    expect(control).toMatch(/run\(\{ url: `\/api\/v1\/admin\/modules\/\$\{id\}`, key: `module:\$\{id\}:\$\{next\}`, stateful: true, body: \{ state: next \}, method: "PUT" \}/);
    expect(control).not.toMatch(/requestId|rid\(\)/);   // the hook gives the request id, kept for a retry of the same intent
    expect(control).toMatch(/<button disabled=\{busy\}/);
    expect(control).toContain("{region}");   // the result and any failure announced in the area's live regions
  });
  it("its result names the state the route answered, never the one the client sent", () => {
    expect(moduleSwitched("SDD", { status: "set", module: "sdd", state: "off" })).toBe("SDD is now off.");
    expect(moduleSwitched("SDD", { status: "unchanged", module: "sdd", state: "on" })).toBe("SDD was already on; nothing changed.");
    expect(moduleSwitched("SDD", {})).toBe("SDD: the server did not say its state; the page shows it as stored.");
  });
  it("the entitlement fetch switch's result names the state the route answered (T-ENT01-03)", () => {
    expect(fetchSwitched({ status: "set", state: "on" })).toBe("The entitlement fetch is now on.");
    expect(fetchSwitched({ status: "unchanged", state: "off" })).toBe("The entitlement fetch was already off; nothing changed.");
    expect(fetchSwitched({ status: "set" })).toBe("The entitlement fetch: the server did not say its state; the page shows it as stored.");
    expect(fetchSwitched(null)).toBe("The entitlement fetch: the server did not say its state; the page shows it as stored.");
  });
  it("a refusal shows the module's sentence and the code the response carried", async () => {
    const r = await switchBy(U.demo, "sdd", "off");
    const html = renderToStaticMarkup(createElement("div", null, refusal({ ok: false, status: r.status, data: r.body }, "Not done: ")));
    expect(html).toContain(`Not done: ${MODULE_CODE_TEXT.not_owner.sentence} ${MODULE_CODE_TEXT.not_owner.clears.replace("'", "&#x27;")}`);
    expect(html).toMatch(/<code>FORBIDDEN \(403\): \[module:not_owner\] /);
    as(U.stephen);
  });
});
