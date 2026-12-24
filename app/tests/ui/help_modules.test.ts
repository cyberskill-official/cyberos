// T-MOD01-01 (plan §6 row MOD-01, help part; spec REQ-MOD-02, AC-MOD-01; ADR-014 point 3): help reads the module declaration and
// lists the terms of each module that is on (the core gives none: every glossary term is SDD's, review round 4, M-1). A synthetic module, added here to the declaration only, appears in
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
    if (fn === "entitlement_state") return { data: "entitled", error: null };
    if (fn !== "module_state") return { data: false, error: null };
    state.asked.push(a.p_module!);
    const s = state.states[a.p_module!];
    return s === null ? { data: null, error: { message: "connection terminated unexpectedly" } } : { data: s, error: null };
  } };
  return { currentUserId: async () => "00000000-0000-4000-8000-000000000001", transitionClient: () => client };
});
import Help from "@/app/help/page";
import { MODULES } from "@/domain/modules";
import { OWN_MODULE_SCREEN, TERMS, termId } from "@/ui/terms";
import { helpShows, helpTerms, termListed } from "@/ui/help";
import { ROLES } from "@/ui/roles";
import { Term } from "@/ui/Term";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = async () => renderToStaticMarkup(await Help({ searchParams: Promise.resolve({}) }));
const listed = (h: string) => [...h.matchAll(/<div id="term-([^"]+)"><dt>/g)].map((m) => m[1]);
const OWNER_TERM = TERMS.find((t) => t.term === "Organization owner")!;   // SDD's term; the owner's role is the core's
const ORG_TERM = TERMS.find((t) => t.term === "Organization")!;
const sddIds = TERMS.map((t) => termId(t.term));   // every term is SDD's (REQ-MOD-02; review round 4, M-1)
const syntheticId = termId(SYNTHETIC.term);

beforeEach(() => { state.states = { sdd: "on", evolve: "off", rehearsal: "on" }; state.asked = []; });

