// T-DAY01-07 (plan §6 rows DAY-02 and 77; REQ-DAY-07, REQ-DAY-08; AC-DAY-02, AC-77 help part): help lists every term of TERMS
// with its sentence, every stage of STAGES with its actor and every role of ROLES; a term, a stage and a role added to the
// declarations (here, by extending the declaration modules the page imports) appear in the rendered help with no other edit;
// `?stage=` marks the current stage; the stage line links to it; signed out, the sign-in screen; the page writes nothing.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";

const state = vi.hoisted(() => ({ actor: "00000000-0000-4000-8000-000000000001" as string | null, writes: [] as string[] }));
// a term, a stage and a role that exist in no declaration: added to each module exactly as a new entry would be
const EXTRA = vi.hoisted(() => ({
  term: { term: "Rehearsal", explain: "A synthetic term added by this test only." },
  stage: { title: "Synthetic rehearsal stage", next: "The synthetic rehearser rehearses.", actor: "member" as const, action: null },
  role: { id: "rehearser", words: "Synthetic rehearser", term: "Rehearsal", does: "Rehearses on no screen; added by this test only." },
}));
vi.mock("@/ui/terms", async (orig) => { const m = await orig<typeof import("@/ui/terms")>(); return { ...m, TERMS: [...m.TERMS, EXTRA.term] }; });
vi.mock("@/ui/steps", async (orig) => { const m = await orig<typeof import("@/ui/steps")>(); return { ...m, STAGES: { ...m.STAGES, rehearsal: EXTRA.stage } }; });
vi.mock("@/ui/roles", async (orig) => { const m = await orig<typeof import("@/ui/roles")>(); return { ...m, ROLES: [...m.ROLES, EXTRA.role] }; });
vi.mock("@/db/server", () => {
  const write = (what: string) => () => { state.writes.push(what); return Promise.resolve({ data: null, error: null }); };
  const query = { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { email: "member@example.test" }, error: null }) }) }), insert: write("insert"), update: write("update"), upsert: write("upsert"), delete: write("delete") };
  // module_state answers on for every module (T-MOD01-01: the glossary lists the terms of the modules that are on)
  const client = { from: () => query, rpc: async (fn: string) => { if (fn === "module_state") return { data: "on", error: null };
    if (!["is_org_admin", "member_keys_offered", "is_admitted", "agent_account_current"].includes(fn)) state.writes.push(fn); return { data: false, error: null }; } };
  return { currentUserId: async () => state.actor, transitionClient: () => client };
});
import Help from "@/app/help/page";
import { TERMS, termId } from "@/ui/terms";
import { STAGES } from "@/ui/steps";
import { ROLES } from "@/ui/roles";
import { StageLine } from "@/ui/StageLine";
import { stageOf } from "@/ui/steps";
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = async (q: Record<string, string> = {}) => renderToStaticMarkup(await Help({ searchParams: Promise.resolve(q) }));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const entry = (h: string, id: string) => new RegExp(`<(?:div|li) [^>]*id="${id}"[^>]*>([\\s\\S]*?)</(?:div|li)>`).exec(h)?.[1] ?? "";

describe("help lists the declarations (AC-DAY-02)", () => {
  it("every term with its sentence, each at #term-<id>", async () => {
    const h = await html();
    expect(TERMS.length).toBeGreaterThan(20);
    for (const t of TERMS) { const e = entry(h, `term-${termId(t.term)}`); expect(e, t.term).toContain(esc(t.term)); expect(e).toContain(esc(t.explain)); }
  });
  it("every stage in order with its actor, each at #stage-<id>, as a stepper", async () => {
    const h = await html();
    const ids = [...h.matchAll(/id="stage-([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(Object.keys(STAGES));
    for (const [id, s] of Object.entries(STAGES)) {
      const e = entry(h, `stage-${id}`);
      expect(e).toContain(esc(s.title)); expect(e).toContain(esc(s.next));
      expect(e).toContain(s.actor ? `Who acts: the ${s.actor}.` : "Nobody needs to act.");
    }
    expect(h).toContain('<ol class="cs-stepper" data-orientation="vertical">');
  });
  it("every role in words with its sentence and what it does, each at #role-<id>", async () => {
    const h = await html();
    for (const r of ROLES) { const e = entry(h, `role-${r.id}`); expect(e, r.id).toContain(esc(r.words)); expect(e).toContain(esc(r.does)); }
  });
  it("a term, a stage and a role added to the declarations appear with no other edit", async () => {
    const h = await html();
    expect(entry(h, "term-rehearsal")).toContain("A synthetic term added by this test only.");
    expect(entry(h, "stage-rehearsal")).toContain("Synthetic rehearsal stage");
    expect(entry(h, "stage-rehearsal")).toContain("Who acts: the member.");
    expect(entry(h, "role-rehearser")).toContain("Synthetic rehearser");
    expect(entry(h, "role-rehearser")).toContain("A synthetic term added by this test only.");   // its sentence, from the glossary
  });
});

describe("the journey's current stage and the stage line's link (REQ-DAY-08)", () => {
  it("?stage= marks that stage alone; an unknown stage marks none", async () => {
    const h = await html({ stage: "plan-approval" });
    expect(h.match(/aria-current="step"/g)).toHaveLength(1);
    expect(h).toMatch(/<li id="stage-plan-approval" class="cs-stepper-step" data-status="current" aria-current="step">/);
    expect(await html({ stage: "nonsense" })).not.toContain('aria-current="step"');
  });
  it("the stage line links its stage to the journey with that stage marked", () => {
    const s = stageOf({ revisions: [{ id: "r1", rev: 1, status: "ready" }], currentApproved: null, authorization: "active", latestDelivery: null } as never);
    const h = renderToStaticMarkup(StageLine({ stage: s, projectId: "p", packageId: "k", viewer: { member: true, approver: false, evidenceReviewer: false, submitter: false } }));
    expect(h).toContain(`<a href="/help?stage=${s.stage}#stage-${s.stage}">${esc(s.title)}</a>`);
  });
});

describe("who sees help (REQ-DAY-07, AC-77)", () => {
  it("signed out: the sign-in screen, no frame", async () => {
    state.actor = null;
    try { const h = await html(); expect(h).toContain("<h1>Sign in</h1>"); expect(h).not.toContain("data-app-frame"); expect(h).not.toContain("term-"); }
    finally { state.actor = "00000000-0000-4000-8000-000000000001"; }
  });
  it("signed in (admitted or not: the page reads no admission): the frame with its Help link, one title, a sentence of purpose, no primary action", async () => {
    const h = await html();
    expect(h).toMatch(/data-app-frame[\s\S]*<a href="\/help">Help<\/a>[\s\S]*<\/header>/);
    expect(h.match(/<h1>/g)).toHaveLength(1); expect(h).toContain("data-purpose");
    expect(h).not.toContain("data-primary-action");
    expect(h.match(/<h2 /g)).toHaveLength(3);
  });
  it("writes nothing: no insert, update, delete or transition; no browser storage, form or request in its source", async () => {
    state.writes.length = 0; await html({ stage: "work" });
    expect(state.writes).toEqual([]);
    const src = readFileSync(new URL("../../src/app/help/page.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/localStorage|sessionStorage|<form|\/api\/|"use client"|fetch\(/);
  });
  it("links to no repository document and carries no CyberSkill value (AC-DIST-06)", async () => {
    const h = await html();
    expect(h).not.toMatch(/cyberskill|github\.com|\.md"|\/sdd\/|\/docs\//i);
  });
});
