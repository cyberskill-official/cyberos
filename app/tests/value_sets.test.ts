// The state rule, clause 1 (DEC-248; REC-AUDIT-005 section 5, first class): a value set is declared once, and every other layer
// imports that declaration or is tested against it. The database declares its sets in check constraints (and the override rules
// in override_rules()); each list the app exports for the same set is pinned to it here, so the two cannot drift apart unseen.
// The snapshot is the generated current schema, kept current by the gate (npm run schema:check).
// To pin another set: export its list from the domain module that wraps the table and add one line to PINNED.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROGRESS_STATUSES } from "@/domain/packages";
import { CLASSES, ELIG, KINDS } from "@/domain/source";
import { OVERRIDE_RULES } from "@/domain/god";

const snapshot = readFileSync(join(__dirname, "..", "supabase", "schema.snapshot.sql"), "utf8");
const quoted = (list: string) => [...list.matchAll(/'([^']*)'/g)].map((m) => m[1]);

/** The values of a set the schema declares: `<name>_check`, a `column = ANY (ARRAY[...])` constraint, or `<name>()`, a function
 *  that selects one array literal. */
export function declared(name: string, text = snapshot): string[] {
  const check = name.endsWith("_check") && new RegExp(`CONSTRAINT ${name} CHECK \\(\\(\\w+ = ANY \\(ARRAY\\[([^\\]]+)\\]\\)\\)\\)`).exec(text);
  const fn = name.endsWith("()") && new RegExp(`FUNCTION public\\.${name.slice(0, -2)}\\(\\)[^$]*\\$function\\$\\s*select array\\[([^\\]]+)\\];`).exec(text);
  const m = check || fn;
  if (!m) throw new Error(`the schema snapshot declares no value set named ${name}`);
  return quoted(m[1]);
}
/** What differs between the database's set and the app's list: nothing when they hold the same values. */
export const drift = (name: string, list: readonly string[], text = snapshot) => {
  const db = declared(name, text);
  return { missingInApp: db.filter((v) => !list.includes(v)), unknownToDatabase: list.filter((v) => !db.includes(v)) };
};

const PINNED: Array<[string, readonly string[]]> = [
  ["progress_reports_status_check", PROGRESS_STATUSES],
  ["coverage_units_classification_check", CLASSES],
  ["coverage_units_eligibility_check", ELIG],
  ["run_manifests_kind_check", KINDS],
  ["override_rules()", OVERRIDE_RULES],
];

describe("a value set is declared once: the app's lists equal the database's (DEC-248 clause 1)", () => {
  it.each(PINNED)("%s", (name, list) => {
    expect(drift(name, list)).toEqual({ missingInApp: [], unknownToDatabase: [] });
  });
  it("a seeded drift is reported in both directions, and a set the schema does not declare is an error, not a pass", () => {
    expect(drift("progress_reports_status_check", ["not started", "in progress", "blocked", "done"]))
      .toEqual({ missingInApp: ["reported complete"], unknownToDatabase: ["done"] });
    expect(drift("override_rules()", ["C-10"]).missingInApp).toEqual(["C-11", "C-12", "C-26", "C-06-membership"]);
    expect(() => declared("progress_reports_state_check")).toThrow(/declares no value set/);
    expect(() => declared("no_such_rules()")).toThrow(/declares no value set/);
  });
});
