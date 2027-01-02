"use client";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { rid } from "@/ui/api";
import { useAction, useApi } from "@/ui/announce";
import { pageStateMoved, selectedDraft, stillListed } from "@/ui/outcomes";
import { ENDED_KEY_AGAIN, ENDED_TEXT_KEPT } from "@/ui/refusal";
import { ADAPTER_NAMES, ADAPTERS, type AdapterName } from "@/domain/providers/registry";
import { SEPARATION_STATEMENT, reviewerNeed } from "@/domain/team";
import type { ModuleState } from "@/domain/modules";
import { OPEN_DURING_WINDOW } from "@/domain/maintenance";
import type { DirectionTokenView } from "@/domain/godActs";
import { IDENTITY_PURPOSES, accountChoiceText, agentMemberText, identityName, isAgentMember, memberName, type AgentAccountChoice, type IdentityPurpose, type ProjectMember } from "@/domain/agents";
import { PRIMARY } from "@/ui/primary";
import { GOD_STANDING_RISKS, GOD_STANDING_WORDS_MAX } from "@/domain/god";

export type AdminUser = { user_id: string; email: string; admitted_at: string; is_god: boolean; is_org_admin: boolean };

/** Runs one action and announces its result, refreshing the page on success (organization administration, REC-AUDIT-004 F-053;
 *  live region and focus return, T-QUAL01-06), through the shared action hook (REC-AUDIT-005 db-delivery-2#5). A refusal reads the
 *  page again, except one that says nothing of the state (pageStateMoved, DEC-248 clause 4): this is the rule of each control here. */
const useAdminAction = () => useAction({ lead: "Not done: ", refreshAfter: pageStateMoved });
/** The same for a form with typed text: when the session ended, the refusal says that the text stays. */
const useAdminForm = () => useAction({ lead: "Not done: ", refreshAfter: pageStateMoved, ended: ENDED_TEXT_KEPT });

/** The people waiting for admission, with one result region for the list: an admitted person's row (and its button) leaves the
 *  refreshed page, so the result is announced, and focused, outside the rows. */
/** `ended`: when S ended this person's admission (DB1-9); absent for a person who was never admitted. Both can be admitted. */
export function AdmissionList({ pending, primary = false }: { pending: Array<{ user_id: string; email: string; signedIn: string; ended?: string }>; primary?: boolean }) {
  const { run, region, busy } = useAdminAction();
  return (
    <div>
      <ul>{pending.map((u, i) => <li key={u.user_id}>{u.email} <small>{u.ended ? `admission ended ${u.ended}` : `signed in ${u.signedIn}`}</small>{" "}
        <button aria-label={u.ended ? `Admit ${u.email} again` : `Admit ${u.email}`} {...(primary && i === 0 ? PRIMARY : {})} disabled={busy} onClick={() => void run({ url: "/api/v1/admin/users", key: `admit:${u.user_id}`, stateful: true, body: { userId: u.user_id, email: u.email } }, `${u.email} admitted.`)}>{u.ended ? "Admit this person again" : "Admit this person"}</button></li>)}</ul>
      {region}
    </div>
  );
}

/** Every device's attestations with their state (REQ-AI-14); a current one has a Revoke control posting to the existing revoke
 *  route. One result region for the list: the revoked row's control leaves the refreshed page. */
export function AttestationList({ rows }: { rows: Array<{ id: string; device: string; owner: string; text: ReactNode; current: boolean }> }) {
  const { run, region, busy } = useAdminAction();
  return (
    <div>
      <ul>{rows.map((a) => <li key={a.id}>{a.text}{a.current && <>{" "}
        <button aria-label={`Revoke attestation of ${a.device}, owned by ${a.owner}`} disabled={busy}
          onClick={() => void run({ url: `/api/v1/attestations/${a.id}`, key: `attestation-revoke:${a.id}`, stateful: true, body: {}, method: "DELETE", idIn: "query" }, `Attestation of ${a.device} (${a.owner}) revoked.`)}>Revoke attestation</button></>}</li>)}</ul>
      {region}
    </div>
  );
}

/** A service identity as org_admin_view lists it (migration 0147; REQ-GOD-01, REQ-GOD-02). Its kind is always `agent`. Its purpose
 *  says what it is: an agent account or a job identity (migration 0239). */
export type AdminIdentity = { user_id: string; name: string; kind: "agent"; purpose?: string | null; answerable_email: string; unattended: boolean; created_at: string;
  retired_at: string | null; credential_expires_at: string | null; is_god: boolean; standing_statement_sha256: string | null;
  /** The current credential's state from the function the sign-in reads (service_credential_state; null without a current one), and
   *  whether the answerable person is admitted now (state audit of T-GOD02-08, L-6). */
  credential_state?: string | null; answerable_admitted?: boolean;
  /** revision v0.26.8 (REQ-GOD-02, REQ-GOD-09): the answerable person's id, each change of that person, newest first, and the
   *  identity's direction tokens with their states (org_admin_view). */
  answerable_user_id?: string;
  answerable_changes?: Array<{ change_id: string; from_email: string | null; to_email: string | null; changed_by_email: string | null; changed_at: string }>;
  tokens?: DirectionTokenView[] };

/** What a successful register or rotate answer shows: the credential, or `false` when the answer has none. A retry after a lost
 *  answer gets the stored answer of the same request id, and the database keeps no credential in it (review of 7977ca3a9, M-3). */
export const credentialShown = (r: { data?: { credential?: unknown } | null }): string | false =>
  typeof r.data?.credential === "string" && r.data.credential ? r.data.credential : false;
/** The words for an answer with no credential: the rotate control of the identity's row makes a new one. */
export const CREDENTIAL_LOST = "The server sent the credential once. That answer did not arrive. Rotate the credential to get a new one.";
/** A credential shown once (REQ-GOD-02): the answer of the request that made it is the only place it appears; the page never reads it
 *  again, so it is kept in this component's state until the person leaves the page. `false`: the answer had no credential. */
export function ShownOnce({ credential }: { credential: string | false | null }) {
  if (credential === null) return null;
  if (credential === false) return <p data-credential-lost>{CREDENTIAL_LOST}</p>;
  return <p data-credential-once>Copy this credential now; it is shown once and cannot be shown again: <code>{credential}</code></p>;
}
/** The expiry field's value as the route expects it (ISO 8601), or "" while it is empty. */
const expiryOf = (local: string) => (local ? new Date(local).toISOString() : "");

/** What each purpose of an identity is, in plain words (ADR-019 point 1). Keyed by agents.ts's IDENTITY_PURPOSES. */
export const IDENTITY_PURPOSE_WORDS = {
  agent: "An agent account. The organization owner or the project's approver adds it to a project",
  job: "A job identity: it runs scheduled jobs and is never a project member",
} as const satisfies Record<IdentityPurpose, string>;

/** Whether the form offers "runs unattended" for a purpose: only for a job identity (revision v0.27.4, DEC-459 (4)). */
export const offersUnattended = (purpose: IdentityPurpose): boolean => purpose === "job";
/** The registration's body. The form sends an agent account with unattended false, also when a job choice left the mark. */
export const identityBody = (f: { name: string; answerableUserId: string; purpose: IdentityPurpose; unattended: boolean; expiresAt: string }) =>
  ({ name: f.name, answerableUserId: f.answerableUserId, unattended: offersUnattended(f.purpose) && f.unattended, purpose: f.purpose, expiresAt: f.expiresAt });

/** S registers a service identity (REQ-GOD-02): a name, the admitted person who answers for it, its purpose (an agent account or a
 *  job identity; ADR-019 point 1, T-AGT01-03), whether it runs unattended as a scheduled job, and its credential's expiry; the
 *  credential is shown once in the answer. An agent account never runs unattended until an approved text allows it, so the form
 *  offers "runs unattended" only for a job identity and sends it as false for an agent account (revision v0.27.4, DEC-459 (4)). */
