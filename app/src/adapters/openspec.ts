// OpenSpec projection (T-ADAPT01-02; spec v0.3 §9 REQ-ADP-03/05, AC-25; baseline v0.2 §7 mapping table "Changed capability:
// ADDED/MODIFIED/REMOVED/RENAMED deltas — preserve full modifications and stable rename/delete mapping; ambiguous matches require
// reconciliation"; ADR-002; architecture §6). Research pin, not certified support: Fission-AI/OpenSpec v1.13.2 (db230978), schema
// `spec-driven` v1. One CyberOS revision = one OpenSpec change; its delta is computed against the revision it replaces
// (predecessor), with requirement names = native criterion ids so identity is stable across revisions. Nothing is invented:
// sections without native content are marked gaps; fields without an OpenSpec home stay verbatim in the sidecar.
import { capabilitiesOf, checkCommon, unknownDeclared, criteriaOf, obj, pad, stableJson, str, tasksOf } from "./common";
import { block, inline, slug } from "./markdown";
import {
  file, templateSetDigest, type Diagnostics, type ExternalToolConfig, type Gap, type IdMapEntry, type Loss, type ProbeResult,
  type ProjectedFile, type Projection, type ProjectOptions, type RevisionInput, type ToolkitAdapter,
} from "./types";

export const OPENSPEC_PIN = { commit: "db230978", version: "1.13.2", repo: "Fission-AI/OpenSpec", schema: "spec-driven" } as const;
/** SHA-256 of the pinned schema and templates at db230978 (read 2026-10-04 from the upstream repository). */
export const OPENSPEC_TEMPLATES: Record<string, string> = {
  "schemas/spec-driven/schema.yaml": "47566fc7bc28c3b00a36a8f619d1cf29335794c268a1c26967ab725208743f02",
  "schemas/spec-driven/templates/design.md": "6ccc87f5017fb190e69e8759dd4e20d5ac3320cc4dabf152708bf8f2aa5205f8",
  "schemas/spec-driven/templates/proposal.md": "7869a6a2aae2437faf8d65d5592b9119942c1380e45df97502a2c5969ba99705",
  "schemas/spec-driven/templates/spec.md": "1cccfb573f031c6352bed2a879b7035ff710bc909112fc23d10bdcfcdd8d4318",
  "schemas/spec-driven/templates/tasks.md": "fa67d99fb4a93b12d702f89ea83e1838219d1cad1c90a4192c402278001cd30e",
};
export const OPENSPEC_TEMPLATE_DIGEST = templateSetDigest(OPENSPEC_TEMPLATES);
export const OPENSPEC_ADAPTER_VERSION = "0.1.0";
const REQUIRED_FORMATS = ["proposal.md", "spec.md", "design.md", "tasks.md", ".openspec.yaml"];
const KNOWN = new Set(["spec_set", "policy_version", "adr_refs", "criteria", "plan", "tasks", "capabilities"]);
const kebab = (s: string) => slug(s).replace(/-+/g, "-");

export type DeltaOp = { op: "ADDED" | "MODIFIED" | "REMOVED" | "RENAMED"; name: string; from?: string };
type Crit = ReturnType<typeof criteriaOf>[number];
const same = (a: Crit, b: Crit) => a.text === b.text && a.check === b.check;

/** The requirement delta of `cur` against `base` (null = new capability: everything ADDED). Renames are taken only when unambiguous. */
export function computeDelta(cur: Crit[], base: Crit[] | null): { ops: DeltaOp[]; ambiguous: string[] } {
  if (!base) return { ops: cur.map((c) => ({ op: "ADDED" as const, name: c.id })), ambiguous: [] };
  const baseIds = new Map(base.map((c) => [c.id, c])); const curIds = new Map(cur.map((c) => [c.id, c]));
  const added = cur.filter((c) => !baseIds.has(c.id)); const removed = base.filter((c) => !curIds.has(c.id));
  const ops: DeltaOp[] = []; const ambiguous: string[] = []; const renamedFrom = new Set<string>(); const renamedTo = new Set<string>();
  for (const a of added) {
    const matches = removed.filter((r) => same(r, a));
    const rivals = added.filter((x) => matches.some((m) => same(m, x)));
    if (matches.length === 1 && rivals.length === 1) { ops.push({ op: "RENAMED", name: a.id, from: matches[0].id }); renamedFrom.add(matches[0].id); renamedTo.add(a.id); }
    else if (matches.length > 0) ambiguous.push(`${a.id} could be a rename of ${matches.map((m) => m.id).join(" or ")}`);
  }
  for (const c of cur) {
    const b = baseIds.get(c.id);
    if (!b && !renamedTo.has(c.id)) ops.push({ op: "ADDED", name: c.id });
    else if (b && !same(b, c)) ops.push({ op: "MODIFIED", name: c.id });
  }
  for (const r of removed) if (!renamedFrom.has(r.id)) ops.push({ op: "REMOVED", name: r.id });
  const order = { ADDED: 0, MODIFIED: 1, REMOVED: 2, RENAMED: 3 };
  ops.sort((x, y) => order[x.op] - order[y.op]);
  return { ops, ambiguous };
}

