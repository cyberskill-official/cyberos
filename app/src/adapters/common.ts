// Checks shared by every adapter's validateProjection: file integrity, safe unique paths, no front matter in Markdown,
// mapping and losses pointing at projected files. Adapter-specific structure checks live in each adapter.
import { file, type Diagnostics, type Projection, type RevisionInput } from "./types";

export const SAFE_PATH = /^[A-Za-z0-9._-][A-Za-z0-9._/-]*$/;
export function checkCommon(p: Projection, r: RevisionInput): { d: Diagnostics; paths: Set<string> } {
  const d: Diagnostics = []; const err = (code: string, message: string, f?: string) => d.push({ severity: "error", code, message, file: f });
  if (p.sourceSha256 !== r.contentSha256) err("source-mismatch", "projection was made from a different revision digest");
  const paths = new Set<string>();
  for (const f of p.files) {
    if (!SAFE_PATH.test(f.path) || f.path.split("/").some((s) => s === ".." || s === "")) err("unsafe-path", `unsafe path ${f.path}`, f.path);
    if (paths.has(f.path)) err("duplicate-path", `duplicate path ${f.path}`, f.path); paths.add(f.path);
    if (file(f.path, f.content).sha256 !== f.sha256 || Buffer.byteLength(f.content, "utf8") !== f.bytes) err("integrity", "content does not match its digest or size", f.path);
    if (f.path.endsWith(".md") && f.content.startsWith("---")) err("front-matter", "unexpected front matter", f.path);
  }
  for (const m of p.mapping) if (!paths.has(m.file)) err("mapping-file", `mapping names a file not in the projection: ${m.file}`);
  for (const l of p.loss.losses) if (l.preservedIn !== "CyberOS" && !paths.has(l.preservedIn)) err("loss-unpreserved", `loss ${l.field} names no projected sidecar`);
  return { d, paths };
}
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
export const pad = (n: number) => String(n).padStart(3, "0");
/** Canonical JSON (sorted keys) so sidecars and manifests are byte-stable. */
export function stableJson(v: unknown): string {
  const norm = (x: unknown): unknown => Array.isArray(x) ? x.map(norm)
    : x && typeof x === "object" ? Object.fromEntries(Object.keys(x as object).sort().map((k) => [k, norm((x as Record<string, unknown>)[k])])) : x;
  return JSON.stringify(norm(v), null, 2) + "\n";
}
/** Native criteria of a revision content as {id, text, check, extra}. */
export function criteriaOf(content: Record<string, unknown>) {
  return (Array.isArray(content.criteria) ? content.criteria : []).map((raw, i) => {
    const c = obj(raw);
    return { id: str(c.id) ?? `criterion[${i}]`, text: typeof c.text === "string" ? c.text : "", check: str(c.check),
      extra: Object.fromEntries(Object.entries(c).filter(([k]) => !["id", "text", "check"].includes(k))) };
  });
}
export function tasksOf(content: Record<string, unknown>) {
  return (Array.isArray(content.tasks) ? content.tasks : []).map((raw, i) => {
    const t = obj(raw); const id = str(t.id) ?? `task[${i}]`;
    return { id, desc: str(t.title) ?? str(t.text) ?? str(t.description) ?? (typeof raw === "string" ? raw : id),
      criteria: Array.isArray(t.criteria) ? t.criteria.filter((x): x is string => typeof x === "string") : [],
      extra: Object.fromEntries(Object.entries(t).filter(([k]) => !["id", "title", "text", "description", "criteria"].includes(k))) };
  });
}
/** Capability ids exactly as the capabilities view reads them (migration 0020 revision_capabilities). */
export function capabilitiesOf(content: Record<string, unknown>): string[] {
  const xs = Array.isArray(content.capabilities) ? content.capabilities : [];
  const ids = xs.map((x) => (typeof x === "string" ? x : str(obj(x).id))).filter((x): x is string => !!x && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(x));
  return Array.from(new Set(ids)).sort();
}

/** Declared-configuration keys the probes understand. Anything else is unknown: never silently accepted (AC-28 — fail safely). */
export const DECLARED_KEYS = ["toolkit", "version", "commit", "templateDigest", "formats"] as const;
export const unknownDeclared = (declared: object) => Object.keys(declared).filter((k) => !(DECLARED_KEYS as readonly string[]).includes(k)).sort();