export function IdentityRegister({ people }: { people: AdminUser[] }) {
  const { run, region, busy } = useAdminForm();
  const [name, setName] = useState(""); const [answerable, setAnswerable] = useState(people[0]?.user_id ?? "");
  const [purpose, setPurpose] = useState<IdentityPurpose>("job");   // as before this choice: a job identity
  const [unattended, setUnattended] = useState(false); const [expires, setExpires] = useState(""); const [shown, setShown] = useState<string | false | null>(null);
  const toId = stillListed(answerable, people);
  return (
    <div>
      <p><label>Name <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>{" "}
        <label>Answers for it <select value={toId} onChange={(e) => setAnswerable(e.target.value)}>{!toId && <option value="">(choose a person)</option>}
          {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.email}</option>)}</select></label>{" "}
        <label>Purpose <select value={purpose} onChange={(e) => setPurpose(e.target.value as IdentityPurpose)}>
          {IDENTITY_PURPOSES.map((p) => <option key={p} value={p}>{IDENTITY_PURPOSE_WORDS[p]}</option>)}</select></label>{" "}
        {offersUnattended(purpose) ? <><label><input type="checkbox" checked={unattended} onChange={(e) => setUnattended(e.target.checked)} /> Runs unattended, as a scheduled job</label>{" "}</> : null}
        <label>Credential expires <input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></label></p>
      <button disabled={busy || !name.trim() || !toId || !expires} onClick={() => void run({ url: "/api/v1/admin/identities", key: "identity-register",
        body: identityBody({ name, answerableUserId: toId, purpose, unattended, expiresAt: expiryOf(expires) }) },
        (r) => `${name} registered as ${identityName(r.data?.purpose)}.`,
        { onOk: (r) => { setShown(credentialShown(r)); setName(""); } })}>Register the identity</button>
      <ShownOnce credential={shown} />
      {region}
    </div>
  );
}

/** S gives an identity another answerable person (REQ-GOD-02; revision v0.26.8): an admitted person other than the one who answers
 *  for it now. The change and its record are one step; the refreshed page lists the change. */
export function AnswerableControl({ identity, people }: { identity: AdminIdentity; people: AdminUser[] }) {
  const { run, region, busy } = useAdminAction();
  const others = people.filter((p) => p.user_id !== identity.answerable_user_id);
  const [chosen, setChosen] = useState(others[0]?.user_id ?? "");
  const toId = stillListed(chosen, others); const to = others.find((p) => p.user_id === toId);
  if (others.length === 0) return <p>No other admitted person can answer for {identity.name}; admit them first.</p>;
  return (
    <div><p><label>Another answerable person for {identity.name} <select value={toId} onChange={(e) => setChosen(e.target.value)}>{!toId && <option value="">(choose a person)</option>}
      {others.map((p) => <option key={p.user_id} value={p.user_id}>{p.email}</option>)}</select></label>{" "}
      <button disabled={busy || !to} onClick={() => to ? void run({ url: `/api/v1/admin/identities/${identity.user_id}/answerable`, key: `identity-answerable:${identity.user_id}`, stateful: true, body: { personId: to.user_id } },
        `${to.email} now answers for ${identity.name}; the change is recorded.`) : undefined}>Give {identity.name} this answerable person</button></p>
      {region}</div>
  );
}

/** One identity's controls, S's (REQ-GOD-01 to REQ-GOD-03): rotate its credential (the old one ends at once; the new one is shown
 *  once), retire it (its credential and any holding end), and grant GOD with the standing statement or revoke it. The two risks that
 *  the application adds to the statement are on the screen before the approval, because S approves them too (T-GOD03-06). */
export function IdentityControls({ identity }: { identity: AdminIdentity }) {
  const { run, region, busy } = useAdminForm();
  const [expires, setExpires] = useState(""); const [statement, setStatement] = useState(""); const [shown, setShown] = useState<string | false | null>(null);
  const n = identity.name;
  if (identity.retired_at) return null;
  return (
    <div>
      <p><label>New credential expires <input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>{" "}
        <button disabled={busy || !expires} onClick={() => void run({ url: `/api/v1/admin/identities/${identity.user_id}/credentials`, key: `identity-credential:${identity.user_id}`, body: { expiresAt: expiryOf(expires) } },
          `The credential of ${n} rotated; the old one has ended.`, { onOk: (r) => setShown(credentialShown(r)) })}>Rotate the credential of {n}</button>{" "}
        <button disabled={busy} onClick={() => void run({ url: `/api/v1/admin/identities/${identity.user_id}/retirement`, key: `identity-retire:${identity.user_id}`, body: {} },
          `${n} retired; its credential has ended${identity.is_god ? " and its override right is revoked" : ""}.`)}>Retire {n}</button></p>
      <ShownOnce credential={shown} />
      {identity.is_god
        ? <button disabled={busy} onClick={() => void run({ url: "/api/v1/admin/god/revocations", key: `god-revoke:${identity.user_id}`, stateful: true, body: { userId: identity.user_id } }, `Override right of ${n} revoked.`)}>Revoke the override right of {n}</button>
        : <div><p><label>Standing statement of the risks of {n} acting where no person directs the session
            <textarea value={statement} maxLength={GOD_STANDING_WORDS_MAX} onChange={(e) => setStatement(e.target.value)} /></label></p>
          <p>The application adds these risks to your statement, and your approval covers them:</p>
          <ul data-standing-risks>{Object.values(GOD_STANDING_RISKS).map((r) => <li key={r}>{r}</li>)}</ul>
          <p><button disabled={busy || !statement.trim()} onClick={() => void run({ url: "/api/v1/admin/god/grants", key: `god-grant:${identity.user_id}`, stateful: true, body: { userId: identity.user_id, standingStatement: statement } },
              `Override right granted to ${n} with the standing statement.`)}>Approve the statement and grant the override right to {n}</button></p></div>}
      {region}
    </div>
  );
}

export function GodToggle({ userId, email, isGod }: { userId: string; email: string; isGod: boolean }) {
  const { run, region, busy } = useAdminAction();
  return <><button disabled={busy} onClick={() => void run({ url: `/api/v1/admin/god/${isGod ? "revocations" : "grants"}`, key: `god-${isGod ? "revoke" : "grant"}:${userId}`, stateful: true, body: { userId } }, isGod ? `Override right of ${email} revoked.` : `Override right granted to ${email}.`)}>{isGod ? "Revoke override right" : "Grant override right"}</button>{region}</>;
}

/** S hands the organization owner role to an admitted person (REQ-DIST-14, AC-64; migration 0110): choose the person, then type
 *  their address to confirm; the button names them and stays disabled until the typed address is theirs. The people who may record
 *  rule overrides are listed beside it: they keep that right after the handover, and the new owner holds it as owner, without a grant
 *  (SPEC v0.18 REQ-GOD-01, superseding DEC-262 for who holds GOD). The list names every current holder, the agents and service
 *  identities among them marked "(agent)" as the role list marks them (REQ-DIST-14: the handover screen names the current GOD
 *  holders; review round 1, M2). `absentHolders`: the holders who are not admitted now, as the role list names them.
 *  On success the refreshed page no longer shows the owner's controls (the result is announced by the page's region). */
