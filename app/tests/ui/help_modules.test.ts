// T-MOD01-01 (plan §6 row MOD-01, help part; spec REQ-MOD-02, AC-MOD-01; ADR-014 point 3): help reads the module declaration and
// lists the terms of the core and of each module that is on. A synthetic module, added here to the declaration only, appears in
// help once switched on, with no other edit; switched off, its terms are not listed. EVOLVE declares no term until revision v0.27,
// so its on and off cases use the synthetic module's terms (plan §6 row MOD-01). The states come from `module_state`, read once
// per switchable module; when one cannot be read, help says so and lists no module's terms.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";

const state = vi.hoisted(() => ({ states: {} as Record<string, string | null>, asked: [] as string[] }));
const SYNTHETIC = vi.hoisted(() => ({ term: "Rehearsal module term", explain: "A synthetic term of a module added by this test only." }));
vi.mock("@/domain/modules", async (orig) => {
  const m = await orig<typeof import("@/domain/modules")>();
  const rehearsal = { id: "rehearsal", name: "REHEARSAL", switchable: true, screens: [], operations: [], jobs: [], recordKinds: [], eventKinds: [],
    readsStreamOf: [], terms: [SYNTHETIC] };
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
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = async () => renderToStaticMarkup(await Help({ searchParams: Promise.resolve({}) }));
const listed = (h: string) => [...h.matchAll(/<div id="term-([^"]+)"><dt>/g)].map((m) => m[1]);
const sddIds = TERMS.map((t) => termId(t.term));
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
  it("with sdd off, no SDD term is listed", async () => {
    state.states.sdd = "off";
    expect(listed(await html())).toEqual([syntheticId]);
    state.states.rehearsal = "off";
    expect(listed(await html())).toEqual([]);
  });
  it("evolve declares no term, so switching it on or off changes nothing help lists", async () => {
    const off = listed(await html());
    state.states.evolve = "on";
    expect(listed(await html())).toEqual(off);
    expect(MODULES.find((m) => m.id === "evolve")!.terms).toEqual([]);
  });
  it("a state that cannot be read lists no module's terms and says why; nothing is guessed", async () => {
    state.states.evolve = null;
    const h = await html();
    expect(listed(h)).toEqual([]);
    expect(h).toContain("Which modules are on could not be read just now");
  });
  it("a state the database answers outside on and off is treated as unread", async () => {
    state.states.sdd = "maybe";
    expect(listed(await html())).toEqual([]);
  });
});

describe("the terms reader (helpTerms)", () => {
  it("lists a core entry's terms whatever the states, and a switchable module's only while it is on", () => {
    const core = { ...MODULES[0], terms: [{ term: "Core term", explain: "Always listed." }] };
    const sdd = MODULES.find((m) => m.id === "sdd")!;
    expect(helpTerms(null, [core, sdd]).map((t) => t.term)).toEqual(["Core term"]);
    expect(helpTerms({ sdd: "off" }, [core, sdd]).map((t) => t.term)).toEqual(["Core term"]);
    expect(helpTerms({ sdd: "on" }, [core, sdd]).map((t) => t.term)).toEqual(["Core term", ...TERMS.map((t) => t.term)]);
    expect(helpTerms({}, [core, sdd]).map((t) => t.term)).toEqual(["Core term"]);
  });
});
