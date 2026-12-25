"use client";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import { selectedDraft } from "@/ui/outcomes";
import { sha } from "@/ui/Panel";
import { PRIMARY } from "@/ui/primary";
type Opt = { id: string; label: string };
const LEAD = { lead: "Not recorded: ", ended: ENDED_TEXT_KEPT };

// The designated approver reconciles one exact overlap state; a stale view is refused, never substituted (AC-30).
export function ReconcileForm({ projectId, capabilityId, stateSha, candidates, primary = false }: { projectId: string; capabilityId: string; stateSha: string; candidates: Opt[]; primary?: boolean }) {
  const [picked, setPick] = useState(candidates[0]?.id ?? ""); const pick = selectedDraft(picked, candidates); const [rationale, setRationale] = useState("");
  const { run, busy, region } = useAction(LEAD);   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const submit = () => run({ url: `/api/v1/projects/${projectId}/capabilities/${encodeURIComponent(capabilityId)}/reconciliations`, key: `reconciliation:${capabilityId}`,
    body: { stateSha256: stateSha, acceptedSubmissionId: candidates.length ? pick : null, rationale } }, (r) => `Reconciled (v${r.data.version}).`,
  { onOk: () => setRationale(""), fail: (r) => (r.status === 412 ? "The capability changed since you loaded it. Nothing was recorded; reload and reconcile the current state." : null) });
  return (
    <div><strong>Reconcile</strong> <small>state</small> {sha(stateSha)}{" "}
      {candidates.length > 0 ? <>current accepted capability: <select aria-label="Current accepted capability" value={pick} onChange={(e) => setPick(e.target.value)}>{candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>{" "}</>
        : <small>nothing accepted yet — record how the intents relate. </small>}
      <input aria-label="How these changes relate" value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="how these changes relate (required)" className="app-w-md" />{" "}
      <button disabled={busy || !rationale.trim()} {...(primary ? PRIMARY : {})} onClick={() => void submit()}>Record reconciliation</button>
      {region}</div>
  );
}

// The release authority (S, a current member) records what was actually deployed; only accepted deliveries can be listed.
export function ReleaseForm({ projectId, accepted, primary = false }: { projectId: string; accepted: Opt[]; primary?: boolean }) {
  const [f, setF] = useState({ versionLabel: "", deployedRef: "", schemaVersion: "", configSha256: "", note: "" });
  const [sel, setSel] = useState<string[]>([]); const { run, busy, region } = useAction(LEAD);   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = () => run({ url: `/api/v1/projects/${projectId}/releases`, key: "release-create", body: { ...f, note: f.note || null, submissionIds: sel } }, (r) => `Release #${r.data.seq} recorded.`,
    { onOk: () => { setSel([]); setF({ versionLabel: "", deployedRef: "", schemaVersion: "", configSha256: "", note: "" }); } });
  return (
    <div className="app-divided">
      <p><strong>Record a deployed release</strong> <small>As the organization owner you record it: a fact, which deploys nothing and accepts nothing.</small></p>
      <p><input aria-label="Version label" value={f.versionLabel} onChange={set("versionLabel")} placeholder="version label" />{" "}
        <input aria-label="Deployment id or commit" value={f.deployedRef} onChange={set("deployedRef")} placeholder="deployment id / commit" />{" "}
        <input aria-label="Schema version (last migration)" value={f.schemaVersion} onChange={set("schemaVersion")} placeholder="schema version (last migration)" />{" "}
        <input aria-label="Config snapshot SHA-256" value={f.configSha256} onChange={set("configSha256")} placeholder="config snapshot sha256" className="app-w-sm" /></p>
      {accepted.length > 0 && <fieldset><legend>Accepted deliveries included</legend>{accepted.map((a) => <label key={a.id} className="app-block">
        <input type="checkbox" checked={sel.includes(a.id)} onChange={(e) => setSel(e.target.checked ? [...sel, a.id] : sel.filter((x) => x !== a.id))} /> {a.label}</label>)}</fieldset>}
      <p><input aria-label="Note (optional)" value={f.note} onChange={set("note")} placeholder="note (optional)" className="app-w-md" />{" "}
        <button disabled={busy || !f.versionLabel.trim() || !f.deployedRef.trim() || !f.schemaVersion.trim() || !/^[0-9a-f]{64}$/.test(f.configSha256)} {...(primary ? PRIMARY : {})} onClick={() => void submit()}>Record release</button></p>
      {region}
    </div>
  );
}