/** The typed confirmation names the chosen person: their address, ignoring case and surrounding spaces. */
export const confirmsName = (email: string, typed: string): boolean => typed.trim().toLowerCase() === email.trim().toLowerCase();
export function OwnerHandover({ users, identities = [], absentHolders = [] }: { users: AdminUser[]; identities?: AdminIdentity[]; absentHolders?: string[] }) {
  const { run, region, busy } = useAdminAction();
  const candidates = users.filter((u) => !u.is_org_admin);
  const holders = [...users.filter((u) => u.is_god).map((u) => u.email), ...absentHolders, ...identities.filter((i) => i.is_god).map((i) => `${i.name} (${identityName(i.purpose)})`)];
  // the person shown, named and sent is one value: the choice while it is listed, else the first listed (selectedDraft)
  const [chosen, setChosen] = useState(candidates[0]?.user_id ?? ""); const [typed, setTyped] = useState("");
  const toId = selectedDraft(chosen, candidates.map((c) => ({ id: c.user_id }))); const to = candidates.find((c) => c.user_id === toId);
  const confirmed = !!to && confirmsName(to.email, typed);
  const handOver = async () => to ? run({ url: "/api/v1/admin/owner/handover", key: "owner-handover", body: { userId: to.user_id } },
    `${to.email} is now the organization owner. You no longer hold the role or its controls; you stay an admitted user.`) : null;
  return (
    <div>
      <p>People who may record rule overrides now: {holders.length ? holders.join(", ") : "nobody"}. A handover leaves this right as it is:
        each keeps it, you too, until it is revoked, and the new owner holds it as owner from the handover.</p>
      {candidates.length === 0 ? <p>No other admitted person can take the role; admit them first.</p> : <>
        <p><label>New organization owner <select value={toId} onChange={(e) => { setChosen(e.target.value); setTyped(""); }}>
          {candidates.map((c) => <option key={c.user_id} value={c.user_id}>{c.email}</option>)}</select></label></p>
        <p><label>To confirm, type {to?.email ?? "their address"} <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label></p>
        <button disabled={busy || !confirmed} onClick={() => void handOver()}>Hand over the organization owner role{to ? ` to ${to.email}` : ""}</button></>}
      {region}
    </div>
  );
}

/** S cancels the pending owner recovery the screen shows, named by its decision id (REQ-DIST-15, AC-65; migration 0111): recorded
 *  as a decision with S and the time; the refreshed page then shows none pending. When the operator replaced it meanwhile the
 *  server refuses (`replaced`), nothing is cancelled, and the page is refreshed to show the one pending now. */
export function OwnerRecoveryCancel({ decisionId, email }: { decisionId: string; email: string }) {
  const { run, region, busy } = useAdminAction();
  return (
    <div>
      <button aria-label={`Cancel the owner recovery naming ${email}`} disabled={busy}
        onClick={() => void run({ url: "/api/v1/admin/owner/recovery/cancel", key: `owner-recovery-cancel:${decisionId}`, body: { decisionId } }, `The owner recovery naming ${email} is cancelled; nobody takes the role through it.`)}>Cancel the owner recovery</button>
      {region}
    </div>
  );
}

/** One request id for the act (key "project-create"; intentIds.settle says when it ends), so a resubmit after a lost answer
 *  replays the project created, never a second one; an edited resubmit gets the conflict (REC-AUDIT-005 db-discovery-ai-4#0;
 *  T-STATE02-08). */
export function CreateProjectForm({ users }: { users: AdminUser[] }) {
  const { run, region, busy } = useAdminForm(); const [name, setName] = useState(""); const [chosen, setApprover] = useState(users[0]?.user_id ?? "");
  const approver = stillListed(chosen, users);   // the approver shown is the one sent, and always a person that somebody chose
  return (
    <form aria-label="Create project" onSubmit={(e) => { e.preventDefault(); void run({ url: "/api/v1/projects", key: "project-create", body: { name, approverId: approver } }, `Project "${name}" created.`).then((r) => { if (r?.ok) setName(""); }); }}>
      <label>Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>{" "}
      <label>Approver <select value={approver} onChange={(e) => setApprover(e.target.value)}>{!approver && <option value="">(choose a person)</option>}{users.map((u) => <option key={u.user_id} value={u.user_id}>{u.email}</option>)}</select></label>{" "}
      <button type="submit" disabled={busy || !name.trim() || !approver}>Create project</button>{region}
    </form>
  );
}

/** S turns "Require full separation" on or off (REQ-TEAM-07, AC-TEAM-06; ADR-013 point 8), the value loaded from the server, beside
 *  the statement of what it does; one request id per intent through the shared action hook (REQ-TEAM-10). */
export function SeparationControl({ required }: { required: boolean }) {
  const { run, region, busy } = useAdminAction();
  return (
    <div>
      <p>Require full separation: <strong>{required ? "on" : "off"}</strong>.</p>
      <p>{SEPARATION_STATEMENT}</p>
      <button disabled={busy} onClick={() => void run({ url: "/api/v1/admin/separation", key: `separation:${!required}`, stateful: true, body: { required: !required }, method: "PUT" },
        required ? "Full separation is no longer required; each package's case follows its people." : "Full separation is now required on every project.")}>
        {required ? "Stop requiring full separation" : "Require full separation"}</button>
      {region}
    </div>
  );
}

/** The result of a switch in plain words, from the state the route answers (DEC-248 clause 4): never the state the client sent.
 *  Exported for the test. */
export function moduleSwitched(name: string, data: unknown): string {
  const d = (data ?? {}) as { status?: unknown; state?: unknown };
  if (d.state !== "on" && d.state !== "off") return `${name}: the server did not say its state; the page shows it as stored.`;
  return d.status === "unchanged" ? `${name} was already ${d.state}; nothing changed.` : `${name} is now ${d.state}.`;
}

/** S switches one module on or off (REQ-MOD-03, AC-MOD-02; ADR-014 point 2) on the Modules tab, its state loaded from the server
 *  (module_state); the result names the state the route answers and a refusal its code, through the shared action hook: busy until
 *  settled, one request id per intent, failure announced (DEC-248 clauses 4 and 5). */
export function ModuleSwitch({ id, name, state }: { id: string; name: string; state: ModuleState }) {
  const { run, region, busy } = useAdminAction();
  const next: ModuleState = state === "on" ? "off" : "on";
  return (
    <div>
      <button disabled={busy} onClick={() => void run({ url: `/api/v1/admin/modules/${id}`, key: `module:${id}:${next}`, stateful: true, body: { state: next }, method: "PUT" }, (r) => moduleSwitched(name, r.data))}>
        {`Switch ${name} ${next}`}</button>
      {region}
    </div>
  );
}

/** The answer of the owner's switch of the update check in words (REQ-UPD-01; T-ENT01-04): the state the route answers. Exported for
 *  the test. */
export function updateCheckSwitched(data: unknown): string {
  const d = (data ?? {}) as { status?: unknown; state?: unknown };
  if (d.state !== "on" && d.state !== "off") return "The update check: the server did not say its state; the page shows it as stored.";
  return d.status === "unchanged" ? `The update check was already ${d.state}; nothing changed.` : `The update check is now ${d.state}.${d.state === "off" ? " The result of the last check is deleted." : ""}`;
}

/** The owner turns the update check on or off (REQ-UPD-01, REQ-UPD-03; T-ENT01-04) on the Maintenance tab, its state loaded from the
 *  server (update_check_view); a session-only act (REQ-CH-06), through the shared action hook as ModuleSwitch. */
export function UpdateCheckSwitch({ state }: { state: "on" | "off" }) {
  const { run, region, busy } = useAdminAction();
  const next = state === "on" ? "off" : "on";
  return (
    <div>
      <button disabled={busy} onClick={() => void run({ url: "/api/v1/admin/update-check", key: `update-check:${next}`, stateful: true, body: { state: next }, method: "PUT" }, (r) => updateCheckSwitched(r.data))}>
        {`Turn the update check ${next}`}</button>
      {region}
    </div>
  );
}

/** The answer of S's switch of the entitlement fetch in words (REQ-UPD-02; T-ENT01-03): the state the route answers. Exported for
 *  the test. */
