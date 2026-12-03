// T-MOD01-01 (plan §6 row MOD-01, help part; spec REQ-MOD-02, AC-MOD-01; ADR-014 point 3): help reads the module declaration and
// lists the terms of the core and of each module that is on. A synthetic module, added here to the declaration only, appears in
// help once switched on, with no other edit; switched off, its terms are not listed. EVOLVE declares no term until revision v0.27,
// so its on and off cases use the synthetic module's terms (plan §6 row MOD-01). The states come from `module_state`, read once
// per switchable module; when one cannot be read, help says so and lists none of that module's terms, the others' as read.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";

const state = vi.hoisted(() => ({ states: {} as Record<string, string | null>, asked: [] as string[] }));
const SYNTHETIC = vi.hoisted(() => ({ term: "Rehearsal module term", explain: "A synthetic term of a module added by this test only." }));
vi.mock("@/domain/modules", async (orig) => {
  const m = await orig<typeof import("@/domain/modules")>();
  const rehearsal = { id: "rehearsal", name: "REHEARSAL", switchable: true, screens: [], operations: [], jobs: [], recordKinds: [], eventKinds: [],
    streamReaders: [], terms: [SYNTHETIC] };
  return { ...m, MODULES: [...m.MODULES, rehearsal] };
});
vi.mock("@/db/server", () => {
  const query = { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "member@example.test" }, error: null }) }) }) };
  const client = { from: () => query, rpc: async (fn: string, a: { p_module?: string }) => {
    if (fn !== "module_state") return { data: false, error: null };
    state.asked.push(a.p_module!);
    const s = state.states[a.p_module!];
    return s === null ? { data: null, error: { message: "connection terminated unexpectedly" } } : { data: s, error: null };
  } };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Help from "@/app/help/page";
import { MODULES } from "@/domain/modules";
import { TERMS, termId } from "@/ui/terms";
import { helpTerms } from "@/ui/help";
import { ROLES } from "@/ui/roles";
import { Term } from "@/ui/Term";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = async () => renderToStaticMarkup(await Help({ searchParams: Promise.resolve({}) }));
const listed = (h: string) => [...h.matchAll(/<div id="term-([^"]+)"><dt>/g)].map((m) => m[1]);
const CORE_TERM = TERMS.find((t) => t.term === "Organization owner")!;
const ORG_TERM = TERMS.find((t) => t.term === "Organization")!;   // the core's too (review round 3, L-B)
const coreIds = [termId(CORE_TERM.term), termId(ORG_TERM.term)];   // the core's, listed whatever the states
const sddIds = TERMS.filter((t) => t !== CORE_TERM && t !== ORG_TERM).map((t) => termId(t.term));
const syntheticId = termId(SYNTHETIC.term);

beforeEach(() => { state.states = { sdd: "on", evolve: "off", rehearsal: "on" }; state.asked = []; });

