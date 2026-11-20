// What an export contains (spec section 13 row 8; REQ-J04-02, AC-23; REC-AUDIT-004 F-060): kind, scope, completeness, each missing
// object and external-only reference, and the warning that copies cannot be recalled. Shown next to the export controls (warning)
// and after an export (summary of its manifest). No live role of its own: the export control's region announces the export
// (T-QUAL01-06, one region per message), and the manifest is read on demand.
import type { ReactNode } from "react";
export const EXPORT_WARNING = "An exported copy leaves this system: it cannot be recalled or revoked once downloaded or shared.";

export type ExportManifest = {
  kind: string; project?: { id: string; name: string }; export?: { scope?: unknown };
  attachments: Array<{ sha256: string; present: boolean }>;
  completeness: { complete: boolean; missing: string[]; externalOnly: string[] };
};

const scopeText = (s: unknown): string =>
  s && typeof s === "object" ? Object.entries(s as Record<string, unknown>).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join("; ") || "whole project" : "whole project";
// identifiers and fingerprints stay in the markup, folded (REQ-UI-05 (4), AC-70)
const folded = (label: string, body: ReactNode) => <details className="app-inline-block"><summary>{label}</summary>{body}</details>;

export function ExportSummary({ manifest: m, exportId }: { manifest: ExportManifest; exportId: string }) {
  const present = m.attachments.filter((a) => a.present).length; const absent = m.attachments.length - present;
  return (
    <div className="cs-card app-flat app-box">
      <div><strong>Exported {m.kind}</strong> {folded("export record", <code>{exportId}</code>)}{m.project ? ` from ${m.project.name}` : ""}.
        {" "}Scope: {scopeText(m.export?.scope) === "whole project" ? "whole project" : folded("as listed in the manifest", <code>{scopeText(m.export?.scope)}</code>)}.</div>
      <p>Complete: <strong>{m.completeness.complete ? "yes" : "no"}</strong>. Attachments: {present} present, {absent} missing.</p>
      {m.completeness.missing.length === 0 ? <p>Missing objects: none.</p>
        : <details><summary>Missing objects: {m.completeness.missing.length} (listed in the manifest, bytes not included)</summary><ul>{m.completeness.missing.map((x) => <li key={x}><code>{x}</code></li>)}</ul></details>}
      {m.completeness.externalOnly.length > 0 && <><p>Held only outside this system:</p><ul>{m.completeness.externalOnly.map((x) => <li key={x}><code>{x}</code></li>)}</ul></>}
      <p><small>{EXPORT_WARNING}</small></p>
    </div>
  );
}
