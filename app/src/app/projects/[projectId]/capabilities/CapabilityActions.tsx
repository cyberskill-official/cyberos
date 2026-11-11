"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import { selectedDraft } from "@/ui/outcomes";
type Opt = { id: string; label: string };
const refused = (r: ApiResult) => refusal(r, "Not recorded: ");

// The designated approver reconciles one exact overlap state; a stale view is refused, never substituted (AC-30).
export function ReconcileForm({ projectId, capabilityId, stateSha, candidates }: { projectId: string; capabilityId: string; stateSha: string; candidates: Opt[] }) {
  const router = useRouter(); const [picked, setPick] = useState(candidates[0]?.id ?? ""); const pick = selectedDraft(picked, candidates); const [rationale, setRationale] = useState(""); const s = useActionStatus(router);
  async function submit() {
    s.begin();
    const r = await api(`/api/v1/projects/${projectId}/capabilities/${encodeURIComponent(capabilityId)}/reconciliations`,
      { stateSha256: stateSha, acceptedSubmissionId: candidates.length ? pick : null, rationale, requestId: rid() });
    if (r.status === 412) { s.fail("The capability changed since you loaded it. Nothing was recorded; reload and reconcile the current state."); return; }
    if (r.ok) { setRationale(""); s.say(`Reconciled (v${r.data.version}).`, { refresh: true }); } else s.fail(refused(r));
  }
  return (
    <div><strong>Reconcile</strong> <small>(state {stateSha.slice(0, 12)}…)</small>{" "}
      {candidates.length > 0 ? <>current accepted capability: <select aria-label="Current accepted capability" value={pick} onChange={(e) => setPick(e.target.value)}>{candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>{" "}</>
        : <small>nothing accepted yet — record how the intents relate. </small>}
      <input aria-label="How these changes relate" value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="how these changes relate (required)" className="app-w-md" />{" "}
      <button disabled={!rationale.trim()} onClick={() => void submit()}>Record reconciliation</button>
      {s.region}</div>
  );
}

// The release authority (S, a current member) records what was actually deployed; only accepted deliveries can be listed.
export function ReleaseForm({ projectId, accepted }: { projectId: string; accepted: Opt[] }) {
  const router = useRouter(); const [f, setF] = useState({ versionLabel: "", deployedRef: "", schemaVersion: "", configSha256: "", note: "" });
  const [sel, setSel] = useState<string[]>([]); const s = useActionStatus(router);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit() {
    s.begin();
    const r = await api(`/api/v1/projects/${projectId}/releases`, { ...f, note: f.note || null, submissionIds: sel, requestId: rid() });
    if (r.ok) { setSel([]); setF({ versionLabel: "", deployedRef: "", schemaVersion: "", configSha256: "", note: "" }); s.say(`Release #${r.data.seq} recorded.`, { refresh: true }); } else s.fail(refused(r));
  }
  return (
    <div className="app-divided">
      <p><strong>Record a deployed release</strong> <small>(you are the release authority; this records a fact, it does not deploy and accepts nothing)</small></p>
      <p><input aria-label="Version label" value={f.versionLabel} onChange={set("versionLabel")} placeholder="version label" />{" "}
        <input aria-label="Deployment id or commit" value={f.deployedRef} onChange={set("deployedRef")} placeholder="deployment id / commit" />{" "}
        <input aria-label="Schema version (last migration)" value={f.schemaVersion} onChange={set("schemaVersion")} placeholder="schema version (last migration)" />{" "}
        <input aria-label="Config snapshot SHA-256" value={f.configSha256} onChange={set("configSha256")} placeholder="config snapshot sha256" className="app-w-sm" /></p>
      {accepted.length > 0 && <fieldset><legend>Accepted deliveries included</legend>{accepted.map((a) => <label key={a.id} className="app-block">
        <input type="checkbox" checked={sel.includes(a.id)} onChange={(e) => setSel(e.target.checked ? [...sel, a.id] : sel.filter((x) => x !== a.id))} /> {a.label}</label>)}</fieldset>}
      <p><input aria-label="Note (optional)" value={f.note} onChange={set("note")} placeholder="note (optional)" className="app-w-md" />{" "}
        <button disabled={!f.versionLabel.trim() || !f.deployedRef.trim() || !f.schemaVersion.trim() || !/^[0-9a-f]{64}$/.test(f.configSha256)} onClick={() => void submit()}>Record release</button></p>
      {s.region}
    </div>
  );
}
