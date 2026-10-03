"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { Panel } from "@/ui/Shell";
type Decl = { human_id: string; role: "contributor" | "operator"; agent_label: string };
type Ev = { criterion_id: string; result: "pass" | "fail" | "not_run"; summary: string; check_ref: string; object_sha256: string };
export function SubmitForm({ projectId, packageId, revisionId, revisionSha, criteria, members, actorId, delivery }: {
  projectId: string; packageId: string; revisionId: string; revisionSha: string; criteria: Array<{ id: string; text: string; check?: string }>;
  members: Array<{ user_id: string; email: string }>; actorId: string; delivery: { id: string; title: string; nextVersion: number } | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(""); const [outputRef, setOutputRef] = useState(""); const [outputSha, setOutputSha] = useState(""); const [tool, setTool] = useState(""); const [note, setNote] = useState("");
  const [decls, setDecls] = useState<Decl[]>([{ human_id: actorId, role: "contributor", agent_label: "" }]);
  const [ev, setEv] = useState<Ev[]>(criteria.map((c) => ({ criterion_id: c.id, result: "pass", summary: "", check_ref: c.check ?? "", object_sha256: "" })));
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [requestId] = useState(rid());
  const setD = (i: number, p: Partial<Decl>) => setDecls(decls.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const setE = (i: number, p: Partial<Ev>) => setEv(ev.map((e, j) => (j === i ? { ...e, ...p } : e)));
  async function submit() {
    setBusy(true); setMsg("");
    const r = await api(`/api/v1/packages/${packageId}/deliveries`, {
      deliveryId: delivery?.id ?? null, title: delivery ? null : title, revisionId, revisionSha256: revisionSha, outputRef, outputSha256: outputSha || null, toolLabel: tool || null, note: note || null,
      declarations: decls.map((d) => ({ human_id: d.human_id, role: d.role, agent_label: d.agent_label.trim() || null })),
      evidence: ev.filter((e) => e.summary.trim()).map((e) => ({ criterion_id: e.criterion_id, result: e.result, summary: e.summary, check_ref: e.check_ref || null, object_sha256: e.object_sha256 || null })),
      requestId });
    setBusy(false);
    if (!r.ok) { setMsg(`Not submitted (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); return; }
    router.push(`/projects/${projectId}/packages/${packageId}/deliveries/${r.data.delivery_id}`);
  }
  return (
    <>
      <Panel title="Delivered version">
        {!delivery && <p><label>Title <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: "50%" }} /></label></p>}
        {delivery && <p>Version {delivery.nextVersion} of “{delivery.title}”. Earlier versions stay as they were.</p>}
        <p><label>Delivered version (commit id or other exact reference) <input value={outputRef} onChange={(e) => setOutputRef(e.target.value)} style={{ width: "40%" }} /></label></p>
        <p><label>Output SHA-256 (optional) <input value={outputSha} onChange={(e) => setOutputSha(e.target.value)} style={{ width: "50%", fontFamily: "monospace" }} /></label></p>
        <p><label>Tool used (recorded, never attribution) <input value={tool} onChange={(e) => setTool(e.target.value)} /></label></p>
      </Panel>
      <Panel title="Who is accountable (U-06) — separate from you as submitter and from the tool">
        {decls.map((d, i) => (
          <p key={i}>
            <select value={d.human_id} onChange={(e) => setD(i, { human_id: e.target.value })}>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select>{" "}
            <select value={d.role} onChange={(e) => setD(i, { role: e.target.value as Decl["role"] })}><option value="contributor">contributor</option><option value="operator">operated an agent</option></select>{" "}
            <input value={d.agent_label} onChange={(e) => setD(i, { agent_label: e.target.value })} placeholder={d.role === "operator" ? "agent / model (required)" : "agent / model (optional)"} />{" "}
            <button onClick={() => setDecls(decls.filter((_, j) => j !== i))}>Remove</button>
          </p>
        ))}
        <p><button onClick={() => setDecls([...decls, { human_id: actorId, role: "operator", agent_label: "" }])}>Add declaration</button> <small>No contributor = unresolved attribution, which blocks acceptance.</small></p>
      </Panel>
      <Panel title="Evidence per criterion (your claim; the approver's assessment is separate)">
        <table><thead><tr><th>criterion</th><th>result</th><th>summary</th><th>check</th><th>attachment SHA-256 (bound to this project)</th></tr></thead><tbody>
          {ev.map((e, i) => (
            <tr key={e.criterion_id}>
              <td title={criteria[i]?.text}>{e.criterion_id}</td>
              <td><select value={e.result} onChange={(x) => setE(i, { result: x.target.value as Ev["result"] })}><option value="pass">pass</option><option value="fail">fail</option><option value="not_run">not run</option></select></td>
              <td><input value={e.summary} onChange={(x) => setE(i, { summary: x.target.value })} placeholder="what was observed" /></td>
              <td><input value={e.check_ref} onChange={(x) => setE(i, { check_ref: x.target.value })} /></td>
              <td><input value={e.object_sha256} onChange={(x) => setE(i, { object_sha256: x.target.value })} style={{ fontFamily: "monospace" }} /></td>
            </tr>))}
        </tbody></table>
        <p><small>Rows without a summary are not submitted; a criterion without evidence stays listed as a blocker.</small></p>
      </Panel>
      <Panel title="Note"><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} style={{ width: "100%" }} /></Panel>
      <p><button onClick={() => void submit()} disabled={busy || !outputRef.trim() || (!delivery && !title.trim())}>Submit (records only — does not accept)</button></p>
      {msg && <p role="status">{msg}</p>}
    </>
  );
}
