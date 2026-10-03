// Reading stored projection manifests across schema versions (T-ADAPT01-04; spec v0.3 §8 REQ-EXP-03 and §9 REQ-ADP-06; AC-28).
// A known schema is usable; an unknown or newer schema is readable but never compared, rewritten or migrated by this build (fail
// safe); unknown optional fields are kept as they are, so nothing is silently lost on a round trip.
export const KNOWN_PROJECTION_SCHEMAS = ["cyberos-projection/1"] as const;
const KNOWN_FIELDS = ["schema", "adapter", "adapter_version", "template_digest", "config_generation", "namespace", "source", "files", "losses", "gaps", "authority"];
export type ManifestRead = { usable: boolean; schema: string | null; reason?: string; files: Array<{ path: string; sha256: string; bytes: number }>; extra: Record<string, unknown> };

export function readProjectionManifest(m: unknown): ManifestRead {
  const o = m && typeof m === "object" && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
  const schema = typeof o.schema === "string" ? o.schema : null;
  const extra = Object.fromEntries(Object.entries(o).filter(([k]) => !KNOWN_FIELDS.includes(k)));
  const files = Array.isArray(o.files) ? (o.files as Array<{ path: string; sha256: string; bytes: number }>) : [];
  if (!schema || !(KNOWN_PROJECTION_SCHEMAS as readonly string[]).includes(schema))
    return { usable: false, schema, reason: `manifest schema ${schema ?? "(missing)"} is not one this build understands; read-only, not compared or migrated`, files, extra };
  return { usable: true, schema, files, extra };
}
