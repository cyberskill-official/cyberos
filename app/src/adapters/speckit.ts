// Spec Kit projection (T-ADAPT01-01; spec v0.3 §9 REQ-ADP-03/05, AC-25; baseline v0.2 §7 mapping table; ADR-002; architecture §6).
// Research pin, not certified support: github/spec-kit commit 2c0a57ab (source 1.0.14.dev0). The projection follows that commit's
// template layout and headings; native content is rendered as data, stable native IDs stay visible next to the toolkit IDs, fields
// with no Spec Kit home are kept verbatim in a sidecar with a loss entry, and Spec Kit sections the revision has no content for are
// left as marked gaps — nothing is invented. Output is deterministic: the same revision and configuration give the same bytes.
import { block, escapeText, inline, slug } from "./markdown";
import {
  file, templateSetDigest, type Diagnostics, type ExternalToolConfig, type Gap, type IdMapEntry, type Loss, type ProbeResult,
  type ProjectedFile, type Projection, type ProjectOptions, type RevisionInput, type ToolkitAdapter,
} from "./types";

export const SPECKIT_PIN = { commit: "2c0a57ab", version: "1.0.14.dev0", repo: "github/spec-kit" } as const;
/** SHA-256 of the pinned templates at 2c0a57ab (read 2026-10-04 from the upstream repository). */
export const SPECKIT_TEMPLATES: Record<string, string> = {
  "templates/constitution-template.md": "ce7549540fa45543cca797a150201d868e64495fdff39dc38246fb17bd4024b3",
  "templates/plan-template.md": "dfba43da2b2a207ff8c177a0fba03af074fd45e261696b4b64172041fad2e992",
  "templates/spec-template.md": "3945437fc35cd30a5b2bf7beea680337c3516826d3efa5a6b92c4a7eca1ba28e",
  "templates/tasks-template.md": "1e448e9153462e8c5b5a55231a54c756d870a82950d4dd9425a2bf5b7008a0d9",
};
export const SPECKIT_TEMPLATE_DIGEST = templateSetDigest(SPECKIT_TEMPLATES);
export const SPECKIT_ADAPTER_VERSION = "0.1.0";
const REQUIRED_FORMATS = ["constitution.md", "spec.md", "plan.md", "tasks.md"];
const KNOWN = new Set(["spec_set", "policy_version", "adr_refs", "criteria", "plan", "tasks"]);

/** Canonical JSON (sorted keys) so sidecars and manifests are byte-stable. */
export function stableJson(v: unknown): string {
  const norm = (x: unknown): unknown => Array.isArray(x) ? x.map(norm)
    : x && typeof x === "object" ? Object.fromEntries(Object.keys(x as object).sort().map((k) => [k, norm((x as Record<string, unknown>)[k])])) : x;
  return JSON.stringify(norm(v), null, 2) + "\n";
}
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const pad = (n: number) => String(n).padStart(3, "0");

