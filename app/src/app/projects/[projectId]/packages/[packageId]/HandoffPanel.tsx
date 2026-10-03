"use client";
// Agent handoffs (T-AIPORT01-01; spec §8 REQ-HND-01/02/03; AC-26): hand authorized work on the current approved revision to another
// agent as ordinary files, continue a chain, and verify before continuing. A handoff grants nothing.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { Panel } from "@/ui/Shell";
export type HandoffRow = { id: string; revision_id: string; task_ids: string[]; base_ref: string; patch_ref: string | null; from_agent: string | null; to_agent: string | null;
  previous_id: string | null; by: string; at: string; verify: { may_continue: boolean; reasons: string[] } };
type Task = { id: string; title?: string; text?: string };

export function HandoffPanel({ revisionId, tasks, handoffs, authorization }: { revisionId: string | null; tasks: Task[]; handoffs: HandoffRow[]; authorization: string }) {
  const router = useRouter(); const [sel, setSel] = useState<string[]>([]); const [base, setBase] = useState(""); const [patch, setPatch] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [prev, setPrev] = useState(handoffs[0]?.id ?? ""); const [msg, setMsg] = useState("");
  async function create() {
    const r = await api(`/api/v1/revisions/${revisionId}/handoffs`, { taskIds: sel, baseRef: base, patchRef: patch || null, fromAgent: from || null, toAgent: to || null, previousId: prev || null, requestId: rid() });
    setMsg(r.ok ? `Handoff exported (${r.data.files} files). Download it below.` : `Refused (${r.status}): ${r.data?.message ?? r.data?.error}`); if (r.ok) router.refresh();
  }
  async function download(id: string) {
    const r = await api(`/api/v1/handoffs/${id}`); if (!r.ok) { setMsg(`Refused (${r.status})`); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }));
    a.download = `handoff-${id}.json`; a.click(); URL.revokeObjectURL(a.href);
  }
  return (
    <Panel title="Agent handoffs — ordinary files any agent can continue from; grants nothing">
      {handoffs.length === 0 ? <p>No handoffs yet.</p> : <ul>{handoffs.map((h) => <li key={h.id}>
        {new Date(h.at).toLocaleString()} by {h.by}: tasks {h.task_ids.join(", ")} · base <code>{h.base_ref}</code>{h.patch_ref ? <> · work <code>{h.patch_ref}</code></> : null}
        {h.from_agent || h.to_agent ? <> · {h.from_agent ?? "?"} → {h.to_agent ?? "?"}</> : null}{h.previous_id ? " · continues an earlier handoff" : ""}{" "}
        <strong style={{ color: h.verify.may_continue ? "#166534" : "#b45309" }}>{h.verify.may_continue ? "may continue" : `stop: ${h.verify.reasons.join("; ")}`}</strong>{" "}
        <button onClick={() => void download(h.id)}>Download</button></li>)}</ul>}
      {revisionId && authorization === "active" ? <div>
        <p><strong>Hand off the current approved revision</strong></p>
        <p>{tasks.map((t) => <label key={t.id} style={{ marginRight: "1rem" }}><input type="checkbox" checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} /> {t.id}{t.title ? ` — ${t.title}` : ""}</label>)}</p>
        <p><input value={base} onChange={(e) => setBase(e.target.value)} placeholder="base (e.g. main@abc1234) — required" style={{ width: "16rem" }} />{" "}
          <input value={patch} onChange={(e) => setPatch(e.target.value)} placeholder="work so far (branch, patch, worktree)" style={{ width: "16rem" }} /></p>
        <p><input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="from agent (label)" />{" "}<input value={to} onChange={(e) => setTo(e.target.value)} placeholder="to agent (label)" />{" "}
          {handoffs.length > 0 && <select value={prev} onChange={(e) => setPrev(e.target.value)}><option value="">(not a continuation)</option>
            {handoffs.map((h) => <option key={h.id} value={h.id}>continues {new Date(h.at).toLocaleString()} ({h.task_ids.join(", ")})</option>)}</select>}{" "}
          <button disabled={sel.length === 0 || !base.trim()} onClick={() => void create()}>Export handoff</button></p>
      </div> : <p><small>{revisionId ? "Implementation is paused: no handoff of paused work." : "No approved revision to hand off yet."}</small></p>}
      {msg && <p role="status">{msg}</p>}
    </Panel>
  );
}
