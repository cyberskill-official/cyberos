// T-AGT01-04 (DEC-248 clause 4): each control of the Organization screen and of the project page that is offered only to a person who
// has the right to use it. When the server refuses, the page is read again, except after a refusal that says nothing of the state.
// One test for each control, with a refusal that its route can give, and one that names the side of each declared code.
// The suite has no DOM: a small hook runner stands in for React, as in tests/ui/add_agent_account.test.ts, and fetch gives the answer.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement, type ReactNode } from "react";

const h = { slots: [] as unknown[], i: 0, reads: 0 };
const slot = (init: () => unknown) => { const k = h.i++; if (!(k in h.slots)) h.slots[k] = init(); return k; };
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = slot(() => (typeof init === "function" ? (init as () => unknown)() : init));
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useRef: (v: unknown) => h.slots[slot(() => ({ current: v }))],
  useEffect: () => undefined, useCallback: (f: unknown) => f, useMemo: (f: () => unknown) => f(), useContext: () => null,
  useTransition: () => [false, (f: () => void) => f()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => { h.reads += 1; }, push: () => undefined }) }));
const A = await import("@/app/admin/AdminActions");
const { StartDraft, StartPackage } = await import("@/app/projects/[projectId]/ProjectActions");
const { ArchiveExport } = await import("@/app/projects/[projectId]/ArchiveExport");
const { AdapterSettings } = await import("@/app/projects/[projectId]/AdapterSettings");
const { ProfileSettings } = await import("@/app/projects/[projectId]/ProfileSettings");
const { DirectionTokenList } = await import("@/ui/DirectionTokens");
const { RevokeCredential } = await import("@/app/connect/ConnectActions");
const { INPUT_CODES, pageStateMoved } = await import("@/ui/outcomes");
const { SERVICE_CODES } = await import("@/domain/errors");
const { ATTESTATION_NEVER_SET_ASIDE, GOD_CODES, GOD_NOT_A_RULE_CODES, GOD_STATUS_NEVER_CODES, godRuleCodes } = await import("@/domain/god");
const { CHANNEL_CODES } = await import("@/domain/channels");
const { AGENT_CODES } = await import("@/domain/agents");
const { ENTITLEMENT_CODE, ENTITLEMENT_INSTALL_CODES } = await import("@/domain/entitlement");
const { RevisionActions } = await import("@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions");
const { KeyControl } = await import("@/app/keys/KeyActions");
const { Discovery } = await import("@/app/projects/[projectId]/discovery/[conversationId]/Discovery");
const { ENDED_FILE_AGAIN, ENDED_KEY_AGAIN, ENDED_RELOAD, ENDED_TEXT_KEPT, refusal } = await import("@/ui/refusal");

type El = ReactElement<Record<string, unknown>>;
/** Each element of the tree; a function component is called with its properties, so a nested control is seen too. */
const elements = (n: ReactNode): El[] => {
  if (Array.isArray(n)) return n.flatMap(elements);
  if (!n || typeof n !== "object" || !("props" in n)) return [];
  const e = n as El;
  return typeof e.type === "function" ? elements((e.type as (p: unknown) => ReactNode)(e.props)) : [e, ...elements(e.props.children as ReactNode)];
};
const text = (n: ReactNode): string => Array.isArray(n) ? n.map(text).join("") : typeof n === "string" || typeof n === "number" ? String(n)
  : n && typeof n === "object" && "props" in n ? text((n as El).props.children as ReactNode) : "";
const message = (els: El[]) => els.filter((e) => e.props["data-action-message"] !== undefined).map((e) => text(e.props.children as ReactNode)).join("");

const user = (id: string, more = {}) => ({ user_id: id, email: `${id}@example.test`, admitted_at: "2026-01-01T00:00:00Z", is_god: false, is_org_admin: false, ...more });
const USERS = [user("ann"), user("ben")]; const SHA = "a".repeat(64);
const identity = (more = {}) => ({ user_id: "job1", name: "Nightly job", kind: "agent" as const, purpose: "job", answerable_user_id: "ann", answerable_email: "ann@example.test", unattended: true,
  created_at: "2026-01-01T00:00:00Z", retired_at: null, credential_expires_at: null, is_god: false, standing_statement_sha256: null, ...more }) as unknown as Parameters<typeof A.IdentityControls>[0]["identity"];
