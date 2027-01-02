// T-GOD02-01 deciding evidence, plan §6 row 89's declaration part (spec SPEC v0.18 §26 REQ-GOD-05, REQ-GOD-06, REQ-GOD-11, AC-89;
// ADR-016 points 4 and 5; plan §24 clause 1; DEC-248 clause 1; migration 0146): god.ts declares the holder kinds, the holding's
// and the act's states (with `applying`), the entry kinds, the GOD refusal codes of REQ-GOD-11 with their sentences, the codes
// never set aside, and the rule codes with their sentence and undo note; the database's checks and raised codes equal it; errors.ts
// reads `[god:<code>]` against it and declares no GOD code itself. T-GOD02-04a adds the route scan, the operations, the two declared
// exceptions, the window, the not-a-rule list and the schema scan; T-GOD02-04b, -04c and -05 extend it (every refusal's code, set
// aside in a fixture act; every declared record kind's change and delete). The carried entries'
// operations and statement are held to god.ts on a fixture in tests/god_carried.test.ts.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, U, type Db } from "./db";
import {
  GOD_ACT_STATES, GOD_ACT_TRANSITIONS, GOD_CODES, GOD_ENTRY_KINDS, GOD_HOLDER_KINDS, GOD_HOLDING_STATES,
  ATTESTATION_NEVER_SET_ASIDE, GOD_CORE_CODES, GOD_NEVER_SET_ASIDE, GOD_SDD_CODES, GOD_STATUS_NEVER_CODES, GOD_TEAM_SENTENCES, GOD_UNDO_RECORDED, OVERRIDE_RULES, godCode, godRuleCodes, isGodCode, isGodCoreCode, isGodRuleCode, type GodCode,
  GOD_ACT_USE_WINDOW_MINUTES, GOD_DECLARED_EXCEPTIONS, GOD_JOB_ROUTES, GOD_NOT_A_RULE_CODES, GOD_OPERATIONS, GOD_OUTSIDE_OPERATIONS, GOD_RECORD_KIND_NAMES,
  GOD_ROUTE_CODES, GOD_JOB_ROUTE_KIND, GOD_ACT_PATH_FUNCTIONS, DIRECTION_TOKEN_MAX_DAYS, DIRECTION_TOKEN_STATES, GOD_CORRECTION_FIELDS,
  GOD_KINDS_NEVER_NAMED, SERVICE_CREDENTIAL_STATES, GOD_SETTABLE_CODES, GOD_RISK_TEXT, GOD_SEND_READS_AGAIN, GOD_UNDO_SEND_REFUSES,
} from "@/domain/god";
import { ENTITLEMENT_NEVER_SET_ASIDE } from "@/domain/entitlement";
import { KEY_FUNCTIONS_WITHOUT_ACTOR } from "@/domain/keys";
import { APPROVAL_FUNCTIONS, CHANNEL_RULE_CODES, SESSION_ONLY_GOD_FUNCTIONS } from "@/domain/channels";
import { readdirSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { MODULES } from "@/domain/modules";
import { AGENT_CODES } from "@/domain/agents";
import { DomainError, fromPostgres } from "@/domain/errors";
import { TEAM_CODES } from "@/domain/team";
import { termUses } from "@/ui/terms";
import { MODULE_CODES, MODULE_REFUSAL_SENTENCES } from "@/domain/modules";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
const errorsSource = readFileSync(join(APP, "src/domain/errors.ts"), "utf8");
/** The raises allowed a code computed at run time, each keyed on its function and text and found exactly once (review rounds 5, L3,
 *  6, L2, and 7, M1). Each is a raise of god_run_operation. It passes on an operation's refusal with its code (`[%]`; T-GOD02-04c,
 *  DEC-403). The list stops a new raise of this kind. */
const RUNTIME_CODE_ALLOWED: readonly { fn: string; code: string; text: string }[] = [
  // T-GOD02-04c (DEC-403): god_run_operation passes on a declared reason with its code, each answer once
  { fn: "god_run_operation", code: "[%]", text: "ERR_FORBIDDEN: [%] %" },
  { fn: "god_run_operation", code: "[%]", text: "ERR_NOT_FOUND: [%] %" },
  { fn: "god_run_operation", code: "[%]", text: "ERR_UNPROCESSABLE: [%] %" },
  { fn: "god_run_operation", code: "[%]", text: "ERR_CONFLICT: [%] %" },
  { fn: "god_run_operation", code: "[%]", text: "ERR_FORBIDDEN: [%] The operation refused this, and no GOD act sets it aside." },
];
/** The codes of a raise's text computed at run time, other than module:%:off and the allowance above (review rounds 4, L1, 5, L3,
 *  7, M1 and L1, and 8, L2 and L3): a bracket code containing %; a code position filled by a placeholder (`ERR_X: %`, any colon and
 *  spacing, or a literal starting with %: the message after the error computed); a code-shaped run closed by ] whose [ is not in
 *  the literal, and a [ followed by % whose ] is not in the literal (a placeholder supplies the other bracket). A code
 *  computed at run time is checked by no scan, so none is written but these. */
const runtimeCodes = (fn: string, raise: string) => {
  const found = [
    ...[...raise.matchAll(/\[[^\]\s]*%[^\]\s]*\]/g)].map((m) => m[0]),
    ...(/^(?:ERR_[A-Z_]+:?\s*|\s*)%/.exec(raise) ?? []).slice(0, 1),
    ...[...raise.matchAll(/[%a-z_:]+:[a-z_]+\]/g)].filter((m) => raise[m.index - 1] !== "[").map((m) => m[0]),
    ...[...raise.matchAll(/\[[^\]\s]*%(?![^\]\s]*\])/g)].map((m) => m[0]),
  ];
  return found.filter((c) => c !== "[module:%:off]" && !RUNTIME_CODE_ALLOWED.some((x) => x.fn === fn && x.code === c && x.text === raise));
};
/** The message of each raise of the exception level in a text, any case and spacing, with or without the level (plpgsql's default
 *  is exception), a plain or an E'' string (review round 6, M1). A form it cannot read (`using message = ...`) is not returned, so
 *  raiseCount, which counts every raise not of a lower level and not a bare re-raise, differs and the scan fails. An E'' string
 *  with a numeric escape (a backslash and a digit, x, u or U), which would need Postgres's decoding, is refused (review round 7, L1). */
const raiseTexts = (text: string) =>
  [...text.matchAll(/\braise\s+(?:exception\s+)?(E?)'((?:[^'\\]|''|\\[\s\S])*)'/gi)]
    .map((m) => {
      if (m[1] && /\\[0-7xuU]/.test(m[2])) throw new Error(`a raise in an E'' string with a numeric escape: ${m[2].slice(0, 60)}`);
      return (m[1] ? m[2].replace(/\\(.)/g, "$1") : m[2]).replace(/''/g, "'");
    });
const raiseCount = (text: string) => [...text.matchAll(/\braise\b(?!\s*;)(?!\s+(?:notice|warning|info|log|debug)\b)/gi)].length;
/** Each function and procedure of a schema text, by name (quoted or not), with its text up to the next one's header (review rounds
 *  5, L2, and 6, L1): a header whose name is not read fails, never drops the routine. */
const routines = (schema: string) =>
  schema.split(/^(?=CREATE OR REPLACE (?:FUNCTION|PROCEDURE) public\.)/m)
    .filter((text) => /^CREATE OR REPLACE (?:FUNCTION|PROCEDURE) public\./.test(text))
    .map((text) => {
      const fn = /^CREATE OR REPLACE (?:FUNCTION|PROCEDURE) public\.(?:"([^"]+)"|([a-z_0-9]+))\(/.exec(text);
      if (!fn) throw new Error(`a routine whose name is not read: ${text.slice(0, 80)}`);
      return { fn: fn[1] ?? fn[2], text };
    });
/** Each not-a-rule raise of a schema text against `about` (`<function>#<n>` to the table the nth such raise of all the function's
 *  overloads, in the text's order, is about): the problems, empty when every raise has an entry, every entry a raise, and each
 *  prefix is its table's owner in MODULES. Each problem quotes the raise's first 60 characters (review round 5, L1). */
