// The result file sdd-result.json, schema sdd-result/1 (T-PILOT01-05; REQ-J05-06; AC-51; DEC-154; plan section 11). The handoff
// tells the agent to write it; a person imports it into the result form, which fills its fields and submits nothing by itself.
// The agent holds no credential; declared contributors, operators and the submission stay the person's (C-09, D-011).
// RV9-01: the file's not-applicable is the database's not_run (evidence_items_result_check: pass, fail, not_run); the fields
// DEC-127 requires with an attachment (performer, observed_at, output SHA-256) are left for the person to fill.
export const RESULT_FILE = "sdd-result.json";
export const RESULT_SCHEMA = "sdd-result/1";

export type ResultIds = { packageId: string; revisionId: string; revisionSha256: string };
export type ResultFill = { outputRef: string; outputSha256: string; tool: string; runs: string[];
  evidence: Array<{ criterion_id: string; result: "pass" | "fail" | "not_run"; summary: string; attachments: Array<{ path: string; sha256: string }> }> };

/** The schema as the handoff states it to the agent. */
export const RESULT_SCHEMA_LINES = [
  `One JSON object, UTF-8, named \`${RESULT_FILE}\`. Unknown fields are refused.`,
  `- \`schema\`: "${RESULT_SCHEMA}"`,
  "- `package_id`, `revision_id`, `revision_sha256`: copied from this handoff (the template below has them)",
  "- `delivered_commit`: the commit or exact output reference delivered (printable ASCII)",
  "- `output_sha256` (optional): 64 hex characters",
  "- `tool`: the agent or tool label (never attribution)",
  "- `runs`: the run-manifest ids that produced this version (may be empty)",
  "- `evidence`: one entry per required check: `criterion_id`, `result` (pass, fail or not-applicable), `summary`, optional `attachments` as `[{\"path\", \"sha256\"}]` the person then attaches",
];

export function resultTemplate(ids: ResultIds, criteria: string[]) {
  return { schema: RESULT_SCHEMA, package_id: ids.packageId, revision_id: ids.revisionId, revision_sha256: ids.revisionSha256,
    delivered_commit: "<commit id>", tool: "<agent label>", runs: [],
    evidence: criteria.map((criterion_id) => ({ criterion_id, result: "pass", summary: "<what was observed>" })) };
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

/** Validate a result file against sdd-result/1 and the form's package, revision and criteria. Never submits anything. */
export function parseResultFile(raw: string, form: ResultIds & { criteria: string[] }): { ok: true; fill: ResultFill } | { ok: false; reason: string } {
  try {
    let f: unknown;
    try { f = JSON.parse(raw); } catch { throw new Refused("the file is not JSON"); }
    if (!isObj(f)) throw new Refused("the file must hold one JSON object");
    fields(f, ["schema", "package_id", "revision_id", "revision_sha256", "delivered_commit", "output_sha256", "tool", "runs", "evidence"], "");
    if (f.schema !== RESULT_SCHEMA) throw new Refused(`schema must be "${RESULT_SCHEMA}"`);
    if (f.package_id !== form.packageId) throw new Refused("the file is for another package");
    if (f.revision_id !== form.revisionId) throw new Refused("the file is for another revision");
    if (typeof f.revision_sha256 !== "string" || f.revision_sha256.toLowerCase() !== form.revisionSha256.toLowerCase())
      throw new Refused("revision_sha256 does not match this revision's content");
    const commit = text(f.delivered_commit, "delivered_commit", 500);
    if (!PRINTABLE.test(commit) || !commit.trim()) throw new Refused("delivered_commit must be printable ASCII and not empty");
    if (f.output_sha256 !== undefined && (typeof f.output_sha256 !== "string" || !HEX64.test(f.output_sha256))) throw new Refused("output_sha256 must be 64 hex characters");
    const tool = text(f.tool, "tool", 200);
    if (!Array.isArray(f.runs) || f.runs.some((r) => typeof r !== "string" || !UUID.test(r))) throw new Refused("runs must be a list of run-manifest ids");
    if (!Array.isArray(f.evidence)) throw new Refused("evidence must be a list");
    const seen = new Set<string>();
    const evidence = f.evidence.map((e, i): ResultFill["evidence"][number] => {
      if (!isObj(e)) throw new Refused(`evidence[${i}] must be an object`);
      fields(e, ["criterion_id", "result", "summary", "attachments"], ` in evidence[${i}]`);
      const id = text(e.criterion_id, `evidence[${i}].criterion_id`, 200);
      if (!form.criteria.includes(id)) throw new Refused(`evidence ${id} is not a criterion of this revision`);
      if (seen.has(id)) throw new Refused(`evidence names ${id} twice`); seen.add(id);
      if (e.result !== "pass" && e.result !== "fail" && e.result !== "not-applicable") throw new Refused(`evidence ${id}: result must be pass, fail or not-applicable`);
      const atts = e.attachments ?? [];
      if (!Array.isArray(atts)) throw new Refused(`evidence ${id}: attachments must be a list`);
      return { criterion_id: id, result: e.result === "not-applicable" ? "not_run" : e.result, summary: text(e.summary, `evidence ${id}: summary`),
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