export const openspec: ToolkitAdapter = {
  describe: () => ({ name: "openspec", adapterVersion: OPENSPEC_ADAPTER_VERSION, supports: ["describe", "probe", "project", "validateProjection"],
    pins: { toolkit: `${OPENSPEC_PIN.repo}@${OPENSPEC_PIN.commit} (${OPENSPEC_PIN.version}, schema ${OPENSPEC_PIN.schema})`, templateDigest: OPENSPEC_TEMPLATE_DIGEST } }),

  probe(declared: ExternalToolConfig): ProbeResult {
    const reasons: string[] = []; const supportedRange = `=${OPENSPEC_PIN.version} (commit ${OPENSPEC_PIN.commit}, schema ${OPENSPEC_PIN.schema}; research pin, not certified support)`;
    const declaredVersion = [declared.version, declared.commit && `commit ${declared.commit}`].filter(Boolean).join(", ") || "undeclared";
    if (declared.toolkit && declared.toolkit !== "openspec") reasons.push(`declared toolkit ${declared.toolkit} is not OpenSpec`);
    const versionOk = declared.version === OPENSPEC_PIN.version || (declared.commit ?? "").startsWith(OPENSPEC_PIN.commit);
    const digestOk = declared.templateDigest === OPENSPEC_TEMPLATE_DIGEST;
    if (!versionOk && !digestOk) reasons.push(`declared ${declaredVersion} is outside the supported range ${supportedRange} and no matching template digest was declared`);
    if (declared.templateDigest && !digestOk) reasons.push("declared template digest differs from the pinned schema/template set");
    const missing = declared.formats ? REQUIRED_FORMATS.filter((f) => !declared.formats!.includes(f)) : [];
    if (missing.length) reasons.push(`declared configuration lacks required formats: ${missing.join(", ")}`);
    const unknown = unknownDeclared(declared);
    if (unknown.length) reasons.push(`unknown declared fields: ${unknown.join(", ")} — not understood by this adapter version, so not assumed compatible`);
    return { compatible: reasons.length === 0, declaredVersion, supportedRange, reasons };
  },

  project(r: RevisionInput, opts: ProjectOptions): Projection {
    const c = r.content; const spec = obj(c.spec_set); const plan = obj(c.plan);
    const title = str(spec.title) ?? r.packageTitle; const created = r.createdAt.slice(0, 10);
    const change = `${pad(r.packageOrdinal)}-${kebab(r.packageTitle)}-r${r.rev}`; const dir = `openspec/changes/${change}`;
    const sidecarPath = `${dir}/cyberos.sidecar.json`;
    const mapping: IdMapEntry[] = []; const losses: Loss[] = []; const gaps: Gap[] = []; const notes: string[] = [];
    const lose = (field: string, reason: string, value?: unknown) => losses.push({ field, reason, preservedIn: sidecarPath, value });
    const banner = `> CyberOS projection of package revision #${r.rev} (\`${r.contentSha256.slice(0, 12)}\`), ${inline(r.status)} in CyberOS. Read-only export: approvals, scope, authorization and acceptance are CyberOS records; sync or archive of this change does not change them.`;

    // Capability path: the one declared capability, else the package (criterion → capability assignment is not in the revision).
    const caps = capabilitiesOf(c); const pred = r.predecessor ?? null; const predCaps = pred ? capabilitiesOf(pred.content) : [];
    const capPath = caps.length === 1 ? kebab(caps[0]) : kebab(r.packageTitle);
    const predPath = pred ? (predCaps.length === 1 ? kebab(predCaps[0]) : kebab(r.packageTitle)) : null;
    if (caps.length > 1) notes.push(`${caps.length} capabilities declared; the revision does not assign criteria to them, so requirements are projected under the package capability \`${capPath}\``);
    const isNew = !pred || predPath !== capPath;
    if (pred && predPath !== capPath) notes.push(`capability path changed from \`${predPath}\` to \`${capPath}\`; projected as a new capability — reconcile in CyberOS, OpenSpec does not move capabilities`);
    mapping.push({ native: caps.length === 1 ? caps[0] : `package:${r.packageId}`, kind: "capability", projected: capPath, file: `${dir}/specs/${capPath}/spec.md` });

    // Requirements delta against the predecessor (stable names = native criterion ids)
    const cur = criteriaOf(c); const base = isNew ? null : criteriaOf(pred!.content);
    const { ops, ambiguous } = computeDelta(cur, base);
    for (const a of ambiguous) notes.push(`ambiguous rename: ${a}; projected as REMOVED + ADDED — reconcile in CyberOS`);
    const byId = new Map(cur.map((x) => [x.id, x]));
    const reqBlock = (x: Crit) => [`### Requirement: ${x.id}`, x.text ? block(x.text) : "_(no criterion text)_", "",
      "#### Scenario: Deciding check", `- **WHEN** ${x.check ? `the deciding check \`${inline(x.check).replace(/`/g, "'")}\` runs against the delivered version` : "no deciding check is declared in the revision"}`,
      `- **THEN** the criterion ${x.id} holds as stated above`, ""];
    const sections: Record<string, string[]> = { ADDED: [], MODIFIED: [], REMOVED: [], RENAMED: [] };
    for (const o of ops) {
      if (o.op === "ADDED" || o.op === "MODIFIED") { sections[o.op].push(...reqBlock(byId.get(o.name)!)); mapping.push({ native: o.name, kind: "criterion", projected: `${o.op} ${o.name}`, file: `${dir}/specs/${capPath}/spec.md` }); }
      if (o.op === "REMOVED") { sections.REMOVED.push(`### Requirement: ${o.name}`, `**Reason**: not present in CyberOS revision #${r.rev} (it was in revision #${pred!.rev})`, "**Migration**: not stated in the revision — see CyberOS", "");
        mapping.push({ native: o.name, kind: "removed", projected: `REMOVED ${o.name}`, file: `${dir}/specs/${capPath}/spec.md` }); }
      if (o.op === "RENAMED") { sections.RENAMED.push(`- FROM: \`### Requirement: ${o.from}\``, `- TO: \`### Requirement: ${o.name}\``, "");
        mapping.push({ native: o.name, kind: "criterion", projected: `RENAMED ${o.from} -> ${o.name}`, file: `${dir}/specs/${capPath}/spec.md` }); }
    }
    for (const x of cur) if (!ops.some((o) => o.name === x.id && o.op !== "REMOVED")) mapping.push({ native: x.id, kind: "criterion", projected: `UNCHANGED ${x.id}`, file: `${dir}/specs/${capPath}/spec.md` });
    for (const x of cur) if (Object.keys(x.extra).length) lose(`criteria.${x.id}`, "criterion fields with no OpenSpec equivalent", x.extra);
    const purpose = typeof spec.text === "string" ? spec.text.split(/\n\s*\n/)[0] : null;
    if (isNew && !purpose) gaps.push({ file: `${dir}/specs/${capPath}/spec.md`, section: "Purpose", reason: "no specification text in the revision" });
    const deltaMd = ["# Spec Delta", "", banner, "",
      ...(isNew ? ["## Purpose", "", purpose ? block(purpose) : "<!-- CyberOS gap: no specification text -->", ""] : []),
      ...(["ADDED", "MODIFIED", "REMOVED", "RENAMED"] as const).flatMap((s) => (sections[s].length ? [`## ${s} Requirements`, "", ...sections[s]] : []))].join("\n");
    const skipSpecs = ops.length === 0;
    if (skipSpecs) notes.push("no requirement changes against the predecessor; the change declares skip_specs");

    // proposal.md — Why/Impact have no native field (gaps); What Changes = the specification text verbatim
    gaps.push({ file: `${dir}/proposal.md`, section: "Why", reason: "no native rationale field; not invented" }, { file: `${dir}/proposal.md`, section: "Impact", reason: "no native field" });
    mapping.push({ native: str(spec.title) ?? "spec_set", kind: "specification", projected: "Proposal / What Changes", file: `${dir}/proposal.md` });
    const policy = str(c.policy_version);
    if (policy) mapping.push({ native: policy, kind: "policy", projected: "governing policy reference", file: `${dir}/proposal.md` });
    const specExtra = Object.fromEntries(Object.entries(spec).filter(([k]) => !["title", "text"].includes(k)));
    if (Object.keys(specExtra).length) lose("spec_set", "specification fields beyond title and text have no OpenSpec section", specExtra);
    const proposalMd = ["# Proposal", "", banner, "", `**CyberOS package**: ${inline(r.packageTitle)} — revision #${r.rev}${pred ? ` (replaces #${pred.rev})` : ""}`, "",
      "## Why", "", "<!-- CyberOS gap: no native rationale field -->", "",
      "## What Changes", "", spec.text === undefined ? "_(no specification text in the revision)_" : block(spec.text), "",
      "## Capabilities", "", "### New Capabilities", "", ...(isNew && !skipSpecs ? [`- \`${capPath}\`: ${inline(title)}`] : ["- (none)"]), "",
      "### Modified Capabilities", "", ...(!isNew && !skipSpecs ? [`- \`${capPath}\`: requirements changed in revision #${r.rev}`] : ["- (none)"]), "",
      ...(caps.length ? ["CyberOS capability ids declared by the revision: " + caps.map((x) => `\`${x}\``).join(", "), ""] : []),
      "## Impact", "", "<!-- CyberOS gap: no native impact field -->", "",
      "## Governing policy (CyberOS reference)", "", policy ? `- ${inline(policy)} — maintained in CyberOS; no OpenSpec project configuration is written` : "- (none declared)", ""].join("\n");
    gaps.push({ file: "openspec/config.yaml", section: "context", reason: "not written: a projection never overwrites the user's project configuration" });

    // design.md — Context = plan text; Decisions = ADR references; Goals/Non-Goals and Risks are gaps (no invented non-goals)
    const adrs = Array.isArray(c.adr_refs) ? c.adr_refs : [];
    adrs.forEach((a) => { const id = typeof a === "string" ? a : JSON.stringify(a); mapping.push({ native: id, kind: "adr", projected: id, file: `${dir}/design.md` }); });
    mapping.push({ native: "plan", kind: "plan", projected: "Design / Context", file: `${dir}/design.md` });
    const planText = typeof c.plan === "string" ? c.plan : plan.text;
    const planExtra = typeof c.plan === "string" ? {} : Object.fromEntries(Object.entries(plan).filter(([k]) => k !== "text"));
    if (Object.keys(planExtra).length) lose("plan", "plan fields beyond text have no OpenSpec section", planExtra);
    gaps.push({ file: `${dir}/design.md`, section: "Goals / Non-Goals", reason: "no native field; a non-goals field is never invented (baseline §7)" },
      { file: `${dir}/design.md`, section: "Risks / Trade-offs", reason: "no native field" });
    const designMd = ["# Design", "", banner, "", "## Context", "", planText === undefined ? "_(no plan text in the revision)_" : block(planText), "",
      "## Goals / Non-Goals", "", "<!-- CyberOS gap -->", "", "## Decisions", "", ...(adrs.length ? adrs.map((a) => `- ${inline(typeof a === "string" ? a : JSON.stringify(a))} (CyberOS ADR reference)`) : ["- (no ADR references)"]), "",
      "## Risks / Trade-offs", "", "<!-- CyberOS gap -->", ""].join("\n");

    // tasks.md — one group, numbered 1.n, boxes always unchecked
    const tasks = tasksOf(c);
    const taskLines = tasks.map((t, i) => {
      const n = `1.${i + 1}`; mapping.push({ native: t.id, kind: "task", projected: n, file: `${dir}/tasks.md` });
      if (Object.keys(t.extra).length) lose(`tasks.${t.id}`, "task fields with no OpenSpec equivalent", t.extra);
      return `- [ ] ${n} ${inline(t.desc)} (CyberOS ${inline(t.id)}${t.criteria.length ? `; criteria ${t.criteria.map(inline).join(", ")}` : ""})`;
    });
    const tasksMd = ["# Tasks", "", banner, "", "Checkboxes here are reports, not authorization; applying or archiving this change does not accept anything (CyberOS C-19).", "",
      "## 1. CyberOS bounded tasks", "", ...(taskLines.length ? taskLines : ["<!-- CyberOS gap: no tasks in the revision -->"]), ""].join("\n");

    for (const [k, v] of Object.entries(c)) if (!KNOWN.has(k)) lose(k, "no OpenSpec equivalent; kept verbatim", v);
    for (const k of ["decisions", "authorization", "acceptance"]) losses.push({ field: k, reason: "no faithful OpenSpec equivalent; archive is not acceptance (baseline §7)", preservedIn: "CyberOS" });
    const meta = [`schema: ${OPENSPEC_PIN.schema}`, `created: ${created}`, ...(skipSpecs ? ["skip_specs: true"] : []), ""].join("\n");
    const sidecar = stableJson({ schema: "cyberos-openspec-sidecar/1", source: { revision_id: r.revisionId, rev: r.rev, content_sha256: r.contentSha256, package_id: r.packageId, status: r.status,
        predecessor: pred ? { revision_id: pred.revisionId, rev: pred.rev, content_sha256: pred.contentSha256 } : null },
      adapter: { name: "openspec", version: OPENSPEC_ADAPTER_VERSION, pin: OPENSPEC_PIN, template_digest: OPENSPEC_TEMPLATE_DIGEST }, config_generation: opts.configGeneration,
      authority: "none — a projection is an export; CyberOS decisions are not represented as toolkit state", capability: capPath, delta: ops, reconciliation_needed: notes.filter((n) => /reconcile/.test(n)),
      notes, mapping, losses, gaps });
    const files: ProjectedFile[] = [file(`${dir}/.openspec.yaml`, meta), file(`${dir}/proposal.md`, proposalMd), file(`${dir}/design.md`, designMd), file(`${dir}/tasks.md`, tasksMd),
      ...(skipSpecs ? [] : [file(`${dir}/specs/${capPath}/spec.md`, deltaMd)]), file(sidecarPath, sidecar)];
    if (skipSpecs) for (const m of mapping) if (m.file.endsWith("/spec.md")) m.file = sidecarPath;
    return { adapter: "openspec", adapterVersion: OPENSPEC_ADAPTER_VERSION, templateDigest: OPENSPEC_TEMPLATE_DIGEST, namespace: "openspec", files, mapping,
      loss: { losses, gaps }, sourceSha256: r.contentSha256, configGeneration: opts.configGeneration };
  },

  validateProjection(p: Projection, r: RevisionInput): Diagnostics {
    const { d } = checkCommon(p, r); const err = (code: string, message: string, f?: string) => d.push({ severity: "error", code, message, file: f });
    const byFile = (suffix: string) => p.files.find((f) => f.path.endsWith(suffix));
    for (const req of ["/.openspec.yaml", "/proposal.md", "/design.md", "/tasks.md", "/cyberos.sidecar.json"]) if (!byFile(req)) err("missing-file", `required file ${req.slice(1)} missing`);
    const meta = byFile("/.openspec.yaml")?.content ?? "";
    if (!/^schema: spec-driven$/m.test(meta) || !/^created: \d{4}-\d{2}-\d{2}$/m.test(meta)) err("change-metadata", ".openspec.yaml lacks schema or created date", ".openspec.yaml");
    const sidecar = JSON.parse(byFile("/cyberos.sidecar.json")?.content ?? "{}") as { delta?: DeltaOp[] };
    const ops = sidecar.delta ?? []; const specFile = p.files.find((f) => /\/specs\/.+\/spec\.md$/.test(f.path));
    if (ops.length && !specFile) err("missing-delta", "requirement changes exist but no delta spec was projected");
    if (!ops.length && specFile) err("unexpected-delta", "a delta spec was projected for a change without requirement changes");
    if (!ops.length && !/^skip_specs: true$/m.test(meta)) err("change-metadata", "a change without deltas must declare skip_specs", ".openspec.yaml");
    if (specFile) {
      const text = specFile.content; const lines = text.split("\n");
      let section = "";
      const headers: Array<{ section: string; name: string }> = []; const renames: Array<{ from: string; to: string }> = []; let pendingFrom: string | null = null;
      lines.forEach((line) => {
        const s = line.match(/^##\s+(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements\s*$/i); if (s) { section = s[1].toUpperCase(); return; }
        if (/^##\s/.test(line)) { section = ""; return; }
        const h = line.match(/^###\s*Requirement:\s*(.+?)\s*$/i); if (h) headers.push({ section, name: h[1] });
        const f = line.match(/^\s*[-*+]?\s*FROM:\s*`?###\s*Requirement:\s*(.+?)`?\s*$/); if (f) pendingFrom = f[1];
        const t = line.match(/^\s*[-*+]?\s*TO:\s*`?###\s*Requirement:\s*(.+?)`?\s*$/); if (t) { if (pendingFrom) renames.push({ from: pendingFrom, to: t[1] }); else err("rename-unpaired", `TO without FROM: ${t[1]}`, specFile.path); pendingFrom = null; }
      });
      if (pendingFrom) err("rename-unpaired", `FROM without TO: ${pendingFrom}`, specFile.path);
      const want = ops.filter((o) => o.op !== "RENAMED").map((o) => `${o.op} ${o.name}`).sort();
      const got = headers.map((h) => `${h.section} ${h.name}`).sort();
      if (JSON.stringify(want) !== JSON.stringify(got)) err("delta-structure", "requirement headers differ from the computed delta (forged or missing)", specFile.path);
      const wantRen = ops.filter((o) => o.op === "RENAMED").map((o) => `${o.from}->${o.name}`).sort();
      if (JSON.stringify(renames.map((x) => `${x.from}->${x.to}`).sort()) !== JSON.stringify(wantRen)) err("rename-structure", "rename pairs differ from the computed delta", specFile.path);
      for (const h of headers.filter((x) => x.section === "ADDED" || x.section === "MODIFIED")) {
        const start = lines.findIndex((l) => l.trim() === `### Requirement: ${h.name}`); const next = lines.findIndex((l, i) => i > start && /^#{2,3}\s/.test(l));
        if (!lines.slice(start, next === -1 ? undefined : next).some((l) => /^####\s+Scenario:/.test(l))) err("scenario-missing", `requirement ${h.name} has no scenario`, specFile.path);
      }
    }
    const tasksMd = byFile("/tasks.md")?.content ?? "";
    const taskLines = Array.from(tasksMd.matchAll(/^\s*[-*+]\s*\[([^\]]*)\]\s*(\d+\.\d+)\b/gm));
    if (taskLines.some((m) => m[1].trim() !== "")) err("checked-task", "projected tasks are never checked", "tasks.md");
    const expTasks = p.mapping.filter((m) => m.kind === "task").map((m) => m.projected).sort();
    if (JSON.stringify(taskLines.map((m) => m[2]).sort()) !== JSON.stringify(expTasks)) err("task-structure", "task lines differ from the stable-ID mapping (forged or missing)", "tasks.md");
    const native = criteriaOf(r.content).map((x) => x.id);
    for (const id of native) {
      const n = p.mapping.filter((m) => m.kind === "criterion" && m.native === id).length;
      if (n !== 1) err("stable-id", `criterion ${id} is mapped ${n} times (expected once)`);
    }
    for (const id of tasksOf(r.content).map((t) => t.id)) if (p.mapping.filter((m) => m.kind === "task" && m.native === id).length !== 1) err("stable-id", `task ${id} is not mapped exactly once`);
    if (p.loss.losses.length || p.loss.gaps.length) d.push({ severity: "info", code: "losses", message: `${p.loss.losses.length} loss(es) and ${p.loss.gaps.length} gap(s) disclosed in the sidecar` });
    const sc = JSON.parse(byFile("/cyberos.sidecar.json")?.content ?? "{}") as { reconciliation_needed?: string[] };
    for (const n of sc.reconciliation_needed ?? []) d.push({ severity: "warning", code: "reconcile", message: n });
    return d;
  },
};
