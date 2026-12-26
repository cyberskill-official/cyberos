// The state rule, clause 1 (DEC-248; REC-AUDIT-005 section 5, first class): a value set is declared once, and every other layer
// imports that declaration or is tested against it. The database declares its sets in check constraints, in override_rules()
// and in a function's own `not in (...)` list; the lists named in PINNED below are pinned to them here, so the two cannot drift
// apart unseen. Each list of src/domain/valueSets.ts is pinned here (state audit L-10).
// The snapshot is the generated current schema, kept current by the gate (npm run schema:check).
// To pin another set: export its list from the domain module that wraps the table and add one line to PINNED.
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROGRESS_STATUSES } from "@/domain/packages";
import { CLASSES, ELIG, KINDS } from "@/domain/source";
import { GATE1_OVERRIDE_RULES, GATE2_OVERRIDE_RULES, OVERRIDE_RULES } from "@/domain/god";
import { FAILURE_REASONS } from "@/domain/connector";
import { IN_FLIGHT_STATUSES, JOB_CLAIMANTS, JOB_STATUSES, REFUSAL_REASONS } from "@/domain/inference";
import { PROPOSAL_STATUSES } from "@/domain/discovery";
import { HANDOVER_REFUSALS, INSTALLATION_DECISION_METHODS } from "@/domain/membership";
import { KEY_EVENTS, KEY_REFUSALS, OWNER_KINDS, REMOVAL_CAUSES, SLOT_STATES, STORED_STATES } from "@/domain/keys";
import { REVIEWER_KINDS } from "@/domain/independentReviews";
import { ENTITLEMENT_SOURCES } from "@/domain/entitlement";
import { IDENTITY_PURPOSES } from "@/domain/agents";
import * as sets from "@/domain/valueSets";
import { RESULTS } from "@/handoff/result";
import { open, type Db } from "./db";

const snapshot = readFileSync(join(__dirname, "..", "supabase", "schema.snapshot.sql"), "utf8");
const quoted = (list: string) => [...list.matchAll(/'([^']*)'/g)].map((m) => m[1]);

/** The values of a set the schema declares: `<name>_check`, a `column = ANY (ARRAY[...])` constraint; `<name>()`, a function
 *  that selects one array literal; or `<function>/<parameter>`, that function's own `<parameter> not in (...)` list. */
function declared(name: string, text = snapshot): string[] {
  const check = name.endsWith("_check") && new RegExp(`CONSTRAINT ${name} CHECK \\(\\(\\w+ = ANY \\(ARRAY\\[([^\\]]+)\\]\\)\\)\\)`).exec(text);
  const fn = name.endsWith("()") && new RegExp(`FUNCTION public\\.${name.slice(0, -2)}\\(\\)[^$]*\\$function\\$\\s*select array\\[([^\\]]+)\\];`).exec(text);
  const param = /^(\w+)\/(\w+)$/.exec(name);
  const inFn = param && new RegExp(`CREATE OR REPLACE FUNCTION public\\.${param[1]}\\((?:(?!CREATE OR REPLACE FUNCTION)[\\s\\S])*?${param[2]} not in \\(([^)]+)\\)`).exec(text);
  const m = check || fn || inFn;
  if (!m) throw new Error(`the schema snapshot declares no value set named ${name}`);
  return quoted(m[1]);
}
/** What differs between the database's set and the app's list: nothing when they hold the same values. */
const drift = (name: string, list: readonly string[], text = snapshot) => {
  const db = declared(name, text);
  return { missingInApp: db.filter((v) => !list.includes(v)), unknownToDatabase: list.filter((v) => !db.includes(v)) };
};