export function fetchSwitched(data: unknown): string {
  const d = (data ?? {}) as { status?: unknown; state?: unknown };
  if (d.state !== "on" && d.state !== "off") return "The entitlement fetch: the server did not say its state; the page shows it as stored.";
  return d.status === "unchanged" ? `The entitlement fetch was already ${d.state}; nothing changed.` : `The entitlement fetch is now ${d.state}.`;
}

/** S turns the daily entitlement fetch on or off (REQ-UPD-02, REQ-UPD-03; T-ENT01-03) on the Modules tab, its state loaded from the
 *  server (entitlement_view); a session-only act (REQ-CH-06), through the shared action hook as ModuleSwitch. */
export function EntitlementFetchSwitch({ state }: { state: "on" | "off" }) {
  const { run, region, busy } = useAdminAction();
  const next = state === "on" ? "off" : "on";
  return (
    <div>
      <button disabled={busy} onClick={() => void run({ url: "/api/v1/admin/entitlement/fetch", key: `entitlement-fetch:${next}`, stateful: true, body: { state: next }, method: "PUT" }, (r) => fetchSwitched(r.data))}>
        {`Turn the entitlement fetch ${next}`}</button>
      {region}
    </div>
  );
}

/** The answer of S's switch of remote MCP in words (REQ-CH-04; T-CH01-05): the state the route answers. Exported for the test. */
export function remoteMcpSwitched(data: unknown): string {
  const d = (data ?? {}) as { status?: unknown; state?: unknown };
  if (d.state !== "on" && d.state !== "off") return "Remote MCP: the server did not say its state; the page shows it as stored.";
  return d.status === "unchanged" ? `Remote MCP was already ${d.state}; nothing changed.` : `Remote MCP is now ${d.state}.`;
}

/** S turns remote MCP on or off (REQ-CH-04; T-CH01-05) on the Maintenance tab, its state loaded from the server
 *  (remote_mcp_state); a session-only act (REQ-CH-06), through the shared action hook as ModuleSwitch. */
export function RemoteMcpSwitch({ state }: { state: "on" | "off" }) {
  const { run, region, busy } = useAdminAction();
  const next = state === "on" ? "off" : "on";
  return (
    <div>
      <button disabled={busy} onClick={() => void run({ url: "/api/v1/admin/remote-mcp", key: `remote-mcp:${next}`, stateful: true, body: { state: next }, method: "PUT" }, (r) => remoteMcpSwitched(r.data))}>
        {`Turn remote MCP ${next}`}</button>
      {region}
    </div>
  );
}

/** The words of a role change, shown before it is sent (W1-F1, DEC-346, DEC-347), as the server does it (appoint_approver,
 *  designate_evidence_reviewer): who takes the role, who it replaces, that the person replaced stays a member, and that a chosen
 *  approver who is not a member becomes one. Exported for the test. */
export function roleChangeText(role: "approver" | "evidence reviewer", project: string, next: string, current: string | null, joins = false): string {
  const head = current ? `${next} replaces ${current} as ${role} of ${project}. ${current} stays a member.` : `${next} becomes ${role} of ${project}.`;
  return joins ? `${head} ${next} also becomes a member.` : head;
}

/** The words of a member's removal, shown before it is sent: what ends with it (remove_member_by_owner also ends an evidence
 *  reviewer's designation). Exported for the test. */
export function removalText(member: string, project: string, isReviewer: boolean): string {
  // Whether a removal lowers the case is the server's rule alone (project_team_case with the setting); the owner's removal is never
  // refused for it, and the case after it shows in the project's team statement. The client does not derive it again (DEC-248 clause 2).
  return `${member} stops being a member of ${project}.${isReviewer ? " Their role as evidence reviewer ends too." : ""}`;
}

/** What the application says when it added the account, or when the account was already in the project. */
export const accountAddedText = (r: { data?: { status?: unknown } | null }, account: string, project: string): string =>
  r.data?.status === "unchanged" ? `${account} was already in ${project}.` : `${account} added to ${project}.`;

/** The control that adds an agent account to a project (REQ-AGT-02). The organization owner has it on the Organization screen for each
 *  project, and the project's approver has it on the project's page. The server gives the accounts to choose from, and
 *  add_member makes its own checks. The change is stated before it is sent. */
export function AddAgentAccount({ projectId, name, accounts, initialOpen = false }: { projectId: string; name: string; accounts: AgentAccountChoice[];
  /** the form open at the first render, for a test */ initialOpen?: boolean }) {
  const { run, region, busy } = useAdminAction();
  const [open, setOpen] = useState(initialOpen); const [pick, setPick] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  // one value for what is shown, stated and sent: an account that the page no longer offers counts as no choice
  const account = accounts.find((a) => a.user_id === pick) ?? null; const none = accounts.length === 0;
  const close = () => { setOpen(false); setPick(""); };
  return (
    <div>
      <p><button ref={trigger} aria-label={`Add an agent account to ${name}`} aria-expanded={open && !none} aria-controls={`agent-form-${projectId}`} disabled={busy || none}
        onClick={() => { setOpen(!open); setPick(""); }}>Add an agent account</button>
        {none && <> No other agent account can be added now. The organization owner registers one, or rotates the credential of one, on the <Term offered={OWN_MODULE_SCREEN}>Organization</Term> screen&apos;s People tab.</>}</p>
      {open && !none && <div id={`agent-form-${projectId}`} role="group" aria-label={`Agent account for ${name}`}>
        <label>Agent account for {name} <select autoFocus value={account?.user_id ?? ""} onChange={(e) => setPick(e.target.value)}>
          <option value="">(choose an agent account)</option>
          {accounts.map((a) => <option key={a.user_id} value={a.user_id}>{accountChoiceText(a)}</option>)}</select></label>
        {account && <p id={`agent-change-${projectId}`}>{account.name} gets the rights of a member of {name}. It is never the approver or the evidence reviewer.</p>}
        <button aria-describedby={account ? `agent-change-${projectId}` : undefined} disabled={busy || !account}
          onClick={() => { if (account) void run({ url: `/api/v1/projects/${projectId}/members`, key: `agent-add:${projectId}`, stateful: true, body: { userId: account.user_id } },
            (r) => accountAddedText(r, account.name, name)).then((r) => { if (r?.ok) close(); }); }}>Add this agent account</button>{" "}
        <button disabled={busy} onClick={() => { close(); trigger.current?.focus(); }}>Cancel</button>
      </div>}
      {region}
    </div>
  );
}

/** One project's roles (W1-F1, audit item 1): each role is a read-only line with its own action; that action opens only its role's
 *  form, which states the change before it is sent, so the approver and the evidence reviewer can no longer be confused side by
 *  side. A removal is stated and confirmed too. Each trigger stays where it is (aria-expanded), focus moves into the form when it
 *  opens and back to the trigger on Cancel (DEC-146). Every request goes through the shared action hook with the { url, body }
 *  form, so one request id per intent (DEC-248 clause 5). */
