"use client";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { useActionStatus, useIntentSend, useLeaving } from "@/ui/announce";
import { Panel, sha } from "@/ui/Panel";
import { ENDED_FILE_AGAIN, ENDED_TEXT_KEPT, refusal } from "@/ui/refusal";
import { normCommit, placedRun, putStored, runPlaces, sameCommit } from "@/ui/outcomes";
import { RunId } from "@/ui/RunId";
import { RESULTS, parseResultFile, type ResultFill, type StoredResult } from "@/handoff/result";
import { ZONE, badTimeRefusal, fromZoneInput, when } from "@/ui/ItemList";
import { PRIMARY } from "@/ui/primary";
import { DECLARATION_ROLES, type DeclarationRole } from "@/domain/valueSets";
import { DECLARATION_ROLE_TEXT } from "@/ui/storedWords";
type Decl = { human_id: string; role: DeclarationRole; agent_label: string };
/** A run of the project as run_candidates lists it (0079). */
export type RunCandidate = { id: string; kind: string; output_commit: string | null; created_at: string; recorded_by: string; out_of_scope_tasks: string[] };
/** An evidence row of the form. result is "" until the person chooses one (DEC-546). */
type Ev = { criterion_id: string; result: StoredResult | ""; summary: string; check_ref: string; object_sha256: string; performer: string; observed_at: string };
/** What to do before the evidence can be submitted, or null: a summary needs a result (DEC-546) and a result needs a summary. A row
 *  with neither is not submitted. */
