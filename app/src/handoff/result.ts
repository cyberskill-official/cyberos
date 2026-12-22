// The result file sdd-result.json, schema sdd-result/2 (T-PILOT01-05, T-PILOT01-11; REQ-J05-06; AC-51; DEC-154, DEC-546; plan
// section 11). The handoff tells the agent to write it; a person imports it into the result form, which fills its fields and submits nothing by itself.
// The agent holds no credential; declared contributors, operators and the submission stay the person's (C-09, D-011).
// The fields DEC-127 requires with an attachment (performer, observed_at, output SHA-256) are left for the person to fill.
export const RESULT_FILE = "sdd-result.json";
export const RESULT_SCHEMA = "sdd-result/2";
/** The schema before DEC-546. Its not-applicable can also mean not run, so the import refuses a file of it. */
const RETIRED_SCHEMA = "sdd-result/1";

/** The four results of a check, declared once (DEC-248, DEC-546): the value in the file, the value in the database
 *  (evidence_items_result_check), the words on the screens and the meaning that the handoff gives. */
export const RESULTS = [
  { file: "pass", stored: "pass", words: "pass", meaning: "the check ran and passed" },
  { file: "fail", stored: "fail", words: "fail", meaning: "the check ran and failed" },
  { file: "not-run", stored: "not_run", words: "not run", meaning: "nobody ran the check" },
  { file: "not-applicable", stored: "not_applicable", words: "not applicable", meaning: "the agent states that the check does not apply to this work" },
] as const;
export type StoredResult = (typeof RESULTS)[number]["stored"];
/** The names of a list of values, for a sentence: "a, b, c or d". */
const either = (v: readonly string[]) => `${v.slice(0, -1).join(", ")} or ${v[v.length - 1]}`;
const FILE_RESULTS = RESULTS.map((r) => r.file);

/** The result of an evidence item in words. `schema` is evidence_items.result_schema: 2 on a row of today, 1 on a row stored
 *  before migration evidence_not_applicable. In a row that is not of schema 2, not_run can mean either value. */
export function resultWords(stored: string, schema: number | null | undefined): string {
  if (stored === "not_run" && schema !== 2) return "not run or not applicable (recorded before revision v0.36)";
  return RESULTS.find((r) => r.stored === stored)?.words ?? stored;
}

export type ResultIds = { packageId: string; revisionId: string; revisionSha256: string };
export type ResultFill = { outputRef: string; outputSha256: string; tool: string; runs: string[];
  evidence: Array<{ criterion_id: string; result: StoredResult; summary: string; attachments: Array<{ path: string; sha256: string }> }> };

/** The schema as the handoff states it to the agent. */
export const RESULT_SCHEMA_LINES = [
  `One JSON object, UTF-8, named \`${RESULT_FILE}\`. Unknown fields are refused.`,
  `- \`schema\`: "${RESULT_SCHEMA}"`,
  "- `package_id`, `revision_id`, `revision_sha256`: copied from this handoff (the template below has them)",
  "- `delivered_commit`: the commit or exact output reference delivered (printable ASCII)",
  "- `output_sha256` (optional): 64 hex characters",
  "- `tool`: the agent or tool label (never attribution)",
  "- `runs`: the run-manifest ids that produced this version (may be empty)",
  "- `evidence`: one entry per required check: `criterion_id`, `result`, `summary`, optional `attachments` as `[{\"path\", \"sha256\"}]` the person then attaches",
  ...RESULTS.map((r) => `  - \`result\` ${r.file}: ${r.meaning}`),
  "The template gives no result and holds slots in angle brackets. Give each check its result and fill each slot: the import refuses an entry with no result and a slot that is not filled.",
];

/** The slot texts of the template. The import refuses a field that still holds its slot. */
const SLOTS = { delivered_commit: "<commit id>", tool: "<agent label>", summary: "<what was observed>" } as const;

export function resultTemplate(ids: ResultIds, criteria: string[]) {
  return { schema: RESULT_SCHEMA, package_id: ids.packageId, revision_id: ids.revisionId, revision_sha256: ids.revisionSha256,
    delivered_commit: SLOTS.delivered_commit, tool: SLOTS.tool, runs: [],
    evidence: criteria.map((criterion_id) => ({ criterion_id, result: "", summary: SLOTS.summary })) };
}

const HEX64 = /^[0-9a-f]{64}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRINTABLE = /^[\x20-\x7e]+$/;   // DEC-139/140: printable ASCII and the plain space
class Refused extends Error {}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function fields(o: Record<string, unknown>, allowed: string[], where: string) {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) throw new Refused(`unknown field ${k}${where}`);
}
function text(v: unknown, name: string, max = 4000): string {
  if (typeof v !== "string" || v.length > max) throw new Refused(`${name} must be text up to ${max} characters`);
  return v;
}

