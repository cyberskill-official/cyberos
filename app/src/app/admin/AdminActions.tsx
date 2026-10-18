"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, rid, type ApiResult } from "@/ui/api";
import { refusal } from "@/ui/refusal";

export type AdminUser = { user_id: string; email: string; admitted_at: string; is_god: boolean; is_org_admin: boolean };

/** Runs one action, shows the refusal or refreshes the page (organization administration, REC-AUDIT-004 F-053). */
function useAction() {
  const router = useRouter(); const [msg, setMsg] = useState<ReactNode>(""); const [busy, setBusy] = useState(false);
  const run = async (p: Promise<ApiResult>) => {
    setBusy(true);
    try { const r = await p; setMsg(r.ok ? "" : refusal(r, "Not done: ")); if (r.ok) router.refresh(); return r; }
    catch { setMsg(refusal(null, "Not done: ")); return null; }
    finally { setBusy(false); }
  };
  return { run, msg, busy };
}
const Msg = ({ msg }: { msg: ReactNode }) => (msg ? <span role="alert"> {msg}</span> : null);

export function AdmitButton({ userId, email }: { userId: string; email: string }) {
  const { run, msg, busy } = useAction();
  return <><button disabled={busy} onClick={() => void run(api("/api/v1/admin/users", { userId, email, requestId: rid() }))}>Admit</button><Msg msg={msg} /></>;
}

export function GodToggle({ userId, isGod }: { userId: string; isGod: boolean }) {
  const { run, msg, busy } = useAction();
  return <><button disabled={busy} onClick={() => void run(api(`/api/v1/admin/god/${isGod ? "revocations" : "grants"}`, { userId, requestId: rid() }))}>{isGod ? "Revoke override right" : "Grant override right"}</button><Msg msg={msg} /></>;
}

export function CreateProjectForm({ users }: { users: AdminUser[] }) {
  const { run, msg, busy } = useAction(); const [name, setName] = useState(""); const [approver, setApprover] = useState(users[0]?.user_id ?? "");
  return (
    <form aria-label="Create project" onSubmit={(e) => { e.preventDefault(); void run(api("/api/v1/projects", { name, approverId: approver, requestId: rid() })).then((r) => { if (r?.ok) setName(""); }); }}>
      <label>Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>{" "}
      <label>Approver <select value={approver} onChange={(e) => setApprover(e.target.value)}>{users.map((u) => <option key={u.user_id} value={u.user_id}>{u.email}</option>)}</select></label>{" "}
      <button type="submit" disabled={busy || !name.trim() || !approver}>Create project</button><Msg msg={msg} />
    </form>
  );
}

export function ProjectRoles({ projectId, name, approverId, reviewerId, users, members }: {
  projectId: string; name: string; approverId: string; reviewerId: string; users: AdminUser[]; members: Array<{ user_id: string; email: string }>;
}) {
  const { run, msg, busy } = useAction(); const [approver, setApprover] = useState(approverId); const [reviewer, setReviewer] = useState(reviewerId);
  return (
    <div>
      <label>Approver <select aria-label={`Approver of ${name}`} value={approver} onChange={(e) => setApprover(e.target.value)}>
        {!approverId && <option value="">(none)</option>}{users.map((u) => <option key={u.user_id} value={u.user_id}>{u.email}</option>)}</select></label>{" "}
      <button disabled={busy || !approver || approver === approverId} onClick={() => void run(api(`/api/v1/projects/${projectId}/approver`, { userId: approver, requestId: rid() }))}>Appoint approver</button>{" · "}
      <label>Evidence reviewer <select aria-label={`Evidence reviewer of ${name}`} value={reviewer} onChange={(e) => setReviewer(e.target.value)}>
        {!reviewerId && <option value="">(none designated)</option>}{members.filter((m) => m.user_id !== approverId).map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select></label>{" "}
      <button disabled={busy || !reviewer || reviewer === reviewerId} onClick={() => void run(api(`/api/v1/projects/${projectId}/evidence-reviewer`, { userId: reviewer, requestId: rid() }))}>Designate evidence reviewer</button>
      <Msg msg={msg} />
    </div>
  );
}

/** S starts or ends recovery (spec section 13 "Recovery in progress", DEC-126): while it runs every write is refused and every
 *  page shows the read-only banner with the reason given here. Ending it is the one write that still works. */
export function MaintenanceControl({ active }: { active: boolean }) {
  const { run, msg, busy } = useAction(); const [reason, setReason] = useState("");
  const send = (on: boolean) => void run(api("/api/v1/admin/maintenance", { active: on, reason: reason.trim() || null, requestId: rid() })).then((r) => { if (r?.ok) setReason(""); });
  return (
    <div>
      <input aria-label={active ? "Note on ending recovery" : "Recovery reason"} value={reason} onChange={(e) => setReason(e.target.value)}
        placeholder={active ? "note (optional, kept in the history)" : "reason (shown to every user)"} />{" "}
      {active
        ? <button disabled={busy} onClick={() => send(false)}>End recovery</button>
        : <button disabled={busy || !reason.trim()} onClick={() => send(true)}>Start recovery (read-only)</button>}
      <Msg msg={msg} />
    </div>
  );
}

/** The approver's controls on the project page: members and AI pause (REQ-J01-02; spec section 13 paused state). */
export function ProjectAdminPanel({ projectId, members, candidates, ai }: {
  projectId: string; members: Array<{ user_id: string; email: string; is_approver: boolean }>; candidates: Array<{ user_id: string; email: string }>;
  ai: { paused: boolean; reason: string | null; updated_by: string | null };
}) {
  const { run, msg, busy } = useAction(); const [add, setAdd] = useState(candidates[0]?.user_id ?? ""); const [reason, setReason] = useState("");
  return (
    <div>
      <ul>{members.map((m) => <li key={m.user_id}>{m.email}{m.is_approver ? " (approver)" : <> <button disabled={busy} onClick={() => void run(api(`/api/v1/projects/${projectId}/members/${m.user_id}?requestId=${rid()}`, undefined, "DELETE"))}>Remove</button></>}</li>)}</ul>
      <p><select aria-label="Add member" value={add} onChange={(e) => setAdd(e.target.value)}>{candidates.length === 0 && <option value="">(no admitted user to add)</option>}{candidates.map((c) => <option key={c.user_id} value={c.user_id}>{c.email}</option>)}</select>{" "}
        <button disabled={busy || !add} onClick={() => void run(api(`/api/v1/projects/${projectId}/members`, { userId: add, requestId: rid() }))}>Add member</button></p>
      <p>AI assistance: {ai.paused ? `paused (${ai.reason ?? "no reason given"})${ai.updated_by ? ` by ${ai.updated_by}` : ""}` : "active"}{" "}
        {ai.paused
          ? <button disabled={busy} onClick={() => void run(api(`/api/v1/projects/${projectId}/ai-pause`, { paused: false, requestId: rid() }))}>Resume AI</button>
          : <><input aria-label="Pause reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="reason (shown to members)" />{" "}
              <button disabled={busy || !reason.trim()} onClick={() => void run(api(`/api/v1/projects/${projectId}/ai-pause`, { paused: true, reason, requestId: rid() }))}>Pause AI</button></>}</p>
      <Msg msg={msg} />
    </div>
  );
}