describe("help lists the terms of the modules that are on (AC-MOD-01)", () => {
  it("reads module_state once for each switchable module of the declaration, the synthetic one included", async () => {
    await html();
    expect(state.asked.sort()).toEqual(["evolve", "rehearsal", "sdd"]);
  });
  it("a module added to the declaration, switched on, appears in help with its sentence, with no other edit", async () => {
    const h = await html();
    expect(listed(h)).toEqual([...sddIds, syntheticId]);
    expect(h).toContain(SYNTHETIC.explain);
  });
  it("switched off, its terms are not listed and SDD's still are", async () => {
    state.states.rehearsal = "off";
    const h = await html();
    expect(listed(h)).toEqual(sddIds);
    expect(h).not.toContain(SYNTHETIC.explain);
  });
  it("with sdd off, no SDD term is listed, so with every module off help lists no term at all and says why", async () => {
    state.states.sdd = "off";
    expect(listed(await html())).toEqual([syntheticId]);
    state.states.rehearsal = "off";
    const h = await html();
    expect(listed(h)).toEqual([]);
    expect(h).toContain("<p>No term is listed while the modules that give the terms are off.</p>");
  });
  it("the organization owner's role stays in help's roles part with SDD off, though its term is not listed; with SDD on both are", async () => {
    for (const sdd of ["off", "on"]) {
      state.states = { sdd, evolve: "off", rehearsal: "off" };
      const h = await html();
      expect(listed(h).includes(termId(OWNER_TERM.term)), sdd).toBe(sdd === "on");
      expect(h.split('id="role-organization-owner"').length - 1, sdd).toBe(1);
      expect(h, sdd).toContain(sdd === "on" ? OWNER_TERM.explain : OWNER_TERM.alone!.explain);
      expect(listed(h).some((id) => sddIds.includes(id)), sdd).toBe(sdd === "on");
    }
  });
  it("with SDD off, the organization owner's sentence, what the role does and its layout name no project; with SDD on, the full forms (review round 2, L1)", async () => {
    const owner = ROLES.find((r) => r.id === "organization-owner")!;
    const role = (h: string) => h.slice(h.indexOf('id="role-organization-owner"')).split("</dd>")[0];
    state.states = { sdd: "off", evolve: "off", rehearsal: "off" };
    let h = await html();
    expect(h).not.toContain(`<dd>${OWNER_TERM.alone!.explain}</dd>`);   // no glossary entry: the term is SDD's
    expect(h).not.toContain(OWNER_TERM.explain);
    expect(role(h)).toContain(`${OWNER_TERM.alone!.explain} ${owner.alone!.does}`);
    expect(role(h)).toContain("Shown first: The frame: My work; Organization: People, Modules.");
    expect(role(h)).not.toMatch(/project/i);
    state.states = { sdd: "on", evolve: "off", rehearsal: "off" };
    h = await html();
    expect(h).toContain(`<dd>${OWNER_TERM.explain}</dd>`);
    expect(role(h)).toContain(`${OWNER_TERM.explain} ${owner.does}`);
    expect(role(h)).toContain("Organization: People, Projects.");
    // an unread SDD state shows the core-only forms (shownState: unread is shown as off)
    state.states = { sdd: null, evolve: "off", rehearsal: "off" };
    expect(role(await html())).toContain(owner.alone!.does);
  });
  it("the rule-override right stays in help's roles part with SDD off, in a form naming no gate's screen; with SDD on, the full form (review round 5, Low-3)", async () => {
    const god = ROLES.find((r) => r.id === "rule-override")!;
    const role = (h: string) => h.slice(h.indexOf('id="role-rule-override"')).split("</dd>")[0].replace(/&#x27;/g, "'");
    for (const sdd of ["off", null]) {
      state.states = { sdd, evolve: "off", rehearsal: "off" };
      const h = await html();
      expect(h.split('id="role-rule-override"').length - 1, String(sdd)).toBe(1);
      expect(role(h), String(sdd)).toContain(god.alone!.does);
      expect(role(h), String(sdd)).not.toContain(god.does);
      expect(role(h), String(sdd)).not.toMatch(/gate|screen|revision|delivery|project/i);
      // the right is not said to wait for a module: a GOD act may set a module's refusal aside (review round 6, M1)
      expect(god.alone!.does).not.toMatch(/while|is on/);
    }
    state.states = { sdd: "on", evolve: "off", rehearsal: "off" };
    expect(role(await html())).toContain(god.does);
  });
  it("Organization is SDD's term: listed only with SDD on; the Term a core screen renders links it only while help lists it (review round 4, M-1)", async () => {
    expect(ORG_TERM.explain).toBe("The organization owner's administration: people, projects, AI, maintenance and modules.");
    expect(ORG_TERM.alone).toBeUndefined();   // the Organization screen keeps its own core-only purpose sentence
    for (const sdd of ["off", null, "maybe", "on"]) {
      state.states = { sdd, evolve: "off", rehearsal: "off" };
      expect(listed(await html()).includes("organization"), String(sdd)).toBe(sdd === "on");
    }
    // the link a core tab gives it (the AI tab's "Organization key"): plain text while help does not list the term, a link with the
    // glossary's sentence while it does; the same decider as help's (termListed over helpTerms)
    const markup = (sdd: "on" | "off" | null) => renderToStaticMarkup(Term({ children: "Organization", states: { sdd, evolve: "off" } }));
    for (const sdd of ["off", null] as const) { expect(markup(sdd), String(sdd)).toBe("Organization"); expect(termListed({ sdd }, "Organization")).toBe(false); }
    expect(markup("on")).toBe(`<a title="${ORG_TERM.explain.replace(/'/g, "&#x27;")}" href="/help#term-organization">Organization</a>`);
    expect(termListed({ sdd: "on" }, "Organization")).toBe(true);
    // a module's own screen passes no states but OWN_MODULE_SCREEN: a link, as before
    expect(renderToStaticMarkup(Term({ children: "Organization", offered: OWN_MODULE_SCREEN }))).toContain('href="/help#term-organization"');
    // given neither states nor offered, nothing is offered: the title takes the core-only form (fail closed; review round 10, L1)
    const owner = TERMS.find((t) => t.term === "Organization owner")!;
    const title = (h: string) => h.match(/title="([^"]*)"/)![1].replace(/&#x27;/g, "'");
    expect(title(renderToStaticMarkup(Term({ children: "Organization owner" })))).toBe(owner.alone!.explain);
    expect(title(renderToStaticMarkup(Term({ children: "Organization owner", offered: OWN_MODULE_SCREEN })))).toBe(owner.explain);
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
    expect(listed(h)).toEqual([...sddIds, syntheticId]);
    expect(h).toContain("Which modules are on could not be read just now");
    state.states.sdd = null;      // SDD's failed read: its terms, journey and roles are not shown; the synthetic module's still are
    h = await html();
    expect(listed(h)).toEqual([syntheticId]);
    expect(h).toContain(SYNTHETIC.explain);
  });
  it("a state the database answers outside on and off is treated as unread", async () => {
    state.states.sdd = "maybe";
    expect(listed(await html())).toEqual([syntheticId]);
  });
});

describe("help's one decider (helpShows)", () => {
  it("says why the journey is hidden: unread for a state that could not be read, off for off, and nothing while SDD is on (review round 7)", () => {
    expect(helpShows({ sdd: null }).journeyHidden?.why).toBe("unread");
    expect(helpShows({ sdd: "off" }).journeyHidden?.why).toBe("off");
    expect(helpShows({ sdd: "on" }).journeyHidden).toBeNull();
    expect(helpShows({ sdd: "on" }).journey).toBe(true);
    expect(helpShows({ sdd: "off" }).journey).toBe(false);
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
  it("with the declaration as it is, SDD off or unread lists no term: the core gives none (REQ-MOD-02; review round 4, M-1)", () => {
    for (const sdd of ["off", null] as const) expect(helpTerms({ sdd, evolve: "on" }), String(sdd)).toEqual([]);
    expect(helpTerms({ sdd: "on" })).toEqual(TERMS);
  });
});
