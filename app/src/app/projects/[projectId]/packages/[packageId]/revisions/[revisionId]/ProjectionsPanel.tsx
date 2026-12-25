"use client";
// Toolkit projections of this revision (T-ADAPT01-01; spec §9; AC-25): exports only — never approval, scope or acceptance.
import { useState } from "react";
import { api } from "@/ui/api";
import { readAnswer } from "@/ui/outcomes";
import { useAction } from "@/ui/announce";
import { Panel, sha } from "@/ui/Panel";
import { downloadZip } from "@/ui/zip";
import { refusal } from "@/ui/refusal";
import { adapterWords } from "@/ui/terms";
import { when } from "@/ui/ItemList";
type Cfg = { adapter: string; enabled: boolean; generation: number; by?: string; at?: string; probe?: { compatible: boolean; reasons: string[]; supportedRange: string } | null };
type Proj = { id: string; adapter: string; adapter_version: string; template_digest: string; config_generation: number; manifest: { files: Array<{ path: string; sha256: string; bytes: number }> };
  manifest_sha256: string; loss: { losses: Array<{ field: string; reason: string }>; gaps: Array<{ file: string; section: string }> }; diagnostics: Array<{ severity: string; code: string; message: string }>;
  by: string; at: string; current_generation: boolean };
export type ProjectionsView = { adapters: Cfg[]; projections: Proj[] };
const NAMES: Record<string, string> = { speckit: "Spec Kit", openspec: "OpenSpec" };

export function ProjectionsPanel({ revisionId, status, view: v }: { revisionId: string; status: string; view: ProjectionsView }) {
  const { guard, send, busy, region, s } = useAction(); const [diag, setDiag] = useState<Proj["diagnostics"]>([]);   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const projectable = status === "approved" || status === "superseded";
  const run = (adapter: string) => guard(async () => {
    s.begin(); setDiag([]);
    const r = await send({ url: `/api/v1/revisions/${revisionId}/projections`, body: { adapter } });
    if (!r.ok) { s.fail(refusal(r, "Not projected: ")); setDiag(r.data?.diagnostics ?? []); return; }
    s.say(r.data.status === "unchanged" ? "Already projected for this revision and configuration — the existing projection stands." : `Published ${r.data.files} files (${r.data.losses} losses, ${r.data.gaps} gaps disclosed).`, { refresh: true });
  });
  const download = (id: string) => guard(async () => {
    s.begin();
    const r = readAnswer(await api(`/api/v1/projections/${id}`));
    if (!r.ok) { s.fail(refusal(r, "Not downloaded: ")); return; }
    downloadZip(`projection-${id}`, r.data);   // the published files and manifest.json (REQ-HND-04)
    s.say(<>Downloaded projection-….zip. <details className="app-inline-block"><summary>file name</summary><code>projection-{id}.zip</code></details></>);
  });
  return (
    <Panel title="Toolkit export">
      <p>Optional exports for a coding toolkit; they never decide anything.</p>
      <p>{v.adapters.map((c) => <span key={c.adapter} className="app-gap-end">{NAMES[c.adapter] ?? c.adapter}: <strong>{c.enabled ? "enabled" : "off"}</strong>
        {c.generation ? <small> (settings version {c.generation})</small> : null}{" "}
        {c.enabled && c.probe && !c.probe.compatible ? <small className="app-warn">incompatible — {c.probe.reasons.map(adapterWords).join("; ")} (supported {c.probe.supportedRange}); projections disabled</small>
          : c.enabled && projectable && <button disabled={busy} onClick={() => void run(c.adapter)}>Project this revision</button>}</span>)}</p>
      {!projectable && <p><small>Only an approved revision is projected.</small></p>}
      {v.projections.length === 0 ? <p>No projections of this revision.</p> : <ul>{v.projections.map((p) => <li key={p.id}>
        <strong>{NAMES[p.adapter] ?? p.adapter}</strong> {p.adapter_version} (template {sha(p.template_digest)}, settings version {p.config_generation}{p.current_generation ? "" : " — settings changed since"})
        {" "}by {p.by} at {when(p.at)} · manifest {sha(p.manifest_sha256)} · {p.manifest.files.length} files{" "}
        <button disabled={busy} onClick={() => void download(p.id)}>Download</button>
        <details><summary>{p.loss.losses.length} losses, {p.loss.gaps.length} gaps (kept in the sidecar)</summary><ul>
          {p.loss.losses.map((l, i) => <li key={i}><code>{l.field}</code> — {l.reason}</li>)}
          {p.loss.gaps.map((g, i) => <li key={`g${i}`}>gap: {g.file} › {g.section}</li>)}</ul></details></li>)}</ul>}
      {region}
      {diag.length > 0 && <ul>{diag.map((d, i) => <li key={i}><strong>{d.severity}</strong> {d.code}: {adapterWords(d.message)}</li>)}</ul>}
    </Panel>
  );
}
