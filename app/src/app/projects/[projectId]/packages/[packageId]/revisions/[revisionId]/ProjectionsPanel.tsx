"use client";
// Toolkit projections of this revision (T-ADAPT01-01; spec §9; AC-25): exports only — never approval, scope or acceptance.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { Panel, sha } from "@/ui/Shell";
type Cfg = { adapter: string; enabled: boolean; generation: number; by?: string; at?: string; probe?: { compatible: boolean; reasons: string[]; supportedRange: string } | null };
type Proj = { id: string; adapter: string; adapter_version: string; template_digest: string; config_generation: number; manifest: { files: Array<{ path: string; sha256: string; bytes: number }> };
  manifest_sha256: string; loss: { losses: Array<{ field: string; reason: string }>; gaps: Array<{ file: string; section: string }> }; diagnostics: Array<{ severity: string; code: string; message: string }>;
  by: string; at: string; current_generation: boolean };
export type ProjectionsView = { adapters: Cfg[]; projections: Proj[] };
const NAMES: Record<string, string> = { speckit: "Spec Kit", openspec: "OpenSpec" };

export function ProjectionsPanel({ revisionId, status, view: v }: { revisionId: string; status: string; view: ProjectionsView }) {
  const router = useRouter(); const [msg, setMsg] = useState<string>(""); const [diag, setDiag] = useState<Proj["diagnostics"]>([]);
  const projectable = status === "approved" || status === "superseded";
  async function run(adapter: string) {
    setDiag([]);
    const r = await api(`/api/v1/revisions/${revisionId}/projections`, { adapter, requestId: rid() });
    if (!r.ok) { setMsg(`Refused (${r.status}): ${r.data?.message ?? r.data?.error}`); setDiag(r.data?.diagnostics ?? []); return; }
    setMsg(r.data.status === "unchanged" ? "Already projected for this revision and configuration — the existing projection stands." : `Published ${r.data.files} files (${r.data.losses} losses, ${r.data.gaps} gaps disclosed).`);
    router.refresh();
  }
  async function download(id: string) {
    const r = await api(`/api/v1/projections/${id}`);
    if (!r.ok) { setMsg(`Refused (${r.status})`); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }));
    a.download = `projection-${id}.json`; a.click(); URL.revokeObjectURL(a.href);
  }
  return (
    <Panel title="Toolkit projections — optional exports, never authority (C-19)">
      <p>{v.adapters.map((c) => <span key={c.adapter} style={{ marginRight: "1rem" }}>{NAMES[c.adapter] ?? c.adapter}: <strong>{c.enabled ? "enabled" : "off"}</strong>
        {c.generation ? <small> (configuration generation {c.generation})</small> : null}{" "}
        {c.enabled && c.probe && !c.probe.compatible ? <small style={{ color: "#b45309" }}>incompatible — {c.probe.reasons.join("; ")} (supported {c.probe.supportedRange}); projections disabled</small>
          : c.enabled && projectable && <button onClick={() => void run(c.adapter)}>Project this revision</button>}</span>)}</p>
      {!projectable && <p><small>Only an approved revision is projected.</small></p>}
      {v.projections.length === 0 ? <p>No projections of this revision.</p> : <ul>{v.projections.map((p) => <li key={p.id}>
        <strong>{NAMES[p.adapter] ?? p.adapter}</strong> {p.adapter_version} (template {sha(p.template_digest)}, generation {p.config_generation}{p.current_generation ? "" : " — configuration changed since"})
        {" "}by {p.by} at {new Date(p.at).toLocaleString()} · manifest {sha(p.manifest_sha256)} · {p.manifest.files.length} files{" "}
        <button onClick={() => void download(p.id)}>Download</button>
        <details><summary>{p.loss.losses.length} losses, {p.loss.gaps.length} gaps (kept in the sidecar)</summary><ul>
          {p.loss.losses.map((l, i) => <li key={i}><code>{l.field}</code> — {l.reason}</li>)}
          {p.loss.gaps.map((g, i) => <li key={`g${i}`}>gap: {g.file} › {g.section}</li>)}</ul></details></li>)}</ul>}
      {msg && <p role="status">{msg}</p>}
      {diag.length > 0 && <ul>{diag.map((d, i) => <li key={i}><strong>{d.severity}</strong> {d.code}: {d.message}</li>)}</ul>}
    </Panel>
  );
}
