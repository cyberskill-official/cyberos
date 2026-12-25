"use client";
// Agent handoffs (T-AIPORT01-01; spec §8 REQ-HND-01/02/03; AC-26): hand authorized work on the current approved revision to another
// agent as ordinary files, continue a chain, and verify before continuing. A handoff grants nothing.
import { useState } from "react";
import { api } from "@/ui/api";
import { readAnswer } from "@/ui/outcomes";
import { useAction } from "@/ui/announce";
import { Panel } from "@/ui/Panel";
import { downloadZip } from "@/ui/zip";
import { ENDED_TEXT_KEPT, refusal } from "@/ui/refusal";
import { when } from "@/ui/ItemList";
export type HandoffRow = { id: string; revision_id: string; task_ids: string[]; base_ref: string; patch_ref: string | null; from_agent: string | null; to_agent: string | null;
  previous_id: string | null; by: string; at: string; verify: { may_continue: boolean; reasons: string[] } };
type Task = { id: string; title?: string; text?: string };

export function HandoffPanel({ revisionId, tasks, handoffs: read, authorization }: { revisionId: string | null; tasks: Task[];
  /** null when the read failed: the panel says so, and never shows it as an empty list (L-A review L-2). */
  handoffs: HandoffRow[] | null; authorization: string }) {
  const handoffs = read ?? []; const canExport = !!revisionId && authorization === "active";
  const [sel, setSel] = useState<string[]>([]); const [base, setBase] = useState(""); const [patch, setPatch] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [prev, setPrev] = useState(handoffs[0]?.id ?? "");
  // after an export refreshes the list, "continues" defaults to the newest handoff again: a chain never forks (REQ-HND-02; the server
  // refuses a second continuation, 0109). Reset during render, not by remounting, so the panel keeps its status and focus.
  const [seen, setSeen] = useState(handoffs[0]?.id);
  if (handoffs[0]?.id !== seen) { setSeen(handoffs[0]?.id); setPrev(handoffs[0]?.id ?? ""); }
  const { run, guard, busy, region, s } = useAction({ ended: ENDED_TEXT_KEPT });   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const create = () => run({ url: `/api/v1/revisions/${revisionId}/handoffs`, key: "handoff-create", body: { taskIds: sel, baseRef: base, patchRef: patch || null, fromAgent: from || null, toAgent: to || null, previousId: prev || null } },
    (r) => `Handoff exported (${r.data.files} files). Download it below.`, { lead: "Not exported: " });
  const download = (id: string) => guard(async () => {
    s.begin();
    const r = readAnswer(await api(`/api/v1/handoffs/${id}`)); if (!r.ok) { s.fail(refusal(r, "Not downloaded: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    downloadZip(`handoff-${id}`, r.data);   // the ordinary files and manifest.json (REQ-HND-04)
    s.say(<>Downloaded handoff-….zip. <details className="app-inline-block"><summary>file name</summary><code>handoff-{id}.zip</code></details></>);
  });
  return (
    <Panel title="Handoff for a coding agent">
      <p>A handoff is ordinary files any agent can continue from; it grants nothing.</p>
      {read === null ? <p>The handoffs are unavailable right now{canExport ? "; you can still export a new one" : ""}.</p>
        : handoffs.length === 0 ? <p>No handoffs yet.{canExport ? " Export one below." : ""}</p> : <ul>{handoffs.map((h) => <li key={h.id}>
        {when(h.at)} by {h.by}: tasks {h.task_ids.join(", ")} · base <code>{h.base_ref}</code>{h.patch_ref ? <> · work <code>{h.patch_ref}</code></> : null}
        {h.from_agent || h.to_agent ? <> · {h.from_agent ?? "?"} → {h.to_agent ?? "?"}</> : null}{h.previous_id ? " · continues an earlier handoff" : ""}{" "}
        <strong className={h.verify.may_continue ? "app-ok" : "app-warn"}>{h.verify.may_continue ? "may continue" : `stop: ${h.verify.reasons.join("; ")}`}</strong>{" "}
        <button disabled={busy} onClick={() => void download(h.id)}>Download</button></li>)}</ul>}
      {canExport ? <div>
        <p><strong>Hand off the current approved revision</strong></p>
        <p>{tasks.map((t) => <label key={t.id} className="app-gap-end"><input type="checkbox" checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} /> {t.id}{t.title ? ` — ${t.title}` : ""}</label>)}</p>
        <p><input aria-label="Base (required)" value={base} onChange={(e) => setBase(e.target.value)} placeholder="base (e.g. main@abc1234) — required" className="app-w-sm" />{" "}
          <input aria-label="Work so far" value={patch} onChange={(e) => setPatch(e.target.value)} placeholder="work so far (branch, patch, worktree)" className="app-w-sm" /></p>
        <p><input aria-label="From agent" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="from agent (label)" />{" "}<input aria-label="To agent" value={to} onChange={(e) => setTo(e.target.value)} placeholder="to agent (label)" />{" "}
          {handoffs.length > 0 && <select aria-label="Continues handoff" value={prev} onChange={(e) => setPrev(e.target.value)}><option value="">(not a continuation)</option>
            {handoffs.map((h) => <option key={h.id} value={h.id}>continues {when(h.at)} ({h.task_ids.join(", ")})</option>)}</select>}{" "}
          <button disabled={busy || sel.length === 0 || !base.trim()} onClick={() => void create()}>Export handoff</button></p>
      </div> : <p><small>{revisionId ? "Implementation is paused: no handoff of paused work. The project approver resumes external work on this tab." : "No approved revision to hand off yet. The project approver approves a revision first, at plan approval (Gate 1)."}</small></p>}
      {region}
    </Panel>
  );
}