const PINNED: Array<[string, readonly string[]]> = [
  ["progress_reports_status_check", PROGRESS_STATUSES],
  ["coverage_units_classification_check", CLASSES],
  ["coverage_units_eligibility_check", ELIG],
  ["run_manifests_kind_check", KINDS],
  ["override_rules()", OVERRIDE_RULES],
  ["connector_fail/p_reason", FAILURE_REASONS],
  ["inference_jobs_status_check", JOB_STATUSES],
  ["inference_jobs_refusal_reason_check", REFUSAL_REASONS],   // REQ-AI-13: the reasons a request is refused at creation, hand-out or result (0105)
  ["proposals_status_check", PROPOSAL_STATUSES],   // REQ-J02-07: discarded has its writer since 0106 (plan §14)
  ["installation_decisions_method_check", INSTALLATION_DECISION_METHODS],   // REQ-DIST-07, REQ-DIST-14: first-owner, handover (0110)
  ["provider_keys_state_check", STORED_STATES],   // REQ-KEY-07: a stored slot is saved or invalid; none and removed are no row (0113)
  ["provider_keys_owner_kind_check", OWNER_KINDS],   // REQ-KEY-05: the key source
  ["provider_key_events_owner_kind_check", OWNER_KINDS],
  ["provider_key_events_event_check", KEY_EVENTS],   // REQ-KEY-10
  ["provider_key_events_cause_check", REMOVAL_CAUSES],   // REQ-KEY-07: the causes of a removal
  ["inference_jobs_key_source_check", OWNER_KINDS],   // REQ-KEY-05: a request's key source (0117)
  ["independent_reviews_reviewer_kind_check", REVIEWER_KINDS],   // sm2 C-6: who made an independent review (0123)
  ["evidence_items_result_check", RESULTS.map((r) => r.stored)],   // DEC-546: the result of a check (T-PILOT01-11)
  // state audit L-10: the sets of src/domain/valueSets.ts, and two that their own module declares
  ["adapter_configs_adapter_check", sets.TOOLKIT_ADAPTERS], ["adapter_migrations_adapter_check", sets.TOOLKIT_ADAPTERS],
  ["adapter_migrations_step_check", sets.MIGRATION_STEPS], ["assumptions_status_check", sets.ASSUMPTION_STATUSES],
  ["authorizations_state_check", sets.AUTHORIZATION_STATES], ["context_selections_ref_type_check", sets.CONTEXT_REF_TYPES],
  ["contributions_kind_check", sets.CONTRIBUTION_KINDS], ["conversations_status_check", sets.CONVERSATION_STATUSES],
  ["device_attestations_runtime_check", sets.RUNTIMES], ["entitlement_files_source_check", ENTITLEMENT_SOURCES],
  ["exports_kind_check", sets.EXPORT_KINDS], ["findings_severity_check", sets.FINDING_SEVERITIES],
  ["finding_resolutions_status_check", sets.FINDING_RESOLUTIONS], ["lessons_status_check", sets.LESSON_STATUSES],
  ["overrides_subject_kind_check", sets.SUBJECT_KINDS], ["independent_reviews_subject_kind_check", sets.SUBJECT_KINDS],
  ["objects_mirror_status_check", sets.MIRROR_STATUSES], ["profiles_route_class_check", sets.ROUTE_CLASSES],
  ["proofs_verdict_check", sets.PROOF_VERDICTS], ["questions_source_check", sets.RECORD_SOURCES],
  ["assumptions_source_check", sets.RECORD_SOURCES], ["proposals_source_check", sets.RECORD_SOURCES],
  ["recovery_claims_status_check", sets.RECOVERY_CLAIM_STATUSES], ["recovery_imports_provenance_check", sets.RECOVERY_PROVENANCES],
  ["service_identities_purpose_check", IDENTITY_PURPOSES], ["submission_declarations_role_check", sets.DECLARATION_ROLES],
];

describe("a value set is declared once: the app's lists equal the database's (DEC-248 clause 1)", () => {
  it.each(PINNED)("%s", (name, list) => {
    expect(drift(name, list)).toEqual({ missingInApp: [], unknownToDatabase: [] });
  });
  it("each list of valueSets.ts is pinned, or is a part of a pinned list", () => {
    const pinned = new Set<unknown>(PINNED.map(([, l]) => l));
    const loose = Object.entries(sets).filter(([, v]) => Array.isArray(v) && !pinned.has(v)).map(([k]) => k);
    expect(loose.sort()).toEqual(["ASSUMPTION_SET_STATUSES", "EXPORT_REQUEST_KINDS", "FINDING_STATUSES"]);
  });
  it("a seeded drift is reported in both directions, and a set the schema does not declare is an error, not a pass", () => {
    expect(drift("progress_reports_status_check", ["not started", "in progress", "blocked", "done"]))
      .toEqual({ missingInApp: ["reported complete"], unknownToDatabase: ["done"] });
    expect(drift("override_rules()", ["C-10"]).missingInApp).toEqual(["C-11", "C-12", "C-26", "C-06-membership"]);
    expect(() => declared("progress_reports_state_check")).toThrow(/declares no value set/);
    expect(() => declared("no_such_rules()")).toThrow(/declares no value set/);
    expect(drift("connector_fail/p_reason", FAILURE_REASONS.filter((r) => r !== "assurance_unmet")).missingInApp).toEqual(["assurance_unmet"]);
    expect(() => declared("connector_fail/p_nothing")).toThrow(/declares no value set/);   // a parameter that function does not list
  });
});