function notARuleOwnerProblems(schema: string, about: Record<string, string>): string[] {
  const ownerOf = (table: string) => MODULES.find((m) => m.recordKinds.includes(table))?.id;
  const problems: string[] = [];
  const seen = new Set<string>();
  const counts = new Map<string, number>();   // per name across its overloads, each printed as its own routine (review round 5, M1)
  for (const { fn, text } of routines(schema)) {
    // a raise inside an EXECUTE string would be read with an empty message (its quotes are doubled); the main scan refuses an
    // empty one (review rounds 6, L3, and 7, L2)
    for (const r of raiseTexts(text)) {
      const quoted = JSON.stringify(r.slice(0, 60));
      for (const bad of runtimeCodes(fn, r)) problems.push(`${fn}: a code computed at run time: ${bad} in ${quoted}`);
      for (const m of r.matchAll(/\[([a-z]+):([a-z_]+)\]/g)) {
        if (!Object.hasOwn(GOD_NOT_A_RULE_CODES, `${m[1]}:${m[2]}`)) continue;
        const n = (counts.get(fn) ?? 0) + 1; counts.set(fn, n);
        const key = `${fn}#${n}`; seen.add(key);
        const table = about[key];
        if (table === undefined) { problems.push(`${key}: the table its not-a-rule raise is about is not named: ${quoted}`); continue; }
        const owner = ownerOf(table);
        if (owner === undefined) problems.push(`${key}: ${table} is declared to no module: ${quoted}`);
        else if (m[1] !== owner) problems.push(`${key}: ${m[1]}:${m[2]}, but ${table} is ${owner}'s: ${quoted}`);
      }
    }
  }
  for (const key of Object.keys(about)) if (!seen.has(key)) problems.push(`${key}: names no not-a-rule raise`);
  return problems;
}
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
  it("the GOD refusal codes are the nine of REQ-GOD-11 (act_not_usable with revision v0.26.2), the act path's own (revision v0.26.7) and the five of revision v0.26.8 (T-GOD02-09), each with its plain sentence and who clears it", () => {
    expect(Object.keys(GOD_CODES).sort()).toEqual(["act_not_proposed", "act_not_usable", "approver_missing", "credential_change_person_only", "credential_expired", "direction_expiry_too_far", "direction_missing",
      "direction_not_admitted", "god_record_append_only", "holder_not_admitted", "identity_change_person_only", "identity_retired", "identity_unattended",
      "not_act_party", "not_answerable_changer", "not_corrector", "not_direction_maker", "not_god_holder", "not_owner", "not_token_revoker",
      "owner_access_ended", "owner_identity_unattended", "pairing_own_account_only", "recovery_cancel_not_owner", "secret_in_input", "session_only", "standing_statement_missing", "statement_not_approved", "statement_not_for_person",
      "statement_stale", "subject_stale", "token_created_fixed"]);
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
    const OWN_WORDS = [
      "not_owner: not the organization owner",
      "not_owner: only the organization owner adds a catalog entry (U-04)",
      "not_owner: only the organization owner designates the evidence reviewer (DEC-073)",
      "not_owner: only the organization owner enables or disables a profile (REQ-AI-01)",
      "not_owner: only the organization owner loads the seed",
      "not_owner: only the organization owner runs a recovery import",
      "not_owner: only the organization owner sees the seed load",
      "not_owner: only the organization owner starts or ends recovery (DEC-126)",
      "not_owner: only the organization owner starts or ends recovery (DEC-126)",   // set_maintenance asks before and under its locks (T-OWNER01-03, revision v0.38)
    ];
    const written = [...snapshot.matchAll(/\[core:([a-z_]+)\]( ?)((?:[^']|'')*)'/g)].map((m) => ({ code: m[1], spaced: m[2], text: m[3].replace(/''/g, "'") }));
    expect(written.map((w) => w.code)).toEqual(expect.arrayContaining(["not_owner", "not_admitted"]));
    const own: string[] = [];
    for (const w of written) {
      // a raise declared not a rule (create_project's missing user, T-GOD02-04a review round 1, M2) carries its declared sentence,
      // alone or with a clause after it, the raise's former words (T-GOD02-04b)
      const notARule = GOD_NOT_A_RULE_CODES[`core:${w.code}` as keyof typeof GOD_NOT_A_RULE_CODES];
      if (notARule !== undefined) {
        expect(w.spaced, `${w.code}: one space after the code`).toBe(" ");
        expect(w.text === notARule || w.text.startsWith(`${notARule.replace(/\.$/, "")}: `), `${w.code}: ${w.text}`).toBe(true);
        continue;
      }
      expect(isGodCoreCode(w.code), w.code).toBe(true);
      expect(w.spaced, `${w.code}: one space after the code`).toBe(" ");
      const sentence = GOD_CORE_CODES[w.code as keyof typeof GOD_CORE_CODES];
      // the sentence, or it and a clause after it, or it and further sentences (maintenance_guard's time, T-GOD02-04a)
      if (w.text === sentence || w.text.startsWith(`${sentence.replace(/\.$/, "")}:`) || w.text.startsWith(`${sentence} `)) continue;
      own.push(`${w.code}: ${w.text}`);
    }
    expect(own.sort()).toEqual([...OWN_WORDS].sort());
    // the status form's reasons (`'reason', 'core:<code>'`) are declared too: a rule code, a code declared not a rule
    // (god_not_a_rule_codes(), T-GOD02-04a) or a status-form code on the never list (god_never_set_aside(), T-GOD02-04c)
    const reasons = [...snapshot.matchAll(/'core:([a-z_]+)'/g)].map((m) => m[1]);
    expect(reasons.length).toBeGreaterThanOrEqual(5);
    for (const r of reasons) expect(isGodCoreCode(r) || Object.hasOwn(GOD_NOT_A_RULE_CODES, `core:${r}`) || Object.hasOwn(GOD_STATUS_NEVER_CODES, `core:${r}`), r).toBe(true);
    expect(isGodCoreCode("not_god_holder")).toBe(false);
  });
  it("the codes never set aside are the act's own mechanism, the record's own, credential_expired, token_created_fixed and the cancel's code, qualified as god: codes (revision v0.29, DEC-427, DEC-429; T-GOD03-01)", () => {
    expect([...GOD_NEVER_SET_ASIDE].sort()).toEqual(["god:act_not_proposed", "god:act_not_usable", "god:approver_missing", "god:credential_change_person_only", "god:credential_expired", "god:direction_missing",
      "god:direction_not_admitted", "god:god_record_append_only", "god:holder_not_admitted", "god:identity_change_person_only", "god:identity_retired", "god:identity_unattended",
      "god:not_act_party", "god:not_direction_maker", "god:not_god_holder",
      "god:owner_access_ended",
      "god:owner_identity_unattended",   // the audit of SDD-GOD-02, GO-6
      "god:pairing_own_account_only",
      // queue_holder_not_identity went with T-GOD03-05 (DEC-422 option 2, under DEC-427)
      "god:recovery_cancel_not_owner", "god:secret_in_input", "god:standing_statement_missing", "god:statement_not_approved",
      "god:statement_not_for_person", "god:statement_stale", "god:subject_stale", "god:token_created_fixed"]);
    for (const c of GOD_NEVER_SET_ASIDE) expect(isGodCode(c.slice(4)) && c === godCode(c.slice(4) as GodCode), c).toBe(true);
    expect(new Set(GOD_NEVER_SET_ASIDE).size).toBe(GOD_NEVER_SET_ASIDE.length);
    // every GOD code is on the never list or settable, never both (T-GOD03-01)
    const settable = Object.keys(GOD_SETTABLE_CODES);
    expect(settable.sort()).toEqual(["god:direction_expiry_too_far", "god:not_answerable_changer", "god:not_corrector", "god:not_owner",
      "god:not_token_revoker", "god:session_only"]);
    expect(Object.keys(GOD_CODES).map((c) => `god:${c}`).filter((c) => !(GOD_NEVER_SET_ASIDE as readonly string[]).includes(c) && !settable.includes(c))).toEqual([]);
    expect(settable.filter((c) => (GOD_NEVER_SET_ASIDE as readonly string[]).includes(c))).toEqual([]);
    // a settable code's sentence no longer says "also not by a GOD act"; the never list's sentences of god_record_append_only
    // and the fixed time of a token still say it
    for (const c of settable) {
      const code = GOD_CODES[c.slice(4) as GodCode] as { sentence: string; also?: readonly { sentence: string }[] };
      for (const t of [code.sentence, ...(code.also ?? []).map((a) => a.sentence)]) expect(t, c).not.toMatch(/also not by a GOD act/);
    }
    for (const c of ["god_record_append_only", "token_created_fixed"] as const) expect(GOD_CODES[c].sentence, c).toMatch(/, also not by a GOD act\.$/);
    // the database's list is this one and GOD_STATUS_NEVER_CODES: god_never_set_aside() declares it once (T-GOD02-04c), and
    // god_set_aside and propose_god_act read it
    const body = /^CREATE OR REPLACE FUNCTION public\.god_never_set_aside\(\)[\s\S]*?\$function\$;/m.exec(snapshot)?.[0] ?? "";
    expect([...body.matchAll(/'(god:[a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual([...GOD_NEVER_SET_ASIDE].sort());
    expect([...body.matchAll(/'((?:core|sdd|agent):[a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual([...Object.keys(GOD_STATUS_NEVER_CODES), ...Object.keys(ATTESTATION_NEVER_SET_ASIDE)].sort());
    for (const fn of ["god_set_aside(p_code text, p_kind text, p_id text)", "propose_god_act("]) {
      const b = new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn.replace(/[()]/g, "\\$&")}[\\s\\S]*?\\$function\\$;`, "m").exec(snapshot)?.[0] ?? "";
      expect(b, fn).toMatch(/god_never_set_aside\(\)/);
    }
  });
  it("no team or module code collides with them: team:not_owner and module:not_owner are rule codes a GOD act may set aside", () => {
    const keys = Object.keys(godRuleCodes());
    expect(keys).toEqual(expect.arrayContaining(["team:not_owner", "module:not_owner"]));
    for (const k of keys) expect((GOD_NEVER_SET_ASIDE as readonly string[]).includes(k), k).toBe(false);
    // every rule code is qualified by its declaration, except the override rules, kept as recorded; none is a bare code name
    for (const k of keys) expect(/^(team|module|core|sdd|connector|job|inference|channel|agent|god):[a-z_]+$/.test(k) || (OVERRIDE_RULES as readonly string[]).includes(k), k).toBe(true);
    expect(keys.filter((k) => k === "not_owner")).toEqual([]);
  });
  it("the act's states are REQ-GOD-11's five, with applying; each declared change leads from one declared state to another", () => {
    expect([...GOD_ACT_STATES]).toEqual(["proposed", "applying", "applied", "cancelled", "stale"]);
    expect(Object.keys(GOD_ACT_TRANSITIONS).sort()).toEqual([...GOD_ACT_STATES].sort());
    expect(Object.entries(GOD_ACT_TRANSITIONS).flatMap(([from, to]) => to.map((t) => `${from}>${t}`)).sort())
      .toEqual(["applying>applied", "proposed>applying", "proposed>cancelled", "proposed>stale"]);
  });
  it("a direction token's states, its longest life and the fields a correction carries are god.ts's (revision v0.26.8, T-GOD02-09)", () => {
    const fnBody = (name: string) => new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$;`, "m").exec(snapshot)?.[0] ?? "";
    // direction_token_state decides the states in god.ts's order, the last one the else branch
    const state = fnBody("direction_token_state");
    expect([...state.matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1])).toEqual(Object.keys(DIRECTION_TOKEN_STATES));
    expect([...fnBody("direction_token_expiry").matchAll(/interval '(\d+) days'/g)].map((m) => Number(m[1]))).toEqual([DIRECTION_TOKEN_MAX_DAYS]);
    // the limit, read twice: whether the call uses its act, then the refusal (revision v0.30, R7)
    expect([...fnBody("create_direction_token").matchAll(/direction_token_expiry\(now\(\), 'infinity'/g)]).toHaveLength(2);
    const list = /k not in \(([^)]*)\)/.exec(fnBody("correct_god_entry"))?.[1] ?? "";
    expect([...list.matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1])).toEqual([...GOD_CORRECTION_FIELDS]);
  });
  it("the kinds no act names and a credential's states are god.ts's, each in its one function (T-GOD02-08, audit L-4 and L-6)", () => {
    const fnBody = (name: string) => new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$;`, "m").exec(snapshot)?.[0] ?? "";
    const named = /p_kind not in \(([^)]*)\)/.exec(fnBody("god_kind_named"))?.[1] ?? "";
    expect([...named.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual([...GOD_KINDS_NEVER_NAMED]);
    expect([...fnBody("service_credential_state").matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1])).toEqual(Object.keys(SERVICE_CREDENTIAL_STATES));
    // the sign-in and the Organization screen read that one function
    expect(fnBody("resolve_service_credential")).toContain("service_credential_state(c.ended_at, c.expires_at, s.retired_at, s.user_id) = 'usable'");
    expect(fnBody("org_admin_view")).toContain("service_credential_state(c.ended_at, c.expires_at, s.retired_at, s.user_id)");
  });
  it("the holding's states are granted and revoked", () => {
    expect([...GOD_HOLDING_STATES]).toEqual(["granted", "revoked"]);
  });
  it("the rule codes are the override rules, every team-size code, every module code, the core's codes, the route codes and SDD's codes, each with its sentence and undo note (M3; 0147; T-GOD02-04a; T-GOD02-04c)", async () => {
    const codes = godRuleCodes();
    const inDb = (await db.query<{ r: string[] }>(`select override_rules() as r`)).rows[0].r;
    expect(Object.keys(codes).sort()).toEqual([...inDb, ...Object.keys(TEAM_CODES).map((c) => `team:${c}`), ...MODULE_CODES.map((c) => `module:${c}`),
      ...Object.keys(GOD_CORE_CODES).map((c) => `core:${c}`), ...Object.keys(GOD_ROUTE_CODES), ...Object.keys(GOD_SDD_CODES).map((c) => `sdd:${c}`),
      ...CHANNEL_RULE_CODES.map((c) => `channel:${c}`),
      // agent:request_stale, agent:request_not_approvable_now and agent:runner_owner_act are never set aside (GOD_STATUS_NEVER_CODES; REQ-INB-03; D-083, T-GOD03-10)
      ...Object.keys(AGENT_CODES).filter((c) => c !== "request_stale" && c !== "request_not_approvable_now" && c !== "runner_owner_act").map((c) => `agent:${c}`),
      // the settable god: codes (revision v0.29; T-GOD03-01)
      ...Object.keys(GOD_SETTABLE_CODES)].sort());
    for (const [code, c] of Object.entries(codes)) {
      expect(c.sentence, code).toMatch(/^[A-Z].*\.$/);
      expect(c.undo, code).toBe(Object.hasOwn(GOD_SETTABLE_CODES, code) ? GOD_SETTABLE_CODES[code as keyof typeof GOD_SETTABLE_CODES]
        : (GOD_SEND_READS_AGAIN as readonly string[]).includes(code.replace(/^sdd:/, "")) ? GOD_UNDO_SEND_REFUSES : GOD_UNDO_RECORDED);
      expect(c.undo, code).toMatch(/^[A-Z].*\.$/);
      expect(isGodRuleCode(code)).toBe(true);
    }
    // a settable god: code's sentence is the sentence of GOD_CODES, and the database's god_rule_texts() holds the same sentence and
    // undo note (T-GOD03-01)
    const texts = new Map((await db.query<{ code: string; sentence: string; undo: string }>(`select * from god_rule_texts()`)).rows.map((r) => [r.code, r]));
    for (const [c, undo] of Object.entries(GOD_SETTABLE_CODES)) {
      expect(codes[c].sentence, c).toBe(GOD_CODES[c.slice(4) as GodCode].sentence);
      expect([texts.get(c)?.sentence, texts.get(c)?.undo], c).toEqual([codes[c].sentence, undo]);
    }
    // the two risk sentences of REQ-GOD-04 and the two lines that go before a warning (T-GOD03-06)
    for (const [k, t] of Object.entries(GOD_RISK_TEXT)) expect(t, k).toMatch(/^[A-Z][^]*\.$/);
    expect(GOD_UNDO_RECORDED).toMatch(/stays recorded; this act does not undo it\.$/);
    // team.ts's sentence, except where the statement rewords one to name no glossary term (GOD_TEAM_SENTENCES; review round 7, L3)
    for (const [c, t] of Object.entries(TEAM_CODES)) expect(codes[`team:${c}`].sentence).toBe(GOD_TEAM_SENTENCES[c as keyof typeof TEAM_CODES] ?? t.sentence);
    // the statement page shows each sentence as running text and links no term in it: no sentence names a glossary term (AC-70)
    for (const [code, c] of Object.entries(codes)) expect(termUses(c.sentence), code).toEqual([]);
    expect(isGodRuleCode("C-32")).toBe(false);
    expect(isGodRuleCode("not_owner")).toBe(false);
  });
  it("the codes that the send reads again are the reasons that cloud_job_refusal returns, less the codes that no GOD act sets aside (revision v0.45, item F; T-KEYS01-05)", async () => {
    // each branch of the check answers a literal reason or the answer of another function, whose branches are read too
    const bodies: string[] = [];
    const reasonsOf = (name: string): string[] => {
      const body = new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$([\\s\\S]*?)\\$function\\$;`, "m").exec(snapshot)![1];
      bodies.push(body);
      const branches = [...body.matchAll(/\b(?:then|else)\s+(?:'([a-z_]+)'|([a-z_]+)\()/g)];
      expect(branches.length, name).toBe([...body.matchAll(/\b(?:then|else)\b/g)].length);   // no branch of another form
      expect(branches.length, name).toBeGreaterThan(0);   // a body with no branch hides its reasons
      return branches.flatMap((m) => (m[1] ? [m[1]] : reasonsOf(m[2])));
    };
    const reasons = [...new Set(reasonsOf("cloud_job_refusal"))];
    // each reason that a job can have and that a body quotes is a reason of a branch, so a reason outside the branches is found
    const check = /CONSTRAINT inference_jobs_refusal_reason_check CHECK (.*)$/m.exec(snapshot)![1];
    const quoted = [...check.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).filter((r) => bodies.some((b) => b.includes(`'${r}'`)));
    expect(quoted.sort()).toEqual([...reasons].sort());
    const codes = await Promise.all(reasons.map(async (r) => (await db.query<{ c: string | null }>(`select inference_refusal_code($1) as c`, [r])).rows[0].c));
    expect(codes).not.toContain(null);
    // the two codes that the check answers and that no act sets aside
    expect(codes.filter((c) => !isGodRuleCode(c)).sort()).toEqual(["sdd:key_unavailable", "sdd:requester_not_member"]);
    expect(GOD_SEND_READS_AGAIN.map((c) => `sdd:${c}`).sort()).toEqual(codes.filter((c) => isGodRuleCode(c)).sort());
    expect(new Set(GOD_SEND_READS_AGAIN).size).toBe(GOD_SEND_READS_AGAIN.length);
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
      expect([e.code, e.reason, e.message], code).toEqual(["FORBIDDEN", `god:${code}`, `[god:${code}] ${GOD_CODES[code].sentence}`]);
    }
  });
  it("only god:direction_missing reads a token state from its detail; another code's detail sets none (review of 7977ca3a9, L-1)", () => {
    const read = (code: string) => (fromPostgres({ message: `ERR_FORBIDDEN: [god:${code}] Something. Detail: the direction token is revoked` }) as DomainError).tokenState;
    expect(read("direction_missing")).toBe("revoked");
    expect(read("statement_not_approved")).toBeUndefined();
  });
  it("an undeclared [god:<code>] sets no reason", () => {
    const e = fromPostgres({ message: "ERR_UNPROCESSABLE: [god:no_such_code] Something." }) as DomainError;
    expect([e.code, e.reason]).toEqual(["UNPROCESSABLE", undefined]);
  });
  it("errors.ts declares no GOD code of its own: it imports the check from god.ts", () => {
    expect(errorsSource).toMatch(/import \{ carriesTokenState, declaredCodeSentence, isDirectionTokenState, isGodCode, isGodRouteCode, type DirectionTokenState \} from "\.\/god";/);
    const code = errorsSource.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");   // comments aside
    for (const c of Object.keys(GOD_CODES)) expect(new RegExp(`["'\`]${c}["'\`]`).test(code), c).toBe(false);
  });
});

// ---------- T-GOD02-04a (revision v0.26.5, DEC-385 S1 to S3, DEC-386, DEC-387; AC-89 declaration, operations and scan part) ----------

/** The functions a route calls, by the first string-literal argument (never a type argument) of each `.rpc(` call and of the
 *  wrappers that pass a function name: `call(db, ...)`, `rpc(db, ...)` and `loadView(...)`, with or without a type argument. */
function routeCalls(): Map<string, Set<string>> {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p); } };
  walk(join(APP, "src"));
  const found = new Map<string, Set<string>>();
  const re = /(\.rpc|\bcall|\brpc|\bloadView)\s*(<)?/g;
  for (const file of files) {
    const s = readFileSync(file, "utf8");
    for (let m = re.exec(s); m; m = re.exec(s)) {
      let i = m.index + m[0].length;
      if (m[2]) { let depth = 1; while (i < s.length && depth) { if (s[i] === "<") depth++; else if (s[i] === ">" && s[i - 1] !== "=") depth--; i++; } }
      while (/\s/.test(s[i] ?? "")) i++;
      if (s[i] !== "(") continue;
      const lit = /^\s*(?:[A-Za-z_.]+\s*,\s*)?["'`]([a-z_0-9]+)["'`]/.exec(s.slice(i + 1, i + 300));
      if (lit) { if (!found.has(lit[1])) found.set(lit[1], new Set()); found.get(lit[1])!.add(file.slice(APP.length + 1)); }
    }
  }
  return found;
}
const granted = () => new Set([...snapshot.matchAll(/^GRANT EXECUTE ON FUNCTION public\.([a-z_0-9]+)\(.*\) TO service_role;$/gm)].map((m) => m[1]));
// the key module's functions that take no actor are declared in keys.ts, so god.ts never names the secret function (REQ-KEY-08)
const outside = (): (readonly [string, string])[] => [
  ...Object.entries(GOD_OUTSIDE_OPERATIONS).flatMap(([why, fns]) => (fns as readonly string[]).map((fn) => [fn, why] as const)),
  ...KEY_FUNCTIONS_WITHOUT_ACTOR.map((fn) => [fn, "noActor"] as const)];
