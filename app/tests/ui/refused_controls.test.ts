// T-AGT01-04 (DEC-248 clause 4): each control of the Organization screen and of the project page that is offered only to a person who
// has the right to use it. When the server refuses because the state moved after the page was read, the page is read again. When the
// server refuses an input, the page is not read again. One test for each control, with a refusal that its route can give.
// The suite has no DOM: a small hook runner stands in for React, as in tests/ui/add_agent_account.test.ts, and fetch gives the answer.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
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
const { MOVED_CODES, pageStateMoved } = await import("@/ui/outcomes");
const { DomainError } = await import("@/domain/errors");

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
  ["Turn the entitlement fetch off", () => createElement(A.EntitlementFetchSwitch, { state: "on" }), [], 403, "core:not_owner"],
  ["Remove ben@example.test", roles({ remove: "ben" }), [], 404],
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
  ["Start a package without a draft", () => createElement(StartPackage, { projectId: "p1" }), [input("Title")], 404],
  ["Export complete project archive", () => createElement(ArchiveExport, { projectId: "p1" }), [], 403, "sdd:not_approver"],
  ["Save declaration", adapters(), [], 422, "sdd:adapter_pinned"],
  ["Disable Spec Kit", adapters(), [], 403, "sdd:not_approver"],
  ["Dry-run migration to 3", adapters(), [], 422, "sdd:adapter_not_configured"],
  ["Apply dry-run to 3", adapters({}, [step("dry_run", "2", "3")]), [], 412, "sdd:dry_run_stale"],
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

describe("a refusal of a newer state reads the page again, and a refused input does not", () => {
  for (const [label, make, sets, status, reason] of CONTROLS) it(`${label}: ${status}${reason ? ` ${reason}` : ""}`, async () => {
    refuse(status, reason); await ready(label, make, sets); await press(make, label);
    expect(await settled(make)).toContain("It is refused"); expect(sent).toHaveLength(1); expect(h.reads).toBe(1);
    h.slots = []; h.reads = 0; refuse(422, "core:input_shape"); await ready(label, make, sets); await press(make, label);
    expect(await settled(make)).toContain("It is refused"); expect(sent).toHaveLength(2); expect(h.reads).toBe(0);
  });
});

describe("the rule (pageStateMoved)", () => {
  it("each status of the rule, and the codes that need no such status", () => {
    expect([403, 404, 409, 412].map((status) => pageStateMoved({ status, data: null }))).toEqual([true, true, true, true]);
    expect([0, 400, 401, 422, 429, 500, 503].map((status) => pageStateMoved({ status, data: null }))).toEqual([false, false, false, false, false, false, false]);
    for (const reason of MOVED_CODES) expect(pageStateMoved({ status: 422, data: { reason } }), reason).toBe(true);
    expect(pageStateMoved({ status: 503, data: { reason: "core:maintenance" } })).toBe(true); expect(pageStateMoved(null)).toBe(false);
  });
  it("a request id used again says nothing of the state", () => {
    expect(pageStateMoved({ status: 409, data: { conflict: "request_id_reused" } })).toBe(false);
  });
  it("each code is a code that an answer carries", () => {
    for (const c of MOVED_CODES) expect(new DomainError("UNPROCESSABLE", `[${c}] words`).reason, c).toBe(c);
  });
});

describe("a page read again does not send what the person did not see", () => {
  it("the confirmation of the conditions, and of the members' keys statement, is off when the text changed", () => {
    for (const make of [(sha: string) => () => createElement(A.ProfileControl, { ...catalog, enabled: false, conditions: "Read this.", conditionsSha256: sha }),
      (sha: string) => () => createElement(A.MemberKeysControl, { ...catalog, allowed: false, statement: "Read this.", statementSha256: sha })]) {
      h.slots = []; fill(make(SHA), box); const checked = (sha: string) => box[0](page(make(sha)))!.props.checked;
      expect(checked(SHA)).toBe(true); expect(checked("b".repeat(64))).toBe(false);
    }
  });
  it("a new project's approver who left the list is not the one sent: the form shows and sends the first of the list", () => {
    const make = (users: typeof USERS) => () => createElement(A.CreateProjectForm, { users }); fill(make(USERS), choice("ben"));
    expect(page(make(USERS)).find((e) => e.type === "select")!.props.value).toBe("ben");
    expect(page(make([USERS[0]])).find((e) => e.type === "select")!.props.value).toBe("ann");
  });
});