/** Text that is not the slot text of the template (DEC-546). */
function filled(v: string, slot: string, name: string): string {
  if (v.trim() === slot) throw new Refused(`${name} is still the template text ${slot}`);
  return v;
}

/** Validate a result file against sdd-result/2 and the form's package, revision and criteria. Never submits anything. */
export function parseResultFile(raw: string, form: ResultIds & { criteria: string[] }): { ok: true; fill: ResultFill } | { ok: false; reason: string } {
  try {
    let f: unknown;
    try { f = JSON.parse(raw); } catch { throw new Refused("the file is not JSON"); }
    if (!isObj(f)) throw new Refused("the file must hold one JSON object");
    fields(f, ["schema", "package_id", "revision_id", "revision_sha256", "delivered_commit", "output_sha256", "tool", "runs", "evidence"], "");
    if (f.schema === RETIRED_SCHEMA) throw new Refused(`the schema ${RETIRED_SCHEMA} is retired; export the handoff again, or fill the form by hand`);
    if (f.schema !== RESULT_SCHEMA) throw new Refused(`schema must be "${RESULT_SCHEMA}"`);
    if (f.package_id !== form.packageId) throw new Refused("the file is for another package");
    if (f.revision_id !== form.revisionId) throw new Refused("the file is for another revision");
    if (typeof f.revision_sha256 !== "string" || f.revision_sha256.toLowerCase() !== form.revisionSha256.toLowerCase())
      throw new Refused("revision_sha256 does not match this revision's content");
    const commit = text(f.delivered_commit, "delivered_commit", 500);
    if (!PRINTABLE.test(commit) || !commit.trim()) throw new Refused("delivered_commit must be printable ASCII and not empty");
    filled(commit, SLOTS.delivered_commit, "delivered_commit");
    if (f.output_sha256 !== undefined && (typeof f.output_sha256 !== "string" || !HEX64.test(f.output_sha256))) throw new Refused("output_sha256 must be 64 hex characters");
    const tool = filled(text(f.tool, "tool", 200), SLOTS.tool, "tool");
    if (!Array.isArray(f.runs) || f.runs.some((r) => typeof r !== "string" || !UUID.test(r))) throw new Refused("runs must be a list of run-manifest ids");
    if (!Array.isArray(f.evidence)) throw new Refused("evidence must be a list");
    const seen = new Set<string>();
    const evidence = f.evidence.map((e, i): ResultFill["evidence"][number] => {
      if (!isObj(e)) throw new Refused(`evidence[${i}] must be an object`);
      fields(e, ["criterion_id", "result", "summary", "attachments"], ` in evidence[${i}]`);
      const id = text(e.criterion_id, `evidence[${i}].criterion_id`, 200);
      if (!form.criteria.includes(id)) throw new Refused(`evidence ${id} is not a criterion of this revision`);
      if (seen.has(id)) throw new Refused(`evidence names ${id} twice`); seen.add(id);
      if (e.result === undefined || e.result === null || e.result === "") throw new Refused(`evidence ${id} has no result; give ${either(FILE_RESULTS)}`);
      const result = RESULTS.find((r) => r.file === e.result);
      if (!result) throw new Refused(`evidence ${id}: result must be ${either(FILE_RESULTS)}`);
      const atts = e.attachments ?? [];
      if (!Array.isArray(atts)) throw new Refused(`evidence ${id}: attachments must be a list`);
      return { criterion_id: id, result: result.stored, summary: filled(text(e.summary, `evidence ${id}: summary`), SLOTS.summary, `evidence ${id}: summary`),
        attachments: atts.map((a, j) => {
          if (!isObj(a)) throw new Refused(`evidence ${id}: attachments[${j}] must be an object`);
          fields(a, ["path", "sha256"], ` in evidence ${id} attachments[${j}]`);
          if (typeof a.sha256 !== "string" || !HEX64.test(a.sha256)) throw new Refused(`evidence ${id}: attachment sha256 must be 64 hex characters`);
          return { path: text(a.path, `evidence ${id}: attachment path`, 500), sha256: a.sha256.toLowerCase() };
        }) };
    });
    return { ok: true, fill: { outputRef: commit, outputSha256: typeof f.output_sha256 === "string" ? f.output_sha256.toLowerCase() : "", tool,
      runs: (f.runs as string[]).map((r) => r.toLowerCase()), evidence } };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, reason: e.message };
    throw e;
  }
}