describe("help lists the terms of the modules that are on (AC-MOD-01)", () => {
  it("reads module_state once for each switchable module of the declaration, the synthetic one included", async () => {
    await html();
    expect(state.asked.sort()).toEqual(["evolve", "rehearsal", "sdd"]);
  });
  it("a module added to the declaration, switched on, appears in help with its sentence, with no other edit", async () => {
    const h = await html();
    expect(listed(h)).toEqual([...coreIds, ...sddIds, syntheticId]);
    expect(h).toContain(SYNTHETIC.explain);
  });
  it("switched off, its terms are not listed and SDD's still are", async () => {
    state.states.rehearsal = "off";
    const h = await html();
    expect(listed(h)).toEqual([...coreIds, ...sddIds]);
    expect(h).not.toContain(SYNTHETIC.explain);
  });
  it("with sdd off, no SDD term is listed; the core's are", async () => {
    state.states.sdd = "off";
    expect(listed(await html())).toEqual([...coreIds, syntheticId]);
    state.states.rehearsal = "off";
    expect(listed(await html())).toEqual(coreIds);
  });
  it("the organization owner's role stays in help with SDD off, and is listed once with SDD on", async () => {
    for (const sdd of ["off", "on"]) {
      state.states = { sdd, evolve: "off", rehearsal: "off" };
      const h = await html();
      expect(listed(h).filter((id) => id === coreIds[0]), sdd).toEqual([coreIds[0]]);
      expect(h, sdd).toContain(sdd === "on" ? CORE_TERM.explain : CORE_TERM.alone!.explain);
      expect(listed(h).some((id) => sddIds.includes(id)), sdd).toBe(sdd === "on");
    }
  });
  it("with SDD off, the organization owner's sentence, what the role does and its layout name no project; with SDD on, the full forms (review round 2, L1)", async () => {
    const owner = ROLES.find((r) => r.id === "organization-owner")!;
    const role = (h: string) => h.slice(h.indexOf('id="role-organization-owner"')).split("</dd>")[0];
    state.states = { sdd: "off", evolve: "off", rehearsal: "off" };
    let h = await html();
    expect(h).toContain(`<dd>${CORE_TERM.alone!.explain}</dd>`);
    expect(h).not.toContain(CORE_TERM.explain);
    expect(role(h)).toContain(`${CORE_TERM.alone!.explain} ${owner.alone!.does}`);
    expect(role(h)).toContain("Shown first: The frame: My work; Organization: People, Modules.");
    expect(role(h)).not.toMatch(/project/i);
    state.states = { sdd: "on", evolve: "off", rehearsal: "off" };
    h = await html();
    expect(h).toContain(`<dd>${CORE_TERM.explain}</dd>`);
    expect(role(h)).toContain(`${CORE_TERM.explain} ${owner.does}`);
    expect(role(h)).toContain("Organization: People, Projects.");
    // an unread SDD state shows the core-only forms (shownState: unread is shown as off)
    state.states = { sdd: null, evolve: "off", rehearsal: "off" };
    expect(role(await html())).toContain(owner.alone!.does);
  });
  it("Organization is the core's term: listed with SDD off in its core-only form, which names no project and names Modules (review round 3, L-B)", async () => {
    const dd = (h: string) => h.split('id="term-organization"><dt>')[1]?.split("</dd>")[0] ?? "";
    expect(ORG_TERM.explain).toBe("The organization owner's administration: people, projects, AI, maintenance and modules.");
    expect(ORG_TERM.alone).toEqual({ explain: "The organization owner's administration: people, AI, maintenance and modules.", unless: "/admin?tab=projects" });
    for (const sdd of ["off", null, "on"]) {
      state.states = { sdd, evolve: "off", rehearsal: "off" };
      const shown = dd(await html()).replace(/&#x27;/g, "'");
      expect(shown, String(sdd)).toContain(sdd === "on" ? ORG_TERM.explain : ORG_TERM.alone!.explain);
      expect(shown, String(sdd)).toContain("modules");
      if (sdd !== "on") expect(shown, String(sdd)).not.toMatch(/project/i);
    }
    // the link a core tab gives it (the AI tab's "Organization key"): its title is the form the page's states choose
    const title = (offered?: (h: string) => boolean) => renderToStaticMarkup(Term({ children: "Organization", offered })).match(/title="([^"]*)"/)![1].replace(/&#x27;/g, "'");
    expect(title((h) => h !== "/admin?tab=projects")).toBe(ORG_TERM.alone!.explain);
    expect(title()).toBe(ORG_TERM.explain);
  });
  it("evolve declares no term, so switching it on or off changes nothing help lists", async () => {
    const off = listed(await html());
    state.states.evolve = "on";
    expect(listed(await html())).toEqual(off);
    expect(MODULES.find((m) => m.id === "evolve")!.terms).toEqual([]);
  });
  it("a state that cannot be read lists that module's terms no more and says why; the other modules are listed as read (per id)", async () => {
    state.states.evolve = null;   // EVOLVE declares no term: only the statement shows its failed read
    let h = await html();
    expect(listed(h)).toEqual([...coreIds, ...sddIds, syntheticId]);
    expect(h).toContain("Which modules are on could not be read just now");
    state.states.sdd = null;      // SDD's failed read: its terms, journey and roles are not shown; the synthetic module's still are
    h = await html();
    expect(listed(h)).toEqual([...coreIds, syntheticId]);
    expect(h).toContain(SYNTHETIC.explain);
  });
  it("a state the database answers outside on and off is treated as unread", async () => {
    state.states.sdd = "maybe";
    expect(listed(await html())).toEqual([...coreIds, syntheticId]);
  });
});

describe("the terms reader (helpTerms)", () => {
  it("lists a core entry's terms whatever the states, and a switchable module's only while it is on", () => {
    const core = { ...MODULES[0], terms: [{ term: "Core term", explain: "Always listed." }] };
    const sdd = MODULES.find((m) => m.id === "sdd")!;
    expect(helpTerms({ sdd: null }, [core, sdd]).map((t) => t.term)).toEqual(["Core term"]);
    expect(helpTerms({ sdd: "off" }, [core, sdd]).map((t) => t.term)).toEqual(["Core term"]);
    expect(helpTerms({ sdd: "on" }, [core, sdd]).map((t) => t.term)).toEqual(["Core term", ...sdd.terms.map((t) => t.term)]);
    expect(helpTerms({}, [core, sdd]).map((t) => t.term)).toEqual(["Core term"]);
  });
});