const roles = (initialOpen: Parameters<typeof A.ProjectRoles>[0]["initialOpen"], members = USERS) => () => createElement(A.ProjectRoles, { projectId: "p1", name: "Alpha", approverId: "ann", reviewerId: null,
  users: [...USERS, user("cat")], members: members.map((m) => ({ ...m, is_approver: m.user_id === "ann" })) as never, team: null, initialOpen } as never);
const adapters = (more = {}, migrations: unknown[] = []) => () => createElement(AdapterSettings, { projectId: "p1", view: { is_approver: true, migrations, history: [],
  adapters: [{ adapter: "speckit", enabled: true, generation: 2, declared: {}, probe: null, adapter_version: "2", ...more }],
  shipped: [{ name: "speckit", adapterVersion: "2", pins: { toolkit: "x" } }, { name: "speckit", adapterVersion: "3", pins: { toolkit: "y" } }] } } as never);
const step = (s: string, from: string, to: string) => ({ id: s, adapter: "speckit", step: s, from_version: from, to_version: to, report_sha256: SHA, report: {}, by: "ann", at: "2026-01-01T00:00:00Z" });
const profile = (more = {}) => () => createElement(ProfileSettings, { projectId: "p1", isApprover: true, profiles: [{ id: "f1", name: "Local", runtime: "ollama", model_id: "m", enabled: true, selected: false, is_default: false, ...more }] });
const token = { token_id: "t1", identity_id: "job1", identity_name: "Nightly job", person_id: "ann", person: "ann@example.test", session_id: "s1", created_at: "2026-01-01T00:00:00Z", expires_at: "2026-01-02T00:00:00Z",
  revoked_at: null, state: "expired", waiting_acts: [{ act_id: "a1", operation: "op", subject_kind: "revisions", created_at: "2026-01-01T00:00:00Z" }] };
const tokens = () => createElement(DirectionTokenList, { tokens: [token] as never, who: "person", cancel: true });
const catalog = { name: "Cloud one", profileId: "f1" };

