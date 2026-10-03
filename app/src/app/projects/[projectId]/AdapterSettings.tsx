"use client";
// Toolkit adapters for this project (T-ADAPT01-03; spec §9 REQ-ADP-02/04; AC-24; U-04). Off by default; the approver enables either,
// both or neither and declares the external-tool configuration; the server records its probe of the pinned contract against that
// declaration. Incompatible or unavailable adapters disable projections only — native work is unaffected.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { Panel } from "@/ui/Shell";
type Probe = { compatible: boolean; declaredVersion: string; supportedRange: string; reasons: string[]; adapterVersion: string | null } | null;
type Cfg = { adapter: string; enabled: boolean; generation: number; declared: { version?: string; commit?: string }; probe: Probe; by?: string; at?: string };
export type AdaptersView = { is_approver: boolean; adapters: Cfg[]; history: Array<{ adapter: string; generation: number; enabled: boolean; compatible: boolean | null; by: string; at: string }>;
  shipped: Array<{ name: string; adapterVersion: string; pins: { toolkit: string } }> };
const NAMES: Record<string, string> = { speckit: "Spec Kit", openspec: "OpenSpec" };

function Row({ projectId, c, isApprover, shipped }: { projectId: string; c: Cfg; isApprover: boolean; shipped?: AdaptersView["shipped"][number] }) {
  const router = useRouter(); const [version, setVersion] = useState(c.declared?.version ?? ""); const [msg, setMsg] = useState("");
  async function save(enabled: boolean) {
    const r = await api(`/api/v1/projects/${projectId}/adapters`, { adapter: c.adapter, enabled, declared: version ? { version } : {}, requestId: rid() });
    setMsg(r.ok ? `Saved as generation ${r.data.generation}${r.data.probe && !r.data.probe.compatible ? " — incompatible: projections stay disabled" : ""}.` : `Refused (${r.status}): ${r.data?.message ?? r.data?.error}`);
    if (r.ok) router.refresh();
  }
  return (
    <li style={{ marginBottom: ".5rem" }}>
      <strong>{NAMES[c.adapter] ?? c.adapter}</strong>: {c.enabled ? "enabled" : "off"}{c.generation ? <small> (generation {c.generation}{c.by ? `, by ${c.by}` : ""})</small> : <small> (never configured)</small>}
      {" "}<small>{shipped ? `this build: adapter ${shipped.adapterVersion}, pinned ${shipped.pins.toolkit}` : "not shipped in this build"}</small>
      {c.enabled && c.probe && !c.probe.compatible && <div role="alert" style={{ color: "#b45309" }}>Incompatible — {c.probe.reasons.join("; ")}. Supported: {c.probe.supportedRange}. Only projections are disabled.</div>}
      {c.enabled && c.probe?.compatible && <div><small>Compatible with the declared configuration ({c.probe.declaredVersion}); supported {c.probe.supportedRange}.</small></div>}
      {isApprover && <div>
        <input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="declared tool version" style={{ width: "12rem" }} />{" "}
        <button onClick={() => void save(true)}>{c.enabled ? "Save declaration (new generation)" : "Enable"}</button>{" "}
        {c.enabled && <button onClick={() => void save(false)}>Disable</button>}
        {msg && <span role="status"> {msg}</span>}</div>}
    </li>
  );
}

export function AdapterSettings({ projectId, view: v }: { projectId: string; view: AdaptersView }) {
  return (
    <Panel title="Toolkit adapters — optional exports, off by default; never authority (C-19)">
      <ul>{v.adapters.map((c) => <Row key={c.adapter} projectId={projectId} c={c} isApprover={v.is_approver} shipped={v.shipped.find((s) => s.name === c.adapter)} />)}</ul>
      {!v.is_approver && <p><small>Only the designated approver changes adapter settings.</small></p>}
      {v.history.length > 0 && <details><summary>Configuration history ({v.history.length})</summary><ul>{v.history.map((h, i) =>
        <li key={i}><small>{NAMES[h.adapter] ?? h.adapter} generation {h.generation}: {h.enabled ? "enabled" : "off"}{h.compatible === false ? " (incompatible)" : ""} — {h.by}, {new Date(h.at).toLocaleString()}</small></li>)}</ul></details>}
    </Panel>
  );
}