export function ProjectRoles({ projectId, name, approverId, reviewerId, users, members, agentAccounts = [], team, viewerId = "", initialOpen = null }: {
  projectId: string; name: string; approverId: string; reviewerId: string; users: AdminUser[]; members: ProjectMember[];
  /** the agent accounts that this project can add now, as the server gives them */
  agentAccounts?: AgentAccountChoice[];
  /** the server's statement of who counts (project_team_case, 0129): read, never derived here (DEC-248 clause 2) */
  team?: { counted: number; case: string; full_separation_required: boolean; packages: unknown[] };
  /** who is looking: only the project's approver adds members on its page, so only they get the link there */
  viewerId?: string;
  /** the form open at the first render (a test renders the removal step this way: w1f1 review L3); else none */
  initialOpen?: null | "approver" | "reviewer" | { remove: string };
}) {
  const { run, region, busy } = useAdminAction();
  const [open, setOpen] = useState<null | "approver" | "reviewer" | { remove: string }>(initialOpen);
  const [pick, setPick] = useState("");
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({});
  const emailOf = (id: string) => users.find((u) => u.user_id === id)?.email ?? members.find((m) => m.user_id === id)?.email ?? null;
  const people = members.filter((m) => !isAgentMember(m)); const agents = members.filter((m) => isAgentMember(m) && m.user_id !== approverId);
  const approver = approverId ? emailOf(approverId) : null; const reviewer = reviewerId ? emailOf(reviewerId) : null;
  // the server refuses the current evidence reviewer as approver (appoint_approver: "the evidence reviewer cannot be the approver")
  const approverChoices = users.filter((u) => u.user_id !== approverId && u.user_id !== reviewerId);
  // an agent account is never the evidence reviewer (REQ-AGT-02)
  const reviewerChoices = people.filter((m) => m.user_id !== approverId && m.user_id !== reviewerId);
  const toggle = (key: "approver" | "reviewer") => { setOpen(open === key ? null : key); setPick(""); };
  const cancel = (key: string) => { setOpen(null); setPick(""); triggers.current[key]?.focus(); };
  const done = (r: { ok?: boolean } | null | undefined) => { if (r?.ok) { setOpen(null); setPick(""); } };
  // one value for what is shown, stated and sent: a choice no longer offered after a refresh counts as none (L1, round 2)
  const valid = open === "approver" ? approverChoices.some((u) => u.user_id === pick) : open === "reviewer" ? reviewerChoices.some((m) => m.user_id === pick) : false;
  const pickNow = valid ? pick : ""; const chosen = pickNow ? emailOf(pickNow) : null;
  // W1R-F1 (DEC-349, review round 1): the case as the server states it; a package that still counts more people is not one person
  const need = reviewerNeed(team, !!reviewer);
  const onePerson = need === "not-needed";
  const alone = need === "second-person" && !!team?.full_separation_required;
  const viewerApproves = !!viewerId && viewerId === approverId;
  const addHow = (what: string) => viewerApproves
    ? <a href={`/projects/${projectId}?tab=people`}>{what} on the project page</a>
    : <>The approver ({approver ?? "none"}) adds members on the project&apos;s People and settings tab; a person is admitted first, on this screen&apos;s People tab.</>;
  // a removal's statement takes focus once, when it opens: never the destructive button (round 5 L2)
  const removing = typeof open === "object" && open !== null ? open.remove : null;
  useEffect(() => { if (removing) document.getElementById(`removal-${projectId}-${removing}`)?.focus(); }, [removing, projectId]);
  const isMember = (id: string) => members.some((m) => m.user_id === id);
  const memberRow = (m: ProjectMember) => {
    const who = memberName(m);
    const asking = typeof open === "object" && open !== null && open.remove === m.user_id;
    const key = `remove-${m.user_id}`;
    return <li key={m.user_id}>{isAgentMember(m) ? agentMemberText(m) : m.email}{" "}
      <button ref={(el) => { triggers.current[key] = el; }} aria-label={`Remove from project: ${who} (${name})`} aria-expanded={asking} disabled={busy}
        onClick={() => setOpen(asking ? null : { remove: m.user_id })}>Remove from project</button>
      {asking && <>{" "}<span id={`removal-${projectId}-${m.user_id}`} tabIndex={-1}>{removalText(who, name, m.user_id === reviewerId)}</span>{" "}
        <button aria-label={`Remove ${who} from ${name}`} aria-describedby={`removal-${projectId}-${m.user_id}`} disabled={busy} onClick={() => void run({ url: `/api/v1/admin/projects/${projectId}/members/${m.user_id}`, key: `member-remove:${projectId}:${m.user_id}`, stateful: true, body: {}, method: "DELETE" },
          `${who} removed from ${name}.`).then(done)}>Remove {who}</button>{" "}
        <button disabled={busy} onClick={() => cancel(key)}>Cancel</button></>}</li>;
  };
  return (
    <div>
      <p>Approver: <strong>{approver ?? "none"}</strong>{" "}
        <button ref={(el) => { triggers.current.approver = el; }} aria-label={`${approver ? "Change approver" : "Choose an approver"} for ${name}`} aria-expanded={open === "approver"} aria-controls={`approver-form-${projectId}`}
          disabled={busy || approverChoices.length === 0} onClick={() => toggle("approver")}>{approver ? "Change approver" : "Choose an approver"}</button>
        {approverChoices.length === 0 && <> No other admitted person can be approver.</>}</p>
      {open === "approver" && <div id={`approver-form-${projectId}`} role="group" aria-label={`New approver for ${name}`}>
        <label>Approver of {name} <select autoFocus value={pickNow} onChange={(e) => setPick(e.target.value)}>
          <option value="">(choose a person)</option>{approverChoices.map((u) => <option key={u.user_id} value={u.user_id}>{u.email}</option>)}</select></label>
        {chosen && <p id={`approver-change-${projectId}`}>{roleChangeText("approver", name, chosen, approver, !isMember(pickNow))}</p>}
        <button aria-describedby={chosen ? `approver-change-${projectId}` : undefined} disabled={busy || !pickNow} onClick={() => void run({ url: `/api/v1/projects/${projectId}/approver`, key: `approver:${projectId}`, stateful: true, body: { userId: pickNow } }, `Approver of ${name} appointed.`).then(done)}>Appoint approver</button>{" "}
        <button disabled={busy} onClick={() => cancel("approver")}>Cancel</button>
      </div>}
      {/* W1R-F1 (DEC-349): one person needs no evidence reviewer; say so, and how a second person is added (project page) */}
      {alone ? <p><Term offered={OWN_MODULE_SCREEN}>Evidence reviewer</Term>: <strong>none: a second person is needed</strong>.{" "}
        The organization requires full separation, so delivery acceptance (Gate 2) stays blocked until a second person joins and is designated.{" "}
        {addHow("Add a second person")}</p>
      : onePerson ? <p><Term offered={OWN_MODULE_SCREEN}>Evidence reviewer</Term>: <strong>not needed while one person counts on this project</strong>.{" "}
        {viewerApproves ? "You assess" : `${approver ?? "The approver"} assesses`} deliveries, and each gate needs an <Term offered={OWN_MODULE_SCREEN} term="Independent review">independent review</Term>.{" "}
        {addHow("Add a second person")}</p>
      : <p><Term offered={OWN_MODULE_SCREEN}>Evidence reviewer</Term>: <strong>{reviewer ?? "none"}</strong>{" "}
        <button ref={(el) => { triggers.current.reviewer = el; }} aria-label={`${reviewer ? "Change evidence reviewer" : "Choose an evidence reviewer"} for ${name}`} aria-expanded={open === "reviewer"} aria-controls={`reviewer-form-${projectId}`}
          disabled={busy || reviewerChoices.length === 0} onClick={() => toggle("reviewer")}>{reviewer ? "Change evidence reviewer" : "Choose an evidence reviewer"}</button>
        {reviewerChoices.length === 0 && <> {reviewer ? "No other member can be evidence reviewer." : "No member other than the approver yet."}{" "}
          {addHow("Add a member")}</>}</p>}
      {open === "reviewer" && <div id={`reviewer-form-${projectId}`} role="group" aria-label={`New evidence reviewer for ${name}`}>
        <label>Evidence reviewer of {name} <select autoFocus value={pickNow} onChange={(e) => setPick(e.target.value)}>
          <option value="">(choose a member)</option>{reviewerChoices.map((m) => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select></label>
        {chosen && <p id={`reviewer-change-${projectId}`}>{roleChangeText("evidence reviewer", name, chosen, reviewer)}</p>}
        <button aria-describedby={chosen ? `reviewer-change-${projectId}` : undefined} disabled={busy || !pickNow} onClick={() => void run({ url: `/api/v1/projects/${projectId}/evidence-reviewer`, key: `evidence-reviewer:${projectId}`, stateful: true, body: { userId: pickNow } }, `Evidence reviewer of ${name} designated.`).then(done)}>Designate evidence reviewer</button>{" "}
        <button disabled={busy} onClick={() => cancel("reviewer")}>Cancel</button>
      </div>}
      {/* S removes a member on the project identifier, a removal that lowers the case included (REQ-TEAM-08, AC-82); never the
          current approver, who has no control here (a replacement is appointed first). The removal is stated before it is sent. */}
      <h4>Members</h4>
      {people.length > 0 && people.every((m) => m.user_id === approverId) && <p>No member other than the approver.</p>}
      <ul aria-label={`Members of ${name}`}>{people.filter((m) => m.user_id !== approverId).map(memberRow)}</ul>
      {agents.length > 0 && <><h4>Agent accounts</h4><ul aria-label={`Agent accounts of ${name}`}>{agents.map(memberRow)}</ul></>}
      {region}
      <AddAgentAccount projectId={projectId} name={name} accounts={agentAccounts} />
    </div>
  );
}

/** The confirmation step of recovery as a rule (dist01-ev7-02; N2 review L-2): what each control does to the step, and whether it
 *  sends the request. Only Confirm sends; Start only opens or closes the step; Cancel and a changed reason close it. */
export type RecoveryEvent = "start" | "confirm" | "cancel" | "edit";
export function recoveryStep(asking: boolean, e: RecoveryEvent): { asking: boolean; send: boolean } {
  if (e === "start") return { asking: !asking, send: false };
  if (e === "confirm") return { asking: false, send: asking };
  return { asking: false, send: false };
}
/** Where focus goes after a control of the step (review L-1 of N2): to the statement when the step opens, back to Start when Cancel
 *  closes it; elsewhere it stays (Confirm moves it to the result through the action region). */
export function recoveryFocus(asking: boolean, e: RecoveryEvent): "statement" | "start" | null {
  const n = recoveryStep(asking, e);
  return n.asking && !asking ? "statement" : e === "cancel" && asking ? "start" : null;
}

/** The step before recovery starts (dist01-ev7-02): what starting it does, then Confirm or Cancel. */
export function RecoveryConfirm({ reason, busy, onConfirm, onCancel }: { reason: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  // the statement takes focus when the step opens, so a keyboard or screen reader user reads it first (review L-1 of N2)
  const text = useRef<HTMLParagraphElement>(null);
  useEffect(() => { text.current?.focus(); }, []);
  return <div role="group" aria-label="Confirm the start of recovery" id="recovery-confirm">
    <p id="recovery-confirm-text" tabIndex={-1} ref={text}>Recovery makes the system read-only for every person. The system refuses each write until you end recovery. {OPEN_DURING_WINDOW} Every page shows your reason: {reason}</p>
    <button aria-describedby="recovery-confirm-text" disabled={busy} onClick={onConfirm}>Confirm: start recovery</button>{" "}
    <button disabled={busy} onClick={onCancel}>Cancel</button>
  </div>;
}

/** S starts or ends recovery (spec section 13 "Recovery in progress", DEC-126): while it runs every write is refused and every
 *  page shows the read-only banner with the reason given here. S can still end it and do what OPEN_DURING_WINDOW says. Starting it has a
 *  confirmation step (dist01-ev7-02). */
export function MaintenanceControl({ active }: { active: boolean }) {
  const { run, region, busy } = useAdminForm(); const [reason, setReason] = useState(""); const [asking, setAsking] = useState(false);
  const start = useRef<HTMLButtonElement>(null);
  const step = (e: RecoveryEvent) => {
    const n = recoveryStep(asking, e); setAsking(n.asking); if (n.send) send(true);
    if (recoveryFocus(asking, e) === "start") start.current?.focus();   // Cancel gives focus back to Start (the statement focuses itself)
  };
  const send = (on: boolean) => void run({ url: "/api/v1/admin/maintenance", key: `maintenance:${on}`, stateful: true, body: { active: on, reason: reason.trim() || null } }, on ? "Recovery started: the system is read-only." : "Recovery ended.").then((r) => { if (r?.ok) { setReason(""); setAsking(false); } });
  return (
    <div>
      <input aria-label={active ? "Note on ending recovery" : "Recovery reason"} value={reason} onChange={(e) => { setReason(e.target.value); step("edit"); }}
        placeholder={active ? "note (optional, kept in the history)" : "reason (shown to every user)"} />{" "}
      {active
        ? <button disabled={busy} onClick={() => send(false)}>End recovery</button>
        : <button ref={start} aria-expanded={asking} aria-controls="recovery-confirm" disabled={busy || !reason.trim()} onClick={() => step("start")}>Start recovery (read-only)</button>}
      {!active && asking && reason.trim() && <RecoveryConfirm reason={reason.trim()} busy={busy} onConfirm={() => step("confirm")} onCancel={() => step("cancel")} />}
      {region}
    </div>
  );
}

/** The approver's controls on the project page: members and AI pause (REQ-J01-02; spec section 13 paused state). */
export function ProjectAdminPanel({ projectId, name, members, agent_accounts = [], candidates, ai }: {
  projectId: string; name: string; members: ProjectMember[]; agent_accounts?: AgentAccountChoice[]; candidates: Array<{ user_id: string; email: string }>;
  ai: { paused: boolean; reason: string | null; updated_by: string | null };
}) {
  const { run, region, busy } = useAdminAction(); const [picked, setAdd] = useState(candidates[0]?.user_id ?? "");
  // the member added is the one shown: the pick while it is still a candidate, else none, so the form never adds a person whom nobody chose
  const add = stillListed(picked, candidates); const [reason, setReason] = useState("");
  const memberRow = (m: ProjectMember) => <li key={m.user_id}>{isAgentMember(m) ? agentMemberText(m) : m.email}{m.is_approver ? " (approver)" : <> <button aria-label={`Remove ${memberName(m)}`} disabled={busy} onClick={() => void run({ url: `/api/v1/projects/${projectId}/members/${m.user_id}`, key: `member-remove:${projectId}:${m.user_id}`, stateful: true, body: {}, method: "DELETE", idIn: "query" }, `${memberName(m)} removed from the project.`)}>Remove</button></>}</li>;
  return (
    <div>
      <ul aria-label="People on the project">{members.filter((m) => !isAgentMember(m)).map(memberRow)}</ul>
      {members.some(isAgentMember) && <><h3>Agent accounts</h3><ul aria-label="Agent accounts on the project">{members.filter(isAgentMember).map(memberRow)}</ul></>}
      <p><select aria-label="Add member" value={add} onChange={(e) => setAdd(e.target.value)}>{candidates.length === 0 && <option value="">(no admitted user to add)</option>}{candidates.length > 0 && !add && <option value="">(choose a person)</option>}{candidates.map((c) => <option key={c.user_id} value={c.user_id}>{c.email}</option>)}</select>{" "}
        <button disabled={busy || !add} onClick={() => void run({ url: `/api/v1/projects/${projectId}/members`, key: `member-add:${projectId}`, stateful: true, body: { userId: add } }, `${candidates.find((c) => c.user_id === add)?.email ?? "Member"} added to the project.`)}>Add member</button></p>
      <p>AI assistance: {ai.paused ? `paused (${ai.reason ?? "no reason given"})${ai.updated_by ? ` by ${ai.updated_by}` : ""}` : "active"}{" "}
        {ai.paused
          ? <button disabled={busy} onClick={() => void run({ url: `/api/v1/projects/${projectId}/ai-pause`, key: `ai-resume:${projectId}`, stateful: true, body: { paused: false } }, "AI assistance resumed.")}>Resume AI</button>
          : <><input aria-label="Pause reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="reason (shown to members)" />{" "}
              <button disabled={busy || !reason.trim()} onClick={() => void run({ url: `/api/v1/projects/${projectId}/ai-pause`, key: `ai-pause:${projectId}`, stateful: true, body: { paused: true, reason } }, "AI assistance paused.", { ended: ENDED_TEXT_KEPT })}>Pause AI</button></>}</p>
      {region}
      <AddAgentAccount projectId={projectId} name={name} accounts={agent_accounts} />
    </div>
  );
}

/** The zip file's bytes as base64, for the JSON body (chunked: String.fromCharCode takes a bounded number of arguments). */
async function base64Of(f: File): Promise<string> {
  const b = new Uint8Array(await f.arrayBuffer()); let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The loss report of an import in words (REQ-EXP-04; T-ENT01-07): each type of record that it did not restore, with the count. An archive
 *  of 1.0.0 has none. */
export const notRestored = (list?: Array<{ type: string; count: number }>) =>
  list?.length ? ` Not restored: ${list.map((x) => `${x.type.replaceAll("_", " ")} (${x.count})`).join(", ")}.` : "";
/** S's trusted recovery import of one project archive into its own project (T-PORT01-03; REQ-EXP-04, AC-23): the zip exactly as
 *  the project archive downloads, the origin when this installation did not record the export, and an identity map, one
 *  "archive-actor-id email" pair per line. The server checks everything again and stores what the archive asserts as claims. */
export function RecoveryImportForm({ projects, users }: { projects: Array<{ project_id: string; name: string }>; users: AdminUser[] }) {
  const { run, guard, region, busy } = useAdminForm();
  const [projectId, setProjectId] = useState(projects[0]?.project_id ?? ""); const [file, setFile] = useState<File | null>(null);
  const [origin, setOrigin] = useState(""); const [map, setMap] = useState("");
  const submit = async () => {
    const identityMap: Record<string, string> = {};
    for (const line of map.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const [id, email] = line.split(/\s+/); const u = users.find((x) => x.email === email);
      if (!id || !u) {   // refused here, announced in the form's one result region like a server refusal
        await run(Promise.resolve({ ok: false, status: 422, data: { error: "UNPROCESSABLE", reason: "core:input_shape", message: `identity map line "${line}" needs an archive actor id and the email of an admitted user` } }), "");
        return;
      }
      identityMap[id] = u.user_id;
    }
    if (!file) return;
    const name = projects.find((p) => p.project_id === projectId)?.name ?? "the project";
    // the archive is encoded inside guard, so the button is off from the click and a second click cannot start a second import
    // while a large file is encoded (REC-AUDIT-006 UI-3); run keeps it off until the answer and the refreshed page are shown
    await guard(async () => {
      const archive = await base64Of(file);
      // The key names the intent (T-STATE02-08): one id for the import until the screen receives the server's answer. The hook keeps no
      // copy of the archive (review L-5).
      const body = { projectId, archive, identityMap, origin: origin.trim() || null };
      await run({ url: "/api/v1/admin/recovery-imports", key: "recovery-import", body },
        (r) => `Archive imported into ${name} as claims only; they grant no permission, role, approval or verdict.${notRestored(r.data?.not_restored)}`);
    });
  };
  return (
    <form aria-label="Recovery import" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <p><label>Project <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>{projects.map((p) => <option key={p.project_id} value={p.project_id}>{p.name}</option>)}</select></label>{" "}
        <label>Archive (zip) <input type="file" accept=".zip,application/zip" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label></p>
      <p><label>Origin (required when this installation did not record the export) <input value={origin} onChange={(e) => setOrigin(e.target.value)} maxLength={500} size={60} /></label></p>
      <p><label>Identity map (optional; one &quot;archive-actor-id email&quot; per line) <textarea value={map} onChange={(e) => setMap(e.target.value)} rows={3} cols={60} /></label></p>
      <button type="submit" disabled={busy || !projectId || !file}>Import archive as claims</button>{region}
    </form>
  );
}

/** S adds a catalog entry with its evaluation record (T-PLAN03-09; REQ-AI-03, REQ-AI-04, AC-06; 0100). The entry starts disabled;
 *  the server refuses one without the report path, its SHA-256 and the evaluation date, and the refusal is shown. A cloud entry
 *  (REQ-KEY-11, T-KEYS01-04) names an adapter of the registry and its HTTPS endpoint on that adapter's host, checked by the server,
 *  and its estimated cost per request in USD above zero, reserved against the shared cap on the organization's key (DEC-318). */
export function AddProfileForm() {
  const { run, region, busy } = useAdminForm();
  const empty = { name: "", routeClass: "local", runtime: "lmstudio", adapter: ADAPTER_NAMES[0] as string, endpoint: ADAPTERS[ADAPTER_NAMES[0]].defaultEndpoint, estCostUsd: "",
    modelId: "", modelDigest: "", tier: "T2", evaluationRef: "", evaluationSha256: "", evaluatedAt: "" };
  const [f, setF] = useState(empty);
  const field = (k: keyof typeof empty, label: string, extra: Record<string, unknown> = {}) =>
    <label>{label} <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></label>;
  const cloud = f.routeClass === "cloud";
  const ready = f.name.trim() && f.modelId.trim() && f.evaluationRef.trim() && /^[0-9a-f]{64}$/.test(f.evaluationSha256) && f.evaluatedAt && (!cloud || (f.endpoint.trim() && Number(f.estCostUsd) > 0));
  return (
    <form aria-label="Add a catalog profile" onSubmit={(e) => { e.preventDefault(); void run({ url: "/api/v1/admin/profiles", key: "profile-create", body: { name: f.name, routeClass: f.routeClass,
      ...(cloud ? { adapter: f.adapter, endpoint: f.endpoint.trim(), estCostUsd: Number(f.estCostUsd) } : { runtime: f.runtime }), modelId: f.modelId, evaluationRef: f.evaluationRef, evaluationSha256: f.evaluationSha256,
      modelDigest: f.modelDigest || null, tier: f.tier || null, evaluatedAt: `${f.evaluatedAt}T00:00:00Z` } }, `Profile ${f.name} added to the catalog, not enabled.`)
      .then((r) => { if (r?.ok) setF(empty); }); }}>
      <p>{field("name", "Name")}{" "}
        <label>Route <select value={f.routeClass} onChange={(e) => setF({ ...f, routeClass: e.target.value })}><option value="local">Workstation (local)</option><option value="cloud">Cloud provider</option></select></label>{" "}
        {cloud ? <><label>Adapter <select value={f.adapter} onChange={(e) => setF({ ...f, adapter: e.target.value, endpoint: ADAPTERS[e.target.value as AdapterName]?.defaultEndpoint ?? "" })}>
            {ADAPTER_NAMES.map((a) => <option key={a} value={a}>{ADAPTERS[a].label}</option>)}</select></label>{" "}
            {field("endpoint", `Endpoint (https://${ADAPTERS[f.adapter as AdapterName]?.host ?? ""}/…)`, { size: 40, type: "url" })}{" "}
            {field("estCostUsd", "Estimated cost per request (USD)", { type: "number", min: "0.0001", step: "0.0001", required: true })}</>
          : <label>Runtime <select value={f.runtime} onChange={(e) => setF({ ...f, runtime: e.target.value })}><option value="lmstudio">LM Studio</option><option value="ollama">Ollama</option></select></label>}{" "}
        {field("modelId", "Model id")}{" "}{field("modelDigest", "Model fingerprint")}{" "}{field("tier", "Assurance tier", { size: 4 })}</p>
      <p>{field("evaluationRef", "Evaluation report path", { size: 50 })}{" "}{field("evaluationSha256", "Report SHA-256", { size: 64, pattern: "[0-9a-f]{64}" })}{" "}
        {field("evaluatedAt", "Evaluation date", { type: "date" })}</p>
      <button type="submit" disabled={busy || !ready}>Add to catalog (not enabled)</button>{region}
    </form>
  );
}

/** A confirmation that belongs to the text the person read, named by `of`. When the page is read again with another text, the
 *  confirmation is off, so nobody confirms a text that they did not see (DEC-248 clause 4). */
function useConfirmed(of: string): [boolean, (on: boolean) => void] {
  const [read, setRead] = useState<string | null>(null);
  return [read === of, (on) => setRead(on ? of : null)];
}

/** S enables or disables one inference profile (REQ-DIST-08, REQ-AI-01; 0095). AI is off until then: before the Enable control S
 *  reads the D-022 conditions (the server's text) and confirms them; the server refuses an enable without that confirmation. */
export function ProfileControl({ profileId, name, enabled, conditions, conditionsSha256 }: { profileId: string; name: string; enabled: boolean; conditions: string; conditionsSha256: string }) {
  const { run, region, busy } = useAdminAction(); const [confirmed, setConfirmed] = useConfirmed(conditionsSha256);
  const send = (on: boolean) => void run({ url: `/api/v1/admin/profiles/${profileId}/enablement`, key: `profile-enablement:${profileId}:${on}`, stateful: true, body: { enabled: on, conditionsSha256: on && confirmed ? conditionsSha256 : null } },
    on ? `Profile ${name} enabled.` : `Profile ${name} disabled.`).then((r) => { if (r?.ok) setConfirmed(false); });
  // one wrapper in both states, so the result region stays mounted when the state flips and its announcement is read
  return (
    <div>
      {enabled ? <button disabled={busy} onClick={() => send(false)}>Disable {name}</button> : <>
        <p id={`conditions-${profileId}`}>{conditions}</p>
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} aria-describedby={`conditions-${profileId}`} />{" "}
          I have checked the provider&apos;s configuration and confirm these conditions for {name}</label>{" "}
        <button disabled={busy || !confirmed} onClick={() => send(true)}>Enable {name}</button></>}
      {region}
    </div>
  );
}

/** S saves, replaces or removes the organization's key for one cloud profile (T-KEYS01-02; REQ-KEY-04, REQ-KEY-08). The key is typed
 *  into a password field with autocomplete off, sent once in the body of one request and cleared from the field after sending; the
 *  screen shows only the slot's state and time, loaded from the server (provider_keys_admin_view). */
export function OrganizationKeyControl({ profileId, name, state }: { profileId: string; name: string; state: "none" | "saved" | "invalid" | "removed" }) {
  const { run, region, busy } = useAdminAction(); const api = useApi(); const [key, setKey] = useState("");
  // This save uses the promise form and a new request id for each save, by design (spec REQ-UI-03 (7), AC-93). The intent form
  // keys a retry by the body, so the hook would keep the typed key after the send. The save clears the field as it sends the key.
  const save = () => { const k = key; setKey(""); void run(api(`/api/v1/admin/profiles/${profileId}/organization-key`, { key: k, requestId: rid() }), `Organization key for ${name} saved; it is never shown again.`,
    { ended: ENDED_KEY_AGAIN }); };
  const has = state === "saved" || state === "invalid";
  return (
    <form aria-label={`Organization key for ${name}`} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label>{has ? "Replace the organization key" : "Organization key"} <input type="password" autoComplete="off" spellCheck={false} value={key}
        onChange={(e) => setKey(e.target.value)} /></label>{" "}
      <button type="submit" disabled={busy || key.length < 20}>{has ? "Replace key" : "Save key"}</button>{" "}
      {has && <button type="button" disabled={busy} onClick={() => void run({ url: `/api/v1/admin/profiles/${profileId}/organization-key`, key: `organization-key-remove:${profileId}`, stateful: true, body: {}, method: "DELETE" }, `Organization key for ${name} removed.`)}>Remove key</button>}
      {region}
    </form>
  );
}

/** S allows or withdraws members' own keys for one cloud profile (T-KEYS01-02; REQ-KEY-02, DEC-300). Before allowing, S reads the
 *  statement (the server's text) and confirms it; its SHA-256 is recorded with the decision. Withdrawing removes every member key of
 *  the profile; the control says so before S confirms. */
export function MemberKeysControl({ profileId, name, allowed, statement, statementSha256 }: { profileId: string; name: string; allowed: boolean; statement: string; statementSha256: string }) {
  const { run, region, busy } = useAdminAction(); const [confirmed, setConfirmed] = useConfirmed(`${allowed}:${statementSha256}`);
  const send = (on: boolean) => void run({ url: `/api/v1/admin/profiles/${profileId}/member-keys`, key: `member-keys:${profileId}:${on}`, stateful: true, body: { allowed: on, statementSha256: on && confirmed ? statementSha256 : null } },
    on ? `Members' own keys allowed for ${name}.` : `Members' own keys withdrawn for ${name}; every member key of this profile was removed.`).then((r) => { if (r?.ok) setConfirmed(false); });
  return (
    <div>
      {allowed ? <>
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{" "}
          I understand that withdrawing removes every member key saved for {name}</label>{" "}
        <button disabled={busy || !confirmed} onClick={() => send(false)}>Withdraw member keys for {name}</button></> : <>
        <p id={`member-keys-${profileId}`}>{statement}</p>
        <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} aria-describedby={`member-keys-${profileId}`} />{" "}
          I have read this statement and allow members&apos; own keys for {name}</label>{" "}
        <button disabled={busy || !confirmed} onClick={() => send(true)}>Allow member keys for {name}</button></>}
      {region}
    </div>
  );
}

/** S ends one person's admission (T-KEYS01-06; REQ-KEY-09, DEC-300): a reason, then a confirmation that says what ends with it. The
 *  server refuses, naming why, while the person is the owner or a current approver or evidence reviewer. */
export function AdmissionEnd({ userId, email }: { userId: string; email: string }) {
  const { run, region, busy } = useAdminForm(); const [reason, setReason] = useState(""); const [confirmed, setConfirmed] = useState(false);
  return (
    <details><summary>End admission of {email}</summary>
      <p>Ending the admission takes {email} out of the organization at once. The end stops their memberships. It revokes their override
        right, if they have one. It revokes their paired workstations. It revokes their paired CLI and MCP credentials. It ends their unused
        pairing codes and their direction tokens. It stops their waiting AI requests. It removes their own AI keys. Their past actions stay
        as they are. They see the waiting statement at their next sign-in. Only you can admit them again.</p>
      <label>Reason <input value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} /></label>{" "}
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> I understand what ends with it</label>{" "}
      <button disabled={busy || !confirmed || !reason.trim()} onClick={() => void run({ url: `/api/v1/admin/users/${userId}/admission`, key: `admission-end:${userId}`, stateful: true, body: { reason }, method: "DELETE" },
        `Admission of ${email} ended.`).then((r) => { if (r?.ok) { setReason(""); setConfirmed(false); } })}>End admission of {email}</button>
      {region}
    </details>
  );
}

/** S removes one member's key for a profile (T-KEYS01-06; REQ-KEY-10), to answer a suspected compromise. */
export function MemberKeyRemove({ profileId, userId, email, name }: { profileId: string; userId: string; email: string; name: string }) {
  const { run, region, busy } = useAdminAction();
  return (
    <span><button disabled={busy} onClick={() => void run({ url: `/api/v1/admin/profiles/${profileId}/member-keys/${userId}`, key: `member-key-remove:${profileId}:${userId}`, stateful: true, body: {}, method: "DELETE" },
      `The key of ${email} for ${name} removed.`)}>Remove the key of {email}</button>{region}</span>
  );
}