export function incompleteEvidence(ev: ReadonlyArray<Pick<Ev, "criterion_id" | "result" | "summary">>): string | null {
  const noResult = ev.filter((e) => e.summary.trim() && !e.result).map((e) => e.criterion_id);
  const noSummary = ev.filter((e) => e.result && !e.summary.trim()).map((e) => e.criterion_id);
  const todo = [...(noResult.length ? [`choose a result for ${noResult.join(", ")}`] : []),
    ...(noSummary.length ? [`write a summary for ${noSummary.join(", ")}, or clear ${noSummary.length === 1 ? "its result" : "their results"}`] : [])];
  return todo.length === 0 ? null : `${todo.join("; ")}.`;
}
export function SubmitForm({ projectId, packageId, revisionId, revisionSha, criteria, members, runs, actorId, delivery }: {
  projectId: string; packageId: string; revisionId: string; revisionSha: string; criteria: Array<{ id: string; text: string; check?: string }>;
  members: Array<{ user_id: string; email: string }>; runs: RunCandidate[]; actorId: string; delivery: { id: string; title: string; nextVersion: number } | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(""); const [outputRef, setOutputRef] = useState(""); const [outputSha, setOutputSha] = useState(""); const [tool, setTool] = useState(""); const [note, setNote] = useState("");
  const [decls, setDecls] = useState<Decl[]>([{ human_id: actorId, role: "contributor", agent_label: "" }]);
  const [ev, setEv] = useState<Ev[]>(criteria.map((c) => ({ criterion_id: c.id, result: "", summary: "", check_ref: c.check ?? "", object_sha256: "", performer: "", observed_at: "" })));
  const s = useActionStatus(router); const [sending, setSending] = useState(false); const send = useIntentSend();
  // busy also while the delivery page opens after a success, or LEAVE_MS at most (REC-AUDIT-006 review round 1, Q8)
  const { leaving, leave } = useLeaving(); const busy = sending || leaving;
  const setD = (i: number, p: Partial<Decl>) => setDecls(decls.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const setE = (i: number, p: Partial<Ev>) => setEv((cur) => cur.map((e, j) => (j === i ? { ...e, ...p } : e)));
  const [att, setAtt] = useState<Record<number, ReactNode>>({});
  // an upload in flight per evidence row (REC-AUDIT-005 db-storage-ops-1#2): picks counts each row's picks, so only the newest
  // writes; Submit is off while any row is uploading
  const picks = useRef<Record<number, number>>({}); const [uploading, setUploading] = useState<Record<number, true>>({});
  // DEC-133: the version names the runs that produced it; only runs whose output commit is the delivered version can be named
  const [named, setNamed] = useState<string[]>([]);
  // the page lists the project's newest runs; an older run is named by its id, and the server checks it (project, output commit)
  const [extra, setExtra] = useState("");
  // a named run's commit equals the delivered version after trimming and lower-casing (DEC-135); ids compare in lower case
  const forOutput = runs.filter((x) => normCommit(outputRef) !== "" && normCommit(x.output_commit) === normCommit(outputRef));
  // runs that match only as a short or full hex id (DEC-135): they count when you or a declared human recorded them, but cannot be named
  const byPrefix = runs.filter((x) => normCommit(outputRef) !== "" && !forOutput.includes(x) && sameCommit(x.output_commit, outputRef));
  const place = runPlaces(forOutput, byPrefix);
  const extraIds = extra.split(/[\s,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  // REQ-J05-06 / AC-51: an sdd-result.json from the agent fills the fields below; it submits nothing (the person submits).
  const [imported, setImported] = useState(""); const [fileAtts, setFileAtts] = useState<Record<string, ResultFill["evidence"][number]["attachments"]>>({});
  async function importResult(file: File | undefined) {
    if (!file) return;
    const r = parseResultFile(await file.text(), { packageId, revisionId, revisionSha256: revisionSha, criteria: criteria.map((c) => c.id) });
    if (!r.ok) { setImported(`Not imported: ${r.reason}.`); return; }
    const f = r.fill;
    setOutputRef(f.outputRef); setOutputSha(f.outputSha256); setTool(f.tool);
    const listed = f.runs.filter((id) => runs.some((x) => x.id.toLowerCase() === id && normCommit(x.output_commit) === normCommit(f.outputRef)));
    setNamed(listed); setExtra(f.runs.filter((id) => !listed.includes(id)).join(", "));
    setEv((cur) => cur.map((e) => { const x = f.evidence.find((y) => y.criterion_id === e.criterion_id); return x ? { ...e, result: x.result, summary: x.summary } : e; }));
    setFileAtts(Object.fromEntries(f.evidence.filter((x) => x.attachments.length > 0).map((x) => [x.criterion_id, x.attachments])));
    const incomplete = incompleteEvidence(f.evidence);
    setImported(`Filled from ${file.name}. Check every field, declare who is accountable, attach the files it names (with performer and observation time), then submit.${incomplete ? ` Before you submit: ${incomplete}` : ""}`);
  }
  const toggleRun = (id: string, on: boolean) => setNamed((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)));
  // Stage → upload → bind (spec section 7 steps 1-2; REC-AUDIT-004 F-052): the digest is computed here, the bytes go straight to
  // the private bucket through the signed upload URL, and the server verifies them before binding them to the project.
  // The file input stays enabled while its row uploads (REQ-UI-01: focus). So the same file picked again on a row while its first
  // send is in flight sends the same request id twice at the same time: the limit of intentIds.settle (review of 3892c33f5, L-5).
  // The input is made empty when the file is not attached, because a browser gives no change when the same file is chosen again.
  async function attach(i: number, box: HTMLInputElement) {
    const file = box.files?.[0]; let bound = false;
    if (!file) return;
    const pick = (picks.current[i] = (picks.current[i] ?? 0) + 1);
    const current = () => picks.current[i] === pick;   // a later pick on this row supersedes this one, which then writes nothing
    const say = (t: ReactNode) => { if (current()) setAtt((a) => ({ ...a, [i]: t })); };
    setUploading((u) => ({ ...u, [i]: true })); setE(i, { object_sha256: "" });
    try {
      say("computing SHA-256…");
      const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const s = await send({ url: `/api/v1/projects/${projectId}/attachments`, key: `evidence-upload:${i}:${sha256}`, body: { sha256, size: file.size, mime: file.type || "application/octet-stream" } });
      if (!s.ok) { say(refusal(s, "Not attached: ", "", { ended: ENDED_FILE_AGAIN })); return; }
      if (s.data.status === "staged") {
        say("uploading…");
        const put = await fetch(s.data.upload_url, { method: "PUT", headers: { "content-type": s.data.mime, "x-upsert": "false" }, body: file });
        if (!putStored(put)) { say(`Not attached: upload failed (${put.status})`); return; }
        const b = await send({ url: `/api/v1/attachments/${s.data.upload_id}/bind`, key: `evidence-bind:${s.data.upload_id}`, body: {} });
        if (!b.ok) { say(refusal(b, "Not attached: ", "", { ended: ENDED_FILE_AGAIN })); return; }
      }
      if (!current()) return;
      setE(i, { object_sha256: sha256 }); bound = true;
      say(<>bound {sha(sha256, "file fingerprint")} ({file.size} bytes)</>);
    } catch (e) { say(`Not attached: ${e instanceof Error ? e.message : "network error"}`); }
    finally { if (current()) setUploading((u) => { const n = { ...u }; delete n[i]; return n; }); if (current() && !bound) box.value = ""; }
  }
  async function submit() {
    s.begin();
    const incomplete = incompleteEvidence(ev);
    if (incomplete) { s.fail(`Not submitted: ${incomplete}`); return; }
    const badTime = ev.find((e) => e.summary.trim() && e.observed_at && !fromZoneInput(e.observed_at));
    if (badTime) { s.fail(badTimeRefusal(badTime.criterion_id)); return; }
    setSending(true);
    // one intent for the submission (key "submission"): a retry keeps the first open intent's id until the server answers it
    // (review round 1, L-4). A retry of the same form gets the server's first answer. A retry after the person edited the form,
    // when the server recorded the first form, is refused (409; migration 0230). That conflict ends the intent, and the screen
    // says that the server already answered the first request and asks for a reload (idUsedAgain, T-STATE02-08).
    const r = await send({ url: `/api/v1/packages/${packageId}/deliveries`, key: "submission", body: {
      deliveryId: delivery?.id ?? null, title: delivery ? null : title, revisionId, revisionSha256: revisionSha, outputRef, outputSha256: outputSha || null, toolLabel: tool || null, note: note || null,
      declarations: decls.map((d) => ({ human_id: d.human_id, role: d.role, agent_label: d.agent_label.trim() || null })),
      evidence: ev.filter((e) => e.summary.trim()).map((e) => ({ criterion_id: e.criterion_id, result: e.result, summary: e.summary, check_ref: e.check_ref || null, object_sha256: e.object_sha256 || null,
        performer: e.performer.trim() || null, observed_at: e.observed_at ? fromZoneInput(e.observed_at) : null })),
      runs: [...new Set([...named.filter((id) => forOutput.some((x) => x.id === id)), ...extraIds])] } });
    setSending(false);
    if (!r.ok) { s.fail(refusal(r, "Not submitted: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    // a navigation to the delivery, not a refresh of this page: the new page starts at its top (T-QUAL01-06)
    leave(); s.say("Submitted; opening the delivery."); router.push(`/projects/${projectId}/packages/${packageId}/deliveries/${r.data.delivery_id}`);
  }
  return (
    <>
      {/* the form in numbered parts (T-UX01-07, plan §16), each heading's rule a sentence inside its part (REQ-UI-05 (2)) */}
      <Panel title="1. Delivered version">
        <p><label>Import result file (sdd-result.json) <input type="file" accept=".json,application/json" onChange={(e) => void importResult(e.target.files?.[0])} /></label>{" "}
          <small>The import fills the form only; nothing is submitted until you press Submit.</small></p>
        <p role="status">{imported}</p>
        {!delivery && <p><label>Title <input value={title} onChange={(e) => setTitle(e.target.value)} className="app-w-md" /></label></p>}
        {delivery && <p><Term offered={OWN_MODULE_SCREEN}>Version</Term> {delivery.nextVersion} of “{delivery.title}”. Earlier versions stay as they were.</p>}
        <p><label>Delivered version (commit id or other exact reference) <input value={outputRef} onChange={(e) => setOutputRef(e.target.value)} className="app-w-md" /></label></p>
        <p><label>Output SHA-256 (required when evidence binds an attachment) <input value={outputSha} onChange={(e) => setOutputSha(e.target.value)} className="app-w-md app-mono" /></label></p>
        <p><label>Tool used (recorded, never attribution) <input value={tool} onChange={(e) => setTool(e.target.value)} /></label></p>
      </Panel>
      <Panel title="2. Runs behind this version">
        {forOutput.length === 0 ? <p><small>{outputRef.trim() ? `No run manifest of this project records exactly output ${outputRef.trim()}.` : "Enter the delivered version to list its runs."}{" "}
          <Term offered={OWN_MODULE_SCREEN}>Delivery acceptance (Gate 2)</Term> can cite only a run this version names, so a delivery whose generated scope needs a regeneration run names it here.</small></p>
          // one number for each run on this form, in both lists (review R-2); the id folded outside the label and the paragraph (R-1)
          : forOutput.map((x) => (
            <div key={x.id}><p><label><input type="checkbox" checked={named.includes(x.id)} onChange={(e) => toggleRun(x.id, e.target.checked)} />{" "}
              {placedRun(x, place(x.id))} on {when(x.created_at)}
              {x.out_of_scope_tasks.length > 0 && <strong> — worked on tasks outside the approved revision: {x.out_of_scope_tasks.join(", ")} (blocks acceptance)</strong>}</label></p>
              <RunId id={x.id} /></div>))}
        {byPrefix.length > 0 && <><p><small>These runs record the same commit by a short or full id. They cannot be named (a named run records exactly the delivered
          version), but they count in delivery acceptance (Gate 2)&apos;s scope check when you or a declared contributor or operator recorded them before submitting:</small></p>
          <ul>{byPrefix.map((x) => <li key={x.id}>{placedRun(x, place(x.id))} <RunId id={x.id} />, for {x.output_commit}
            {x.out_of_scope_tasks.length > 0 && <strong> — worked on tasks outside the approved revision: {x.out_of_scope_tasks.join(", ")}</strong>}</li>)}</ul></>}
        <p><label>Other run manifest ids (an older run not listed above) <input value={extra} onChange={(e) => setExtra(e.target.value)} className="app-w-md app-mono" /></label></p>
        <p><small>A named run counts in delivery acceptance (Gate 2)&apos;s scope check whoever recorded it; runs you or your declared contributors and operators recorded before submitting count too.</small></p>
      </Panel>
      <Panel title="3. Who is accountable">
        <p>Accountable humans are separate from you as submitter and from the tool.</p>
        {decls.map((d, i) => (
          <p key={i}>
            <select aria-label={`Declaration ${i + 1}: accountable human`} value={d.human_id} onChange={(e) => setD(i, { human_id: e.target.value })}>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select>{" "}
            <select aria-label={`Declaration ${i + 1}: role`} value={d.role} onChange={(e) => setD(i, { role: e.target.value as Decl["role"] })}>{DECLARATION_ROLES.map((x) => <option key={x} value={x}>{DECLARATION_ROLE_TEXT[x]}</option>)}</select>{" "}
            <input aria-label={`Declaration ${i + 1}: agent or model`} value={d.agent_label} onChange={(e) => setD(i, { agent_label: e.target.value })} placeholder={d.role === "operator" ? "agent / model (required)" : "agent / model (optional)"} />{" "}
            <button aria-label={`Remove declaration ${i + 1}`} onClick={() => setDecls(decls.filter((_, j) => j !== i))}>Remove</button>
          </p>
        ))}
        <p><button onClick={() => setDecls([...decls, { human_id: actorId, role: "operator", agent_label: "" }])}>Add declaration</button> <small>No contributor = unresolved attribution, which blocks acceptance.</small></p>
      </Panel>
      <Panel title="4. Evidence per criterion">
        <p>This is your claim; the evidence reviewer&apos;s assessment is separate.</p>
        <table><thead><tr><th>criterion</th><th>result</th><th>summary</th><th>check</th><th>attachment (uploaded and bound to this project)</th><th>performed by, observed at (required with an attachment)</th></tr></thead><tbody>
          {ev.map((e, i) => (
            <tr key={e.criterion_id}>
              <td title={criteria[i]?.text}>{e.criterion_id}</td>
              <td><select aria-label={`result for ${e.criterion_id}`} value={e.result} onChange={(x) => setE(i, { result: x.target.value as Ev["result"] })}><option value="">choose a result</option>{RESULTS.map((r) => <option key={r.stored} value={r.stored}>{r.words}</option>)}</select></td>
              <td><input aria-label={`summary for ${e.criterion_id}`} value={e.summary} onChange={(x) => setE(i, { summary: x.target.value })} placeholder="what was observed" /></td>
              <td><input aria-label={`check for ${e.criterion_id}`} value={e.check_ref} onChange={(x) => setE(i, { check_ref: x.target.value })} /></td>
              <td>
                <input type="file" aria-label={`attachment for ${e.criterion_id}`} onChange={(x) => void attach(i, x.target)} />
                <br /><input value={e.object_sha256} onChange={(x) => setE(i, { object_sha256: x.target.value })} aria-label={`attachment SHA-256 for ${e.criterion_id}`} placeholder="or the SHA-256 of an attachment already bound" className="app-mono" />
                {fileAtts[e.criterion_id] && <><br /><small>The result file names: {fileAtts[e.criterion_id].map((a, k) => <span key={k}>{k > 0 ? ", " : ""}{a.path} {sha(a.sha256, `${a.path} fingerprint`)}</span>)}; attach it here.</small></>}
                <small role="status">{att[i] && <><br />{att[i]}</>}</small>
              </td>
              <td>
                <input value={e.performer} onChange={(x) => setE(i, { performer: x.target.value })} aria-label={`performer for ${e.criterion_id}`} placeholder="who observed it" />
                <br /><input type="datetime-local" value={e.observed_at} onChange={(x) => setE(i, { observed_at: x.target.value })} aria-label={`observation time for ${e.criterion_id} (${ZONE})`} /> <small>{ZONE}</small>
              </td>
            </tr>))}
        </tbody></table>
        <p><small>Give each criterion both a result and a summary, or neither. A row with neither is not submitted; to clear a result, select &quot;choose a result&quot;. A criterion without evidence stays listed as a blocker.</small></p>
      </Panel>
      <Panel title="5. Note and submit">
        <textarea aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="app-w-full" />
        <p>Submitting records the delivery; it does not accept it.</p>
        <p><button onClick={() => void submit()} disabled={busy || Object.keys(uploading).length > 0 || !outputRef.trim() || (!delivery && !title.trim())} {...PRIMARY}>Submit the delivery</button></p>
      </Panel>
      {s.region}
    </>
  );
}
