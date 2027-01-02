import Link from "next/link";
import { arrange } from "@/ui/roles";
import { admissionEndsNow, loadView, frameData, hiddenWhy, moduleStatesNow, offered, remoteMcpNow } from "@/ui/load";
import { Term } from "@/ui/Term";
import type { ReactElement, ReactNode } from "react";
import { Tabs } from "@/ui/Tabs";
import { Gate, Panel, Shell, sha } from "@/ui/Shell";
import type { ProfileCatalog } from "@/domain/inference";
import { OPEN_DURING_WINDOW, type MaintenanceState } from "@/domain/maintenance";
import type { AttestationRow, AttestationState } from "@/domain/connector";
import type { RecoveryImport as Imported } from "@/domain/recovery";
import { admissionEnds, type OwnerRecoveryView } from "@/domain/membership";
import { admissionCount } from "@/ui/steps";
import { CAUSE_TEXT, type KeysAdminView, type SlotView } from "@/domain/keys";
import { DirectionTokenList } from "@/ui/DirectionTokens";
import { isServiceCredentialState, SERVICE_CREDENTIAL_STATES } from "@/domain/god";
import { identityName } from "@/domain/agents";
import { ENTITLEMENT_REASON_TEXT } from "@/domain/entitlement";
import { entitlementEndpointState, releaseFeedState, runningRelease, type EndpointState } from "@/config/installation";
import { AddProfileForm, AdmissionEnd, AdmissionList, AnswerableControl, MemberKeyRemove, AttestationList, CreateProjectForm, GodToggle, IdentityControls, IdentityRegister, MaintenanceControl, MemberKeysControl, EntitlementFetchSwitch, UpdateCheckSwitch, ModuleSwitch, RemoteMcpSwitch, OrganizationKeyControl, OwnerHandover, ProfileControl, ProjectRoles, RecoveryImportForm, SeparationControl, type AdminIdentity, type AdminUser } from "./AdminActions";
import { ExportAfterEnd } from "./ExportAfterEnd";
import { RevokeCredential } from "../connect/ConnectActions";
import { credentialText, REMOTE_MCP_OFF_NOTE, SOURCE_TEXT, STATE_TEXT } from "../connect/text";
import type { PairedCredentialAdminRow } from "@/domain/pairing";
import { REMOTE_MCP_OFF_STATEMENT, REMOTE_MCP_STATEMENT } from "@/domain/remoteMcp";
import { MODULES, PART_OPERATIONS, hiddenAt, moduleLabel, shownState } from "@/domain/modules";
import { ModuleOffStatement, offScreen } from "@/ui/ModuleOff";
import { CHECK_FAILURE_TEXT, lastFailure, updateState, type UpdateCheckView } from "@/ops/update_check";
import { when } from "@/ui/ItemList";
import type { AgentAccountChoice, ProjectMember } from "@/domain/agents";
import type { SeparationView, TeamStatementView } from "@/domain/team";
import { TeamStatement } from "@/ui/TeamStatement";
import { TERMS } from "@/ui/terms";
export const dynamic = "force-dynamic";

/** A credential's state in plain words, as the server decides it (service_credential_state; state audit of T-GOD02-08, L-6). */
const credentialStateText = (st: string | null | undefined) => (isServiceCredentialState(st) ? SERVICE_CREDENTIAL_STATES[st] : "of a state the server did not give");

const ORGANIZATION = TERMS.find((t) => t.term === "Organization")!;
/** The purpose line's core-only sentence, while the Projects tab (SDD's) is not offered: the glossary's Organization entry is SDD's
 *  and names projects, so this screen keeps its own sentence (spec §13; review round 3, L-A; review round 4, M-1). */
const PURPOSE_ALONE = "The organization owner's administration: people, AI, maintenance and modules.";

type View = {
  pending: Array<{ user_id: string; email: string; created_at: string; is_god: boolean; is_org_admin: boolean }>;
  users: AdminUser[];
  identities: AdminIdentity[];
  projects: Array<{ project_id: string; name: string; approver: { user_id: string; email: string } | null; evidence_reviewer: { user_id: string; email: string } | null;
    members: ProjectMember[]; agent_accounts?: AgentAccountChoice[]; team: TeamStatementView }>;   // team: 0129, higher-case packages by identifier only
};
type RecoveryImport = { import_id: string; project: string; export_id: string; provenance: string; origin: string | null; complete: boolean;
  imported_by: string; created_at: string } & Pick<Imported, "records" | "events" | "attachments" | "actors">;
