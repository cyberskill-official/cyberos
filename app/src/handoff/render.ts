// Agent handoff package (T-AIPORT01-01; spec v0.3 §8 REQ-HND-01/02/03; AC-26; baseline v0.2 §8). Ordinary files plus a copyable
// checkpoint, readable by any agent or person without an SDK, MCP server or subscription. Optional Cursor and Claude Code wrappers
// only point at HANDOFF.md — they add no content of their own and are kept under wrappers/ so nothing overwrites an existing agent
// configuration without a reviewed merge. Native text is rendered as data (escaped); output is deterministic.
import { block, inline } from "@/adapters/markdown";
import { criteriaOf, stableJson, tasksOf } from "@/adapters/common";
import { file, type ProjectedFile } from "@/adapters/types";
import { RESULTS, RESULT_FILE, RESULT_SCHEMA, RESULT_SCHEMA_LINES, resultTemplate } from "./result";

export type HandoffSource = {
  revision: { id: string; rev: number; status: string; content: Record<string, unknown>; content_sha256: string; created_at: string };
  is_current: boolean; package: { id: string; title: string; project_id: string }; project: { id: string; name: string }; authorization: string;
  gate1: { decision_id: string; verdict: string; actor: string; decided_at: string; subject_sha256: string; override: unknown } | null;
  handoffs: Array<{ id: string; revision_id: string; task_ids: string[]; base_ref: string; patch_ref: string | null; from_agent: string | null; to_agent: string | null; by: string; at: string }>;
  submissions: Array<{ submission_id: string; delivery_id: string; delivery_title: string; version: number; revision_id: string; output_ref: string; tool_label: string | null; content_sha256: string; at: string; accepted: boolean }>;
  open_findings: Array<{ finding_id: string; code: string; severity: string; criterion_id: string | null; text: string; submission_id: string; version: number; delivery_title: string;
    accepted: boolean; is_latest: boolean }>;
  progress: Array<{ task_ref: string | null; status: string; note: string | null; by: string; at: string }>;
};
export type HandoffInput = { taskIds: string[]; baseRef: string; patchRef: string | null; fromAgent: string | null; toAgent: string | null; previousId: string | null; appOrigin?: string };

