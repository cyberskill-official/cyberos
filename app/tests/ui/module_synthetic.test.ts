// T-MOD01-02 (plan §6 rows MOD-01 and MOD-02; spec REQ-MOD-02, REQ-MOD-03, AC-MOD-01, AC-MOD-02; ADR-014 points 2 and 3; review
// round 2, M2): a module added to the declaration, with its mirror installed in the database inside a transaction that is rolled
// back, appears in the Modules tab with the state the real module_status answers, and once switched on through the real route its
// term appears in help, with no other edit. Before the mirror exists the database cannot answer its state: that module alone says
// so, and the others are listed as read (moduleStates answers each id on its own). Real pages and route on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock, req, res } from "../api/_harness";
import { entitleModules, U, withRollback } from "../db";

const SYNTHETIC = vi.hoisted(() => ({ term: "Rehearsal module term", explain: "A synthetic term of a module added by this test only." }));
vi.mock("@/domain/modules", async (orig) => {
  const m = await orig<typeof import("@/domain/modules")>();
  const rehearsal = { id: "rehearsal", name: "REHEARSAL", switchable: true, screens: [], operations: [], jobs: [], recordKinds: [], eventKinds: [],
    streamReaders: [], terms: [SYNTHETIC] };
  return { ...m, MODULES: [...m.MODULES, rehearsal] };
});
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import Help from "@/app/help/page";
import * as Modules from "@/app/api/v1/admin/modules/[module]/route";
import { termId } from "@/ui/terms";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const admin = async () => renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab: "modules" }) }));
const help = async () => renderToStaticMarkup(await Help({ searchParams: Promise.resolve({}) }));
const modulesPanel = (html: string) => html.split('aria-label="Modules tab"')[1] ?? "";
const listed = (html: string) => [...modulesPanel(html).matchAll(/<li>([^<]*): <strong>([a-z]+)<\/strong>/g)].map((m) => [m[1], m[2]]);
const unread = (html: string) => [...modulesPanel(html).matchAll(/<li>([^<]*): its state is unavailable right now; try again shortly\.<\/li>/g)].map((m) => m[1]);
const inHelp = (html: string) => html.includes(`id="term-${termId(SYNTHETIC.term)}"`) && html.includes(SYNTHETIC.explain);
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;

/** The mirror a release adds with a module: module_status's default for it and the switch history's check (migration 0143). */
const installMirror = async () => {
  const def = (await q<{ d: string }>(`select pg_get_functiondef('public.module_status(text)'::regprocedure) as d`))[0].d;
  const withRehearsal = def.replace("when 'evolve' then 'off'", "when 'evolve' then 'off' when 'rehearsal' then 'off'");
  expect(withRehearsal).not.toBe(def);
  await state.db!.exec(withRehearsal);
  await state.db!.exec(`alter table module_switches drop constraint module_switches_module_check,
    add constraint module_switches_module_check check (module in ('sdd', 'evolve', 'rehearsal'))`);
  await entitleModules(state.db!, ["sdd", "evolve", "rehearsal"]);   // and the entitlement file names it (T-ENT01-01, ADR-018 point 2)
};

describe("a module added to the declaration, through the real module_status (review round 2, M2)", () => {
  beforeAll(async () => { await boot(); as(U.stephen); });

  it("without its mirror, the database cannot answer its state: it alone says so, with no switch, and the others are listed as read", async () => {
    const html = await admin();
    expect(unread(html)).toEqual(["REHEARSAL"]);
    expect(listed(html)).toEqual([["SDD (Spec-Driven Delivery)", "on"], ["EVOLVE", "off"]]);
    expect(modulesPanel(html)).not.toContain("Switch REHEARSAL");
    // help lists SDD's terms as read and leaves out only the unread module's
    const h = await help();
    expect(inHelp(h)).toBe(false);
    expect(h).toContain(`id="term-${termId("Draft")}"`);
  });

  it("with its mirror: listed off in the Modules tab; switched on through the route, listed on and its term in help; all rolled back after", async () => {
    await withRollback(state.db!, async () => {
      await installMirror();
      let html = await admin();
      expect(unread(html)).toEqual([]);
      expect(listed(html)).toEqual([["SDD (Spec-Driven Delivery)", "on"], ["EVOLVE", "off"], ["REHEARSAL", "off"]]);
      expect(modulesPanel(html)).toContain(">Switch REHEARSAL on</button>");
      expect(inHelp(await help())).toBe(false);

      const r = await res(Modules.PUT(req("PUT", { state: "on", requestId: randomUUID() }), { params: Promise.resolve({ module: "rehearsal" }) }));
      expect(r).toMatchObject({ status: 200, body: { status: "set", module: "rehearsal", state: "on" } });
      expect(await q(`select state from module_status('rehearsal')`)).toEqual([{ state: "on" }]);
      html = await admin();
      expect(listed(html)).toContainEqual(["REHEARSAL", "on"]);
      expect(modulesPanel(html)).toContain(">Switch REHEARSAL off</button>");
      expect(inHelp(await help())).toBe(true);

      await res(Modules.PUT(req("PUT", { state: "off", requestId: randomUUID() }), { params: Promise.resolve({ module: "rehearsal" }) }));
      expect(inHelp(await help())).toBe(false);
    });
    // the rollback took the mirror and the history away
    expect(await q(`select count(*)::int as n from module_switches where module = 'rehearsal'`)).toEqual([{ n: 0 }]);
    expect(unread(await admin())).toEqual(["REHEARSAL"]);
  });
});