/** Every outcome an import recorded, in plain words; a list item names those that are not zero (REC-AUDIT-005 db-storage-ops-1#9). */
const OUTCOMES: Array<["records" | "events" | "attachments", Array<[string, string]>]> = [
  ["records", [["claim", "kept as claims"], ["claimed_before", "already claimed by an earlier import"], ["held", "already held here"],
    ["differs", "differ from this project's own, which stands"], ["missing", "declared missing"]]],
  ["events", [["claim", "kept as claims"], ["claimed_before", "already claimed by an earlier import"], ["present", "already held here"]]],
  ["attachments", [["held", "already held here"], ["bytes_verified", "checked against their SHA-256 but not stored"], ["missing", "declared missing"]]],
];
const outcomes = (i: RecoveryImport): string => OUTCOMES.flatMap(([group, names]) => {
  const n = i[group] as Record<string, number>; const said = names.filter(([k]) => n[k] > 0).map(([k, w]) => `${n[k]} ${w}`);
  return said.length ? [`${group}: ${said.join(", ")}`] : [];
}).join("; ") || "nothing kept, held or missing";
/** The export after the end (projects_for_final_export, migration 0265; T-ENT01-06). */
type FinalExport = { open: boolean; projects: Array<{ project_id: string; name: string; last_saved_at: string | null; started_at: string | null }> };
/** The Entitlement panel's read (entitlement_view, migration 0175; T-ENT01-03): every value is the server's. A module's own state and
 *  reason come from moduleStatesNow. */
type EntitlementView = { file: { serial: number; modules: string[]; not_after: string; issued_at: string; key_current: boolean; installed_at: string; source: string } | null;
  file_other_installation: boolean; installation_id: string | null; ending_soon: boolean; fetch: "on" | "off" };
/** What the panel says of the endpoint's address (DEC-572): nothing when it is set. Without a usable one the fetch asks nothing. */
const ENDPOINT_TEXT: Record<EndpointState, string | null> = { set: null,
  not_set: "No address of the issuer's endpoint is set on this installation. While that is so, the fetch asks nothing and sends nothing, also when it is on. Your operator installs each new file with the installer. If the issuer gives you an address, your operator sets it (operator guide, section 15).",
  malformed: "The address of the issuer's endpoint on this installation is not one that the fetch can use. While that is so, the fetch asks nothing and sends nothing, also when it is on. Your operator corrects the address (operator guide, section 15)." };
/** What the Updates panel says of the feed's configuration: nothing when it is set. Without a usable one the check asks nothing. */
const FEED_TEXT: Record<EndpointState, string | null> = { set: null,
  not_set: "No release feed is set on this installation. While that is so, the check asks nothing and sends nothing, also when it is on. Your operator sets the feed's address and grant token (operator guide, section 6).",
  malformed: "The release feed's address or grant token on this installation is not one that the check can use. While that is so, the check asks nothing and sends nothing, also when it is on. Your operator corrects them (operator guide, section 6)." };
type SeedLoad = { loaded: false } | { loaded: true; bundle_sha256: string; source_commit: string; project: string; rows: Record<string, number>; loaded_at: string; loaded_by: string };
const SEED_STATE = { loaded: "loaded", not_loaded: "not loaded", unavailable: "state unavailable" };