// REQ-DIST-14 (AC-64; DEC-248 clause 4): every reason the handover can return has its sentence, and every sentence a reason. Read
// from the functions as the snapshot holds them: hand_over_org_admin's and move_org_admin's own refusals, and the identity checks'
// reasons (owner_identity_refusal's return values), which move_org_admin passes on.
describe("the handover's refusals equal the reasons its functions return (AC-64)", () => {
  const body = (fn: string, text = snapshot) => {
    const at = text.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
    if (at < 0) throw new Error(`the schema snapshot defines no function ${fn}`);
    return text.slice(at, text.indexOf("$function$;", at));
  };
  const reasons = (text = snapshot) => [...new Set([
    ...[...`${body("hand_over_org_admin", text)}${body("move_org_admin", text)}`.matchAll(/'cause', '([a-z-]+)'/g)].map((m) => m[1]),   // each refusal is a cause of god:not_owner (T-GOD02-04c)
    ...[...body("owner_identity_refusal", text).matchAll(/return '([a-z-]+)'/g)].map((m) => m[1]),
  ])].sort();
  it("HANDOVER_REFUSALS", () => {
    expect(reasons().length).toBeGreaterThan(5);
    expect(Object.keys(HANDOVER_REFUSALS).sort()).toEqual(reasons());
  });
  it("a seeded new reason is seen", () => {
    const seeded = snapshot.replace("'cause', 'self'", "'cause', 'self-again'");
    expect(reasons(seeded)).toContain("self-again");
    expect(reasons(seeded)).not.toEqual(Object.keys(HANDOVER_REFUSALS).sort());
  });
});

// REQ-J05-09 (AC-62, T-STATE01-06): the rules each gate honours are mirrored once in the domain module; here they are read from the
// gate functions as the database holds them (the literal each passes to gate_override_rule), so a change on either side fails.
describe("the rules each gate honours equal the list its gate function accepts (AC-62)", () => {
  let db: Db;
  beforeAll(async () => { db = await open(); });
  const honoured = (definition: string) => {
    const m = /gate_override_rule\([^;]*?array\[([^\]]+)\]/.exec(definition);
    if (!m) throw new Error("the function passes no rule list to gate_override_rule");
    return quoted(m[1]);
  };
  it.each([["gate1_approve", GATE1_OVERRIDE_RULES], ["gate2_accept", GATE2_OVERRIDE_RULES]] as const)("%s", async (fn, list) => {
    const defs = (await db.query<{ d: string }>(`select pg_get_functiondef(p.oid) as d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = $1`, [fn])).rows;
    expect(defs).toHaveLength(1);
    expect(honoured(defs[0].d)).toEqual([...list]);
    expect(list.every((r) => (OVERRIDE_RULES as readonly string[]).includes(r))).toBe(true);
  });
  it("a seeded difference is seen", () => {
    expect(honoured("v := gate_override_rule(p_override, 'revision', p_revision, v_sha, array['C-10', 'C-12']);")).not.toEqual([...GATE1_OVERRIDE_RULES]);
    expect(() => honoured("select 1;")).toThrow(/no rule list/);
  });
});