type Fill = [find: (els: El[]) => El | undefined, value: unknown];
const input = (value: unknown, nth = 0): Fill => [(els) => els.filter((e) => e.type === "input" || e.type === "textarea")[nth], value];
const box: Fill = [(els) => els.find((e) => e.props.type === "checkbox"), true];
const choice = (value: string): Fill => [(els) => els.find((e) => e.type === "select"), value];
/** [control, its page, the fields to fill, the refusal: status and code]. A control inside a form is pressed through the form. */
const CONTROLS: Array<[string, () => ReactNode, Array<Fill>, number, string?]> = [
  ["Admit this person", () => createElement(A.AdmissionList, { pending: [{ user_id: "cat", email: "cat@example.test", signedIn: "now" }] }), [], 403, "core:not_owner"],
  ["Revoke attestation", () => createElement(A.AttestationList, { rows: [{ id: "x", device: "Mac", owner: "ann", text: "Mac", current: true }] }), [], 404],
  ["Register the identity", () => createElement(A.IdentityRegister, { people: USERS }), [input("Job"), [(els) => els.find((e) => e.props.type === "datetime-local"), "2027-01-01T00:00"]], 422, "core:answerable_not_admitted"],
  ["Give Nightly job this answerable person", () => createElement(A.AnswerableControl, { identity: identity(), people: USERS }), [], 422, "god:identity_retired"],
  ["Rotate the credential of Nightly job", () => createElement(A.IdentityControls, { identity: identity() }), [input("2027-01-01T00:00")], 422, "core:identity_retired"],
  ["Retire Nightly job", () => createElement(A.IdentityControls, { identity: identity() }), [], 403, "core:not_owner"],
  ["Revoke the override right of Nightly job", () => createElement(A.IdentityControls, { identity: identity({ is_god: true }) }), [], 403, "god:not_owner"],
  ["Approve the statement and grant the override right to Nightly job", () => createElement(A.IdentityControls, { identity: identity() }), [input("The risks.", 1)], 422, "god:holder_not_admitted"],
  ["Grant override right", () => createElement(A.GodToggle, { userId: "ben", email: "ben@example.test", isGod: false }), [], 422, "god:holder_not_admitted"],
  ["Hand over the organization owner role to ann@example.test", () => createElement(A.OwnerHandover, { users: USERS }), [input("ann@example.test")], 422, "god:not_owner"],
  ["Cancel the owner recovery", () => createElement(A.OwnerRecoveryCancel, { decisionId: "d1", email: "ben@example.test" }), [], 409, "core:recovery_lapsed"],
  ["Create project", () => createElement(A.CreateProjectForm, { users: USERS }), [input("Alpha")], 422, "core:not_admitted"],
  ["Require full separation", () => createElement(A.SeparationControl, { required: false }), [], 403, "team:not_owner"],
  ["Switch EVOLVE off", () => createElement(A.ModuleSwitch, { id: "evolve", name: "EVOLVE", state: "on" }), [], 403, "module:not_owner"],
  ["Turn the update check off", () => createElement(A.UpdateCheckSwitch, { state: "on" }), [], 403, "core:not_owner"],
  ["Turn the entitlement fetch off", () => createElement(A.EntitlementFetchSwitch, { state: "on" }), [], 403, "core:not_owner"],
  ["Create project", () => createElement(A.CreateProjectForm, { users: USERS }), [input("Alpha")], 422, "core:record_missing"],
  ["Remove ben@example.test", roles({ remove: "ben" }), [], 404],
  ["Remove ben@example.test", roles({ remove: "ben" }), [], 422, "sdd:approver_removal"],
  ["Remove ben@example.test", roles({ remove: "ben" }), [], 422, "team:removal_lowers_case"],
  ["Appoint approver", roles("approver"), [choice("ben")], 422, "sdd:separation_of_duties"],
  ["Designate evidence reviewer", roles("reviewer"), [choice("ben")], 422, "sdd:person_not_member"],
  ["End recovery", () => createElement(A.MaintenanceControl, { active: true }), [], 403, "core:not_owner"],
  ["Confirm: start recovery", () => createElement(A.MaintenanceControl, { active: false }), [input("A restore")], 409, "god:recovery_cancel_not_owner"],
  ["Import archive as claims", () => createElement(A.RecoveryImportForm, { projects: [{ project_id: "p1", name: "Alpha" }], users: USERS }), [], 409, "sdd:archive_imported"],
  ["Add to catalog (not enabled)", () => createElement(A.AddProfileForm), [], 403, "core:not_owner"],
  ["Enable Cloud one", () => createElement(A.ProfileControl, { ...catalog, enabled: false, conditions: "Read this.", conditionsSha256: SHA }), [box], 422, "core:conditions_not_confirmed"],
  ["Save key", () => createElement(A.OrganizationKeyControl, { ...catalog, state: "none" }), [input("k".repeat(24))], 403, "core:not_owner"],
  ["Remove key", () => createElement(A.OrganizationKeyControl, { ...catalog, state: "saved" }), [], 403, "core:not_key_owner"],
  ["Allow member keys for Cloud one", () => createElement(A.MemberKeysControl, { ...catalog, allowed: false, statement: "Read this.", statementSha256: SHA }), [box], 422, "core:statement_not_confirmed"],
  ["End admission of ben@example.test", () => createElement(A.AdmissionEnd, { userId: "ben", email: "ben@example.test" }), [input("Left"), box], 409, "core:person_is_approver"],
  ["Remove the key of ben@example.test", () => createElement(A.MemberKeyRemove, { profileId: "f1", userId: "ben", email: "ben@example.test", name: "Cloud one" }), [], 403, "core:not_key_owner"],
  ["Revoke this token", tokens, [], 404],
  ["Cancel this act", tokens, [], 409, "god:act_not_proposed"],
  ["Revoke the credential of Mac of ann", () => createElement(RevokeCredential, { credentialId: "c1", device: "Mac", person: "ann" }), [], 404],
  ["Start a draft", () => createElement(StartDraft, { projectId: "p1" }), [input("Title")], 404],
  ["Start a draft", () => createElement(StartDraft, { projectId: "p1" }), [input("Title")], 422, "module:module_off"],
  ["Start a draft", () => createElement(StartDraft, { projectId: "p1" }), [input("Title")], 422, "entitlement:entitlement_missing"],
  ["Start a package without a draft", () => createElement(StartPackage, { projectId: "p1" }), [input("Title")], 404],
  ["Export complete project archive", () => createElement(ArchiveExport, { projectId: "p1" }), [], 403, "sdd:not_approver"],
  ["Save declaration", adapters(), [], 422, "sdd:adapter_pinned"],
  ["Disable Spec Kit", adapters(), [], 403, "sdd:not_approver"],
  ["Dry-run migration to 3", adapters(), [], 422, "sdd:adapter_not_configured"],
  ["Apply dry-run to 3", adapters({}, [step("dry_run", "2", "3")]), [], 412, "sdd:dry_run_stale"],
  ["Apply dry-run to 3", adapters({}, [step("dry_run", "2", "3")]), [], 422, "sdd:dry_run_missing"],
  ["Roll back to 1", adapters({}, [step("applied", "1", "2")]), [], 422, "sdd:no_migration"],
  ["Select Local", profile(), [], 422, "sdd:profile_not_enabled"],
  ["Make default", profile(), [], 409, "sdd:invariant"],
  ["Deselect Local", profile({ selected: true }), [], 403, "sdd:not_approver"],
];
const NAME: Record<number, string> = { 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT", 412: "STALE", 422: "UNPROCESSABLE", 503: "UNAVAILABLE" };
let answer: { status: number; data: unknown }; const sent: string[] = [];
const refuse = (status: number, reason?: string) => { answer = { status, data: { error: NAME[status], message: "It is refused.", ...(reason ? { reason } : {}) } }; };
const page = (make: () => ReactNode) => { h.i = 0; return elements(make()); };
const fill = (make: () => ReactNode, [find, value]: Fill) => {
  const e = find(page(make)); expect(e).toBeDefined(); (e!.props.onChange as (e: unknown) => void)({ target: { value, checked: value, files: [value] } });
};
async function press(make: () => ReactNode, label: string) {
  const els = page(make); const b = els.find((e) => e.type === "button" && text(e.props.children as ReactNode) === label); expect(b, label).toBeDefined();
  expect(b!.props.disabled, label).toBe(false);
  if (b!.props.type === "submit") (els.find((e) => e.type === "form")!.props.onSubmit as (e: unknown) => void)({ preventDefault: () => undefined });
  else (b!.props.onClick as () => void)();
}
const settled = async (make: () => ReactNode) => { await vi.waitFor(() => expect(message(page(make))).not.toBe("")); await new Promise((r) => setTimeout(r, 5)); return message(page(make)); };
/** Fills the fields of a control and opens the step before it, where it has one. */
async function ready(label: string, make: () => ReactNode, sets: Array<Fill>) {
  if (label === "Import archive as claims") fill(make, [(els) => els.find((e) => e.props.type === "file"), { arrayBuffer: async () => new ArrayBuffer(3) }]);
  if (label.startsWith("Add to catalog")) for (const [k, v] of ([[0, "Local"], [1, "model"], [4, "report.md"], [5, SHA], [6, "2026-01-01"]] as const)) fill(make, input(v, k));
  for (const s of sets) fill(make, s);
  if (label === "Confirm: start recovery") await press(make, "Start recovery (read-only)");
}

beforeEach(() => {
  h.slots = []; h.reads = 0; sent.length = 0;
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } }); vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("fetch", vi.fn(async (url: string) => { sent.push(url); return new Response(JSON.stringify(answer.data), { status: answer.status }); }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("a refusal reads the page again, and a refused input does not", () => {
  for (const [label, make, sets, status, reason] of CONTROLS) it(`${label}: ${status}${reason ? ` ${reason}` : ""}`, async () => {
    refuse(status, reason); await ready(label, make, sets); await press(make, label);
    expect(await settled(make)).toContain("It is refused"); expect(sent).toHaveLength(1); expect(h.reads).toBe(1);
    h.slots = []; h.reads = 0; refuse(422, "core:input_shape"); await ready(label, make, sets); await press(make, label);
    expect(await settled(make)).toContain("It is refused"); expect(sent).toHaveLength(2); expect(h.reads).toBe(0);
  });
});

/** The declared codes that tell of the state, or that no input form can clear: the page is read again. A new code goes here or in
 *  INPUT_CODES. */
const STATE_CODES = [
  "C-06-membership", "C-10", "C-11", "C-12", "C-26", "agent:account_not_current", "agent:agent_unattended", "agent:lease_lost", "agent:not_request_granter",
  "agent:not_request_party", "agent:not_runner_manager", "agent:request_not_approvable_now", "agent:request_own_grant", "agent:request_stale", "agent:runner_budget_reached",
  "agent:runner_cap_reached", "agent:runner_caps_unset", "agent:runner_limit_not_confirmed", "agent:runner_owner_act", "agent:runner_profile_not_enabled",
  "agent:runner_spend_refused", "agent:runner_stopped", "channel:agent_credential_unknown", "channel:approval_needs_session", "channel:credential_invalid", "channel:credential_not_self",
  "channel:credential_wrong_route", "channel:foreign_origin", "channel:not_credential_party", "channel:paired_not_god", "channel:person_changed", "channel:remote_mcp_off", "channel:session_and_credential", "connector:pair_person_only",
  "core:admission_not_current", "core:answerable_not_admitted", "core:answerable_not_person", "core:conditions_not_confirmed", "core:handover_expired",
  "core:handover_unknown", "core:handover_used", "core:handover_verifier", "core:identity_retired", "core:invariant", "core:key_unavailable",
  "core:maintenance", "core:member_keys_not_allowed", "core:merge_request_not_agent", "core:never_owned", "core:not_admitted", "core:not_key_owner",
  "core:not_owner", "core:not_project_reader", "core:note_changed", "core:note_flagged", "core:note_send_needs_session",
  "core:note_sender_not_person", "core:note_sent", "core:owner_email_misconfigured", "core:owner_email_not_configured", "core:owner_lock_busy",
  "core:person_is_answerable", "core:person_is_approver", "core:person_is_evidence_reviewer", "core:range_ended_once", "core:record_immutable",
  "core:record_missing", "core:recovery_lapsed", "core:recovery_replaced", "core:removal_cause_member_only", "core:run_starter_not_identity",
  "core:statement_not_confirmed", "core:user_row_missing", "entitlement:append_only", "entitlement:entitlement_missing", "entitlement:file_malformed",
  "entitlement:key_not_current", "entitlement:no_installation", "entitlement:no_signer", "entitlement:serial_not_newer", "entitlement:signature_invalid",
  "entitlement:wrong_installation", "god:act_not_proposed", "god:act_not_usable", "god:approver_missing", "god:credential_expired", "god:direction_expiry_too_far",
  "god:credential_change_person_only", "god:pairing_own_account_only", "god:direction_missing", "god:direction_not_admitted", "god:god_record_append_only", "god:holder_not_admitted", "god:identity_change_person_only", "god:identity_retired",
  "god:identity_unattended", "god:not_act_party", "god:not_answerable_changer", "god:not_corrector", "god:not_direction_maker", "god:not_god_holder",
  "god:not_owner", "god:not_token_revoker", "god:owner_identity_unattended", "god:recovery_cancel_not_owner", "god:secret_in_input", "god:session_only", "god:statement_not_approved", "god:statement_stale",
  "god:subject_stale", "god:token_created_fixed", "inference:agent_needs_god", "inference:identity_unattested", "job:scheduler_only", "module:module_off",
  "module:not_owner", "module:stream_not_permitted", "sdd:acknowledgement_not_needed", "sdd:adapter_config_changed", "sdd:adapter_incompatible",
  "sdd:adapter_not_configured", "sdd:adapter_not_enabled", "sdd:adapter_pinned", "sdd:ai_paused", "sdd:allowance_cap", "sdd:approver_removal",
  "sdd:archive_imported", "sdd:assurance_below_required", "sdd:attachment_not_bound", "sdd:attachment_too_large", "sdd:attachment_type",
  "sdd:attestation_lapsed", "sdd:attestation_too_long", "sdd:attribution_missing", "sdd:checks_mismatch", "sdd:contract_mismatch", "sdd:coverage_changed",
  "sdd:criterion_not_in_revision", "sdd:deciding_checks_missing", "sdd:device_revoked", "sdd:dry_run_missing", "sdd:dry_run_stale",
  "sdd:evidence_incomplete", "sdd:finding_state", "sdd:generated_scope_mismatch", "sdd:generated_scope_missing", "sdd:handoff_continued",
  "sdd:holding_revoked", "sdd:inputs_undeclared", "sdd:invariant", "sdd:job_ended", "sdd:key_invalid", "sdd:key_unavailable", "sdd:manual_source_only",
  "sdd:no_migration", "sdd:not_accepted", "sdd:not_approver", "sdd:not_delivery_owner", "sdd:not_device_owner", "sdd:not_evidence_reviewer",
  "sdd:not_of_this_package", "sdd:not_requester", "sdd:not_resolver", "sdd:not_uploader", "sdd:nothing_to_reconcile", "sdd:object_tombstoned",
  "sdd:override_not_for_gate", "sdd:override_other_subject", "sdd:pairing_invalid", "sdd:pairing_locked", "sdd:person_not_admitted", "sdd:person_not_member",
  "sdd:profile_not_enabled", "sdd:profile_unavailable", "sdd:projection_invalid", "sdd:proposal_decided", "sdd:question_not_current", "sdd:range_ended_once",
  "sdd:record_immutable", "sdd:record_missing", "sdd:request_in_flight", "sdd:requester_not_member", "sdd:revision_decided", "sdd:revision_not_approved",
  "sdd:revision_not_ready", "sdd:revision_superseded", "sdd:run_not_named", "sdd:run_not_of_project", "sdd:run_output_mismatch", "sdd:runs_out_of_scope",
  "sdd:separation_of_duties", "sdd:statement_not_affirmed", "sdd:status_forward_only", "sdd:subject_changed", "sdd:task_not_in_revision",
  "sdd:upload_expired", "sdd:upload_limit", "sdd:version_superseded", "sdd:work_paused", "team:assessor_not_allowed", "team:independent_review_incomplete",
  "team:independent_review_missing", "team:independent_review_names_actor", "team:independent_review_subject", "team:no_evidence_reviewer",
  "team:not_one_person_case", "team:not_owner", "team:other_person_not_member", "team:proof_not_allowed", "team:removal_lowers_case",
];
describe("the rule (pageStateMoved)", () => {
  it("each code that the declarations hold is on exactly one side, so a new code cannot be forgotten", () => {
    const declared = [...Object.keys(godRuleCodes()), ...Object.keys(GOD_NOT_A_RULE_CODES), ...Object.keys(GOD_STATUS_NEVER_CODES), ...Object.keys(ATTESTATION_NEVER_SET_ASIDE), ...Object.keys(GOD_CODES).map((c) => `god:${c}`),
      ...Object.keys(CHANNEL_CODES).map((c) => `channel:${c}`), ...Object.keys(AGENT_CODES).map((c) => `agent:${c}`), `entitlement:${ENTITLEMENT_CODE}`, ...Object.keys(ENTITLEMENT_INSTALL_CODES).map((c) => `entitlement:${c}`)];
    expect([...INPUT_CODES, ...STATE_CODES].sort()).toEqual([...new Set(declared)].sort());   // equal lists: no code is missing, and none is on both sides
    for (const reason of STATE_CODES) expect(pageStateMoved({ status: 422, data: { reason } }), reason).toBe(true);
    for (const reason of INPUT_CODES) expect(pageStateMoved({ status: 422, data: { reason } }), reason).toBe(false);
  });
  it("a refusal with no code, or with a code that nobody declared, reads the page again", () => {
    for (const status of [400, 402, 403, 404, 409, 412, 422, 423, 429]) expect(pageStateMoved({ status, data: null }), String(status)).toBe(true);
    expect(pageStateMoved({ status: 422, data: { reason: "sdd:not_yet_declared" } })).toBe(true);
  });
  it("no answer, a lost answer and a fault of the server are no refusal; a maintenance window is one", () => {
    for (const status of [0, 200, 500, 502, 503]) expect(pageStateMoved({ status, data: null }), String(status)).toBe(false);
    for (const reason of Object.keys(SERVICE_CODES)) expect(pageStateMoved({ status: 503, data: { reason } }), reason).toBe(false);
    expect(pageStateMoved({ status: 503, data: { reason: "core:maintenance" } })).toBe(true); expect(pageStateMoved(null)).toBe(false);
  });
  it("a request id used again says nothing of the state", () => {
    expect(pageStateMoved({ status: 409, data: { conflict: "request_id_reused" } })).toBe(false);
  });
});

const ended = () => { answer = { status: 401, data: { error: "UNAUTHENTICATED", message: "session ended; sign in again" } }; };
describe("the session ended (401): the page is not read again, because the sign-in screen would lose the typed text", () => {
  const PROMISE = /stays here|another tab/;
  it("only a 401 with the option promises that the text stays; the default is true on each screen", () => {
    const said = (status: number, ended?: string) => text(refusal({ ok: false, status, data: { error: status === 401 ? "UNAUTHENTICATED" : "CONFLICT", message: "it is refused" } }, "Not done: ", "", { ended }));
    expect(said(401)).toMatch(/^Not done: It is refused; sign in again, then do this again\. /); expect(said(401)).not.toMatch(PROMISE);
    expect(text(refusal({ ok: false, status: 401, data: null }))).toMatch(/^Your session ended; sign in again, then do this again\. /);
    for (const status of [400, 403, 404, 409, 412, 422, 500, 503]) for (const ended of [undefined, ENDED_TEXT_KEPT, ENDED_FILE_AGAIN, ENDED_KEY_AGAIN, ENDED_RELOAD]) {
      expect(said(status, ended), String(status)).toBe(said(status)); expect(said(status, ended)).not.toMatch(PROMISE);
    }
    for (const ended of [ENDED_TEXT_KEPT, ENDED_FILE_AGAIN]) { expect(said(401, ended)).toContain("What you typed stays here."); expect(said(401, ended)).toContain("In the application for macOS or iOS, copy your text, then open another page and sign in again."); }
    for (const ended of [ENDED_KEY_AGAIN, ENDED_RELOAD]) expect(said(401, ended)).not.toMatch(PROMISE);
    expect(said(401, ENDED_RELOAD)).toContain("reload this page or open it again");
  });
  for (const [label, make, sets] of CONTROLS.filter((c, i) => CONTROLS.findIndex((x) => x[0] === c[0]) === i)) it(`${label}: no read, and a promise only where the text stays`, async () => {
    ended(); await ready(label, make, sets); const values = () => page(make).filter((e) => e.type === "textarea" || (e.type === "input" && !["checkbox", "file", "password"].includes(String(e.props.type)))).map((e) => e.props.value); const before = values();
    await press(make, label); const said = await settled(make); expect(h.reads).toBe(0); expect(said).toContain("Session ended; sign in again");
    if (/stays here/.test(said)) { expect(before.length).toBeGreaterThan(0); expect(values()).toEqual(before); }
  });
  it("Discard this proposal: no read on a 401, so the text of each box stays; a refusal of the server reads the page again (M-1)", async () => {
    const make = () => createElement(Discovery, { conversationId: "c1", draftId: "d1", draftVersion: 1, aiState: { available: true },
      proposals: [{ id: "p1", source: "ai" as const, status: "proposed" as const, content: { intent: "x" }, created_at: "2026-12-23T10:00:00.000Z" }] });
    const field: Fill = [(els) => els.find((e) => e.type === "textarea" && e.props["aria-label"] === "Proposal (JSON)"), "My own text"];
    ended(); fill(make, field); await press(make, "Discard this proposal");
    expect(await settled(make)).toContain("Not discarded: Session ended; sign in again in another tab, then press the button again. What you typed stays here.");
    expect(h.reads).toBe(0); expect(field[0](page(make))!.props.value).toBe("My own text");
    refuse(409, "sdd:proposal_decided"); await press(make, "Discard this proposal"); await vi.waitFor(() => expect(h.reads).toBe(1));
  });
  it("the text stays, and the refusal says to sign in again in another tab and to press again", async () => {
    ended(); const make = () => createElement(StartDraft, { projectId: "p1" }); fill(make, input("My title")); await press(make, "Start a draft");
    expect(await settled(make)).toContain("Session ended; sign in again in another tab, then press the button again. What you typed stays here."); expect(h.reads).toBe(0);
    expect(input("")[0](page(make))!.props.value).toBe("My title");
  });
  it("a key field is empty after the send, so the refusal says to type the key again", async () => {
    for (const make of [() => createElement(A.OrganizationKeyControl, { ...catalog, state: "none" }), () => createElement(KeyControl, { ...catalog, state: "none", allowed: true } as never)]) {
      h.slots = []; h.reads = 0; ended(); fill(make, input("k".repeat(24))); await press(make, "Save key"); const said = await settled(make);
      expect(said).toContain("Not done: Session ended; sign in again, then type the key again, because this screen does not keep it."); expect(said).not.toMatch(PROMISE);
      expect(input("")[0](page(make))!.props.value).toBe(""); expect(h.reads).toBe(0);
    }
  });
});

describe("a line that the form itself refuses", () => {
  it("the identity map of Import archive as claims: nothing is sent, and the page is not read again", async () => {
    const make = () => createElement(A.RecoveryImportForm, { projects: [{ project_id: "p1", name: "Alpha" }], users: USERS });
    await ready("Import archive as claims", make, []); fill(make, [(els) => els.find((e) => e.type === "textarea"), "one nobody@example.test"]); await press(make, "Import archive as claims");
    expect(await settled(make)).toMatch(/identity map line/i); expect(sent).toHaveLength(0); expect(h.reads).toBe(0);
  });
});

describe("after the page is read again", () => {
  it("the typed text stays: of each control that takes text, the fields hold what the person typed", async () => {
    for (const [label, make, sets, status, reason] of CONTROLS.filter((c) => c[2].length > 0 && !["Save key"].includes(c[0]))) {
      h.slots = []; h.reads = 0; refuse(status, reason); await ready(label, make, sets); const before = sets.map(([find]) => [find(page(make))!.props.value, find(page(make))!.props.checked]);
      await press(make, label); await settled(make); expect(h.reads, label).toBe(1);
      expect(sets.map(([find]) => [find(page(make))!.props.value, find(page(make))!.props.checked]), label).toEqual(before);
    }
  });
  it("the declared version of a toolkit export is the new one, until the person types another", () => {
    const at = (v: string) => input("")[0](page(adapters({ declared: { version: v } })))!.props.value;
    expect([at("1.0"), at("2.0")]).toEqual(["1.0", "2.0"]); fill(adapters(), input("3.0")); expect(at("4.0")).toBe("3.0");
  });
  it("Revoke the credential is off while the page is read again", () => {
    const src = readFileSync(join(__dirname, "../../src/app/connect/ConnectActions.tsx"), "utf8");
    expect(src).toContain("<button disabled={busy || s.refreshing} onClick={() => void revoke()}>");
  });
  it("the confirmation of the conditions, and of the members' keys statement, is off when the text changed", () => {
    for (const make of [(sha: string) => () => createElement(A.ProfileControl, { ...catalog, enabled: false, conditions: "Read this.", conditionsSha256: sha }),
      (sha: string) => () => createElement(A.MemberKeysControl, { ...catalog, allowed: false, statement: "Read this.", statementSha256: sha })]) {
      h.slots = []; fill(make(SHA), box); const checked = (sha: string) => box[0](page(make(sha)))!.props.checked;
      expect(checked(SHA)).toBe(true); expect(checked("b".repeat(64))).toBe(false);
    }
  });
  it("a tick for \"allow\" is not a tick for \"withdraw\": the control that removes each member key stays off", () => {
    const make = (allowed: boolean) => () => createElement(A.MemberKeysControl, { ...catalog, allowed, statement: "Read this.", statementSha256: SHA });
    fill(make(false), box); const els = page(make(true));
    expect(box[0](els)!.props.checked).toBe(false);
    expect(els.find((e) => e.type === "button" && text(e.props.children as ReactNode).startsWith("Withdraw"))!.props.disabled).toBe(true);
  });
  // a person who left the list: the form asks for a choice, and it never sends a person whom nobody chose
  const contributor = (members: typeof USERS) => () => createElement(RevisionActions, { projectId: "p1", packageId: "k1", actorId: "ann", view: {
    revision: { id: "r1", number: 1, status: "draft", content_sha256: SHA, content: {}, out_of_date: false, ready_at: null }, members, contributions: [], reviews: [], decisions: [], overrides: [], independent_reviews: [],
    readiness_blockers: [], unresolved_blocking_findings: 0, is_approver: false, team_case: "two", is_member: true } as never });
  const FORMS: Array<[string, (users: typeof USERS) => () => ReactNode, string, Array<Fill>]> = [
    ["the approver of a new project", (users) => () => createElement(A.CreateProjectForm, { users }), "Create project", [input("Alpha")]],
    ["the person who answers for a new identity", (people) => () => createElement(A.IdentityRegister, { people }), "Register the identity", [input("Job"), [(els) => els.find((e) => e.props.type === "datetime-local"), "2027-01-01T00:00"]]],
    ["another answerable person", (people) => () => createElement(A.AnswerableControl, { identity: identity({ answerable_user_id: "cat" }), people }), "Give Nightly job this answerable person", []],
    ["the accountable contributor of a revision", contributor, "Declare the contribution", []],
    ["the person to add to a project", (candidates) => () => createElement(A.ProjectAdminPanel, { projectId: "p1", name: "Alpha", members: [], candidates, ai: { paused: false, reason: null, updated_by: null } }), "Add member", []],
  ];
  for (const [name, make, label, sets] of FORMS) it(`${name} left the list: "(choose a person)", and the button is off`, () => {
    const off = (users: typeof USERS) => page(make(users)).find((e) => e.type === "button" && text(e.props.children as ReactNode) === label)!.props.disabled;
    for (const s of sets) fill(make(USERS), s); fill(make(USERS), choice("ben"));
    expect(choice("")[0](page(make(USERS)))!.props.value).toBe("ben"); expect(off(USERS)).toBe(false);
    const select = choice("")[0](page(make([USERS[0]])))!; expect(select.props.value).toBe(""); expect(text(select.props.children as ReactNode)).toContain("(choose a person)"); expect(off([USERS[0]])).toBe(true);
    fill(make([USERS[0]]), choice("ann")); expect(off([USERS[0]])).toBe(false);
  });
});