// Organization administration for S (J-01; REQ-J01-02, AC-03, DEC-073; REC-AUDIT-004 F-053). Every control posts to an existing
// route whose transition function checks the role again; this page only reads org_admin_view (S only).
type AdminProps = { searchParams?: Promise<{ tab?: string | string[] }> };
// two signatures: Next passes the props (its page type reads the last one); a caller with none (the tests) gets the People tab
export default function AdminPage(): Promise<ReactElement>;
export default function AdminPage(props: AdminProps): Promise<ReactElement>;
export default async function AdminPage(props?: AdminProps) {
  const moduleOff = await offScreen("/admin"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const searchParams = props?.searchParams;
  const l = await loadView<View>("org_admin_view", {});
  if (!l.actorId) return <Gate state="signed-out" />; if ("error" in l) return <Gate state={l.error} role />;   // FORBIDDEN: not S, a role (403)
  // each switchable module's state as the server holds it, read once for the whole page (review round 2, L4; DEC-248 clauses 2 and 4)
  const states = await moduleStatesNow();
  const frame = await frameData(states);   // the frame: account and the Organization link (REQ-UI-03 (1))
  const v = l.data;
  // an ended admission is shown as ended, not as waiting (DB1-9): admitted_at is null in both states
  const ended = admissionEnds((await admissionEndsNow()) ?? [], "subject_user");
  // the owner holds GOD as owner also when not admitted, so both lists of the holders name such a person (REQ-GOD-01, REQ-DIST-14)
  const absentHolders = v.pending.filter((u) => u.is_god).map((u) => ({ user_id: u.user_id,
    label: `${u.email} (${u.is_org_admin ? "organization owner, " : ""}${ended.has(u.user_id) ? "admission ended" : "not admitted"})` }));
  // the tabs (REQ-UI-04): People, the default, so /admin#admission lands on admission; Projects; AI; Maintenance; Modules, after
  // Maintenance (REQ-MOD-03). All are rendered on the server and the others hidden, so what the screen offered before stays in its markup
  const t = (await searchParams)?.tab; const tab = t === "projects" || t === "ai" || t === "maintenance" || t === "modules" ? t : "people";
  const tabHref = (k: string) => (k === "people" ? "/admin" : `/admin?tab=${k}`);
  const TABS: Array<[string, string]> = [["people", "People"], ["projects", "Projects"], ["ai", "AI"], ["maintenance", "Maintenance"], ["modules", "Modules"]];
  // a tab, section or link of a module that is off is not offered (REQ-MOD-09, AC-85; the Projects tab is SDD's, REQ-MOD-02); the
  // tab's own address shows the module's statement in its panel, never its content
  const ok = await offered(states);
  const tabHidden = (k: string) => hiddenAt(states, tabHref(k));
  const panel = (k: string, label: string, children: ReactNode) => { const off = tabHidden(k);
    return <div data-tab-panel role="region" aria-label={`${label} tab`} hidden={tab !== k}>{off ? <ModuleOffStatement hidden={off} /> : children}</div>; };
  const m = await loadView<MaintenanceState>("maintenance_view", {});
  const maint = "data" in m ? m.data : null;
  const uv = await loadView<UpdateCheckView>("update_check_view", {});   // the update check's switch and stored result (T-ENT01-04)
  const update = "data" in uv ? uv.data : null;
  // a part of a module that is off is neither shown nor read (review round 2, L3): the recovery imports, the attestations and the
  // full-separation setting are SDD's records
  const ri = ok(PART_OPERATIONS.recoveryImport) ? await loadView<{ imports: RecoveryImport[] }>("recovery_imports_view", {}) : null;
  const imports = ri === null ? [] : "data" in ri ? ri.data.imports : null;
  const pc = await loadView<ProfileCatalog>("profile_catalog_view", {});
  const kv = await loadView<KeysAdminView>("provider_keys_admin_view", {});
  const keys = "data" in kv ? kv.data : null;
  const switchable = MODULES.filter((m) => m.switchable);
  // the entitlement as the server decides it (REQ-ENT-04; DEC-248 clause 2): a read that fails shows that it failed, never a guess
  const ev = await loadView<EntitlementView>("entitlement_view", { p_modules: switchable.map((m) => m.id) });
  const ent = "data" in ev ? ev.data : null;
  // the export after the end (T-ENT01-06; REQ-ENT-05): the server says if it is open, and only then names the projects
  const fe = await loadView<FinalExport>("projects_for_final_export", {});
  const endpointText = ENDPOINT_TEXT[entitlementEndpointState()];
  // the seed load is a record of SDD's (bootstrap_loads): while its module is off it is neither read nor shown (review round 1, L1)
  const seedModule = MODULES.find((x) => x.recordKinds.includes("bootstrap_loads"));
  const seedOff = !!seedModule && shownState(states, seedModule.id) === "off";
  const sl = seedOff ? null : await loadView<SeedLoad>("bootstrap_load_view", {});
  // no line for a viewer whom the read refuses (FORBIDDEN), and a line that says so when the read fails
  const seed = !sl ? null : "data" in sl ? (sl.data.loaded ? "loaded" : "not_loaded") : "error" in sl && sl.error === "ERROR" ? "unavailable" : null;
  const catalog = "data" in pc ? pc.data : null;
  const al = ok(PART_OPERATIONS.attestations) ? await loadView<{ attestations: AttestationRow[] }>("attestation_listing", {}) : null;
  const attestations = al && "data" in al ? al.data.attestations : null;
  // every paired credential by person and device (REQ-CH-03; migration 0174; T-CH01-02): the core's record, read on every tab as the others
  const pcv = await loadView<PairedCredentialAdminRow[]>("paired_credentials_admin_view", {});
  const credentials = "data" in pcv ? pcv.data : null;
  const remoteMcp = await remoteMcpNow();   // S's switch of remote MCP (T-CH01-05); null when the read failed
  const or = await loadView<OwnerRecoveryView>("owner_recovery_view", {});
  const recovery = "data" in or ? or.data : null;
  const sv = ok(tabHref("projects")) ? await loadView<SeparationView>("separation_view", {}) : null;   // the setting as the server holds it (REQ-TEAM-07, REQ-TEAM-10)
  const separation = sv && "data" in sv ? sv.data : null;
  const STATE: Record<AttestationState, (a: AttestationRow) => string> = {
    current: () => "current", superseded: () => "replaced by a newer attestation", expired: () => "expired",
    revoked: (a) => `revoked ${when(a.revoked_at as string)} by ${a.revoked_by_email}`,
  };
  return (
    <Shell frame={frame}>
      <h1>Organization</h1>
      {/* the glossary's sentence while the Projects tab is offered, the screen's own core-only one otherwise (review round 3, L-A) */}
      <p data-purpose>{`${ok(tabHref("projects")) ? ORGANIZATION.explain : PURPOSE_ALONE} It shows no project content: names, roles and members only.`}</p>
      <Tabs label="Organization" tabs={TABS.filter(([k]) => ok(tabHref(k))).map(([k, label]) => ({ label, href: tabHref(k) }))} current={tabHref(tab)}
        upFront={arrange("organization", ["organization-owner"], { profile: (catalog?.profiles.length ?? 1) > 0,
          maintenance: !maint || !imports || !recovery || maint.active || imports.length > 0 || recovery.pending }, false, ok).upFront} />
      {/* the owner's access ended: each act of the owner waits, and these two stay. The reads stay, except the list of the final export */}
      {v.pending.some((u) => u.is_org_admin) && <p><strong>Your access ended.</strong> You are still the organization owner, and you can read this screen. Your other acts wait, and so does the final export of the projects. {recovery?.pending
        ? <>Admit yourself again on the <Link href="/admin#admission">People tab</Link>. This works during recovery mode too. You cannot hand the role over now, because an owner recovery is pending.</>
        : <>Do one of two things on the <Link href="/admin#admission">People tab</Link>: admit yourself again, or hand the role over. Both work during recovery mode too.</>}</p>}
      {panel("people", "People", <>
      <section id="admission">
        <Panel title="Admission">
          {v.pending.length > 0 && <p>{admissionCount(v.pending.filter((u) => !ended.has(u.user_id)).length, v.pending.filter((u) => ended.has(u.user_id)).length)}</p>}
          {v.pending.length === 0 ? <p>Nobody is waiting for admission.</p> : (
            <AdmissionList primary pending={v.pending.map((u) => ({ user_id: u.user_id, email: u.email, signedIn: when(u.created_at), ...(ended.has(u.user_id) ? { ended: when(ended.get(u.user_id)!) } : {}) }))} />)}
          {/* ending an admission is part of admission: one section of the tab, so the People tab keeps five (N2 e2e run, structure rule) */}
          <section id="admission-end">
            <h3>End an admission</h3>
            <p>Ends one person&apos;s admission, recorded with you, them, the time and your reason. Refused while they are the owner, a current approver or evidence reviewer, or the person who answers for an agent that is not retired.</p>
            <ul>{v.users.filter((u) => !u.is_org_admin).map((u) => <li key={u.user_id}><AdmissionEnd userId={u.user_id} email={u.email} /></li>)}</ul>
          </section>
        </Panel>
      </section>
      <Panel title="Rule override right">
        <p>Who holds the override right. It sets aside a rule by an override act.</p>
        <details><summary>About this right</summary><small>The GOD role. The organization owner holds it while they are the owner. When an override act ended that right, the owner grants it to themselves again here. The owner grants it to a person or, on the owner&apos;s own responsibility, to an agent or service identity, and revokes it. A holder who is not the owner can also grant and revoke it by a GOD act, the owner&apos;s own holding included. A GOD act can set aside a rule of the application, integrity rules included. It can also change who the organization owner is, also to an agent or service identity. No GOD act runs before the statement of its risks is approved. For an agent that runs unattended, this is the standing statement that was approved with the grant. No GOD act changes or deletes an entry of the GOD record, changes the entitlement, or cancels a pending owner recovery. Each grant, revocation and act is an entry of that record.</small></details>
        {/* the role list names every holder and marks each identity as what it is (REQ-GOD-01); the owner holds it as owner (SPEC v0.18).
            Only an override act ends the owner's right while the role stays; the owner then grants it to themselves again here (REQ-GOD-01) */}
        <ul>{v.users.map((u) => <li key={u.user_id}>{u.email}{u.is_org_admin ? " (organization owner)" : ""} — {u.is_god ? "may record overrides" : u.is_org_admin ? "no override right: an override act ended it" : "no override right"} {(!u.is_org_admin || !u.is_god) && <GodToggle userId={u.user_id} email={u.email} isGod={u.is_god} />}</li>)}
          {absentHolders.map((u) => <li key={u.user_id}>{u.label} — may record overrides</li>)}
          {(v.identities ?? []).filter((i) => i.is_god).map((i) => <li key={i.user_id}>{i.name} ({identityName(i.purpose)}) — may record overrides</li>)}</ul>
      </Panel>
      <section id="identities">
        <Panel title="Agents and service identities">
          <p>An agent or service identity acts through its credential, never by signing in. It is not admitted and is not the organization owner, unless an override act makes it so. Everything it writes names it.
            Its credential is shown once, when you register the identity or rotate the credential.</p>
          {(v.identities ?? []).length === 0 ? <p>No identity is registered.</p> : (
            <ul>{(v.identities ?? []).map((i) => <li key={i.user_id} data-identity={i.user_id}>{i.name} ({identityName(i.purpose)}) — answered for by {i.answerable_email}
              {i.answerable_admitted === false && !i.retired_at && " (not admitted now: give the agent another answerable person)"};
              {i.unattended ? " runs unattended" : " directed by a person"};{" "}
              {i.retired_at ? `retired ${when(i.retired_at)}` : i.credential_expires_at
                ? `credential ${credentialStateText(i.credential_state)} (${i.credential_state === "expired" ? "expired" : "expires"} ${when(i.credential_expires_at)})`
                : "no credential"}
              {i.is_god ? "; may record overrides" : ""}<IdentityControls identity={i} />
              {!i.retired_at && <AnswerableControl identity={i} people={v.users} />}
              {/* revision v0.26.8 (REQ-GOD-02): each change of the answerable person, kept as written */}
              {(i.answerable_changes ?? []).length > 0 && <details><summary>Changes of who answers for {i.name}</summary>
                <ul>{(i.answerable_changes ?? []).map((c) => <li key={c.change_id}>{when(c.changed_at)}: from {c.from_email ?? "a person"} to {c.to_email ?? "a person"}, by {c.changed_by_email ?? "the organization owner"}</li>)}</ul></details>}
              {/* revision v0.26.8 (REQ-GOD-09): its direction tokens with their states, and the acts that wait on a token that is not valid */}
              {(!i.unattended || (i.tokens ?? []).length > 0) && <DirectionTokenList tokens={i.tokens ?? []} who="person" cancel />}</li>)}</ul>)}
          <IdentityRegister people={v.users} />
        </Panel>
      </section>
      <section id="paired-credentials">
        <Panel title="Paired credentials">
          <p>A paired credential lets a person&apos;s CLI or MCP client act with the rights of that person. It lasts 90 days or less. Revoke a credential that must not act. Its next request is then refused.</p>
          {remoteMcp === "off" && credentials?.some((c) => c.source === "remote_mcp" && c.state === "valid") && <p>{REMOTE_MCP_OFF_NOTE}</p>}
          {!credentials ? <p>The paired credentials are unavailable right now.</p> : credentials.length === 0 ? <p>No person has a paired credential.</p> :
            <ul>{credentials.map((c) => <li key={c.id} data-credential-state={c.state}>{c.email}: <strong>{c.name}</strong> <small>through {SOURCE_TEXT[c.source]}</small>{" "}
              <span className="app-tag">{STATE_TEXT[c.state]}</span>{" "}
              <small>paired {when(c.created_at)}, {c.state === "expired" ? "expired" : "expires"} {when(c.expires_at)}, {c.last_used_at ? `last used ${when(c.last_used_at)}` : "never used"}
                {c.revoked_at ? `, revoked ${when(c.revoked_at)}${c.revoked_by_email ? ` by ${c.revoked_by_email}` : ""}` : ""}</small>
              {c.state === "valid" && <RevokeCredential credentialId={c.id} device={credentialText(c)} person={c.email} />}</li>)}</ul>}
        </Panel>
      </section>
      <section id="owner-handover">
        <Panel title="Owner handover">
          <p>There is one organization owner at a time. Handing over ends your role and starts the chosen person&apos;s in one step, recorded
            with you, them and the time; your past actions stay as they are, and admissions, memberships, approvers and evidence reviewers do not change.</p>
          {recovery?.pending ? <p>An owner recovery is pending, so you cannot hand the role over now. The operator can stop the recovery on the server. The Maintenance tab shows who started it.</p>
            : <OwnerHandover users={v.users} identities={v.identities ?? []} absentHolders={absentHolders.map((u) => u.label)} />}
        </Panel>
      </section>
      </>)}
      {panel("projects", "Projects", <>
      <Panel title="Create a project">
        <CreateProjectForm users={v.users} />
      </Panel>
      <section id="separation">
        <Panel title="Full separation">
          {!separation ? <p>The full-separation setting is unavailable right now.</p> : <>
            <SeparationControl required={separation.required} />
            {separation.history.length > 0 && <details><summary>History ({separation.history.length})</summary><ul>{separation.history.map((h) => (
              <li key={h.effective_from}>{when(h.effective_from)} by {h.set_by}: {h.required ? "required" : "not required"}</li>))}</ul></details>}
          </>}
        </Panel>
      </section>
      <Panel title="Project roles">
        {v.projects.length === 0 ? <p>No projects yet.</p> : [...v.projects].sort((a, b) => Number(!!(a.approver && a.evidence_reviewer)) - Number(!!(b.approver && b.evidence_reviewer))).map((p) => (
          <section key={p.project_id}>
            <h3>{p.name}</h3>
            <ProjectRoles projectId={p.project_id} name={p.name} approverId={p.approver?.user_id ?? ""} reviewerId={p.evidence_reviewer?.user_id ?? ""}
              users={v.users} members={p.members} agentAccounts={p.agent_accounts} team={p.team} viewerId={l.actorId} />
            <TeamStatement view={{ ...p.team, approver: p.approver?.email ?? null, evidence_reviewer: p.evidence_reviewer?.email ?? null }} name={p.name}
              viewerApproves={!!p.approver && p.approver.user_id === l.actorId} />
          </section>))}
      </Panel>
      </>)}
      {panel("ai", "AI", <>
      <section id="ai-profiles">
        <Panel title="AI profiles">
          {!catalog ? <p>The profile catalog is unavailable right now.</p> : catalog.profiles.every((p) => !p.enabled)
            ? <p>AI is off: no profile is enabled. Discovery works manually; a profile is used only after you enable it here.</p>
            : <p>{catalog.profiles.filter((p) => p.enabled).length} of {catalog.profiles.length} profiles enabled.</p>}
          {catalog && (catalog.profiles.length === 0 ? <p>No profile is in the catalog.</p> : <ul>{catalog.profiles.map((p) => (
            <li key={p.profile_id}>{p.name} ({p.route_class}, {p.runtime}, model {p.model_id}{p.paid ? ", paid" : ""}) — {p.enabled ? "enabled" : "not enabled"}
              {p.enabled && p.last_enabled ? <small> since {when(p.last_enabled.at)} by {p.last_enabled.by}, provider conditions confirmed</small> : null}
              <ProfileControl profileId={p.profile_id} name={p.name} enabled={p.enabled} conditions={catalog.conditions} conditionsSha256={catalog.conditions_sha256} /></li>))}</ul>)}
          {catalog && <><h3>Add a catalog profile</h3><p>Only an evaluated profile is added: give the stored evaluation report, its SHA-256 and the evaluation date. It is added disabled.</p><AddProfileForm /></>}
        </Panel>
      </section>
      <section id="ai-keys">
        <Panel title="AI keys">
          <p>Each cloud profile draws its key from the organization&apos;s key, or from a member&apos;s own key where you allow it. A saved key is never shown again: only that it exists, its provider, its state and when it was saved.</p>
          {!keys ? <p>The AI keys are unavailable right now.</p> : keys.profiles.length === 0 ? <p>No cloud profile is in the catalog, so no key can be saved.</p> :
            <ul>{keys.profiles.map((p) => (
              <li key={p.profile_id}><strong>{p.name}</strong> ({p.provider}{p.enabled ? "" : ", not enabled"})
                <p><Term states={states}>Organization</Term> key: {slotText(p.organization_key)}</p>
                <OrganizationKeyControl profileId={p.profile_id} name={p.name} state={p.organization_key.state} />
                <p>Members&apos; own keys: {p.member_keys.allowed ? "allowed" : "not allowed"}{p.member_keys.last ? ` (${p.member_keys.last.method === "member-keys-allowed" ? "allowed" : "withdrawn"} ${when(p.member_keys.last.at)} by ${p.member_keys.last.by})` : ""}</p>
                <MemberKeysControl profileId={p.profile_id} name={p.name} allowed={p.member_keys.allowed} statement={keys.statement} statementSha256={keys.statement_sha256} />
                {p.member_slots.length === 0 ? <p>No member has a key saved for {p.name}.</p> : <ul aria-label={`Member keys for ${p.name}`}>{p.member_slots.map((m) => (
                  <li key={m.user_id}>{m.email}: {m.state === "saved" ? "saved" : "not accepted by the provider (invalid)"} {when(m.saved_at)}{" "}
                    <MemberKeyRemove profileId={p.profile_id} userId={m.user_id} email={m.email} name={p.name} /></li>))}</ul>}
              </li>))}</ul>}
        </Panel>
      </section>
      {ok(PART_OPERATIONS.attestations) && <section id="attestations">
        <Panel title="Workstation attestations">
          <p>Every paired workstation&apos;s attestations, newest first. Revoking a current one stops protected content from using that workstation until its owner confirms it again.</p>
          {!attestations ? <p>The attestation list is unavailable right now.</p> : attestations.length === 0 ? <p>No workstation has been attested yet.</p> :
            <AttestationList rows={attestations.map((a) => ({ id: a.attestation_id, device: a.device_name, owner: a.owner_email, current: a.state === "current",
              text: <>{a.device_name} ({a.owner_email}): {a.runtime === "lmstudio" ? "LM Studio" : "Ollama"}, configuration {sha(a.config_sha256)}, attested {when(a.attested_at)}, until {when(a.expires_at)} — {STATE[a.state](a)}</> }))} />}
        </Panel>
      </section>}
      </>)}
      {panel("maintenance", "Maintenance", <>
      <section id="maintenance">
        <Panel title="Recovery mode">
          <p>Recovery in progress (maintenance) makes every page read-only.</p>
          {!maint ? <p>The maintenance state is unavailable right now.</p> : <>
            <p>{maint.active
              ? <>Recovery is in progress since {when(maint.started_at)} ({maint.started_by}): {maint.reason}. Every page is read-only and every write is refused until you end it. {OPEN_DURING_WINDOW}</>
              : <>Not in progress. Starting it makes every page read-only and refuses every write, for every user, until you end it (runbook section 1).</>}</p>
            <MaintenanceControl active={maint.active} />
            {maint.history && maint.history.length > 0 && <details><summary>History ({maint.history.length})</summary><ul>{maint.history.map((h) => (
              <li key={h.window_id}>{when(h.started_at)} by {h.started_by}: {h.reason}{h.ended_at ? ` — ended ${when(h.ended_at)} by ${h.ended_by}${h.end_reason ? `: ${h.end_reason}` : ""}` : " — open"}</li>))}</ul></details>}
          </>}
        </Panel>
      </section>
      <section id="updates">
        <Panel title="Updates">
          {!update ? <p>The update check is unavailable right now; try again shortly.</p> : <Updates v={update} running={runningRelease()} feed={FEED_TEXT[releaseFeedState()]} />}
        </Panel>
      </section>
      {ok(PART_OPERATIONS.recoveryImport) && <section id="recovery-import">
        <Panel title="Recovery import">
          <p>Imports one project archive.</p>
          <p>Imports a project archive into its own project after checking its bytes, completeness, origin and the people it names.
            What the archive asserts (decisions, approvals, verdicts, roles) is kept as claims: read-only history that grants nothing.</p>
          {v.projects.length === 0 ? <p>No projects yet.</p> : <RecoveryImportForm projects={v.projects.map((p) => ({ project_id: p.project_id, name: p.name }))} users={v.users} />}
          {!imports ? <p>The import history is unavailable right now.</p> : imports.length > 0 && <details><summary>Imports ({imports.length})</summary><ul>{imports.map((i) => (
            <li key={i.import_id}>{when(i.created_at)} by {i.imported_by}: {i.project}, export {i.export_id}, {i.provenance === "recorded-export" ? "export recorded here" : `origin stated: ${i.origin}`}
              {i.complete ? "" : ", incomplete"}; {outcomes(i)}; {i.actors.unmapped.length} people unmapped</li>))}</ul></details>}
        </Panel>
      </section>}
      {/* Six sections are too many for one tab (REQ-UI-03 (4)), so the seed load is in expandable detail. The closed line names its state, and
          a failed read opens the detail. A load that stops keeps nothing (one transaction), so it reads "not loaded". */}
      {seed && <details id="seed-load" className="app-reveal" open={seed === "unavailable"}><summary>Seed load: {SEED_STATE[seed]}</summary>
        {/* the sentence says what the seed is, not the summary again; who loads it is said once, below (review L-7 of N2); the task id
            stays out of the screen (ux01-08-review-lows) */}
        <p>The seed holds the records of this product.</p>
        {!sl || !("data" in sl) ? <p>The state of the seed load is unavailable right now; try again shortly.</p>
          : sl.data.loaded ? <div className="app-spaced">Loaded {when(sl.data.loaded_at)} by {sl.data.loaded_by} into {sl.data.project}: bundle {sha(sl.data.bundle_sha256)} from commit {sha(sl.data.source_commit)}; {Object.entries(sl.data.rows).map(([t, n]) => `${n} ${t}`).join(", ")}.</div>
          : <p>Not loaded. The seed is loaded once, by the organization owner, with the load script at handover; this page then shows it.</p>}
      </details>}
      <section id="remote-mcp">
        <Panel title="Remote MCP">
          <p>{REMOTE_MCP_STATEMENT}</p>
          <p>{REMOTE_MCP_OFF_STATEMENT}</p>
          {remoteMcp === null ? <p>The state of remote MCP is unavailable right now; try again shortly.</p> : <>
            <p>Remote MCP is <strong>{remoteMcp}</strong>.</p>
            <RemoteMcpSwitch state={remoteMcp} /></>}
        </Panel>
      </section>
      <section id="owner-recovery">
        <Panel title="Owner recovery">
          {!recovery ? <p>The owner recovery state is unavailable right now.</p> : !recovery.pending
            ? <p>No owner recovery is pending. Only the installation&apos;s operator starts one, with the installer, when no owner can sign in.</p>
            : <><p>An owner recovery is pending since {when(recovery.started_at)}: {recovery.email} becomes the organization owner at their next
                verified sign-in, which ends your role. It lapses on {when(recovery.expires_at)}. Until then you cannot hand the role over. If you did not expect
                it, ask your operator to stop it: only a command on the server does that.</p>
              <p>Started by the operator {recovery.operator}, who gave this reason: {recovery.reason}</p></>}
        </Panel>
      </section>
      </>)}
      {panel("modules", "Modules", <>
      <section id="modules">
        <Panel title="Modules">
          <p>Each module of this installation, on or off. Only you switch a module, and each change is recorded with you and the time. A module that is off keeps every record, and switching it on continues from what is stored.</p>
          {/* the state the server holds, per module; one whose state could not be read says so and offers no switch */}
          <ul aria-label="Modules">{switchable.map((m) => {
            // the declared deciders (T-MOD01-08 audit, L-3): a state not read is hiddenWhy's "unread"; otherwise the state held
            const name = moduleLabel(m); const why = hiddenWhy(states, m)?.why; const st = shownState(states, m.id);
            if (why === "unread") return <li key={m.id}>{name}: its state is unavailable right now; try again shortly.</li>;
            // a module that is not entitled names the reason and has no switch (REQ-ENT-04): the server refuses the switch on too
            return <li key={m.id}>{name}: <strong>{st}</strong>
              {why && why !== "off" ? <> (not entitled: {ENTITLEMENT_REASON_TEXT[why]})</> : <ModuleSwitch id={m.id} name={m.name} state={st} />}</li>;
          })}</ul>
        </Panel>
        {!("data" in fe) ? <Panel title="Export your projects"><p>It could not be read just now if an export of your projects is open here; try again shortly.</p></Panel>
          : fe.data.open ? <Panel title="Export your projects">
            <p>The entitlement does not cover the projects now, so their screens are closed. You can still export each project, also a project that you are not a member of. Each export is recorded with you and the time. It opens nothing else of the project.</p>
            {fe.data.projects.length === 0 ? <p>There is no project to export.</p>
              : <ExportAfterEnd projects={fe.data.projects.map((p) => ({ project_id: p.project_id, name: p.name, saved: p.last_saved_at ? when(p.last_saved_at) : null, started: p.started_at ? when(p.started_at) : null }))} />}
          </Panel> : null}
        <Panel title="Entitlement">
          {!ent ? <p>The entitlement is unavailable right now; try again shortly.</p> : <>
            {/* the 30-day notice (REQ-ENT-04): shown from 30 days before the end, as the server decides at its own time; a page
                state the server renders, not an action result, so it is no live region */}
            {ent.ending_soon && ent.file ? <p><strong>The entitlement ends on {when(ent.file.not_after)}.</strong> At its end each module it names turns off, and every record is kept. Ask the issuer of your entitlement for a new file, and install it with the installer or the fetch below.</p> : null}
            <p>Installation id: <code>{ent.installation_id ?? "none yet"}</code></p>
            {ent.file && ent.file_other_installation
              ? <p>The current file, serial {ent.file.serial}, names another installation, so it entitles nothing here: only the core is on. Ask the issuer of your entitlement for a file for the installation id above.</p>
              : ent.file ? <p>The current file, serial {ent.file.serial}, names {ent.file.modules.join(", ") || "no module"} until {when(ent.file.not_after)}.{ent.file.key_current ? null : <> It is not signed with this release&apos;s key, so it entitles nothing here: only the core is on. Ask the issuer of your entitlement for a new file with a serial above {ent.file.serial}.</>}</p>
              : <p>No entitlement file is installed: only the core is on. Ask the issuer of your entitlement for a file for the installation id above.</p>}
            {/* the fetch (REQ-UPD-02, REQ-UPD-03): off by default; once a day it sends only the installation id and the serial of the current file */}
            <p>The entitlement fetch is <strong>{ent.fetch}</strong>. While it is on, once a day this installation asks the issuer's endpoint for a newer file, and sends only the installation id and the serial of the current file. A new file never switches a module on: you do that.</p>
            {endpointText ? <p>{endpointText}</p> : null}
            <EntitlementFetchSwitch state={ent.fetch} />
          </>}
        </Panel>
      </section>
      </>)}
    </Shell>
  );
}

/** The Updates panel (REQ-UPD-01, AC-UPD-01; T-ENT01-04): the newest release with the time of the last successful check, a failure of
 *  the last try beside it, and the switch. It reads only the stored row and CYBEROS_RELEASE, never the feed, so a slow feed cannot
 *  delay the tab. The comparison is updateState's. */
function Updates({ v, running, feed }: { v: UpdateCheckView; running: string | null; feed: string | null }) {
  const state = updateState(v, running), failed = lastFailure(v);
  return <>
    {state === "update_available" ? <p><strong>Update available: release {v.newest_release}.</strong> This installation runs release {running}. Your operator installs an update with the installer (operator guide, section 6). CyberOS never installs it by itself.</p>
      : state === "up_to_date" ? <p>Up to date: this installation runs release {running}, and the newest release in the feed is {v.newest_release}.</p>
      : state === "own_release_unknown" ? <p>The newest release in the feed is <strong>{v.newest_release}</strong>. This installation does not know its own release, so it cannot say whether that release is newer. Your operator finds the installed release in the report of the last install or upgrade.</p>
      : failed ? <p>No check has succeeded yet.</p> : <p>No check has run yet.</p>}
    {v.checked_at ? <p>Last successful check: {when(v.checked_at)}.</p> : null}
    {failed ? <p>The check of {when(v.tried_at)} failed: {CHECK_FAILURE_TEXT[failed]}.{feed ? "" : " The next check is within one day."}</p> : null}
    <p>The update check is <strong>{v.state}</strong>. While it is on, this installation asks the release feed one time each day for the newest release. It sends the grant token of your release access, and nothing about this installation: no name, no id, no installed release, no usage and no record. When you turn it off, the result of the last check is deleted.</p>
    {feed ? <p>{feed}</p> : null}
    <UpdateCheckSwitch state={v.state} />
  </>;
}

/** A key slot's state in plain words (REQ-KEY-07), loaded from the server; never a key. */
function slotText(v: SlotView): string {
  if (v.state === "none") return "none saved";
  if (v.state === "removed") return `removed ${when(v.removed_at)}, ${CAUSE_TEXT[v.cause]}`;
  return `${v.state === "saved" ? "saved" : "not accepted by the provider (invalid): replace or remove it"}, ${v.provider}, saved ${when(v.saved_at)}`;
}
