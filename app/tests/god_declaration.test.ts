// T-GOD02-01 deciding evidence, plan §6 row 89's declaration part (spec SPEC v0.18 §26 REQ-GOD-05, REQ-GOD-06, REQ-GOD-11, AC-89;
// ADR-016 points 4 and 5; plan §24 clause 1; DEC-248 clause 1; migration 0146): god.ts declares the holder kinds, the holding's
// and the act's states (with `applying`), the entry kinds, the GOD refusal codes of REQ-GOD-11 with their sentences, the codes
// never set aside, and the rule codes with their sentence and undo note; the database's checks and raised codes equal it; errors.ts
// reads `[god:<code>]` against it and declares no GOD code itself. T-GOD02-04 and T-GOD02-05 extend this file (every refusal's
// code, set aside in a fixture act; every declared record kind's change and delete; the schema scan). The carried entries'
// operations and statement are held to god.ts on a fixture in tests/god_carried.test.ts.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, type Db } from "./db";
import {
  GOD_ACT_STATES, GOD_ACT_TRANSITIONS, GOD_CODES, GOD_ENTRY_KINDS, GOD_HOLDER_KINDS, GOD_HOLDING_STATES,
  GOD_CORE_CODES, GOD_NEVER_SET_ASIDE, GOD_TEAM_SENTENCES, GOD_UNDO_RECORDED, OVERRIDE_RULES, godCode, godRuleCodes, isGodCode, isGodCoreCode, isGodRuleCode, type GodCode,
} from "@/domain/god";
import { DomainError, fromPostgres } from "@/domain/errors";
import { TEAM_CODES } from "@/domain/team";
import { termUses } from "@/ui/terms";
import { MODULE_CODES, MODULE_REFUSAL_SENTENCES } from "@/domain/modules";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
const errorsSource = readFileSync(join(APP, "src/domain/errors.ts"), "utf8");
let db: Db;
const checkValues = async (name: string) => {
  const def = (await db.query<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = $1`, [name])).rows[0].d;
  return [...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort();
};
beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await db.close?.(); });

describe("the declaration equals the database (AC-89 declaration part; DEC-248 clause 1)", () => {
  it("the record's entry kinds are god.ts's, the seven of REQ-GOD-06", async () => {
    expect([...GOD_ENTRY_KINDS].sort()).toEqual(["act", "carried", "correction", "credential", "grant", "restore", "revocation"]);
    expect(await checkValues("god_record_entry_kind_check")).toEqual([...GOD_ENTRY_KINDS].sort());
  });
  it("the record's holder kinds are god.ts's: a person or a service identity", async () => {
    expect([...GOD_HOLDER_KINDS]).toEqual(["person", "service"]);
    expect(await checkValues("god_record_holder_kind_check")).toEqual([...GOD_HOLDER_KINDS].sort());
  });
  it("the GOD refusal codes are the nine of REQ-GOD-11 (act_not_usable with revision v0.26.2), each with its plain sentence and who clears it", () => {
    expect(Object.keys(GOD_CODES).sort()).toEqual(["act_not_usable", "credential_expired", "direction_missing", "god_record_append_only", "not_god_holder",
      "not_owner", "standing_statement_missing", "statement_not_approved", "statement_stale"]);
    for (const [code, c] of Object.entries(GOD_CODES)) {
      expect(c.sentence, code).toMatch(/^[A-Z].*\.$/);
      expect(c.clears, code).toMatch(/^[A-Z].*\.$/);
      for (const a of (c as { also?: readonly { sentence: string; clears: string }[] }).also ?? []) {
        expect(a.sentence, code).toMatch(/^[A-Z].*\.$/);
        expect(a.clears, code).toMatch(/^[A-Z].*\.$/);
      }
    }
  });
  it("every [god:<code>] the functions raise is declared, and its text starts with one of that code's declared sentences (its sentence or an `also` sentence)", () => {
    const written = [...snapshot.matchAll(/\[god:([a-z_]+)\] ((?:[^']|'')*)'/g)].map((m) => ({ code: m[1], text: m[2].replace(/''/g, "'") }));
    expect(written.map((w) => w.code)).toContain("god_record_append_only");
    for (const w of written) {
      expect(isGodCode(w.code), w.code).toBe(true);
      const c: { sentence: string; also?: readonly { sentence: string }[] } = GOD_CODES[w.code as GodCode];
      expect([c.sentence, ...(c.also ?? []).map((a) => a.sentence)].some((t) => w.text.startsWith(t)), `${w.code}: ${w.text}`).toBe(true);
    }
  });
  it("every [core:<code>] the functions raise is a GOD_CORE_CODES key, its text the declared sentence or the function's own words (review round 1, L3)", () => {
    // the refusals patched by 0147 kept their own words after the code; each is accepted here by name, so a new one is seen
    const OWN_WORDS = new Set([
      "not_owner: not the organization owner",
      "not_owner: only the organization owner adds a catalog entry (U-04)",
      "not_owner: only the organization owner designates the evidence reviewer (DEC-073)",
      "not_owner: only the organization owner enables or disables a profile (REQ-AI-01)",
      "not_owner: only the organization owner loads the seed",
      "not_owner: only the organization owner runs a recovery import",
      "not_owner: only the organization owner sees the seed load",
      "not_owner: only the organization owner starts or ends recovery (DEC-126)",
    ]);
    const written = [...snapshot.matchAll(/\[core:([a-z_]+)\]( ?)((?:[^']|'')*)'/g)].map((m) => ({ code: m[1], spaced: m[2], text: m[3].replace(/''/g, "'") }));
    expect(written.map((w) => w.code)).toEqual(expect.arrayContaining(["not_owner", "not_admitted"]));
    const own: string[] = [];
    for (const w of written) {
      expect(isGodCoreCode(w.code), w.code).toBe(true);
      expect(w.spaced, `${w.code}: one space after the code`).toBe(" ");
      const sentence = GOD_CORE_CODES[w.code as keyof typeof GOD_CORE_CODES];
      if (w.text === sentence || w.text.startsWith(`${sentence.replace(/\.$/, "")}:`)) continue;   // the sentence, or it and a clause after it
      own.push(`${w.code}: ${w.text}`);
    }
    expect(own.sort()).toEqual([...OWN_WORDS].sort());
    // the status form's reasons (`'reason', 'core:<code>'`) are declared too
    const reasons = [...snapshot.matchAll(/'core:([a-z_]+)'/g)].map((m) => m[1]);
    expect(reasons.length).toBeGreaterThanOrEqual(5);
    for (const r of reasons) expect(isGodCoreCode(r), r).toBe(true);
    expect(isGodCoreCode("not_god_holder")).toBe(false);
  });
  it("the codes never set aside are U-60 A's two and the record's own, qualified as god: codes (review round 1, M2)", () => {
    expect([...GOD_NEVER_SET_ASIDE].sort()).toEqual(["god:god_record_append_only", "god:not_owner", "god:statement_not_approved"]);
    for (const c of GOD_NEVER_SET_ASIDE) expect(isGodCode(c.slice(4)) && c === godCode(c.slice(4) as GodCode), c).toBe(true);
  });
  it("no team or module code collides with them: team:not_owner and module:not_owner are rule codes a GOD act may set aside", () => {
    const keys = Object.keys(godRuleCodes());
    expect(keys).toEqual(expect.arrayContaining(["team:not_owner", "module:not_owner"]));
    for (const k of keys) expect((GOD_NEVER_SET_ASIDE as readonly string[]).includes(k), k).toBe(false);
    // every rule code is qualified by its declaration, except the override rules, kept as recorded; none is a bare code name
    for (const k of keys) expect(/^(team|module|core):[a-z_]+$/.test(k) || (OVERRIDE_RULES as readonly string[]).includes(k), k).toBe(true);
    expect(keys.filter((k) => k === "not_owner")).toEqual([]);
  });
  it("the act's states are REQ-GOD-11's five, with applying; each declared change leads from one declared state to another", () => {
    expect([...GOD_ACT_STATES]).toEqual(["proposed", "applying", "applied", "cancelled", "stale"]);
    expect(Object.keys(GOD_ACT_TRANSITIONS).sort()).toEqual([...GOD_ACT_STATES].sort());
    expect(Object.entries(GOD_ACT_TRANSITIONS).flatMap(([from, to]) => to.map((t) => `${from}>${t}`)).sort())
      .toEqual(["applying>applied", "proposed>applying", "proposed>cancelled", "proposed>stale"]);
  });
  it("the holding's states are granted and revoked", () => {
    expect([...GOD_HOLDING_STATES]).toEqual(["granted", "revoked"]);
  });
  it("the rule codes are the override rules, every team-size code, every module code and the core's owner and admission codes, each with its sentence and undo note (M3; 0147)", async () => {
    const codes = godRuleCodes();
    const inDb = (await db.query<{ r: string[] }>(`select override_rules() as r`)).rows[0].r;
    expect(Object.keys(codes).sort()).toEqual([...inDb, ...Object.keys(TEAM_CODES).map((c) => `team:${c}`), ...MODULE_CODES.map((c) => `module:${c}`),
      ...Object.keys(GOD_CORE_CODES).map((c) => `core:${c}`)].sort());
    for (const [code, c] of Object.entries(codes)) {
      expect(c.sentence, code).toMatch(/^[A-Z].*\.$/);
      expect(c.undo, code).toBe(GOD_UNDO_RECORDED);
      expect(isGodRuleCode(code)).toBe(true);
    }
    expect(GOD_UNDO_RECORDED).toMatch(/stays recorded; this act does not undo it\.$/);
    // team.ts's sentence, except where the statement rewords one to name no glossary term (GOD_TEAM_SENTENCES; review round 7, L3)
    for (const [c, t] of Object.entries(TEAM_CODES)) expect(codes[`team:${c}`].sentence).toBe(GOD_TEAM_SENTENCES[c as keyof typeof TEAM_CODES] ?? t.sentence);
    // the statement page shows each sentence as running text and links no term in it: no sentence names a glossary term (AC-70)
    for (const [code, c] of Object.entries(codes)) expect(termUses(c.sentence), code).toEqual([]);
    expect(isGodRuleCode("C-32")).toBe(false);
    expect(isGodRuleCode("not_owner")).toBe(false);
  });
  it("each module code's sentence is what the database writes after the code", () => {
    for (const c of MODULE_CODES) {
      const tag = c === "module_off" ? "\\[module:%:off\\]" : `\\[module:${c}\\]`;
      const texts = [...snapshot.matchAll(new RegExp(`${tag} ((?:[^']|'')*)'`, "g"))].map((m) => m[1].replace(/''/g, "'").toLowerCase());
      expect(texts.length, c).toBeGreaterThan(0);
      for (const t of texts) expect(t.startsWith(MODULE_REFUSAL_SENTENCES[c].toLowerCase().replace(/\.$/, "")), `${c}: ${t}`).toBe(true);
    }
  });
});

describe("errors.ts reads [god:<code>] against the declaration (REQ-GOD-11; DEC-248 clause 4)", () => {
  it("a declared code is the error's reason, with the message as the database wrote it", () => {
    for (const code of Object.keys(GOD_CODES) as GodCode[]) {
      const e = fromPostgres({ message: `ERR_FORBIDDEN: [god:${code}] ${GOD_CODES[code].sentence}` }) as DomainError;
      expect([e.code, e.reason, e.message], code).toEqual(["FORBIDDEN", code, `[god:${code}] ${GOD_CODES[code].sentence}`]);
    }
  });
  it("an undeclared [god:<code>] sets no reason", () => {
    const e = fromPostgres({ message: "ERR_UNPROCESSABLE: [god:no_such_code] Something." }) as DomainError;
    expect([e.code, e.reason]).toEqual(["UNPROCESSABLE", undefined]);
  });
  it("errors.ts declares no GOD code of its own: it imports the check from god.ts", () => {
    expect(errorsSource).toMatch(/import \{ isGodCode, isGodCoreCode, isGodRouteCode \} from "\.\/god";/);
    const code = errorsSource.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");   // comments aside
    for (const c of Object.keys(GOD_CODES)) expect(new RegExp(`["'\`]${c}["'\`]`).test(code), c).toBe(false);
  });
});
