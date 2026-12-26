"use client";
// Toolkit adapters for this project (T-ADAPT01-03; spec §9 REQ-ADP-02/04; AC-24; U-04). Off by default; the approver enables either,
// both or neither and declares the external-tool configuration; the server records its probe of the pinned contract against that
// declaration. Incompatible or unavailable adapters disable projections only — native work is unaffected.
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { pageStateMoved } from "@/ui/outcomes";
import { Panel, sha } from "@/ui/Panel";
import { when } from "@/ui/ItemList";
import { adapterWords } from "@/ui/terms";
import { migrationStepText } from "@/ui/storedWords";
type Probe = { compatible: boolean; declaredVersion: string; supportedRange: string; reasons: string[]; adapterVersion: string | null } | null;
type Cfg = { adapter: string; enabled: boolean; generation: number; declared: { version?: string; commit?: string }; probe: Probe; adapter_version: string | null; by?: string; at?: string };
type Migration = { id: string; adapter: string; step: string; from_version: string; to_version: string; report_sha256: string; report: { ok?: boolean; summary?: Record<string, number> }; by: string; at: string };
export type AdaptersView = { is_approver: boolean; adapters: Cfg[]; migrations: Migration[]; history: Array<{ adapter: string; generation: number; enabled: boolean; compatible: boolean | null; by: string; at: string }>;
  shipped: Array<{ name: string; adapterVersion: string; pins: { toolkit: string } }> };
const NAMES: Record<string, string> = { speckit: "Spec Kit", openspec: "OpenSpec" };

function Row({ projectId, c, isApprover, shipped, migrations }: { projectId: string; c: Cfg; isApprover: boolean; shipped: AdaptersView["shipped"]; migrations: Migration[] }) {
  // the declared version of the page as it is read again, until the person types another one
  const [typed, setVersion] = useState<string | null>(null); const version = typed ?? c.declared?.version ?? "";
  const { run, busy, region } = useAction({ refreshAfter: pageStateMoved });   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const save = (enabled: boolean) => run({ url: `/api/v1/projects/${projectId}/adapters`, key: `adapter:${c.adapter}`, stateful: true, body: { adapter: c.adapter, enabled, declared: version ? { version } : {} } },
    (r) => `${r.data.status === "unchanged" ? `Nothing changed: these settings are already settings version ${r.data.generation}` : `Saved as settings version ${r.data.generation}`}${r.data.probe && !r.data.probe.compatible ? " — incompatible: projections stay disabled" : ""}.`, { lead: "Not saved: " });
  const migrate = (action: "dry_run" | "apply" | "rollback", toVersion?: string, reportSha256?: string) =>
    run({ url: `/api/v1/projects/${projectId}/adapters/migrations`, key: `adapter-migration:${c.adapter}:${action}`, body: { action, adapter: c.adapter, toVersion, reportSha256 } },
      (r) => action === "dry_run" ? <>Dry-run {r.data.status === "failed" ? "FAILED — nothing changes" : "recorded"} (report {sha(String(r.data.report_sha256))}).</> : action === "apply" ? `Now pinned to ${r.data.to_version} (backup: settings version ${r.data.backup_generation}).` : `Rolled back to ${r.data.to_version}.`,
      { lead: "Not done: " });
  const pinned = shipped.find((s) => s.name === c.adapter && s.adapterVersion === c.adapter_version);
  const others = shipped.filter((s) => s.name === c.adapter && s.adapterVersion !== c.adapter_version);
  const last = migrations.find((m) => m.adapter === c.adapter);
  // what a rollback undoes: the newest applied or rolled-back row, the row rollbackMigration and the server read (a later
  // dry-run does not take the rollback away; REC-AUDIT-005 db-source-adapters-1#0)
  const lastApplied = migrations.find((m) => m.adapter === c.adapter && (m.step === "applied" || m.step === "rolled_back"));
  return (
    <li className="app-tight">
      <strong>{NAMES[c.adapter] ?? c.adapter}</strong>: {c.enabled ? "enabled" : "off"}{c.generation ? <small> (settings version {c.generation}{c.by ? `, by ${c.by}` : ""})</small> : <small> (never configured)</small>}
      {" "}<small>{c.adapter_version ? `pinned to adapter ${c.adapter_version}` : "no pin yet"}{c.adapter_version && (pinned ? ` (${pinned.pins.toolkit})` : " — not shipped in this build: projections unavailable, migrate")}</small>
      {c.enabled && c.probe && !c.probe.compatible && <div className="app-warn">Incompatible — {c.probe.reasons.map(adapterWords).join("; ")}. Supported: {c.probe.supportedRange}. Only projections are disabled.</div>}
      {c.enabled && c.probe?.compatible && <div><small>Compatible with the declared configuration ({c.probe.declaredVersion}); supported {c.probe.supportedRange}.</small></div>}
      {isApprover && <div>
        <input aria-label={`Declared ${NAMES[c.adapter] ?? c.adapter} version`} value={version} onChange={(e) => setVersion(e.target.value)} placeholder="declared tool version" className="app-w-sm" />{" "}
        <button disabled={busy} onClick={() => void save(true)}>{c.enabled ? "Save declaration" : `Enable ${NAMES[c.adapter] ?? c.adapter}`}</button>{" "}
        {c.enabled && <button disabled={busy} onClick={() => void save(false)}>Disable {NAMES[c.adapter] ?? c.adapter}</button>}
        {c.generation > 0 && others.map((o) => <button key={o.adapterVersion} disabled={busy} onClick={() => void migrate("dry_run", o.adapterVersion)}>Dry-run migration to {o.adapterVersion}</button>)}
        {last?.step === "dry_run" && last.from_version === c.adapter_version && <button disabled={busy} onClick={() => void migrate("apply", last.to_version, last.report_sha256)}>Apply dry-run to {last.to_version}</button>}
        {lastApplied?.step === "applied" && lastApplied.to_version === c.adapter_version && <button disabled={busy} onClick={() => void migrate("rollback")}>Roll back to {lastApplied.from_version}</button>}
        {region}</div>}
      {last && <div><small>Last migration step: {migrationStepText(last.step)} {last.from_version} → {last.to_version} by {last.by}{last.report?.summary ? ` — ${last.report.summary.revisions} revision(s), ${last.report.summary.changed_files} file change(s), ${last.report.summary.lost_ids} lost id(s), ${last.report.summary.dropped_fields} newly dropped field(s), ${last.report.summary.target_errors} error(s)` : ""}</small></div>}
    </li>
  );
}

export function AdapterSettings({ projectId, view: v }: { projectId: string; view: AdaptersView }) {
  return (
    <Panel title="Toolkit adapters">
      <p>Optional exports, off by default; they never decide anything.</p>
      <ul>{v.adapters.map((c) => <Row key={c.adapter} projectId={projectId} c={c} isApprover={v.is_approver} shipped={v.shipped} migrations={v.migrations ?? []} />)}</ul>
      {!v.is_approver && <p><small>Only the designated approver changes adapter settings.</small></p>}
      {v.history.length > 0 && <details><summary>Configuration history ({v.history.length})</summary><ul>{v.history.map((h, i) =>
        <li key={i}><small>{NAMES[h.adapter] ?? h.adapter} settings version {h.generation}: {h.enabled ? "enabled" : "off"}{h.compatible === false ? " (incompatible)" : ""} — {h.by}, {when(h.at)}</small></li>)}</ul></details>}
    </Panel>
  );
}