export function renderHandoff(src: HandoffSource, i: HandoffInput): { checkpoint: Record<string, unknown>; files: ProjectedFile[] } {
  const c = src.revision.content; const allTasks = tasksOf(c); const allCriteria = criteriaOf(c);
  const tasks = allTasks.filter((t) => i.taskIds.includes(t.id));
  const named = new Set(tasks.flatMap((t) => t.criteria));
  const checks = allCriteria.filter((x) => named.size === 0 || named.has(x.id));          // tasks name their criteria; none named → all
  const origin = (i.appOrigin ?? "").replace(/\/$/, "");
  const resultForm = `${origin}/projects/${src.project.id}/packages/${src.package.id}/deliveries/new`;
  const scopeTasks = new Set(i.taskIds);
  const progress = src.progress.filter((p) => !p.task_ref || scopeTasks.has(p.task_ref));
  const checkpoint = {
    schemaVersion: "1.0.0", kind: "handoff", project: src.project,
    approvedSource: { revision_id: src.revision.id, rev: src.revision.rev, content_sha256: src.revision.content_sha256, package_id: src.package.id, package_title: src.package.title,
      policy_version: typeof c.policy_version === "string" ? c.policy_version : null },
    gate1: src.gate1, baseRevision: i.baseRef, patchRef: i.patchRef, previousHandoff: i.previousId,
    agents: { from: i.fromAgent, to: i.toAgent, note: "labels only — never identity or authority" },
    boundedScope: { task_ids: i.taskIds, tasks: tasks.map((t) => ({ id: t.id, description: t.desc, criteria: t.criteria })) },
    requiredChecks: checks.map((x) => ({ criterion_id: x.id, text: x.text, check: x.check })),
    authorization: { state_at_handoff: src.authorization, verify: "ask CyberOS before continuing: package page → Handoffs → Verify (or GET /api/v1/handoffs/<this handoff id>/verify)" },
    attempts: { handoffs: src.handoffs, delivered_versions: src.submissions, progress },
    openFindings: src.open_findings,
    expectedReturn: { where: resultForm, fields: ["revision (this approvedSource: id and content_sha256)", "outputRef — the commit or artifact delivered", "outputSha256 (optional)",
      "toolLabel — the agent/tool used (not attribution)", "declarations — the accountable human contributor(s) and, separately, the human operator of each agent with the agent label",
      `evidence — one entry per required check: criterion_id, result (${RESULTS.map((r) => r.file).join("|")}), summary, attachments by sha256 — written by the agent to ${RESULT_FILE}, which the person imports into the result form`],
      criteria: checks.map((x) => x.id),
      resultFile: { name: RESULT_FILE, schema: RESULT_SCHEMA, template: resultTemplate({ packageId: src.package.id, revisionId: src.revision.id, revisionSha256: src.revision.content_sha256 }, checks.map((x) => x.id)) } },
    rules: ["This package grants nothing: approvals, scope, authorization and acceptance are CyberOS records (C-15, C-19).",
      "Work only within boundedScope; anything else is a proposal for a new revision (C-13).",
      "Verify the current authorization before continuing; a changed approved revision or a pause means stop and reconcile.",
      "Return results through the result form against the same stable ids; checking boxes or a green tool status accepts nothing.",
      "Proprietary chats, hidden reasoning, caches and hosted state are not part of this handoff and are never authoritative.",
      // the three working rules of REQ-HND-03 (T-PILOT01-12; DEC-543, DEC-546)
      "Make the smallest change that completes the tasks in scope, and use what the repository has before you add new code.",
      "Do not remove or weaken validation, authorization, security, protection against data loss, error handling or accessibility.",
      "In the result file give pass only for a check that you ran and saw pass, give not-run for a check that you did not run, and say in the summary what you ran and what you saw."],
  };
  const lines = [
    `# Handoff — ${inline(src.package.title)} (revision #${src.revision.rev})`, "",
    `Project: ${inline(src.project.name)} · approved revision \`${src.revision.content_sha256}\` · base \`${inline(i.baseRef).replace(/`/g, "'")}\`${i.patchRef ? ` · work so far \`${inline(i.patchRef).replace(/`/g, "'")}\`` : ""}`, "",
    "This folder is ordinary files. Any agent or person can continue from it; no SDK, MCP server or subscription is needed. `handoff.json` holds the same checkpoint in structured form.", "",
    "## Before you start", "",
    `1. Verify the authorization in CyberOS (state at handoff: **${inline(src.authorization)}**). If the approved revision changed or the package is paused, stop and reconcile.`,
    "2. Check out the base reference above and apply the work so far, if any.",
    "3. Work only on the tasks below. Anything else is a proposal for a new revision.", "",
    "## Tasks in scope", "", ...tasks.map((t) => `- ${inline(t.id)} — ${inline(t.desc)}${t.criteria.length ? ` (criteria ${t.criteria.map(inline).join(", ")})` : ""}`), "",
    "## Required checks (deciding evidence)", "", ...checks.map((x) => `- ${inline(x.id)}: ${inline(x.text)} — check: ${x.check ? inline(x.check) : "none declared"}`), "",
    "## Approval this work rests on", "", src.gate1 ? `Gate 1 ${inline(src.gate1.verdict)} by ${inline(src.gate1.actor)} at ${inline(src.gate1.decided_at)} on subject \`${src.gate1.subject_sha256}\` (decision ${src.gate1.decision_id}).` : "No Gate 1 decision found — do not proceed.", "",
    "## Attempts so far", "",
    ...(src.handoffs.length ? src.handoffs.map((h) => `- Handoff ${h.id} by ${inline(h.by)} at ${inline(h.at)}: tasks ${h.task_ids.map(inline).join(", ")}; base \`${inline(h.base_ref).replace(/`/g, "'")}\`${h.patch_ref ? `; work \`${inline(h.patch_ref).replace(/`/g, "'")}\`` : ""}${h.from_agent ? `; from ${inline(h.from_agent)}` : ""}${h.to_agent ? ` to ${inline(h.to_agent)}` : ""}`) : ["- No earlier handoff."]),
    ...src.submissions.map((s) => `- Delivered: ${inline(s.delivery_title)} v${s.version} — output \`${inline(s.output_ref).replace(/`/g, "'")}\`${s.tool_label ? ` via ${inline(s.tool_label)}` : ""}${s.accepted ? " — ACCEPTED at Gate 2" : " — not accepted"}${s.revision_id !== src.revision.id ? " (earlier revision)" : ""}`),
    ...progress.map((p) => `- Progress (${inline(p.status)})${p.task_ref ? ` ${inline(p.task_ref)}` : ""} by ${inline(p.by)}${p.note ? `: ${inline(p.note)}` : ""}`), "",
    "## Open findings", "", ...(src.open_findings.length ? src.open_findings.map((f) => `- ${f.code} [${f.severity}${f.criterion_id ? `, ${inline(f.criterion_id)}` : ""}] on ${inline(f.delivery_title)} v${f.version}${f.accepted ? " (accepted version)" : f.is_latest ? "" : " (earlier version)"}: ${inline(f.text)}`) : ["- None open."]), "",
    "## What to return", "", `Submit through the CyberOS result form: ${resultForm}`, "", ...checkpoint.expectedReturn.fields.map((x) => `- ${x}`), "",
    `## Result file (${RESULT_FILE})`, "",
    `When the work is done, write \`${RESULT_FILE}\` (schema ${RESULT_SCHEMA}) at the root of your working tree. The person imports it into the result form, checks every field, attaches any files it names and submits under their own account; the file submits nothing and gives you no credential.`, "",
    ...RESULT_SCHEMA_LINES, "", "Template for this handoff:", "", "```json", JSON.stringify(checkpoint.expectedReturn.resultFile.template, null, 2), "```", "",
    "## Rules", "", ...checkpoint.rules.map((r) => `- ${r}`), "",
    "## Specification (verbatim, for context)", "", block((c.spec_set as Record<string, unknown> | undefined)?.text ?? "(none)"), "",
  ];
  const handoffMd = lines.join("\n");
  const prompt = [`You are continuing work handed off from CyberOS. Read HANDOFF.md in this folder first and follow it exactly.`,
    `Approved revision ${src.revision.content_sha256} of "${src.package.title}"; tasks in scope: ${i.taskIds.join(", ")}; base ${i.baseRef}${i.patchRef ? `; work so far ${i.patchRef}` : ""}.`,
    `Before changing anything, confirm with the human that CyberOS still shows this revision as current and the package as active. Return results only through the CyberOS result form against these ids: when done, write ${RESULT_FILE} as HANDOFF.md describes, for the human to import.`].join("\n") + "\n";
  const cursorRule = ["---", "description: CyberOS handoff — read HANDOFF.md before working", "globs:", "alwaysApply: true", "---", "",
    "Read `HANDOFF.md` at the root of this handoff package before doing anything, and follow it. It is the only source of scope, checks and rules for this work; this rule adds nothing else.", ""].join("\n");
  const claudeMd = ["# CyberOS handoff", "", "Read `HANDOFF.md` in this folder before doing anything, and follow it. It is the only source of scope, checks and rules for this work; this file adds nothing else.", ""].join("\n");
  const wrappersReadme = ["# Optional wrappers", "", "Both point at the same `HANDOFF.md`. Copy one into your working tree only after reviewing it against any agent configuration you already have — never overwrite yours blindly.", "",
    "- Cursor: `cursor/.cursor/rules/cyberos-handoff.mdc` → `.cursor/rules/`", "- Claude Code: `claude-code/CLAUDE.md` → merge into your `CLAUDE.md`", ""].join("\n");
  const files: ProjectedFile[] = [
    file("HANDOFF.md", handoffMd), file("handoff.json", stableJson(checkpoint)), file("CHECKPOINT.txt", prompt),
    file("records/package_revision.json", stableJson({ id: src.revision.id, rev: src.revision.rev, content_sha256: src.revision.content_sha256, content: c })),
    file("records/open_findings.json", stableJson(src.open_findings)), file("records/attempts.json", stableJson(checkpoint.attempts)),
    file("wrappers/README.md", wrappersReadme), file("wrappers/cursor/.cursor/rules/cyberos-handoff.mdc", cursorRule), file("wrappers/claude-code/CLAUDE.md", claudeMd),
  ];
  return { checkpoint, files };
}
