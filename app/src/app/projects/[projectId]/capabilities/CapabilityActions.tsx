"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { refusal } from "@/ui/refusal";
type Opt = { id: string; label: string };
const refused = (r: ApiResult) => refusal(r, "Not recorded: ");

// The designated approver reconciles one exact overlap state; a stale view is refused, never substituted (AC-30).
export function ReconcileForm({ projectId, capabilityId, stateSha, candidates }: { projectId: string; capabilityId: string; stateSha: string; candidates: Opt[] }) {
  const router = useRouter(); const [pick, setPick] = useState(candidates[0]?.id ?? ""); const [rationale, setRationale] = useState(""); const [msg, setMsg] = useState<ReactNode>("");
  async function submit() {
    const r = await api(`/api/v1/projects/${projectId}/capabilities/${encodeURIComponent(capabilityId)}/reconciliations`,
      { stateSha256: stateSha, acceptedSubmissionId: candidates.length ? pick : null, rationale, requestId: rid() });
    if (r.status === 412) { setMsg("The capability changed since you loaded it. Nothing was recorded; reload and reconcile the current state."); return; }
    setMsg(r.ok ? `Reconciled (v${r.data.version}).` : refused(r)); if (r.ok) { setRationale(""); router.refresh(); }
  }
  return (
    <div><strong>Reconcile</strong> <small>(state {stateSha.slice(0, 12)}…)</small>{" "}
      {candidates.length > 0 ? <>current accepted capability: <select value={pick} onChange={(e) => setPick(e.target.value)}>{candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>{" "}</>
        : <small>nothing accepted yet — record how the intents relate. </small>}
      <input value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="how these changes relate (required)" style={{ width: "40%" }} />{" "}
      <button disabled={!rationale.trim()} onClick={() => void submit()}>Record reconciliation</button>
      {msg && <><br /><span role="status">{msg}</span></>}</div>
  );
}

// The release authority (S, a current member) records what was actually deployed; only accepted deliveries can be listed.
export function ReleaseForm({ projectId, accepted }: { projectId: string; accepted: Opt[] }) {
  const router = useRouter(); const [f, setF] = useState({ versionLabel: "", deployedRef: "", schemaVersion: "", configSha256: "", note: "" });
  const [sel, setSel] = useState<string[]>([]); const [msg, setMsg] = useState<ReactNode>("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit() {
    const r = await api(`/api/v1/projects/${projectId}/releases`, { ...f, note: f.note || null, submissionIds: sel, requestId: rid() });
    setMsg(r.ok ? `Release #${r.data.seq} recorded.` : refused(r)); if (r.ok) { setSel([]); setF({ versionLabel: "", deployedRef: "", schemaVersion: "", configSha256: "", note: "" }); router.refresh(); }
  }
  return (
    <div style={{ borderTop: "1px solid #e5e7eb", marginTop: ".5rem", paddingTop: ".5rem" }}>
      <p><strong>Record a deployed release</strong> <small>(you are the release authority; this records a fact, it does not deploy and accepts nothing)</small></p>
      <p><input value={f.versionLabel} onChange={set("versionLabel")} placeholder="version label" />{" "}
        <input value={f.deployedRef} onChange={set("deployedRef")} placeholder="deployment id / commit" />{" "}
        <input value={f.schemaVersion} onChange={set("schemaVersion")} placeholder="schema version (last migration)" />{" "}
        <input value={f.configSha256} onChange={set("configSha256")} placeholder="config snapshot sha256" style={{ width: "28%" }} /></p>
      {accepted.length > 0 && <fieldset><legend>Accepted deliveries included</legend>{accepted.map((a) => <label key={a.id} style={{ display: "block" }}>
        <input type="checkbox" checked={sel.includes(a.id)} onChange={(e) => setSel(e.target.checked ? [...sel, a.id] : sel.filter((x) => x !== a.id))} /> {a.label}</label>)}</fieldset>}
      <p><input value={f.note} onChange={set("note")} placeholder="note (optional)" style={{ width: "50%" }} />{" "}
        <button disabled={!f.versionLabel.trim() || !f.deployedRef.trim() || !f.schemaVersion.trim() || !/^[0-9a-f]{64}$/.test(f.configSha256)} onClick={() => void submit()}>Record release</button></p>
      {msg && <div role="status">{msg}</div>}
    </div>
  );
}