export const speckit: ToolkitAdapter = {
  describe: () => ({ name: "speckit", adapterVersion: SPECKIT_ADAPTER_VERSION, supports: ["describe", "probe", "project", "validateProjection"],
    pins: { toolkit: `${SPECKIT_PIN.repo}@${SPECKIT_PIN.commit} (${SPECKIT_PIN.version})`, templateDigest: SPECKIT_TEMPLATE_DIGEST } }),

  // Compatibility of this adapter's pinned contract with the project's DECLARED tool configuration. Nothing is executed or inspected
  // on a workstation; declared and supported are reported separately (baseline §7).
  probe(declared: ExternalToolConfig): ProbeResult {
    const reasons: string[] = []; const supportedRange = `=${SPECKIT_PIN.version} (commit ${SPECKIT_PIN.commit}; research pin, not certified support)`;
    const declaredVersion = [declared.version, declared.commit && `commit ${declared.commit}`].filter(Boolean).join(", ") || "undeclared";
    if (declared.toolkit && declared.toolkit !== "speckit") reasons.push(`declared toolkit ${declared.toolkit} is not Spec Kit`);
    const versionOk = declared.version === SPECKIT_PIN.version || (declared.commit ?? "").startsWith(SPECKIT_PIN.commit);
    const digestOk = declared.templateDigest === SPECKIT_TEMPLATE_DIGEST;
    if (!versionOk && !digestOk) reasons.push(`declared ${declaredVersion} is outside the supported range ${supportedRange} and no matching template digest was declared`);
    if (declared.templateDigest && !digestOk) reasons.push("declared template digest differs from the pinned template set");
    const missing = declared.formats ? REQUIRED_FORMATS.filter((f) => !declared.formats!.includes(f)) : [];
    if (missing.length) reasons.push(`declared configuration lacks required formats: ${missing.join(", ")}`);
    return { compatible: reasons.length === 0, declaredVersion, supportedRange, reasons };
  },

  project(r: RevisionInput, opts: ProjectOptions): Projection {
    const c = r.content; const spec = obj(c.spec_set); const plan = obj(c.plan);
    const title = str(spec.title) ?? r.packageTitle;
    const feature = `${pad(r.packageOrdinal)}-${slug(r.packageTitle)}`; const dir = `specs/${feature}`;
    const mapping: IdMapEntry[] = []; const losses: Loss[] = []; const gaps: Gap[] = [];
    const sidecarPath = `${dir}/cyberos.sidecar.json`;
    const lose = (field: string, reason: string, value?: unknown) => losses.push({ field, reason, preservedIn: sidecarPath, value });
    const banner = `> CyberOS projection of package revision #${r.rev} (\`${r.contentSha256.slice(0, 12)}\`), ${inline(r.status)} in CyberOS. Read-only export: approvals, scope, authorization and acceptance are CyberOS records; nothing here (checkboxes, appended tasks, converge output) changes them.`;

    // constitution.md — policy is referenced, never reproduced or invented (no native Spec Kit principles exist in the revision)
    const policy = str(c.policy_version);
    if (policy) mapping.push({ native: policy, kind: "policy", projected: "governing policy reference", file: ".specify/memory/constitution.md" });
    gaps.push({ file: ".specify/memory/constitution.md", section: "Core Principles", reason: "the revision references its governing policy by version; the policy text is not part of the revision" });
    const constitution = [`# ${inline(r.projectName)} Constitution`, "", banner, "",
      "## Governing policy (reference)", "", policy ? `- ${inline(policy)} — maintained in CyberOS` : "- (none declared in the revision)", "",
      "## Core Principles", "", "<!-- CyberOS gap: not represented in the revision; see cyberos.sidecar.json gaps -->", ""].join("\n");

    // spec.md — Success Criteria carry the native acceptance criteria with their stable IDs
    const criteria = Array.isArray(c.criteria) ? c.criteria : [];
    const scLines: string[] = [];
    criteria.forEach((raw, i) => {
      const cr = obj(raw); const id = str(cr.id) ?? `criterion[${i}]`; const sc = `SC-${pad(i + 1)}`;
      mapping.push({ native: id, kind: "criterion", projected: sc, file: `${dir}/spec.md` });
      const check = str(cr.check);
      scLines.push(`- **${sc}**: ${inline(str(cr.text) ?? "")} — CyberOS ${inline(id)}${check ? `; deciding check: ${inline(check)}` : "; deciding check: none declared"}`);
      const extra = Object.fromEntries(Object.entries(cr).filter(([k]) => !["id", "text", "check"].includes(k)));
      if (Object.keys(extra).length) lose(`criteria.${id}`, "criterion fields with no Spec Kit equivalent", extra);
    });
    mapping.push({ native: str(spec.title) ?? "spec_set", kind: "specification", projected: "Feature Specification", file: `${dir}/spec.md` });
    const specExtra = Object.fromEntries(Object.entries(spec).filter(([k]) => !["title", "text"].includes(k)));
    if (Object.keys(specExtra).length) lose("spec_set", "specification fields beyond title and text have no Spec Kit section", specExtra);
    for (const s of ["User Scenarios & Testing", "Functional Requirements", "Key Entities", "Assumptions"])
      gaps.push({ file: `${dir}/spec.md`, section: s, reason: "no native field in the revision; not invented" });
    const specMd = [`# Feature Specification: ${inline(title)}`, "", `**Feature Branch**: \`${feature}\``, "", `**Created**: ${r.createdAt.slice(0, 10)}`, "",
      `**Status**: ${inline(r.status)} in CyberOS (informational; authority stays in CyberOS)`, "", `**Input**: CyberOS package revision ${r.revisionId}`, "", banner, "",
      "## Specification (CyberOS, verbatim)", "", spec.text === undefined ? "_(no specification text in the revision)_" : block(spec.text), "",
      "## User Scenarios & Testing *(mandatory)*", "", "<!-- CyberOS gap: no native user stories; see cyberos.sidecar.json gaps -->", "",
      "## Requirements *(mandatory)*", "", "### Functional Requirements", "", "<!-- CyberOS gap: no native functional-requirement list; the specification text above is authoritative -->", "",
      "### Key Entities *(include if feature involves data)*", "", "<!-- CyberOS gap -->", "",
      "## Success Criteria *(mandatory)*", "", "### Measurable Outcomes", "", ...(scLines.length ? scLines : ["<!-- CyberOS gap: no criteria in the revision -->"]), "",
      "## Assumptions", "", "<!-- CyberOS gap -->", ""].join("\n");

    // plan.md — plan text, governing policy and ADR references
    const adrs = Array.isArray(c.adr_refs) ? c.adr_refs : [];
    adrs.forEach((a) => { const id = typeof a === "string" ? a : JSON.stringify(a); mapping.push({ native: id, kind: "adr", projected: id, file: `${dir}/plan.md` }); });
    mapping.push({ native: "plan", kind: "plan", projected: "Implementation Plan", file: `${dir}/plan.md` });
    const planExtra = Object.fromEntries(Object.entries(plan).filter(([k]) => k !== "text"));
    if (typeof c.plan === "string") { /* plain text plan */ } else if (Object.keys(planExtra).length) lose("plan", "plan fields beyond text have no Spec Kit section", planExtra);
    gaps.push({ file: `${dir}/plan.md`, section: "Technical Context", reason: "no native field in the revision; not invented" });
    const planText = typeof c.plan === "string" ? c.plan : plan.text;
    const planMd = [`# Implementation Plan: ${inline(title)}`, "", `**Branch**: \`${feature}\` | **Date**: ${r.createdAt.slice(0, 10)} | **Spec**: [spec.md](./spec.md)`, "",
      `**Input**: Feature specification from \`/${dir}/spec.md\``, "", banner, "",
      "## Summary", "", planText === undefined ? "_(no plan text in the revision)_" : block(planText), "",
      "## Technical Context", "", "<!-- CyberOS gap: no native technical-context fields -->", "",
      "## Constitution Check", "", policy ? `Governing policy: ${inline(policy)}. Gate 1 and Gate 2 are CyberOS decisions on exact subjects, not checklist items here.` : "No governing policy declared in the revision.", "",
      "## Architecture decisions (references)", "", ...(adrs.length ? adrs.map((a) => `- ${inline(typeof a === "string" ? a : JSON.stringify(a))}`) : ["- (none)"]), ""].join("\n");

    // tasks.md — bounded tasks with stable IDs; boxes always unchecked (status is never projected as authority)
    const tasks = Array.isArray(c.tasks) ? c.tasks : [];
    const taskLines = tasks.map((raw, i) => {
      const t = obj(raw); const id = str(t.id) ?? `task[${i}]`; const tid = `T${pad(i + 1)}`;
      mapping.push({ native: id, kind: "task", projected: tid, file: `${dir}/tasks.md` });
      const desc = str(t.title) ?? str(t.text) ?? str(t.description) ?? (typeof raw === "string" ? raw : id);
      const crit = Array.isArray(t.criteria) ? t.criteria.filter((x): x is string => typeof x === "string") : [];
      const extra = Object.fromEntries(Object.entries(t).filter(([k]) => !["id", "title", "text", "description", "criteria"].includes(k)));
      if (Object.keys(extra).length) lose(`tasks.${id}`, "task fields with no Spec Kit equivalent", extra);
      return `- [ ] ${tid} ${inline(desc)} (CyberOS ${inline(id)}${crit.length ? `; criteria ${crit.map(inline).join(", ")}` : ""})`;
    });
    const tasksMd = [`# Tasks: ${inline(title)}`, "", `**Input**: Design documents from \`/${dir}/\``, "", banner, "",
      "Checkboxes and newly appended tasks in this file are reports or proposals, not authorization (CyberOS C-19).", "",
      "## Tasks (CyberOS bounded tasks of this revision)", "", ...(taskLines.length ? taskLines : ["<!-- CyberOS gap: no tasks in the revision -->"]), ""].join("\n");

    // Everything else is kept verbatim in the sidecar with a loss entry (open inputs, attachments, capabilities, unknown fields).
    for (const [k, v] of Object.entries(c)) if (!KNOWN.has(k)) lose(k, "no Spec Kit equivalent; kept verbatim", v);
    for (const k of ["decisions", "authorization", "acceptance"]) losses.push({ field: k, reason: "no faithful Spec Kit equivalent; neutral CyberOS records only (baseline §7)", preservedIn: "CyberOS" });

    const sidecar = stableJson({ schema: "cyberos-speckit-sidecar/1", source: { revision_id: r.revisionId, rev: r.rev, content_sha256: r.contentSha256, package_id: r.packageId, status: r.status },
      adapter: { name: "speckit", version: SPECKIT_ADAPTER_VERSION, pin: SPECKIT_PIN, template_digest: SPECKIT_TEMPLATE_DIGEST }, config_generation: opts.configGeneration,
      authority: "none — a projection is an export; CyberOS decisions are not represented as toolkit state", mapping, losses, gaps });
    const files: ProjectedFile[] = [file(".specify/memory/constitution.md", constitution), file(`${dir}/spec.md`, specMd), file(`${dir}/plan.md`, planMd),
      file(`${dir}/tasks.md`, tasksMd), file(sidecarPath, sidecar)];
    return { adapter: "speckit", adapterVersion: SPECKIT_ADAPTER_VERSION, templateDigest: SPECKIT_TEMPLATE_DIGEST, namespace: "speckit", files, mapping,
      loss: { losses, gaps }, sourceSha256: r.contentSha256, configGeneration: opts.configGeneration };
  },

  // Attributed diagnostics: integrity, completeness of stable-ID mapping, and that native text forged no structure.
  validateProjection(p: Projection, r: RevisionInput): Diagnostics {
    const d: Diagnostics = []; const err = (code: string, message: string, f?: string) => d.push({ severity: "error", code, message, file: f });
    if (p.sourceSha256 !== r.contentSha256) err("source-mismatch", "projection was made from a different revision digest");
    const paths = new Set<string>();
    for (const f of p.files) {
      if (!/^[A-Za-z0-9._-][A-Za-z0-9._/-]*$/.test(f.path) || f.path.split("/").some((s) => s === ".." || s === "")) err("unsafe-path", `unsafe path ${f.path}`, f.path);
      if (paths.has(f.path)) err("duplicate-path", `duplicate path ${f.path}`, f.path); paths.add(f.path);
      if (file(f.path, f.content).sha256 !== f.sha256 || Buffer.byteLength(f.content, "utf8") !== f.bytes) err("integrity", "content does not match its digest or size", f.path);
      if (f.path.endsWith(".md") && f.content.startsWith("---")) err("front-matter", "unexpected front matter", f.path);
    }
    const byFile = (suffix: string) => p.files.find((f) => f.path.endsWith(suffix));
    for (const req of ["constitution.md", "spec.md", "plan.md", "tasks.md", "cyberos.sidecar.json"]) if (!byFile(req)) err("missing-file", `required file ${req} missing`);
    const expected = (kind: string) => p.mapping.filter((m) => m.kind === kind).map((m) => m.projected).sort();
    const tasksMd = byFile("tasks.md")?.content ?? ""; const specMd = byFile("spec.md")?.content ?? "";
    const taskIds = Array.from(tasksMd.matchAll(/^\s*[-*+]\s+\[([ xX])\]\s+(T\d+)\b/gm));
    if (taskIds.some((m) => m[1] !== " ")) err("checked-task", "projected tasks are never checked", "tasks.md");
    if (JSON.stringify(taskIds.map((m) => m[2]).sort()) !== JSON.stringify(expected("task"))) err("task-structure", "task lines differ from the stable-ID mapping (forged or missing)", "tasks.md");
    const scIds = Array.from(specMd.matchAll(/^\s*[-*+]\s+\*\*(SC-\d+)\*\*/gm)).map((m) => m[1]).sort();
    if (JSON.stringify(scIds) !== JSON.stringify(expected("criterion"))) err("criterion-structure", "success-criterion lines differ from the stable-ID mapping (forged or missing)", "spec.md");
    const nativeCriteria = (Array.isArray(r.content.criteria) ? r.content.criteria : []).map((x, i) => str(obj(x).id) ?? `criterion[${i}]`);
    const nativeTasks = (Array.isArray(r.content.tasks) ? r.content.tasks : []).map((x, i) => str(obj(x).id) ?? `task[${i}]`);
    for (const [kind, ids] of [["criterion", nativeCriteria], ["task", nativeTasks]] as const) {
      for (const id of ids) {
        const n = p.mapping.filter((m) => m.kind === kind && m.native === id).length;
        if (n !== 1) err("stable-id", `${kind} ${id} is mapped ${n} times (expected once)`);
      }
      if (new Set(ids).size !== ids.length) d.push({ severity: "warning", code: "duplicate-native-id", message: `duplicate native ${kind} ids in the revision` });
    }
    for (const id of nativeTasks) if (id.startsWith("task[")) d.push({ severity: "warning", code: "no-native-id", message: `${id} has no native id; mapped by position` });
    for (const m of p.mapping) if (!paths.has(m.file)) err("mapping-file", `mapping names a file not in the projection: ${m.file}`);
    for (const l of p.loss.losses) if (l.preservedIn !== "CyberOS" && !paths.has(l.preservedIn)) err("loss-unpreserved", `loss ${l.field} names no projected sidecar`);
    if (p.loss.losses.length || p.loss.gaps.length) d.push({ severity: "info", code: "losses", message: `${p.loss.losses.length} loss(es) and ${p.loss.gaps.length} gap(s) disclosed in the sidecar` });
    return d;
  },
};

export { escapeText };