const declaredFns = (): Set<string> => new Set((Object.values(GOD_OPERATIONS).map((o) => o.fn) as (string | null)[]).filter((f): f is string => f !== null));
// each form's own text: up to its first `$function$;`, at the end of a line or on its own. A plpgsql body ends `end $function$;`,
// so the end is not only at a line's start (T-RUN01-01: before, a plpgsql form ran on to the next SQL form's end, or matched nothing)
const functionSource = (name: string) => [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$;`, "gm"))].map((m) => m[0]).join("\n");

describe("every function a route calls is declared, as an operation or outside (DEC-385 S2; T-GOD02-04a)", () => {
  it("the scan finds the calls by the first string literal, never a type argument, of .rpc( and of call, rpc and loadView", () => {
    const calls = routeCalls();
    expect(calls.size).toBeGreaterThan(100);
    // a type argument is skipped, whatever it holds
    expect(calls.has("god_act_view")).toBe(true);
    expect([...calls.keys()].every((n) => /^[a-z_0-9]+$/.test(n))).toBe(true);
  });
  it("each called function granted to service_role is in god_operations() or declared outside it, never both; each outside function is granted", () => {
    const calls = routeCalls(); const g = granted(); const ops = declaredFns(); const out = new Map<string, string>(outside());
    const neither = [...calls.keys()].filter((n) => g.has(n) && !ops.has(n) && !out.has(n));
    const both = [...calls.keys()].filter((n) => ops.has(n) && out.has(n));
    expect(neither, "called, granted, and declared nowhere").toEqual([]);
    expect(both, "declared in both").toEqual([]);
    expect([...ops].filter((n) => out.has(n))).toEqual([]);
    expect(outside().map(([fn]) => fn).filter((fn) => !g.has(fn)), "declared outside but not granted to service_role").toEqual([]);
    expect(new Set(outside().map(([fn]) => fn)).size).toBe(outside().length);
    // grant_god and revoke_god are operations again (revision v0.29, Q32 A, DEC-507; T-GOD03-02); the stop of a pending owner
    // recovery is a command on the server, so no route calls it and no act runs it
    expect([out.has("grant_god"), out.has("revoke_god"), out.has("stop_owner_recovery"), g.has("stop_owner_recovery")]).toEqual([false, false, false, false]);
    expect(Object.keys(GOD_OPERATIONS)).toEqual(expect.arrayContaining(["grant_god", "revoke_god", "hand_over_org_admin"]));
    expect(Object.keys(GOD_OPERATIONS)).not.toContain("stop_owner_recovery");
  });
  it("each operation runs a function granted to service_role, its id argument, reads and fixed arguments its parameters; each names one subject kind", async () => {
    const g = granted();
    for (const [name, o] of Object.entries(GOD_OPERATIONS) as [string, { fn: string | null; subjectKind: string | null; idArg: string | null; reads?: Record<string, string>; fixed?: Record<string, string> }][]) {
      if (o.fn === null) { expect(name).toBe("run_job"); expect(o.subjectKind).toBe(GOD_JOB_ROUTE_KIND); continue; }
      expect(g.has(o.fn), name).toBe(true);
      const args = (await db.query<{ a: string[] }>(`select array_agg(distinct n) as a from pg_proc p, unnest(p.proargnames) n where p.proname = $1`, [o.fn])).rows[0].a;
      for (const a of [o.idArg, ...Object.keys(o.reads ?? {}), ...Object.keys(o.fixed ?? {}), "p_actor"].filter(Boolean)) expect(args, `${name}: ${a}`).toContain(a);
      // god_change, god_delete and god_read act on a record of any declared kind, named by their kind argument (T-GOD02-05)
      if (o.subjectKind === null) expect([(o as { kindArg?: string }).kindArg, ["god_change", "god_delete", "god_read"].includes(name)], name).toEqual(["p_kind", true]);
      else expect(o.subjectKind in GOD_RECORD_KIND_NAMES, name).toBe(true);
      for (const k of Object.values(o.reads ?? {})) expect(k in GOD_RECORD_KIND_NAMES, `${name}: ${k}`).toBe(true);
      // an operation that takes no id names the installation or the actor's own record
      if (o.idArg === null) expect(["installation", "users"], name).toContain(o.subjectKind);
    }
    expect(GOD_OPERATIONS.create_project).toMatchObject({ subjectKind: "installation", idArg: null });
  });
  it("the job routes and their declared texts are god_job_routes(); each route file runs the shared gate and uses the act there", async () => {
    const rows = (await db.query<{ path: string; maintenance: boolean; effect: string }>(`select * from god_job_routes() order by path`)).rows;
    expect(Object.fromEntries(rows.map((r) => [r.path, { maintenance: r.maintenance, effect: r.effect }]))).toEqual(GOD_JOB_ROUTES);
    for (const path of Object.keys(GOD_JOB_ROUTES)) {
      const src = readFileSync(join(APP, "src/app", path, "route.ts"), "utf8");
      expect(src, path).toMatch(/jobGate\(req\)/);
      expect(src, path).toContain(`takeJobAct(req, db, "${path}")`);
    }
  });
  it("the declared exceptions, by function: the job routes' gate and pair_device use an act by use_god_act, the reader's runner check uses none, and none calls god_set_aside", async () => {
    expect(Object.keys(GOD_DECLARED_EXCEPTIONS).sort()).toEqual(["jobGate", "pair_device", "runnerCheck"]);
    // the request reader's runner check (revision v0.30, R6; plan row 89): runnerWriteGuard in _lib.ts calls runner_write_check,
    // and neither asks god_set_aside nor uses an act. A GOD act reaches its refusals by changing the state that they read.
    const check = functionSource(GOD_DECLARED_EXCEPTIONS.runnerCheck).replace(/--.*$/gm, "");
    expect(check).toContain("runner_write_refusal(r)");
    expect(check).not.toMatch(/god_set_aside|use_god_act/);
    const lib = readFileSync(join(APP, "src/app/api/_lib.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const guard = lib.slice(lib.indexOf("async function runnerWriteGuard("), lib.indexOf("export async function connectorCaller("));
    expect(guard).toContain(`rpc("${GOD_DECLARED_EXCEPTIONS.runnerCheck}"`);
    expect(guard).not.toMatch(/god_set_aside|use_god_act/);
    // the gate's code, its comments left out (they name god_set_aside to say it is not called)
    const gate = readFileSync(join(APP, "..", GOD_DECLARED_EXCEPTIONS.jobGate), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(gate).toMatch(/"use_god_act"/); expect(gate).not.toMatch(/god_set_aside/);
    const pair = functionSource(GOD_DECLARED_EXCEPTIONS.pair_device);
    expect(pair).toMatch(/use_god_act\(/); expect(pair).not.toMatch(/god_set_aside/);
    // no other function of the database uses an act but the identity's claim of a queued job and the directed read act's use, each
    // of which T-GOD02-05 names (ADR-016 points 1a and 4; DEC-368; revision v0.26.3, DEC-370); neither calls god_set_aside. And
    // the two functions of the act path that the call names a used act for (revision v0.30, R7; the next describe checks them)
    const users = [...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?^AS \$function\$([\s\S]*?)\$function\$/gm)].filter((m) => /\buse_god_act\(/.test(m[2])).map((m) => m[1]);
    expect(users.filter((n) => n !== "use_god_act").sort()).toEqual(["approve_god_act", "connector_claim", "create_direction_token", "pair_device", "use_god_read_act"]);
    // the identity's form of the claim (the device's form asks core:not_admitted of god_set_aside, as before)
    const identityClaim = functionSource("connector_claim").split("CREATE OR REPLACE FUNCTION").find((b) => b.includes("connector_claim(p_actor uuid)")) ?? "";
    expect(identityClaim).toMatch(/use_god_act\(/);
    for (const [fn, b] of [["connector_claim", identityClaim], ["use_god_read_act", functionSource("use_god_read_act")]]) expect(b.replace(/--.*$/gm, ""), fn).not.toMatch(/god_set_aside/);
  });
  it("the channel guard of an act's operation is listed by its code and by channels.ts's lists (revisions v0.27.1 and v0.29)", async () => {
    // ADR-017 point 4: god_run_operation gives the act's own channel, session only when the act names
    // channel:approval_needs_session, so an approval function's guard does not call god_set_aside. A function of
    // SESSION_ONLY_GOD_FUNCTIONS refuses god:session_only, and its guard asks god_set_aside for that code (revision v0.29, Q32 A,
    // DEC-507; T-GOD03-02). The owner's handover is an operation (DEC-427, DEC-507).
    const ops = new Set((await db.query<{ fn: string }>(`select fn from god_operations() where fn is not null`)).rows.map((r) => r.fn));
    const guarded = APPROVAL_FUNCTIONS.filter((f) => ops.has(f));
    expect(guarded).toEqual(expect.arrayContaining([...SESSION_ONLY_GOD_FUNCTIONS, "hand_over_org_admin"]));
    for (const fn of guarded) {
      const sessionOnly = (SESSION_ONLY_GOD_FUNCTIONS as readonly string[]).includes(fn);
      const code = sessionOnly ? "god:session_only" : "channel:approval_needs_session";
      // each form of the function, up to its own end (functionSource reads up to a line that starts with the end mark)
      const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?\\$function\\$;`, "gm"))].map((m) => m[0]);
      expect(forms.length, fn).toBeGreaterThan(0);
      for (const b of forms) {
        const guard = /\$function\$\s*(?:declare[\s\S]*?)?begin\s+(if p_channel is distinct from 'session'[\s\S]*?end if;)/i.exec(b)?.[1];
        expect(guard, fn).toBeDefined();
        expect(guard, fn).toContain(`[${code}]`);
        if (sessionOnly) expect(guard, fn).toMatch(/^if p_channel is distinct from 'session' and not god_set_aside\('god:session_only', '[a-z_]+', [a-z_():]+\) then/);
        else expect(guard, fn).not.toMatch(/god_set_aside/);
      }
    }
    expect(GOD_NEVER_SET_ASIDE).not.toContain("god:session_only");
    expect(Object.keys(GOD_SETTABLE_CODES)).toContain("god:session_only");
  });
  it("the guards of the approval inbox's functions ask god_set_aside for each rule code but the channel's; the four that change a request are operations (plan row 89; revision v0.29, Q32 A, DEC-507)", async () => {
    // AC-89 (revision v0.29): raise_request, withdraw_request, grant_request and decline_request are operations of the act, and
    // request_decide, which the grant and the decline call, asks god_set_aside too (agt01-inbox-setaside settled; T-GOD03-02).
    // channel:approval_needs_session is set aside by the channel god_run_operation gives, so its guard asks nothing.
    const rules = new Set((await db.query<{ code: string }>(`select code from god_rule_texts()`)).rows.map((r) => r.code));
    const ops = new Set((await db.query<{ fn: string }>(`select fn from god_operations() where fn is not null`)).rows.map((r) => r.fn));
    const guards: Record<string, string[]> = {
      raise_request: ["C-06-membership", "agent:request_own_grant", "core:not_admitted"],
      withdraw_request: ["agent:not_request_party"],
      grant_request: ["channel:approval_needs_session"],
      decline_request: ["channel:approval_needs_session"],
      request_decide: ["agent:not_request_granter", "agent:not_request_party", "agent:request_own_grant"],
    };
    for (const [fn, codes] of Object.entries(guards)) {
      const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?^AS \\$function\\$([\\s\\S]*?)\\$function\\$`, "gm"))].map((m) => m[1].replace(/--.*$/gm, ""));
      expect(forms.length, fn).toBe(1);
      const raised = [...new Set([...forms[0].matchAll(/raise exception '[A-Z_]+: \[([A-Za-z_0-9:-]+)\]/g)].map((m) => m[1]))].filter((c) => rules.has(c)).sort();
      expect([fn, raised]).toEqual([fn, codes]);
      for (const c of codes) {
        expect(GOD_NEVER_SET_ASIDE, `${fn}: ${c}`).not.toContain(c);
        if (c === "channel:approval_needs_session") expect(forms[0], fn).not.toMatch(/god_set_aside\('channel:/);
        else expect(forms[0], `${fn}: ${c}`).toContain(`god_set_aside('${c}', `);
      }
      expect(ops.has(fn), fn).toBe(fn !== "request_decide");
      expect(GOD_OUTSIDE_OPERATIONS.inbox, fn).not.toContain(fn);
      // the maintenance check stays its own (DEC-386): the raise, the withdrawal and request_decide call it
      expect([fn, /maintenance_guard\(/.test(forms[0])]).toEqual([fn, ["raise_request", "withdraw_request", "request_decide"].includes(fn)]);
    }
  });
  it("the guards of the runner's functions are listed by function: each asks god_set_aside for its rule code (AC-89; T-RUN01-01; review of 64814ecab, H2)", async () => {
    // ADR-019 makes agent:runner_stopped and agent:runner_cap_reached settable; REQ-AGT-03 lets a GOD act set aside the runner's
    // rules. So god_operations() declares the runner's acts, and each guard that raises a rule code asks god_set_aside first. The
    // channel guard does not (ADR-017 point 4): god_run_operation sets it aside by the channel it gives.
    const rules = new Set((await db.query<{ code: string }>(`select code from god_rule_texts()`)).rows.map((r) => r.code));
    const ops = new Set((await db.query<{ fn: string }>(`select fn from god_operations() where fn is not null`)).rows.map((r) => r.fn));
    const guards: Record<string, string[]> = {
      set_runner: ["agent:runner_limit_not_confirmed", "channel:approval_needs_session", "core:identity_retired", "core:not_owner"],
      set_runner_stop: ["agent:not_runner_manager"],
      clear_runner_stop: ["channel:approval_needs_session", "core:not_owner"],
      create_work_item: ["C-06-membership", "agent:not_runner_manager"],
      stop_work_item: ["agent:not_runner_manager"],
      claim_work_item: [], heartbeat_runner: [], report_runner_spend: [],
      report_work_item: ["agent:lease_lost"],
      // the runner's refusals, raised for claim_work_item and report_work_item; no role calls it. Each of the two asks god_set_aside
      // for each refusal that holds, with its own subject, before it calls runner_refuse (review of 8ed0ce58e, H-1). heartbeat_runner
      // calls it no longer (revision v0.33, DEC-531).
      runner_refuse: ["agent:runner_budget_reached", "agent:runner_cap_reached", "agent:runner_caps_unset", "agent:runner_profile_not_enabled", "agent:runner_stopped"],
    };
    for (const [fn, codes] of Object.entries(guards)) {
      const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?^AS \\$function\\$([\\s\\S]*?)\\$function\\$`, "gm"))].map((m) => m[1].replace(/--.*$/gm, ""));
      expect(forms.length, fn).toBe(1);
      const raised = [...new Set([...forms[0].matchAll(/raise exception '[A-Z_]+: \[([A-Za-z_0-9:-]+)\]/g)].map((m) => m[1]))].filter((c) => rules.has(c)).sort();
      expect([fn, raised]).toEqual([fn, codes]);
      for (const c of codes) {
        expect(GOD_NEVER_SET_ASIDE, `${fn}: ${c}`).not.toContain(c);
        if (c.startsWith("channel:")) continue;
        if (fn !== "runner_refuse") expect(forms[0], `${fn}: ${c}`).toContain(`god_set_aside('${c}', `);
      }
      if (fn !== "runner_refuse") expect(ops.has(fn), fn).toBe(true);
    }
    // each refusal that holds is asked, so an act sets aside only the codes it names; a claim checks the claim refusals, and a report
    // the write refusals (ADR-019 point 4; review of 8ed0ce58e, H-1 and M-3). The heartbeat checks none (revision v0.33, DEC-531).
    expect(functionSource("heartbeat_runner")).not.toMatch(/runner_refuse|runner_write_refusals|runner_refusals/);
    for (const [fn, list, subject] of [["claim_work_item", "runner_refusals", "'users', p_actor"],
      ["report_work_item", "runner_write_refusals", "'work_items', p_work_item"]]) {
      const b = functionSource(fn).replace(/--.*$/gm, "").replace(/\s+/g, " ");
      expect(b, fn).toContain(`foreach v_code in array ${list}(r) loop if not god_set_aside(v_code, ${subject}) then perform runner_refuse(v_code); end if; end loop;`);
      expect(b, fn).not.toMatch(/runner_refusal\(|runner_write_refusal\(/);
    }
    // the reads and the reader's write check are declared outside, as reads
    for (const fn of ["runners_view", "work_items_view", "work_item_view", "runner_write_check"]) expect(GOD_OUTSIDE_OPERATIONS.read, fn).toContain(fn);
    expect(Object.keys(GOD_OUTSIDE_OPERATIONS)).not.toContain("runner");
  });
  it("the guards of the paired credential's functions with an actor ask god_set_aside, and those two are operations (plan row 89; revision v0.29, Q32 A, DEC-507)", async () => {
    // AC-89 (revision v0.29): approve_pairing and revoke_paired_credential are operations, and each rule code they raise but the
    // channel's asks god_set_aside (ch01-session-setaside-mechanism, for these functions; T-GOD03-02). resolve_paired_credential
    // and redeem_pairing_code take no actor, so god_run_operation, which gives each operation the act's holder as p_actor, does not
    // run them: they stay outside, and T-GOD03-02 reports it. A refusal in status form or in a result column
    // (channel:credential_invalid, remote_mcp_off) is not a raise, so not listed.
    const rules = new Set((await db.query<{ code: string }>(`select code from god_rule_texts()`)).rows.map((r) => r.code));
    const ops = new Set((await db.query<{ fn: string }>(`select fn from god_operations() where fn is not null`)).rows.map((r) => r.fn));
    const guards: Record<string, string[]> = {
      resolve_paired_credential: [],
      approve_pairing: ["channel:approval_needs_session", "core:not_admitted"],
      redeem_pairing_code: [],
      revoke_paired_credential: ["channel:not_credential_party", "core:not_admitted"],
    };
    for (const [fn, codes] of Object.entries(guards)) {
      const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?^AS \\$function\\$([\\s\\S]*?)\\$function\\$`, "gm"))].map((m) => m[1].replace(/--.*$/gm, ""));
      expect(forms.length, fn).toBeGreaterThan(0);
      for (const form of forms) {
        const raised = [...new Set([...form.matchAll(/raise exception '[A-Z_]+: \[([A-Za-z_0-9:-]+)\]/g)].map((m) => m[1]))].filter((c) => rules.has(c)).sort();
        expect([fn, raised]).toEqual([fn, codes]);
        for (const c of codes) {
          if (c === "channel:approval_needs_session") expect(form, fn).not.toMatch(/god_set_aside\('channel:approval/);
          else expect(form, `${fn}: ${c}`).toContain(`god_set_aside('${c}', `);
        }
        if (!codes.length) expect(form, fn).not.toMatch(/god_set_aside/);
      }
      for (const c of codes) expect(GOD_NEVER_SET_ASIDE, `${fn}: ${c}`).not.toContain(c);
      expect(ops.has(fn), fn).toBe(codes.length > 0);
      expect((GOD_OUTSIDE_OPERATIONS.credential as readonly string[]).includes(fn), fn).toBe(codes.length === 0);
    }
    expect(CHANNEL_RULE_CODES).toContain("not_credential_party");
  });
  it("pair_device uses the act before it locks the code's row, so use_god_act's shared lock comes first (T-GOD02-04a review round 12, L1)", () => {
    const pair = functionSource(GOD_DECLARED_EXCEPTIONS.pair_device).replace(/--.*$/gm, "");
    const use = pair.indexOf("use_god_act("), lock = pair.search(/\bfor update\b/);
    expect(use).toBeGreaterThan(0); expect(lock).toBeGreaterThan(0);
    expect(use, "use_god_act before the first `for update`").toBeLessThan(lock);
  });
  it("the SQL's use window is god.ts's 15 minutes (revision v0.26.2)", async () => {
    expect(GOD_ACT_USE_WINDOW_MINUTES).toBe(15);
    const [{ m }] = (await db.query<{ m: number }>(`select extract(epoch from god_act_use_window()) / 60 as m`)).rows;
    expect(Number(m)).toBe(GOD_ACT_USE_WINDOW_MINUTES);
  });
});

describe("god_set_aside: yes only for the act applying in this transaction (REQ-GOD-05; T-GOD02-04a)", () => {
  it("the raises declared not a rule are god_not_a_rule_codes(), none a rule code", async () => {
    const rows = (await db.query<{ code: string; sentence: string }>(`select * from god_not_a_rule_codes() order by code`)).rows;
    expect(Object.fromEntries(rows.map((r) => [r.code, r.sentence]))).toEqual(GOD_NOT_A_RULE_CODES);
    for (const c of Object.keys(GOD_NOT_A_RULE_CODES)) expect(isGodRuleCode(c), c).toBe(false);
  });
  it("an applying act's code and subject answer yes; another subject, another code, a never-set-aside or not-a-rule code, an act not applying here answer no", async () => {
    await db.exec("begin");
    try {
      const subject = randomUUID(); const act = randomUUID();
      const codes = ["C-26", "core:maintenance", "god:not_owner", "core:record_missing", ...GOD_NEVER_SET_ASIDE];
      await db.query(`select set_config('cyberos.core_write', 'restore', true)`);
      await db.query(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, applying_txid, approved_by, request_id)
               values ($1, $2, 'owner:fixture', 'gate2_accept', $3, 'submissions', $4, $5, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $6)`,
        [act, U.stephen, codes, subject, "0".repeat(64), randomUUID()]);
      await db.query(`select set_config('cyberos.core_write', '', true)`);
      const ask = async (code: string, kind = "submissions", id = subject) =>
        (await db.query<{ y: boolean }>(`select god_set_aside($1, $2, $3::text) as y`, [code, kind, id])).rows[0].y;
      expect(await ask("C-26")).toBe(false);                                     // no act named for the transaction yet
      await db.query(`select set_config('cyberos.god_act', $1, true)`, [act]);
      expect(await ask("C-26")).toBe(true);
      expect(await ask("core:maintenance")).toBe(true);
      expect(await ask("C-26", "submissions", randomUUID())).toBe(false);       // another subject
      expect(await ask("C-26", "package_revisions")).toBe(false);               // another kind
      expect(await ask("C-11")).toBe(false);                                     // a code the act does not name
      expect(await ask("god:not_owner")).toBe(true);                             // settable under revision v0.29 (T-GOD03-01)
      expect(await ask("god:god_record_append_only")).toBe(false);               // never set aside, even when named
      expect(await ask("core:record_missing")).toBe(false);                      // not a rule, even when named
      for (const c of [...GOD_NEVER_SET_ASIDE, ...Object.keys(GOD_NOT_A_RULE_CODES)]) expect(await ask(c), c).toBe(false);
      // maintenance_guard asks it with the applying act's own subject: an open window passes for this act
      await db.query(`select set_config('cyberos.god_act', '', true)`);
      expect(await ask("C-26")).toBe(false);
    } finally { await db.exec("rollback"); }
  });
});

describe("the act path's own refusals are never set aside (REQ-GOD-05, REQ-GOD-11, AC-89; revision v0.26.7, DEC-399; T-GOD02-04b)", () => {
  const bodies = (fn: string) => routines(snapshot).filter((r) => r.fn === fn).map((r) => r.text.replace(/--.*$/gm, ""));
  // god_run_operation passes on a refusal its operation returned: the operation's own, sorted with it (T-GOD02-04c)
  const PASSED_ON = ["ERR_FORBIDDEN: [%] %", "ERR_NOT_FOUND: [%] %", "ERR_UNPROCESSABLE: [%] %", "ERR_CONFLICT: [%] %",
    "ERR_FORBIDDEN: [%] The operation refused this, and no GOD act sets it aside."];
  it("the act path's functions are declared once, each in the schema, and none calls god_set_aside but for a used act's code", () => {
    // grant_god, revoke_god, revoke_direction_token and correct_god_entry left the act path: they are operations whose guards ask
    // god_set_aside (revision v0.29, Q32 A, DEC-507; T-GOD03-02)
    expect([...GOD_ACT_PATH_FUNCTIONS].sort()).toEqual(["approve_god_act", "cancel_god_act", "create_direction_token", "god_act_subject_lock",
      "god_act_usable_codes", "god_act_view", "god_apply_act", "god_run_operation", "god_subject_digest", "propose_god_act", "use_god_act", "use_god_read_act"]);
    // revision v0.30 (R7; spec REQ-GOD-11): approve_god_act asks god_set_aside for channel:approval_needs_session, and
    // create_direction_token for that code and its 90-day code, each after the call used the act that it names
    const USED_ACT_CODES: Record<string, string[]> = { approve_god_act: ["channel:approval_needs_session"],
      create_direction_token: ["channel:approval_needs_session", "god:direction_expiry_too_far"] };
    for (const fn of GOD_ACT_PATH_FUNCTIONS) {
      expect(bodies(fn).length, fn).toBeGreaterThan(0);
      for (const b of bodies(fn)) {
        const asked = [...b.matchAll(/god_set_aside\('([a-z_:]+)'/g)].map((m) => m[1]).sort();
        expect([fn, asked], fn).toEqual([fn, USED_ACT_CODES[fn] ?? []]);
        expect(b.replace(/god_set_aside\('[a-z_:]+'/g, ""), fn).not.toMatch(/god_set_aside/);
        if (USED_ACT_CODES[fn]) expect(b, fn).toContain(`use_god_act(p_god_act, '${fn}', `);
      }
    }
    for (const fn of ["grant_god", "revoke_god", "revoke_direction_token", "correct_god_entry"]) {
      expect(Object.values(GOD_OPERATIONS).map((o) => o.fn), fn).toContain(fn);
      for (const b of bodies(fn)) expect(b, fn).toMatch(/god_set_aside\(/);
    }
    expect(bodies("grant_god")).toHaveLength(2);   // both overloads
  });
  it("every refusal they raise themselves carries a god: code never set aside, or a code declared not a rule; none a settable rule code", () => {
    const raised = new Set<string>();
    const problems: string[] = [];
    // The settable codes of the act path (REQ-CH-06, ADR-017 point 4; T-CH01-01; revision v0.29): channel:approval_needs_session,
    // which only these two raise, for a channel that is not session, and create_direction_token's 90-day limit. Only a used GOD act
    // sets either aside (plan section 24a), and how an act is used here is open (ch01-session-setaside-mechanism; T-GOD03-02
    // reports it). god_run_operation raises no channel code: it gives the operation the act's channel, and the function refuses.
    const SESSION_CODE_RAISERS = ["approve_god_act", "create_direction_token"];
    const sessionRaisers = new Set<string>();
    const SETTABLE_RAISERS: Record<string, readonly string[]> = { create_direction_token: ["god:direction_expiry_too_far"] };
    for (const fn of GOD_ACT_PATH_FUNCTIONS) for (const b of bodies(fn)) for (const r of raiseTexts(b)) {
      if (fn === "god_run_operation" && PASSED_ON.includes(r)) continue;
      const code = /^ERR_[A-Z_]+: \[([a-z]+:[a-z_]+)\] /.exec(r)?.[1];
      if (code === undefined) { problems.push(`${fn}: no code: ${r.slice(0, 80)}`); continue; }
      if (code === "channel:approval_needs_session") { sessionRaisers.add(fn); if (SESSION_CODE_RAISERS.includes(fn)) continue; }
      raised.add(code);
      if (SETTABLE_RAISERS[fn]?.includes(code)) continue;
      if (!(GOD_NEVER_SET_ASIDE as readonly string[]).includes(code) && !Object.hasOwn(GOD_NOT_A_RULE_CODES, code)) problems.push(`${fn}: ${code}`);
    }
    expect(problems).toEqual([]);
    expect([...sessionRaisers].sort()).toEqual(SESSION_CODE_RAISERS);
    // each code of the never list is raised by one of them, but statement_stale, which the approval answers in its status form and
    // godActs.ts raises (approveGodAct), credential_expired, which only the credential lookup raises (identities.ts), the code of a pending
    // recovery, which the triggers, set_maintenance and hand_over_org_admin raise, owner_access_ended, which owner_access_guard raises, token_created_fixed, identity_change_person_only, credential_change_person_only and pairing_own_account_only, which a trigger function raises (0178, T-GOD03-03; 0278), and the three codes of a
    // grant's statement, which grant_god raises: from revision v0.29 a declared operation, no longer a function of the act path
    // (T-GOD03-02); a GOD act names none of the three, as each is on the never list
    expect(GOD_NEVER_SET_ASIDE.filter((c) => !raised.has(c))).toEqual(["god:standing_statement_missing", "god:statement_stale",
      "god:holder_not_admitted", "god:statement_not_for_person", "god:credential_expired", "god:token_created_fixed", "god:recovery_cancel_not_owner", "god:owner_access_ended", "god:identity_change_person_only", "god:credential_change_person_only", "god:pairing_own_account_only"]);
    // create_direction_token's two codes before revision v0.26.7 are raised by none of them
    expect([...raised].filter((c) => c.startsWith("core:") && !Object.hasOwn(GOD_NOT_A_RULE_CODES, c))).toEqual([]);
  });
  it("the refusals answered not found name their code in the message only: errors.ts answers them as an unknown record (REQ-GOD-11; DEC-370)", () => {
    for (const c of ["not_act_party", "not_direction_maker", "identity_retired", "not_token_revoker"] as const) {
      const e = fromPostgres({ message: `ERR_NOT_FOUND: [god:${c}] ${GOD_CODES[c].sentence}` }) as DomainError;
      const unknown = fromPostgres({ message: "ERR_NOT_FOUND: [core:record_missing] The record named does not exist." }) as DomainError;
      expect([e.code, e.reason, e.message], c).toEqual([unknown.code, unknown.reason, unknown.message]);
      expect(e.reason, c).toBeUndefined();
    }
  });
});

describe("the schema scan (DEC-385 S1 and S3; T-GOD02-04a)", () => {
  it("every table of the schema is declared to a module or to the core", () => {
    const tables = [...snapshot.matchAll(/^CREATE TABLE public\.([a-z_0-9]+) \(/gm)].map((m) => m[1]);
    const declared = new Set(MODULES.flatMap((m) => m.recordKinds));
    expect(tables.length).toBeGreaterThan(50);
    expect(tables.filter((t) => !declared.has(t)), "a table declared to no module and not to the core").toEqual([]);
  });
  it("every raise is sorted: a refusal with a declared code or a raise declared not a rule, none left unsorted (T-GOD02-04c)", () => {
    // each body, whether it ends on a line of its own or after `end ` (review round 5, M2 and L2)
    const bodies = [...snapshot.matchAll(/^AS \$(function|procedure)\$([\s\S]*?)\$\1\$;/gm)].map((m) => m[2]);
    const raises = bodies.flatMap(raiseTexts);
    expect(raiseCount(snapshot)).toBeGreaterThanOrEqual(740);
    expect(raises.length, "every raise of the schema is read (review round 6, M1)").toBe(raiseCount(snapshot));
    expect(raises.filter((r) => r === ""), "a raise read empty (in an EXECUTE string; review round 7, L2)").toEqual([]);
    expect(bodies.filter((b) => /\bassert\b/i.test(b)), "an ASSERT, which raises with no code (review rounds 7, L3, and 8, L4)").toEqual([]);
    // the allowance for a code computed at run time names one raise of the schema (review round 6, L2)
    for (const x of RUNTIME_CODE_ALLOWED)
      expect(routines(snapshot).filter((r) => r.fn === x.fn).flatMap((r) => raiseTexts(r.text)).filter((t) => t === x.text), x.fn).toHaveLength(1);
    expect(routines(snapshot).flatMap(({ fn, text }) => raiseTexts(text).flatMap((r) => runtimeCodes(fn, r))),
      "a bracket code computed at run time (review rounds 4, L1, and 5, L3)").toEqual([]);
    const rule = new Set(Object.keys(godRuleCodes()));
    const sorted = { refusal: 0, notARule: 0, neither: 0 };
    const undeclared: string[] = [];
    const neither: string[] = [];
    for (const r of raises) {
      // a qualified code, or an override rule as recorded (C-10, C-06-membership); god_run_operation's [%] is checked above
      const code = /\[([a-z]+:(?:%:)?[a-z_]+|C-[0-9]{2}(?:-[a-z]+)?)\]/.exec(r)?.[1] ?? (/\[%\]/.test(r) ? "%" : undefined);
      if (code === "%") { sorted.refusal++; continue; }
      if (!code) { sorted.neither++; neither.push(r.slice(0, 80)); continue; }
      const c = code.replace(/^module:%:off$/, "module:module_off");
      if (rule.has(c) || (c.startsWith("god:") && isGodCode(c.slice(4)))) sorted.refusal++;
      else if (c in GOD_NOT_A_RULE_CODES) sorted.notARule++;
      else if (c in GOD_STATUS_NEVER_CODES || c in ATTESTATION_NEVER_SET_ASIDE) sorted.refusal++;
      else if ((ENTITLEMENT_NEVER_SET_ASIDE as readonly string[]).includes(c)) sorted.refusal++;   // the entitlement's (T-ENT01-01)
      else undeclared.push(code);
    }
    expect(undeclared, "a bracketed code neither a declared rule code, a GOD code nor declared not a rule").toEqual([]);
    expect(sorted.refusal).toBeGreaterThan(0);
    // T-GOD02-04c: no raise is left unsorted (each sorted by what it checks, never by its error name)
    expect(neither, "a raise with no code").toEqual([]);
    console.info(`schema scan: ${raises.length} raises; ${sorted.refusal} refusals with a declared code, ${sorted.notARule} declared not a rule`);
    expect(sorted.refusal + sorted.notARule + sorted.neither).toBe(raises.length);
  });
  it("each raise declared not a rule is qualified by the module owning the table it is about (REQ-GOD-11; review rounds 3 and 4)", () => {
    // the table each not-a-rule raise is about, keyed `<function>#<n>` for the function's nth such raise; every raise needs an entry
    // and every entry a raise, so a new raise is added here and its prefix checked against MODULES
    const ABOUT: Record<string, string> = {
      "create_project#1": "users",        // the approver named does not exist: the core's record (one overload)
      // the core's functions (T-GOD02-04b): each raise's table, the record that does not exist, the input's or the invariant's
      "acceptance_blockers_unscoped#1": "submissions",
      "counted_scope_runs#1": "submissions",
      "scope_blockers#1": "submissions",
      "submission_blockers#1": "submissions",
      "project_team_case#1": "projects",
      "proof_write_rule#1": "run_manifests",
      "team_case#1": "packages",
      "team_actor_allowed#1": "submissions",
      "team_actor_allowed#2": "submissions",
      "cloud_renew#1": "inference_jobs",
      "settle_reservation#1": "allowance_reservations",
      "settle_reservation#2": "allowance_reservations",
      "settle_reservation#3": "allowance_reservations",
      "module_status#1": "module_switches",
      "maintenance_view#1": "users",
      "add_catalog_profile#1": "profiles",
      "add_catalog_profile#2": "profiles",
      "add_catalog_profile#3": "profiles",
      "add_catalog_profile#4": "profiles",
      "add_catalog_profile#5": "profiles",
      "add_catalog_profile#6": "profiles",
      "add_catalog_profile#7": "profiles",
      "add_catalog_profile#8": "profiles",
      "add_catalog_profile#9": "profiles",
      "set_profile_enabled#1": "profiles",
      "set_profile_enabled#2": "profiles",
      "save_provider_key#1": "provider_keys",
      "save_provider_key#2": "provider_keys",
      "save_provider_key#3": "provider_keys",
      "remove_provider_key#1": "provider_keys",
      "reset_provider_keys#1": "provider_keys",
      "set_member_keys#1": "profiles",
      "set_member_keys#2": "profiles",
      "admit_user#1": "users",
      "end_admission#1": "users",
      "end_admission#2": "users",
      "register_service_identity#1": "service_identities",
      "register_service_identity#2": "service_identities",
      "register_service_identity#3": "service_identities",
      "register_service_identity#4": "service_identities",
      "register_service_identity#5": "users",   // the answerable person named is not a person: a fact of the data (T-GOD02-08, audit M-4)
      "register_service_identity#6": "service_identities",   // the purpose is agent or job: the overload of 0165 (T-AGT01-01)
      "add_member#1": "projects",   // S adds an agent account to a project that does not exist (0165, T-AGT01-01)
      "retire_service_identity#1": "service_identities",
      "rotate_service_credential#1": "service_credentials",
      "rotate_service_credential#2": "service_credentials",
      "rotate_service_credential#3": "service_credentials",
      "rotate_service_credential#4": "service_credentials",
      "create_direction_token#1": "service_identities",   // the identity named does not exist (revision v0.26.7, split from its retirement)
      "create_direction_token#2": "god_direction_tokens",
      "create_direction_token#3": "god_direction_tokens",
      "create_direction_token#4": "god_direction_tokens",
      "correct_god_entry#1": "god_record",   // the shape of the reason and of each corrected field (T-GOD02-09)
      "correct_god_entry#2": "god_record",
      "correct_god_entry#3": "god_record",
      "correct_god_entry#4": "god_record",
      "correct_god_entry#5": "god_record",
      "correct_god_entry#6": "god_record",
      "correct_god_entry#7": "god_record",
      "correct_god_entry#8": "god_record",
      "correct_god_entry#9": "god_record",
      "correct_god_entry#10": "god_record",
      "correct_god_entry#11": "god_record",
      "correct_god_entry#12": "god_record",   // the entry named does not exist
      "revoke_direction_token#1": "god_direction_tokens",
      // the paired credential (T-CH01-01): the shape of a pairing and of a new credential, and a credential that is not there
      "approve_pairing#1": "pairing_authorizations",
      "redeem_pairing_code#1": "paired_credentials",
      "revoke_paired_credential#1": "paired_credentials",
      "revoke_paired_credential#2": "paired_credentials",   // the same fact after the lock (0173, review L1 of 69655c9ca)
      "set_answerable_person#1": "service_identities",
      "set_answerable_person#2": "users",   // the same fact (T-GOD02-08, audit M-4)
      "set_first_owner_email#1": "installation_settings",
      "record_mail_verification#1": "installation_settings",
      "set_maintenance#1": "maintenance_windows",
      "set_maintenance#2": "maintenance_windows",
      "set_module_state#1": "module_switches",
      "read_module_events#1": "module_events",
      "publish_event#1": "module_events",
      "replay#1": "request_log",
      "mirror_objects#1": "objects",
      "record_object_mirror#1": "objects",
      "record_object_mirror#2": "objects",
      "record_object_mirror#3": "objects",
      "record_export_run#1": "export_runs",
      "record_mirror_parity#1": "mirror_parity_runs",
      "god_run_started_by#1": "export_runs",
      "god_run_started_by#2": "export_runs",
      "bootstrap_at#1": "bootstrap_loads",
      "bootstrap_at#2": "bootstrap_loads",
      "bootstrap_at#3": "bootstrap_loads",
      "bootstrap_person#1": "users",
      "god_record_check#1": "god_record",
      "god_record_check#2": "god_record",
      "god_record_check#3": "god_record",
      "god_record_check#4": "god_record",
      "god_record_check#5": "god_record",
      "god_record_check#6": "god_record",
      "god_record_check#7": "god_record",
      "god_record_check#8": "god_record",
      "god_record_check#9": "god_record",
      "god_record_check#10": "god_record",
      "god_record_check#11": "god_record",
      "god_record_check#12": "god_record",
      "god_record_check#13": "god_record",
      "god_record_check#14": "god_record",
      "verify_god_chain#1": "god_record",
      "record_god_restore#1": "god_record",
      "record_god_restore#2": "god_record",
      "record_god_restore#3": "god_record",
      // T-GOD03-04: god_subject_sha256 refuses a kind no act names and an id not of the key's shape; god_act_subject_sha256 leaves
      // the shape to it. god_delete_row refuses a dependent not named by its key
      "god_subject_sha256#1": "god_acts",
      "god_subject_sha256#2": "god_acts",
      "god_delete_row#1": "god_acts",
      "god_statement#1": "god_acts",
      "god_subject_digest#1": "god_acts",
      "god_subject_digest#2": "god_acts",
      "god_subject_digest#3": "god_acts",
      "god_subject_digest#4": "god_acts",
      "god_subject_digest#5": "god_acts",
      "god_subject_digest#6": "god_acts",   // the arguments of a used act of create_direction_token (revision v0.30, R7)
      "queue_inference#1": "god_acts",
      "queue_inference#2": "god_acts",
      "god_run_operation#1": "god_acts",
      "god_run_operation#2": "god_acts",
      // god_change and god_delete (T-GOD02-05): the act that names the subject, the subject itself, and a missing subject
      "god_change#1": "god_acts",
      "god_change#2": "god_acts",
      "god_change#3": "god_acts",
      "god_change#4": "god_acts",
      "god_change#5": "god_acts",
      "god_change#6": "god_acts",   // 0178 (T-GOD03-03): a foreign key that the change breaks
      "god_delete#1": "god_acts",
      "god_delete#2": "god_acts",
      "god_delete#3": "god_acts",
      "god_delete#4": "god_acts",   // 0178 (T-GOD03-03): a foreign key that the delete breaks
      "propose_god_act#1": "god_acts",
      "propose_god_act#2": "god_acts",
      "propose_god_act#3": "god_acts",
      "propose_god_act#4": "god_acts",
      "propose_god_act#5": "god_acts",
      "propose_god_act#6": "god_acts",
      "propose_god_act#7": "god_acts",
      "propose_god_act#8": "god_acts",
      "propose_god_act#9": "god_acts",
      "propose_god_act#10": "god_acts",
      "propose_god_act#11": "god_acts",
      "propose_god_act#12": "god_acts",
      "propose_god_act#13": "god_acts",
      "propose_god_act#14": "god_acts",
      "propose_god_act#15": "god_acts",
      "propose_god_act#16": "god_acts",   // the channel of the operation (revision v0.27.1)
      "propose_god_act#17": "god_acts",
      "propose_god_act#18": "god_acts",
      "propose_god_act#19": "service_identities",   // core:owner_lock_busy: the identity runs unattended only since the locks were chosen (T-OWNER01-03, revision v0.38)
      "propose_god_act#20": "god_acts",
      "propose_god_act#21": "god_acts",   // the change of an approval is not an act of its own (0275)
      "propose_god_act#22": "god_acts",   // the act does not name each rule code that its direct change sets aside (0275)
      "god_act_try#1": "god_acts",   // no refusal: it undoes the try of an act (0275)
      "god_run_guarded#1": "god_acts",   // the act takes away a condition of Gate 1 whose code it does not name (0275)
      "propose_god_act#23": "god_acts",   // the act has an effect of the session-only rule and does not name its code (revision v0.47)
      "recover_owner#1": "org_admins",   // the owner recovery moved the address but not the role (revision v0.30, R22)
      "approve_god_act#1": "god_acts",
      "cancel_god_act#1": "god_acts",                     // revision v0.26.7: the act does not exist, split from who may cancel it
      "god_act_view#1": "god_acts",                       // and from who may see it
      "grant_god#1": "users",                             // a person's grant (the first overload): the user does not exist
      "grant_god#2": "users",                             // a grant with the standing statement: the user does not exist
      "grant_god#3": "god_holders",
      "god_acts_guard#1": "god_acts",
      "god_acts_guard#2": "god_acts",
      "god_acts_guard#3": "god_acts",
      "god_acts_guard#4": "god_acts",
      "god_acts_guard#5": "god_acts",
      "god_acts_guard#6": "god_acts",
      "god_acts_guard#7": "god_acts",   // 0178 (T-GOD03-03): the act being applied does not change its own row
      "god_acts_guard#8": "god_acts",   // 0179 (the review of 0178, M-1): a GOD change of another act changes only its request_id
      "god_acts_no_truncate#1": "god_acts",
      "profile_enable_guard#1": "profiles",
      "god_run_operation#3": "god_acts",                  // T-GOD02-04c: a reason no declaration holds
      // SDD's functions (T-GOD02-04c): each raise's table. A split check's missing record is the record the operation reads first
      // (export_review_bundle and record_independent_review read a delivery or a revision, both SDD's)
      "answer_question#1": "questions",
      "apply_proposal#1": "proposals",
      "appoint_approver#1": "projects",
      "ask_question#1": "conversations",
      "bind_attachment#1": "objects",
      "bind_attachment#2": "object_uploads",
      "bootstrap_load#1": "bootstrap_loads",
      "bootstrap_load#2": "bootstrap_loads",
      "bootstrap_load#3": "bootstrap_loads",
      "bootstrap_load#4": "bootstrap_loads",
      "bootstrap_load#5": "bootstrap_loads",
      "bootstrap_load#6": "bootstrap_loads",
      "bootstrap_load#7": "bootstrap_loads",
      "bootstrap_load#8": "bootstrap_loads",
      "bootstrap_load#9": "bootstrap_loads",
      "bootstrap_load#10": "bootstrap_loads",
      "bootstrap_load#11": "bootstrap_loads",
      "bootstrap_load#12": "bootstrap_loads",
      "bootstrap_load#13": "bootstrap_loads",
      "bootstrap_load#14": "bootstrap_loads",
      "bootstrap_load#15": "bootstrap_loads",
      "bootstrap_load#16": "bootstrap_loads",
      "bootstrap_load#17": "bootstrap_loads",
      "bootstrap_load#18": "bootstrap_loads",
      "bootstrap_load#19": "bootstrap_loads",
      "bootstrap_load#20": "bootstrap_loads",
      "bootstrap_load#21": "bootstrap_loads",
      "bootstrap_load#22": "bootstrap_loads",
      "bootstrap_load#23": "bootstrap_loads",
      "bootstrap_load#24": "bootstrap_loads",
      "bootstrap_load#25": "bootstrap_loads",
      "bootstrap_load#26": "bootstrap_loads",
      "bootstrap_load#27": "bootstrap_loads",
      "bootstrap_load#28": "bootstrap_loads",
      "bootstrap_load#29": "bootstrap_loads",
      "bootstrap_load#30": "bootstrap_loads",
      "bootstrap_load#31": "bootstrap_loads",
      "bootstrap_load#32": "bootstrap_loads",
      "bootstrap_load#33": "bootstrap_loads",
      "bootstrap_load#34": "bootstrap_loads",
      "bootstrap_load#35": "bootstrap_loads",
      "bootstrap_load#36": "bootstrap_loads",
      "bootstrap_load#37": "bootstrap_loads",
      "bootstrap_load#38": "bootstrap_loads",
      "bootstrap_load#39": "bootstrap_loads",
      "bootstrap_load#40": "bootstrap_loads",
      "bootstrap_load#41": "bootstrap_loads",
      "bootstrap_load#42": "bootstrap_loads",
      "bootstrap_load#43": "bootstrap_loads",
      "bootstrap_load#44": "bootstrap_loads",
      "bootstrap_load#45": "bootstrap_loads",
      "bootstrap_load#46": "bootstrap_loads",
      "bootstrap_load#47": "bootstrap_loads",
      "bootstrap_load#48": "bootstrap_loads",
      "bootstrap_load#49": "bootstrap_loads",
      "bootstrap_load#50": "bootstrap_loads",
      "check_result_assurance#1": "inference_jobs",
      "check_result_assurance#2": "inference_jobs",
      "check_result_envelope#1": "inference_jobs",
      "check_result_envelope#2": "inference_jobs",
      "check_result_envelope#3": "inference_jobs",
      "check_result_envelope#4": "inference_jobs",
      "cloud_fail#1": "inference_jobs",
      "cloud_fail#2": "inference_jobs",
      "cloud_fail#3": "inference_jobs",
      "cloud_result#1": "inference_jobs",
      "connector_claim#1": "devices",
      "connector_fail#1": "inference_jobs",
      "connector_fail#2": "devices",
      "connector_fail#3": "inference_jobs",
      "connector_renew#1": "devices",
      "connector_replay#1": "request_log",
      "connector_result#1": "devices",
      "create_generation_contract#1": "package_revisions",
      "create_generation_contract#2": "generation_contracts",   // the deciding checks it would store (review of 29e77c747, M4)
      "create_generation_contract#3": "generation_contracts",   // another contract of this name and version (0237)
      "create_inference_request#1": "conversations",
      "create_revision#1": "packages",
      "create_revision#2": "package_revisions",
      "current_question#1": "conversations",
      "declare_contribution#1": "package_revisions",
      "delivery_generated_scope#1": "submissions",
      "delivery_view#1": "deliveries",
      "deselect_context#1": "context_selections",
      "designate_evidence_reviewer#1": "projects",
      "discard_proposal#1": "proposals",
      "export_archive_response#1": "exports",
      "export_archive_response#2": "exports",
      "export_archive_reader#1": "exports",   // T-ENT01-07: no such archive
      "export_archive_page#1": "exports",   // T-ENT01-07: the shape of the part number
      "export_archive_page#2": "exports",   // T-ENT01-07: a file that no longer matches the manifest
      "export_archive_page#3": "exports",   // T-ENT01-07: no such part
      "export_bundle_response#1": "exports",
      "export_bundle_response#2": "exports",
      "export_project_archive#1": "projects",
      "export_review_bundle_response#1": "exports",
      "export_review_bundle_response#2": "exports",
      "export_task_bundle#1": "package_revisions",
      "gate1_approve#1": "package_revisions",
      "gate2_accept#1": "submissions",
      "gate2_accept#2": "submissions",
      "gate2_accept#3": "submissions",
      "gate2_accept#4": "submissions",
      "gate2_accept#5": "submissions",
      "gate2_accept#6": "submissions",
      "gate2_accept#7": "submissions",
      "gate2_accept#8": "submissions",   // the cited run of another project is a fact since the security review of the fix round; run_manifests, an SDD table too
      "gate_override_rule#1": "overrides",
      "generated_scope_proof#1": "submissions",
      "handoff_files#1": "handoffs",
      "handoff_source#1": "package_revisions",
      "import_project_archive#1": "projects",
      "import_project_archive#2": "recovery_imports",
      "import_project_archive#3": "recovery_imports",
      "import_project_archive#4": "recovery_imports",
      "import_project_archive#5": "recovery_imports",
      "import_project_archive#6": "recovery_imports",
      "import_project_archive#7": "recovery_imports",
      "import_project_archive#8": "recovery_imports",
      "import_project_archive#9": "recovery_imports",
      "import_project_archive#10": "recovery_imports",
      "import_project_archive#11": "recovery_imports",
      "import_project_archive#12": "recovery_imports",
      "import_project_archive#13": "recovery_imports",
      "import_project_archive#14": "recovery_imports",
      "import_project_archive#15": "recovery_imports",
      "import_project_archive#16": "recovery_imports",
      "import_project_archive#17": "recovery_imports",
      "import_project_archive#18": "recovery_imports",
      "import_project_archive#19": "recovery_imports",
      "import_project_archive#20": "recovery_imports",
      "import_project_archive#21": "recovery_imports",
      "import_project_archive#22": "recovery_imports",
      "import_project_archive#23": "recovery_imports",
      "import_project_archive#24": "recovery_imports",
      "import_project_archive#25": "recovery_imports",
      "import_project_archive#26": "recovery_imports",
      "import_project_archive#27": "recovery_imports",
      "import_project_archive#28": "recovery_imports",
      "import_project_archive#29": "recovery_imports",
      "import_project_archive#30": "recovery_imports",
      "import_project_archive#31": "recovery_imports",
      "import_project_archive#32": "recovery_imports",
      "import_project_archive#33": "recovery_imports",
      "import_project_archive#34": "recovery_imports",
      "import_project_archive#35": "recovery_imports",
      "import_project_archive#36": "recovery_imports",
      "import_project_archive#37": "recovery_imports",   // 0212 (pr363-review-lows)
      "import_project_archive#38": "recovery_imports",   // 0212 (pr363-review-lows)
      "import_project_archive#39": "recovery_imports",   // 0212 (pr363-review-lows)
      "import_project_archive#40": "recovery_imports",   // 0212 (pr363-review-lows)
      "import_project_archive#41": "recovery_imports",   // 0212 (review 1a L-1 of batch D2)
      "import_project_archive#42": "recovery_imports",   // T-ENT01-07: the list of persons
      "import_project_archive#43": "recovery_imports",   // T-ENT01-07: the kind of a history line
      "job_held#1": "inference_jobs",
      "job_held#2": "inference_jobs",
      "job_held#3": "inference_jobs",
      "job_renew#1": "inference_jobs",
      "job_renew#2": "inference_jobs",
      "mark_ready#1": "package_revisions",
      "module_event_trigger#1": "module_events",
      "module_event_trigger#2": "module_events",
      "module_record_guard#1": "module_record_kinds",
      "module_declaration_fixed#1": "module_core_writers",   // an act does not change what a licence covers (0278)
      "service_identities_user_fixed#1": "service_identities",   // no act gives an identity another account (0278)
      "users_id_fixed#1": "users",   // no act changes the id of an account (0278)
      "shell_handovers_fixed#1": "shell_handovers",   // an act does not change the person, the verifier or the code of a sign-in handover (0278)
      "package_deliveries#1": "packages",
      "package_handoffs#1": "packages",
      "package_view#1": "packages",
      "pair_device#1": "devices",
      "pair_device#2": "devices",
      "projection_files#1": "projections",
      "projection_source#1": "package_revisions",
      "propose#1": "conversations",
      "raise_finding#1": "findings",
      "raise_finding#2": "findings",
      "reconcile_capability#1": "capability_reconciliations",
      "reconcile_capability#2": "capability_reconciliations",
      "record_assessment#1": "assessments",
      "record_assessment#2": "assessments",
      "record_assumption#1": "conversations",
      "record_god_notice#1": "sent_notices",
      "record_handoff#1": "handoffs",
      "record_handoff#2": "package_revisions",
      "record_handoff#3": "handoffs",
      "record_handoff#4": "handoffs",
      "record_handoff#5": "handoffs",
      "record_handoff#6": "handoffs",
      "record_handoff#7": "handoffs",
      "record_handoff#8": "handoffs",
      "record_handoff#9": "handoffs",
      "record_handoff#10": "handoffs",
      "record_mail_state#1": "installation_settings",
      "record_migration_dry_run#1": "adapter_migrations",
      "record_migration_dry_run#2": "adapter_migrations",
      "record_notice_reach#1": "sent_notices",
      "record_override#1": "overrides",
      "record_override#2": "overrides",
      "record_override#3": "package_revisions",
      "record_override#4": "submissions",
      "record_override#5": "overrides",
      "record_projection#1": "package_revisions",
      "record_projection#2": "projections",
      "record_projection#3": "projections",
      "record_projection#4": "projections",
      "record_projection#5": "projections",
      "record_proof#1": "run_manifests",
      "record_proof#2": "proofs",
      "record_lesson#1": "packages",   // 0211 (sm-audit-lows class 4): the package named is not of the project
      "record_lesson#2": "package_revisions",   // 0211: the revision named is not of the project or the package
      "bootstrap_provenances_of#1": "bootstrap_provenance",   // 0226 (pr427-provenance-rest): the rows asked for
      "settle_journal_break#1": "journal",   // 0221 (DEC-540 Q1): the incident reference
      "settle_journal_break#2": "journal",   // 0221: the entry from which the chain starts again
      "settle_journal_break#3": "journal",   // 0221: no entry has the seq given
      "journal_anchor_writer#1": "journal",   // 0221 (review 1b L-2): an anchor that a role other than the database owner writes (T-PLAN02-10)
      "record_release#1": "releases",
      "record_release#2": "releases",
      "record_release#3": "releases",
      "record_release#4": "releases",
      "record_release#5": "releases",
      "record_release#6": "submissions",
      "record_review#1": "package_revisions",
      "record_review#2": "reviews",
      "record_run_manifest#1": "generation_contracts",
      "record_run_manifest#2": "run_manifests",
      "record_submission_review#1": "submission_reviews",
      "remove_member_by_owner#1": "projects",
      "report_progress#1": "packages",
      "report_progress#2": "package_revisions",
      "resolve_finding#1": "findings",
      "resolve_finding#2": "finding_resolutions",
      "resolve_finding#3": "finding_resolutions",
      "resolve_review_finding#1": "reviews",
      "resolve_review_finding#2": "reviews",
      "resolve_review_finding#3": "review_finding_resolutions",
      "revision_projections#1": "package_revisions",
      "revision_view#1": "package_revisions",
      "revoke_attestation#1": "device_attestations",
      "rollback_adapter_migration#1": "adapter_migrations",
      "run_candidates#1": "packages",
      "run_manifest_shape#1": "run_manifests",
      "run_manifest_shape#2": "run_manifests",
      "runs_to_acknowledge#1": "submissions",
      "save_draft_write#1": "drafts",
      "select_context#1": "conversations",
      "select_context#2": "context_selections",
      "select_context#3": "context_selections",
      "select_project_profile#1": "project_profiles",
      "select_project_profile#2": "project_profiles",
      "select_project_profile#3": "profiles",
      "select_project_profile#4": "project_profiles",
      "set_adapter_config#1": "adapter_configs",
      "set_adapter_config#2": "adapter_configs",
      "set_adapter_config#3": "adapter_configs",
      "set_adapter_config#4": "adapter_configs",
      "set_assumption_status#1": "assumptions",
      "set_assumption_status#2": "assumptions",
      "set_authorization#1": "packages",
      "set_authorization#2": "authorizations",
      "set_full_separation#1": "separation_settings",
      "set_notice_setting#1": "person_notice_settings",
      "stage_attachment#1": "object_uploads",
      "stage_attachment#2": "object_uploads",
      "start_conversation#1": "drafts",
      "store_job_result#1": "inference_jobs",
      "submission_for_review#1": "submissions",
      "submit_delivery#1": "packages",
      "submit_delivery#2": "package_revisions",
      "submit_delivery#3": "submissions",
      "submit_delivery#4": "submissions",
      "submit_delivery#5": "submissions",
      "submit_delivery#6": "submissions",
      "submit_delivery#7": "submission_declarations",
      "submit_delivery#8": "submission_declarations",
      "submit_delivery#9": "submission_declarations",
      "submit_delivery#10": "evidence_items",
      "submit_delivery#11": "evidence_items",
      "submit_delivery#12": "evidence_items",
      "submit_delivery#13": "submissions",
      "submit_delivery#14": "submissions",
      "submit_delivery#15": "submissions",
      "submit_delivery#16": "submissions",
      "submit_delivery#17": "deliveries",
      "submit_delivery#18": "deliveries",
      "trace_revision#1": "package_revisions",
      "record_attestation#1": "device_attestations",
      "record_attestation#2": "device_attestations",
      "record_attestation#3": "device_attestations",
      "record_attestation#4": "device_attestations",
      "record_independent_review#1": "independent_reviews",
      "record_independent_review#2": "independent_reviews",
      "verify_handoff#1": "handoffs",
      // the approval inbox (T-AGT01-02): the request's inputs, and the subject's record by its owner (a revision, a delivery
      // version and a project are SDD's; a GOD act is the core's)
      // #1 is the person's dangerous_merge, core:merge_request_not_agent (review of a9d9b3aa4..bed4b5d4b, M-4)
      "raise_request#1": "approval_requests", "raise_request#2": "approval_requests", "raise_request#3": "approval_requests",
      "raise_request#4": "approval_requests", "raise_request#5": "approval_requests", "raise_request#6": "package_revisions",
      "raise_request#7": "approval_requests", "raise_request#8": "submissions", "raise_request#9": "approval_requests",
      // #10 is the missing GOD act, the fact before the party rule god:not_act_party (review of a1022cc16, H1)
      "raise_request#10": "god_acts", "raise_request#11": "approval_requests", "raise_request#12": "approval_requests",
      "raise_request#13": "approval_requests", "raise_request#14": "approval_requests", "raise_request#15": "projects",
      "raise_request#16": "approval_requests",
      "approval_requests_runner_spending_shape#1": "approval_requests", "clear_runner_stop#1": "runners",   // T-RUN01-01
      "create_work_item#1": "work_items", "create_work_item#2": "work_items", "report_runner_spend#1": "runner_spend",
      "report_runner_spend#2": "work_items", "report_work_item#1": "work_items", "report_work_item#2": "work_items",
      "runner_of_actor#1": "runners", "runner_refuse#1": "runners", "set_runner#1": "service_identities", "set_runner#2": "runners",
      "set_runner#3": "profiles", "set_runner#4": "runners", "set_runner_stop#1": "runners", "stop_work_item#1": "work_items",
      "install_entitlement#1": "entitlement_files", "set_entitlement_fetch#1": "entitlement_fetch_switches",   // T-ENT01-01, -03
      "register_mcp_client#1": "mcp_clients", "mcp_client_issue#1": "mcp_clients", "approve_pairing#2": "mcp_clients", "set_remote_mcp#1": "installation_settings",   // T-CH01-05
      "set_update_check#1": "update_check_switches", "record_update_check#1": "update_check_state",   // T-ENT01-04
      "owner_lock#1": "org_admins", "approve_god_act#2": "org_admins",   // T-OWNER01-03
      ...Object.fromEntries(["edit_note#1", "edit_note#2", "edit_note#3", "improvement_notes_send_fixed#1", "note_content_lines#1", "note_preview_guard#1", "note_preview_guard#2", "note_shape_check#1", "note_shape_check#2", "notes_view#1", "send_notes#1", "send_notes#2", "send_notes#3",
        "send_notes#4", "send_notes#5", "send_notes#6", "send_notes#7"].map((r) => [r, "improvement_notes"])), "record_object_lines#1": "object_line_digests",   // T-NOTE01-01
      "record_archive_saved#1": "exports", "request_decide#1": "approval_requests", "request_decide#2": "approval_requests", "withdraw_request#1": "approval_requests", "draft_view#1": "drafts",   // 0276
    };
    expect(notARuleOwnerProblems(snapshot, ABOUT)).toEqual([]);
    expect(Object.keys(ABOUT)).toContain("create_project#1");
    // the codes are declared for both owners, one per kind, with the same sentence
    for (const kind of ["record_missing", "input_shape", "invariant"] as const)
      expect(GOD_NOT_A_RULE_CODES[`sdd:${kind}`], kind).toBe(GOD_NOT_A_RULE_CODES[`core:${kind}`]);
  });
  it("the owner check reads each raise on its own, across overloads, and refuses a code computed at run time (review rounds 4 and 5)", () => {
    const fn = (name: string, ...raises: string[]) =>
      `CREATE OR REPLACE FUNCTION public.${name}(p uuid)\n RETURNS jsonb\nAS $function$\nbegin\n${raises.map((r) => `  raise exception '${r}';\n`).join("")}end $function$;\n`;
    const q60 = (t: string) => JSON.stringify(t.slice(0, 60));
    const x = "ERR_UNPROCESSABLE: [core:record_missing] x", y = "ERR_UNPROCESSABLE: [core:record_missing] y";
    // two raises about tables of two modules, each with its owner's prefix: passes
    const two = fn("create_package", x, "ERR_UNPROCESSABLE: [sdd:record_missing] y");
    expect(notARuleOwnerProblems(two, { "create_package#1": "users", "create_package#2": "projects" })).toEqual([]);
    // a second raise about an SDD table under the core prefix: fails, quoting the raise
    const wrong = fn("create_project", x, y);
    expect(notARuleOwnerProblems(wrong, { "create_project#1": "users", "create_project#2": "projects" }))
      .toEqual([`create_project#2: core:record_missing, but projects is sdd's: ${q60(y)}`]);
    // a raise with no entry, and an entry with no raise
    expect(notARuleOwnerProblems(wrong, { "create_project#1": "users", "other#1": "users" }))
      .toEqual([`create_project#2: the table its not-a-rule raise is about is not named: ${q60(y)}`, "other#1: names no not-a-rule raise"]);
    // two overloads of one name, each printed as its own routine: the count runs on, so the second overload's raise is #2 (M1)
    const overloads = fn("grant_god", x) + fn("grant_god", y);
    expect(notARuleOwnerProblems(overloads, { "grant_god#1": "users", "grant_god#2": "projects" }))
      .toEqual([`grant_god#2: core:record_missing, but projects is sdd's: ${q60(y)}`]);
    expect(notARuleOwnerProblems(overloads, { "grant_god#1": "users" })).toEqual([`grant_god#2: the table its not-a-rule raise is about is not named: ${q60(y)}`]);
    // a procedure is read too (L2)
    expect(notARuleOwnerProblems(fn("p", x).replace("FUNCTION", "PROCEDURE"), {})).toEqual([`p#1: the table its not-a-rule raise is about is not named: ${q60(x)}`]);
    // a code computed at run time, of any kind; module:%:off and god_run_operation's [%] are allowed (L3)
    const rt = "ERR_UNPROCESSABLE: [%:record_missing] x";
    expect(notARuleOwnerProblems(fn("f", rt), {})).toEqual([`f: a code computed at run time: [%:record_missing] in ${q60(rt)}`]);
    expect(notARuleOwnerProblems(fn("f", "ERR_FORBIDDEN: [%] %"), {})).toEqual([`f: a code computed at run time: [%] in ${q60("ERR_FORBIDDEN: [%] %")}`]);
    expect(notARuleOwnerProblems(fn("god_run_operation", "ERR_FORBIDDEN: [%] %") + fn("g", "ERR_FORBIDDEN: [module:%:off] x"), {})).toEqual([]);
  });
  it("every raise form is read or counted unread: any case and spacing, no level, an E'' string; using message is not read (review round 6, M1, L1, L2)", () => {
    const read = (src: string) => ({ texts: raiseTexts(src), count: raiseCount(src) });
    for (const src of ["raise exception 'A [core:x] b';", "RAISE EXCEPTION 'A [core:x] b';", "Raise Exception 'A [core:x] b';",
      "raise  exception  'A [core:x] b';", "raise exception\n    'A [core:x] b';", "raise 'A [core:x] b';", "raise exception E'A [core:x] b';"])
      expect(read(src), src).toEqual({ texts: ["A [core:x] b"], count: 1 });
    expect(read("raise exception E'it\\'s';")).toEqual({ texts: ["it's"], count: 1 });
    expect(read("raise exception 'it''s';")).toEqual({ texts: ["it's"], count: 1 });
    // not read, counted: the scan's counts differ and it fails
    expect(read("raise exception using message = 'A [core:x] b';")).toEqual({ texts: [], count: 1 });
    // neither read nor counted: the lower levels and a bare re-raise
    expect(read("raise notice 'n'; RAISE WARNING 'w'; raise info 'i'; raise log 'l'; raise debug 'd'; raise;")).toEqual({ texts: [], count: 0 });
    // a quoted routine name is read, a header with no name read fails (L1)
    expect(routines(`CREATE OR REPLACE FUNCTION public."Odd"(p uuid)\nAS $function$ begin raise 'x'; end $function$;\n`).map((r) => r.fn)).toEqual(["Odd"]);
    expect(() => routines("CREATE OR REPLACE FUNCTION public.(p uuid)\n")).toThrow(/a routine whose name is not read/);
    // the allowance is keyed on its raise's text: god_run_operation's [%] in another text is refused (L2)
    expect(runtimeCodes("god_run_operation", "ERR_FORBIDDEN: [%] % and more")).toEqual(["[%]"]);
    expect(runtimeCodes("god_run_operation", "ERR_FORBIDDEN: [%] %")).toEqual([]);
  });
  it("a code computed at run time in any position, an E'' numeric escape, an empty raise and an ASSERT are refused (review round 7)", () => {
    // M1: the whole message after the error filled at run time
    expect(runtimeCodes("f", "ERR_FORBIDDEN: %")).toEqual(["ERR_FORBIDDEN: %"]);
    const computed = `CREATE OR REPLACE FUNCTION public.f(p uuid)\nAS $function$ begin raise exception 'ERR_FORBIDDEN: %', '[core:undeclared_rule] x'; end $function$;\n`;
    expect(routines(computed).flatMap(({ fn, text }) => raiseTexts(text).flatMap((r) => runtimeCodes(fn, r)))).toEqual(["ERR_FORBIDDEN: %"]);
    // L1: a numeric escape in an E'' string is refused, not misread
    expect(() => raiseTexts("raise exception E'ERR_FORBIDDEN: \\x5Bcore:undeclared] x';")).toThrow(/numeric escape/);
    expect(() => raiseTexts("raise exception E'ERR_FORBIDDEN: \\133core:undeclared] x';")).toThrow(/numeric escape/);
    expect(() => raiseTexts("raise exception E'ERR_FORBIDDEN: \\u005Bcore:undeclared] x';")).toThrow(/numeric escape/);
    // L1: a code closed by ] whose [ a placeholder supplies
    expect(runtimeCodes("f", "ERR_FORBIDDEN: %core:undeclared] x")).toEqual(["ERR_FORBIDDEN: %", "%core:undeclared]"]);
    expect(runtimeCodes("f", "ERR_FORBIDDEN: refused, %core:undeclared] x")).toEqual(["%core:undeclared]"]);
    expect(runtimeCodes("f", "ERR_FORBIDDEN: [core:declared] x")).toEqual([]);
    // L2: a raise inside an EXECUTE string reads empty
    expect(raiseTexts("execute 'select 1; raise exception ''ERR_FORBIDDEN: [core:x] y'';'")).toContain("");
    // L3: an ASSERT at a line's start
    expect("begin\n  ASSERT p is not null, 'x';\nend").toMatch(/\bassert\b/i);
    expect("  if p is null then assert false, 'x'; end if;").toMatch(/\bassert\b/i);   // in line (review round 8, L4)
    expect("  -- reassert nothing\n  v_assertion := 1;").not.toMatch(/\bassert\b/i);
    // L2 (round 8): any colon and spacing before the placeholder, or a literal starting with it
    for (const t of ["ERR_FORBIDDEN:%", "ERR_FORBIDDEN:  %", "ERR_FORBIDDEN:\t%", "ERR_FORBIDDEN %", "%", "  % x"])
      expect(runtimeCodes("f", t), JSON.stringify(t)).toHaveLength(1);
    expect(runtimeCodes("f", "ERR_FORBIDDEN: refused for %")).toEqual([]);
    // L3 (round 8): a literal [ whose ] a placeholder supplies
    expect(runtimeCodes("f", "ERR_FORBIDDEN: [% x")).toEqual(["[%"]);
    expect(runtimeCodes("f", "ERR_FORBIDDEN: [core:% x")).toEqual(["[core:%"]);
    expect(runtimeCodes("f", "ERR_FORBIDDEN: [module:%:off] x")).toEqual([]);
    expect(runtimeCodes("god_run_operation", "ERR_FORBIDDEN: [%] %")).toEqual([]);
  });

});