// sm2 C-6 (DEC-248 clause 1): lists that a database function states in its own body, not in a check constraint. Each is read from
// the function as the schema snapshot holds it, so a change on one side fails here.
describe("lists stated in a function's body equal the app's lists (sm2 C-6)", () => {
  const fnBody = (fn: string, text = snapshot) => {
    const at = text.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`);
    if (at < 0) throw new Error(`the schema snapshot defines no function ${fn}`);
    return text.slice(at, text.indexOf("$function$;", at));
  };
  const sorted = (xs: Iterable<string>) => [...new Set(xs)].sort();
  /** Every `status in (...)` list of the one-in-flight trigger: the statuses that count as in flight. */
  const inFlight = (text = snapshot) => [...fnBody("inference_jobs_one_in_flight", text).matchAll(/status in \(([^)]+)\)/g)].map((m) => quoted(m[1]));
  /** The values inference_job_view gives in held_by (v_holder) and waiting_for: who holds or will take a job. */
  const claimants = (text = snapshot) => {
    const b = fnBody("inference_job_view", text);
    const holder = /v_holder := ([\s\S]*?);/.exec(b), waiting = /'waiting_for', (case[\s\S]*?end end)/.exec(b);
    if (!holder || !waiting) throw new Error("inference_job_view sets no held_by or waiting_for of this form");
    return sorted([...`${holder[1]} ${waiting[1]}`.matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1]));
  };
  /** The states provider_key_slot answers: the stored states, and each literal 'state' it builds (none, removed). */
  const slotStates = (text = snapshot) =>
    sorted([...declared("provider_keys_state_check", text), ...[...fnBody("provider_key_slot", text).matchAll(/'state', '([a-z_]+)'/g)].map((m) => m[1])]);
  /** The refusal reasons the key actions' functions return, less the two core codes that keyAnswer answers in the raised form
   *  (core:not_admitted, core:not_owner; 0147, review round 1, M3). The key codes core:not_key_owner and core:member_keys_not_allowed
   *  stay: they are in KEY_REFUSALS (T-GOD02-04c, DEC-398). */
  const RAISED_FORM_CODES = ["core:not_admitted", "core:not_owner"];
  const KEY_ACTION_FUNCTIONS = ["save_provider_key", "remove_provider_key", "set_member_keys"];
  const keyReasons = (text = snapshot) => sorted(KEY_ACTION_FUNCTIONS.flatMap((f) => [...fnBody(f, text).matchAll(/'reason', '([a-z_:]+)'/g)].map((m) => m[1]))
    .filter((r) => !RAISED_FORM_CODES.includes(r)));
  /** The KEY_REFUSALS codes that no key action function answers (review round 1, L-e). keys.ts answers core:key_unavailable by itself
   *  when no key-encryption key is configured (REQ-KEY-07, ADR-010 point 2). key_invalid is not a key action's answer: the send's
   *  key read (decryptForSend) answers it for a slot in the stored state invalid, and a request ends refused with it
   *  (inference_jobs_refusal_reason_check). */
  const APP_SIDE_KEY_REFUSALS = ["core:key_unavailable"]; const SEND_SIDE_KEY_REFUSALS = ["key_invalid"];

  it("IN_FLIGHT_STATUSES equals each status list of inference_jobs_one_in_flight", () => {
    const lists = inFlight();
    expect(lists.length).toBeGreaterThan(0);
    for (const l of lists) expect(sorted(l)).toEqual(sorted(IN_FLIGHT_STATUSES));
  });
  it("JOB_CLAIMANTS equals the values of held_by and waiting_for in inference_job_view", () => {
    expect(claimants()).toEqual(sorted(JOB_CLAIMANTS));
  });
  it("SLOT_STATES equals the states provider_key_slot answers", () => {
    expect(slotStates()).toEqual(sorted(SLOT_STATES));
  });
  it("KEY_REFUSALS equals the key actions' own reasons, plus the code keys.ts answers by itself and the code of the send's key read", () => {
    expect(keyReasons().length).toBeGreaterThan(0);
    expect(keyReasons().every((r) => !APP_SIDE_KEY_REFUSALS.includes(r) && !SEND_SIDE_KEY_REFUSALS.includes(r))).toBe(true);
    expect(sorted([...keyReasons(), ...APP_SIDE_KEY_REFUSALS, ...SEND_SIDE_KEY_REFUSALS])).toEqual(sorted(KEY_REFUSALS));
    // key_invalid is a reason a refused request ends with, and the code the send's key read answers (KeyForSend)
    expect(snapshot).toMatch(/inference_jobs_refusal_reason_check CHECK \(\(refusal_reason = ANY \(ARRAY\[[^\]]*'key_invalid'::text/);
  });
  it("a seeded drift is seen by each reader, and a missing form is an error, not a pass", () => {
    expect(inFlight(snapshot.replace("status in ('queued', 'claimed') and exists", "status in ('queued', 'claimed', 'leased') and exists")).flat()).toContain("leased");
    expect(claimants(snapshot.replace("else 'server' end end;", "else 'robot' end end;"))).toContain("robot");
    expect(slotStates(snapshot.replace("jsonb_build_object('state', 'none')", "jsonb_build_object('state', 'empty')"))).toContain("empty");
    expect(keyReasons(snapshot.replace("'reason', 'core:not_key_owner');", "'reason', 'core:not_yours');"))).toContain("core:not_yours");
    expect(() => fnBody("no_such_function")).toThrow(/defines no function/);
    expect(() => claimants(snapshot.replace("v_holder := case", "v_owner := case"))).toThrow(/sets no held_by/);
  });
});
